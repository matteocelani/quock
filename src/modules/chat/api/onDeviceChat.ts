// The on-device twin of `sendChatMessage`: the same `ChatEventUnion` stream, produced by an MLX model on the phone
// instead of `/api/chat`, so the pipeline, the message rows and the UI cannot tell which engine answered.

import { ChatEvent } from "@/gotypes";
import { ContextTooLongError, OnDeviceModelError } from "@/lib/api/errors";
import type { ChatEventUnion, WireChatMessage } from "@/modules/chat/api/chat";
import {
  CONTINUATION_TURNS,
  ON_DEVICE_MAX_TOKENS,
} from "@/modules/chat/constants";
import { toOnDeviceError } from "@/modules/chat/lib/onDeviceFailure";
import { CONTINUE_INSTRUCTION } from "@/modules/chat/lib/sendHelpers";
import {
  cancelAppleIntelligenceGeneration,
  generateAppleIntelligence,
  isAppleIntelligenceModel,
  subscribeAppleIntelligenceGeneration,
} from "@/lib/onDevice/appleIntelligence";
import {
  cancelOnDeviceGeneration,
  generateOnDevice,
  subscribeOnDeviceGeneration,
} from "@/lib/onDevice/onDeviceEngine";
import type { OnDeviceTurn } from "@/lib/onDevice/onDeviceLLM";
import { createWholeWords } from "@/modules/chat/lib/wholeWords";
import { stopTitles } from "@/modules/chat/lib/runningTitles";

export interface OnDeviceSendOptions {
  messages: WireChatMessage[];
  model: string;
  think?: boolean;
  signal?: AbortSignal;
  // Not a turn of the chat, so the engine must not take it for the last one.
  isAside?: boolean;
}

let requestCounter = 0;

// Images and tool turns have no meaning for a text-only local model: images are dropped, tool rounds never happen
// because no tools are offered, and an empty turn would only confuse the chat template.
export function toOnDeviceTurns(
  messages: readonly WireChatMessage[],
): OnDeviceTurn[] {
  return messages
    .filter(
      (m): m is WireChatMessage & { role: OnDeviceTurn["role"] } =>
        m.role === "system" || m.role === "user" || m.role === "assistant",
    )
    .filter((m) => m.content.length > 0)
    .map((m) => ({ role: m.role, content: m.content }));
}

// Without its question and half answer, a continuation would invent the rest and write it onto the saved reply.
function keptTurns(messages: readonly WireChatMessage[]): number {
  return messages.at(-1)?.content === CONTINUE_INSTRUCTION
    ? CONTINUATION_TURNS
    : 1;
}

function abortError(): Error {
  const error = new Error("The on-device reply was stopped");
  error.name = "AbortError";
  return error;
}

