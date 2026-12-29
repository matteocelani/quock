import type { GenerateEvent, OnDeviceStats } from "@/lib/onDevice/onDeviceLLM";
import { ContextTooLongError, OnDeviceModelError } from "@/lib/api/errors";
import {
  ReplyPausedError,
  sendOnDeviceChatMessage,
  toOnDeviceTurns,
} from "@/modules/chat/api/onDeviceChat";
import type { WireChatMessage } from "@/modules/chat/api/chat";
import { withContinueInstruction } from "@/modules/chat/lib/sendHelpers";

type Listener = (event: GenerateEvent) => void;
const listeners: Listener[] = [];
const mockKeptTurns = jest.fn<void, [number]>();
const mockTurns = jest.fn<void, [unknown]>();
let mockGenerate: (requestId: string) => Promise<OnDeviceStats>;
const mockAppleKeptTurns = jest.fn<void, [number]>();

jest.mock("@/lib/onDevice/onDeviceEngine", () => ({
  subscribeOnDeviceGeneration: (
    requestId: string,
    listener: Listener,
  ): { remove: () => void } => {
    const scoped: Listener = (event) => {
      if (event.requestId === requestId) listener(event);
    };
    listeners.push(scoped);
    return {
      remove: (): void => {
        listeners.splice(listeners.indexOf(scoped), 1);
      },
    };
  },
  generateOnDevice: (
    requestId: string,
    _model: string,
    messages: unknown,
    _think: boolean,
    _maxTokens: number,
    keptTurns: number,
  ): Promise<OnDeviceStats> => {
    mockKeptTurns(keptTurns);
    mockTurns(messages);
    return mockGenerate(requestId);
  },
  cancelOnDeviceGeneration: (): Promise<void> => Promise.resolve(),
}));

jest.mock("@/lib/onDevice/appleIntelligence", () => ({
  isAppleIntelligenceModel: (name: string): boolean =>
    name === "apple-intelligence",
  subscribeAppleIntelligenceGeneration: (): { remove: () => void } => ({
    remove: (): void => undefined,
  }),
  generateAppleIntelligence: (
    requestId: string,
    _messages: unknown,
    keptTurns: number,
  ): Promise<OnDeviceStats> => {
    mockAppleKeptTurns(keptTurns);
    return mockGenerate(requestId);
  },
  cancelAppleIntelligenceGeneration: (): Promise<void> => Promise.resolve(),
}));

function emit(event: GenerateEvent): void {
  listeners.forEach((listener) => listener(event));
}

function stats(
  events: number,
  stopReason: OnDeviceStats["stopReason"],
): OnDeviceStats {
  return {
    promptTokens: 1,
    generatedTokens: events,
    tokensPerSecond: 1,
    loadSeconds: 0,
    peakMemoryBytes: 0,
    events,
    stopReason,
  };
}

async function collect(
  stream: AsyncGenerator<unknown>,
): Promise<{ events: unknown[]; error: unknown }> {
  const events: unknown[] = [];
  try {
    for await (const event of stream) events.push(event);
    return { events, error: null };
  } catch (error) {
    return { events, error };
  }
}

