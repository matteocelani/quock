import { ContextTooLongError } from "@/lib/api/errors";
import type { GenerateEvent, OnDeviceAsk, OnDeviceStats } from "@/lib/onDevice/onDeviceLLM";
import { sendOnDeviceChatMessage } from "@/modules/chat/api/onDeviceChat";

let mockListener: ((event: GenerateEvent) => void) | null = null;
let mockGenerate: (requestId: string) => Promise<OnDeviceStats>;
const mockCancel = jest.fn<void, []>();

jest.mock("@/lib/onDevice/onDeviceEngine", () => ({}));
jest.mock("@/lib/onDevice/appleIntelligence", () => ({
  isAppleIntelligenceModel: (): boolean => true,
  subscribeAppleIntelligenceGeneration: (
    _requestId: string,
    listener: (event: GenerateEvent) => void,
  ): { remove: () => void } => {
    mockListener = listener;
    return { remove: (): void => undefined };
  },
  generateAppleIntelligence: ({ requestId }: OnDeviceAsk): Promise<OnDeviceStats> =>
    mockGenerate(requestId),
  cancelAppleIntelligenceGeneration: (): Promise<void> => {
    mockCancel();
    return Promise.resolve();
  },
}));

function reply(
  chunks: string[],
  stopReason: OnDeviceStats["stopReason"],
): (requestId: string) => Promise<OnDeviceStats> {
  return (requestId) => {
    chunks.forEach((text) =>
      mockListener?.({ requestId, kind: "content", text }),
    );
    return Promise.resolve({
      promptTokens: 0,
      generatedTokens: 0,
      tokensPerSecond: 0,
      loadSeconds: 0,
      peakMemoryBytes: 0,
      events: chunks.length,
      stopReason,
    });
  };
}

// `stopOn`: the user presses Stop as soon as the text on screen contains it.
async function read(
  stopOn?: string,
): Promise<{ text: string; error: unknown }> {
  const controller = new AbortController();
  let text = "";
  try {
    for await (const event of sendOnDeviceChatMessage({
      messages: [{ role: "user", content: "Tell me a story" }],
      model: "apple-intelligence",
      signal: controller.signal,
    })) {
      if (event.eventName === "chat") text += event.content ?? "";
      if (stopOn !== undefined && text.includes(stopOn)) controller.abort();
    }
    return { text, error: null };
  } catch (error) {
    return { text, error };
  }
}

const STORY = ["She tried to", " keep", " the lights", " on."];

describe("sendOnDeviceChatMessage with Apple Intelligence", () => {
  it("leaves a stopped reply on a space, so Continue cannot glue a word on", async () => {
    // Stopped mid-stream: the last chunks never arrive, and the native run ends only once it is cancelled.
    mockGenerate = (requestId): Promise<OnDeviceStats> => {
      void reply(STORY.slice(0, 2), "complete")(requestId);
      return new Promise((_resolve, reject) => {
        mockCancel.mockImplementationOnce(() => reject(new Error("cancelled")));
      });
    };
    const { text, error } = await read("tried ");
    expect(text).toBe("She tried to ");
    expect(error).toEqual(expect.objectContaining({ name: "AbortError" }));
    expect(`${text}keep the lights on.`).toBe(STORY.join(""));
  });

  it("leaves out the open word of a reply that was cut short", async () => {
    mockGenerate = reply(["Il mare si agit"], "inactive");
    const { text, error } = await read();
    expect(text).toBe("Il mare si ");
    expect(error).toEqual(expect.objectContaining({ name: "AbortError" }));
  });

  it("ends a reply cut at its length cap as an interruption, so Continue appears", async () => {
    mockGenerate = reply(STORY, "length");
    const { text, error } = await read();
    expect(text).toBe("She tried to keep the lights ");
    expect(error).toEqual(expect.objectContaining({ name: "AbortError" }));
  });

  it("tells a safety refusal by its code", async () => {
    mockGenerate = (): Promise<OnDeviceStats> =>
      Promise.reject(
        Object.assign(new Error("in any language"), {
          code: "ERR_APPLE_INTELLIGENCE_DECLINED",
        }),
      );
    expect((await read()).error).toEqual(
      expect.objectContaining({ reason: "declined" }),
    );
  });

  it("calls a message too long when there was room for less than a word", async () => {
    mockGenerate = reply(["Hel"], "contextFull");
    const { text, error } = await read();
    expect(text).toBe("");
    expect(error).toBeInstanceOf(ContextTooLongError);
  });

  it("writes every word of a finished reply", async () => {
    mockGenerate = reply(STORY, "complete");
    expect(await read()).toEqual({ text: STORY.join(""), error: null });
  });

  it("writes a finished reply of a single word", async () => {
    mockGenerate = reply(["Hel", "lo!"], "complete");
    expect(await read()).toEqual({ text: "Hello!", error: null });
  });
});
