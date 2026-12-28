// The on-device twin of `sendChatMessage`: the same `ChatEventUnion` stream, produced by an MLX model on the phone
// instead of `/api/chat`, so the pipeline, the message rows and the UI cannot tell which engine answered.

import { ChatEvent } from "@/gotypes";
import { ContextTooLongError, OnDeviceModelError } from "@/lib/api/errors";
import type { ChatEventUnion, WireChatMessage } from "@/modules/chat/api/chat";
import {
  CONTINUATION_TURNS,
  ON_DEVICE_MAX_TOKENS,
  RESUMED_TURNS,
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
import { isIOS } from "@/lib/device/platform";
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

interface EngineTurns {
  turns: OnDeviceTurn[];
  kept: number;
}

// The MLX engine goes on from the last word of a half answer left as the last turn. The others need the ask in words,
// and small models answer that by repeating their last sentence. For on-device models only.
export function resumesFromLastWord(model: string): boolean {
  return isIOS() && !isAppleIntelligenceModel(model);
}

function toEngineTurns(messages: readonly WireChatMessage[], model: string): EngineTurns {
  const isResuming = resumesFromLastWord(model) && messages.at(-1)?.content === CONTINUE_INSTRUCTION;
  return isResuming
    ? { turns: toOnDeviceTurns(messages.slice(0, -1)), kept: RESUMED_TURNS }
    : { turns: toOnDeviceTurns(messages), kept: keptTurns(messages) };
}

// Thrown when the reply ended only because the person left the app for longer than the engine waits.
export class ReplyPausedError extends Error {
  readonly name = "AbortError";

  constructor() {
    super("The on-device reply was paused by leaving the app");
  }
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
  let isPaused = false;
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

  const { turns, kept } = toEngineTurns(opts.messages, opts.model);
  const run = isApple
    ? generateAppleIntelligence(
        requestId,
        turns,
        kept,
        ON_DEVICE_MAX_TOKENS,
      )
    : generateOnDevice(
        requestId,
        opts.model,
        turns,
        // Off unless the user turned thinking on: a phone-sized model left to its template default reasoned for 1,500
        // tokens (35 s on an iPhone 16 Pro Max) over 17 × 23 without reaching an answer.
        opts.think === true,
        ON_DEVICE_MAX_TOKENS,
        kept,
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
      isPaused = stats.stopReason === "inactive";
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
    if (isPaused && opts.signal?.aborted !== true) throw new ReplyPausedError();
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