describe("sendOnDeviceChatMessage", () => {
  it("leaves the half answer last on a local model, with no ask to go on", async () => {
    mockGenerate = (): Promise<OnDeviceStats> =>
      Promise.resolve(stats(0, "complete"));
    const turn: WireChatMessage[] = [
      { role: "user", content: "Translate this" },
      { role: "assistant", content: "Half an" },
    ];
    for (const [messages, isContinuation] of [
      [withContinueInstruction(turn), true],
      [turn.slice(0, 1), false],
    ] as const) {
      await collect(
        sendOnDeviceChatMessage({ messages, model: "qwen3.5:0.8b-mlx", isContinuation }),
      );
    }
    expect(mockKeptTurns.mock.calls).toEqual([[2], [1]]);
    expect(mockTurns.mock.calls).toEqual([[turn], [turn.slice(0, 1)]]);
  });

  it("waits for tokens that cross the bridge after the reply promise settles", async () => {
    mockGenerate = (requestId): Promise<OnDeviceStats> => {
      emit({ requestId, kind: "thinking", text: "hm" });
      // The promise settles first; the answer token arrives on the next tick.
      setTimeout(() => emit({ requestId, kind: "content", text: "Hello" }), 0);
      return Promise.resolve(stats(2, "complete"));
    };
    const result = await collect(
      sendOnDeviceChatMessage({
        messages: [{ role: "user", content: "hi" }],
        model: "qwen3.5:0.8b-mlx",
      }),
    );
    expect(result.error).toBeNull();
    expect(result.events).toEqual([
      expect.objectContaining({ eventName: "thinking", thinking: "hm" }),
      expect.objectContaining({ eventName: "chat", content: "Hello" }),
    ]);
  });

  it("ends a reply cut short by the app leaving the foreground as an interruption", async () => {
    mockGenerate = (requestId): Promise<OnDeviceStats> => {
      emit({ requestId, kind: "content", text: "A part" });
      return Promise.resolve(stats(1, "inactive"));
    };
    const result = await collect(
      sendOnDeviceChatMessage({
        messages: [{ role: "user", content: "hi" }],
        model: "qwen3.5:0.8b-mlx",
      }),
    );
    expect(result.events).toHaveLength(1);
    expect(result.error).toBeInstanceOf(ReplyPausedError);
    expect(result.error).toEqual(
      expect.objectContaining({ name: "AbortError" }),
    );
  });

  it.each(["length", "cancelled"] as const)(
    "never saves a reply that ended with %s as finished",
    async (stopReason) => {
      mockGenerate = (requestId): Promise<OnDeviceStats> => {
        emit({ requestId, kind: "content", text: "A part" });
        return Promise.resolve(stats(1, stopReason));
      };
      const result = await collect(
        sendOnDeviceChatMessage({
          messages: [{ role: "user", content: "hi" }],
          model: "qwen3.5:0.8b-mlx",
        }),
      );
      expect(result.events).toHaveLength(1);
      expect(result.error).toEqual(
        expect.objectContaining({ name: "AbortError" }),
      );
    },
  );

  it("keeps what was written when the context fills up mid-reply", async () => {
    mockGenerate = (requestId): Promise<OnDeviceStats> => {
      emit({ requestId, kind: "content", text: "A part" });
      return Promise.resolve(stats(1, "contextFull"));
    };
    const result = await collect(
      sendOnDeviceChatMessage({
        messages: [{ role: "user", content: "hi" }],
        model: "qwen3.5:0.8b-mlx",
      }),
    );
    expect(result.events).toEqual([
      expect.objectContaining({ eventName: "chat", content: "A part" }),
    ]);
    expect(result.error).toEqual(
      expect.objectContaining({ name: "AbortError" }),
    );
  });

  it("reports a message that does not fit the context as too long", async () => {
    mockGenerate = (): Promise<OnDeviceStats> =>
      Promise.resolve(stats(0, "contextFull"));
    const result = await collect(
      sendOnDeviceChatMessage({
        messages: [{ role: "user", content: "hi" }],
        model: "qwen3.5:0.8b-mlx",
      }),
    );
    expect(result.error).toBeInstanceOf(ContextTooLongError);
  });

  it("keeps a continued question and its half answer, and only the last message otherwise", async () => {
    mockGenerate = (): Promise<OnDeviceStats> =>
      Promise.resolve(stats(0, "contextFull"));
    const turn: WireChatMessage[] = [
      { role: "user", content: "Translate this" },
      { role: "assistant", content: "Half an" },
    ];
    const sayHi: WireChatMessage = { role: "user", content: "Say hi" };
    for (const [messages, isContinuation] of [
      [withContinueInstruction(turn), true],
      [turn.concat(sayHi), false],
    ] as const) {
      await collect(
        sendOnDeviceChatMessage({ messages, model: "apple-intelligence", isContinuation }),
      );
    }
    expect(mockAppleKeptTurns.mock.calls).toEqual([[3], [1]]);
  });

  it("ends a stopped reply as an abort even when the context was full", async () => {
    const controller = new AbortController();
    mockGenerate = (): Promise<OnDeviceStats> => {
      controller.abort();
      return Promise.resolve(stats(0, "contextFull"));
    };
    const result = await collect(
      sendOnDeviceChatMessage({
        messages: [{ role: "user", content: "hi" }],
        model: "qwen3.5:0.8b-mlx",
        signal: controller.signal,
      }),
    );
    expect(result.error).toEqual(
      expect.objectContaining({ name: "AbortError" }),
    );
  });

  it("reports a native failure as an error, not as an interruption", async () => {
    mockGenerate = (): Promise<OnDeviceStats> =>
      Promise.reject(new Error("GPU refused"));
    const result = await collect(
      sendOnDeviceChatMessage({
        messages: [{ role: "user", content: "hi" }],
        model: "qwen3.5:0.8b-mlx",
      }),
    );
    expect(result.error).toEqual(
      expect.objectContaining({ message: "The on-device model failed" }),
    );
  });

  it("says why when the user can act on the native failure", async () => {
    for (const [message, reason] of [
      [
        "The files of qwen3.5:2b are damaged. Remove the model and download it again.",
        "modelDamaged",
      ],
      [
        "There is not enough free memory to run qwen3.5:2b right now. Close other apps and try again.",
        "lowMemory",
      ],
      ["Not enough memory to run this model.", "lowMemory"],
    ]) {
      mockGenerate = (): Promise<OnDeviceStats> =>
        Promise.reject(new Error(message));
      const { error } = await collect(
        sendOnDeviceChatMessage({
          messages: [{ role: "user", content: "hi" }],
          model: "qwen3.5:2b-mlx",
        }),
      );
      expect(error).toBeInstanceOf(OnDeviceModelError);
      expect(error).toEqual(expect.objectContaining({ reason }));
    }
  });

  it("explains memory that ran out before the first word, and keeps a reply it cut", async () => {
    const send = (): Promise<{ events: unknown[]; error: unknown }> =>
      collect(
        sendOnDeviceChatMessage({
          messages: [{ role: "user", content: "hi" }],
          model: "qwen3.5:2b-mlx",
        }),
      );
    mockGenerate = (): Promise<OnDeviceStats> =>
      Promise.resolve(stats(0, "lowMemory"));
    expect((await send()).error).toEqual(
      expect.objectContaining({ reason: "lowMemory" }),
    );
    mockGenerate = (requestId): Promise<OnDeviceStats> => {
      emit({ requestId, kind: "content", text: "A part" });
      return Promise.resolve(stats(1, "lowMemory"));
    };
    expect((await send()).error).toEqual(
      expect.objectContaining({ name: "AbortError" }),
    );
  });
});

describe("toOnDeviceTurns", () => {
  it("keeps the conversation and drops what a local text model cannot use", () => {
    expect(
      toOnDeviceTurns([
        { role: "system", content: "Be brief." },
        { role: "user", content: "Hi", images: ["aGVsbG8="] },
        { role: "assistant", content: "" },
        { role: "tool", content: "result", tool_name: "web_search" },
        { role: "assistant", content: "Hello!" },
      ]),
    ).toEqual([
      { role: "system", content: "Be brief." },
      { role: "user", content: "Hi" },
      { role: "assistant", content: "Hello!" },
    ]);
  });
});