export async function* sendOnDeviceChatMessage(
  opts: OnDeviceSendOptions,
): AsyncGenerator<ChatEventUnion> {
  if (opts.signal?.aborted) throw abortError();
  // Send, retry, edit and continue all start their local reply here, in any chat.
  if (opts.isAside !== true) stopTitles();
  requestCounter += 1;
  const requestId = `local-${Date.now()}-${requestCounter}`;
  const queue: ChatEventUnion[] = [];
  let received = 0;
  let expected: number | null = null;
  let isCutShort = false;
  let isContextFull = false;
  let isLowMemory = false;
  let hasWritten = false;
  let failure: unknown = null;
  let wake: (() => void) | null = null;
  const notify = (): void => {
    const resume = wake;
    wake = null;
    resume?.();
  };

  // Apple Intelligence speaks the same event stream; only the engine behind it differs.
  const isApple = isAppleIntelligenceModel(opts.model);
  const subscribe = isApple
    ? subscribeAppleIntelligenceGeneration
    : subscribeOnDeviceGeneration;
  // Apple's model never opens with a space, so a reply stopped on a bare word had its next word glued on by Continue.
  const words = isApple ? createWholeWords() : null;
  const subscription = subscribe(requestId, (event) => {
    received += 1;
    const isThinking = event.kind === "thinking";
    const text = isThinking
      ? event.text
      : (words?.push(event.text) ?? event.text);
    if (text !== "") hasWritten = true;
    queue.push(
      isThinking
        ? new ChatEvent({ eventName: "thinking", thinking: text })
        : new ChatEvent({ eventName: "chat", content: text }),
    );
    notify();
  });
  const cancel = (): void => {
    (isApple
      ? cancelAppleIntelligenceGeneration(requestId)
      : cancelOnDeviceGeneration(requestId)
    ).catch((err: unknown) => {
      console.warn("onDeviceChat: cancel failed", err);
    });
  };
  // Waking the loop lets a Stop end a wait for events that never arrive once the native side has already finished.
  const onAbort = (): void => {
    cancel();
    notify();
  };
  opts.signal?.addEventListener("abort", onAbort);

  const run = isApple
    ? generateAppleIntelligence(
        requestId,
        toOnDeviceTurns(opts.messages),
        keptTurns(opts.messages),
        ON_DEVICE_MAX_TOKENS,
      )
    : generateOnDevice(
        requestId,
        opts.model,
        toOnDeviceTurns(opts.messages),
        // Off unless the user turned thinking on: a phone-sized model left to its template default reasoned for 1,500
        // tokens (35 s on an iPhone 16 Pro Max) over 17 × 23 without reaching an answer.
        opts.think === true,
        ON_DEVICE_MAX_TOKENS,
        keptTurns(opts.messages),
        opts.isAside,
      );
  run.then(
    (stats) => {
      expected = stats.events;
      // An aside at its cap has said what it was asked: only a reply has more to continue.
      isCutShort =
        stats.stopReason !== "complete" &&
        !(opts.isAside === true && stats.stopReason === "length");
      isContextFull = stats.stopReason === "contextFull";
      isLowMemory = stats.stopReason === "lowMemory";
      notify();
    },
    (err: unknown) => {
      failure = err;
      notify();
    },
  );

  try {
    while (true) {
      const next = queue.shift();
      if (next) {
        yield next;
        continue;
      }
      if (failure !== null) {
        // A cancelled generation can surface as a native error; the user stopped it, so it is an abort, not a fault.
        if (opts.signal?.aborted) throw abortError();
        throw toOnDeviceError(failure);
      }
      // The promise can settle before its last events cross the bridge; done means every emitted event arrived.
      if (expected !== null && (received >= expected || opts.signal?.aborted))
        break;
      await new Promise<void>((resolve) => {
        wake = resolve;
      });
    }
    // Trying again cannot make the message fit, so it is told apart from a reply that was only cut short. Judged by
    // what was written, not by events: one held-back word is an event that wrote nothing.
    if (isContextFull && !hasWritten && opts.signal?.aborted !== true)
      throw new ContextTooLongError();
    // Memory that ran out before the first word leaves nothing to continue, so the reply says why instead.
    if (isLowMemory && !hasWritten && opts.signal?.aborted !== true)
      throw new OnDeviceModelError("lowMemory");
    // A reply stopped because the app left the foreground, or memory, the context or its length cap ran out, keeps what
    // it wrote and ends interrupted, so it can be continued, exactly like one the user stopped.
    if (opts.signal?.aborted || isCutShort) throw abortError();
    // Only a finished reply shows its last word: a stopped one drops it unseen, and the continuation writes it whole.
    const lastWord = words?.flush() ?? "";
    if (lastWord !== "")
      yield new ChatEvent({ eventName: "chat", content: lastWord });
  } finally {
    // The consumer left early without an abort: stop the native run instead of leaving it holding the GPU and memory.
    if (expected === null && failure === null) cancel();
    opts.signal?.removeEventListener("abort", onAbort);
    subscription.remove();
  }
}
