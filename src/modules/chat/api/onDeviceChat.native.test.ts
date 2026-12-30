import type { GenerateEvent } from "@/lib/onDevice/onDeviceLLM";
import { ON_DEVICE_ASIDE_MAX_TOKENS } from "@/lib/constants/magic-numbers";
import { APPLE_INTELLIGENCE_MODEL } from "@/lib/onDevice/appleIntelligence";
import type { WireChatMessage } from "@/modules/chat/api/chat";
import {
  sendOnDeviceChatMessage,
  type OnDeviceSendOptions,
} from "@/modules/chat/api/onDeviceChat";
import { ON_DEVICE_MAX_TOKENS } from "@/modules/chat/constants";
import { withContinueInstruction } from "@/modules/chat/lib/sendHelpers";

// Stands where the app meets each native engine, so it holds what reaches them however the calls in between are cut.
interface MockEngine {
  generate: jest.Mock;
  cancel: jest.Mock;
  addListener: jest.Mock;
  listInstalled: () => [];
}
jest.mock("expo", () => {
  const engines: Record<string, MockEngine> = {};
  return {
    requireOptionalNativeModule: (name: string): MockEngine =>
      (engines[name] ??= {
        generate: jest.fn(),
        cancel: jest.fn(),
        addListener: jest.fn(),
        listInstalled: () => [],
      }),
  };
});

const DOWNLOADED = "qwen3.5:2b-mlx-bf16";
const QUESTION: WireChatMessage = { role: "user", content: "Tell me a story" };
const TURN: WireChatMessage[] = [
  QUESTION,
  { role: "assistant", content: "Once up" },
];

// Answers "on the hill" on the named engine and returns the text that reached the chat.
async function ask(
  engine: MockEngine,
  options: OnDeviceSendOptions,
): Promise<string[]> {
  let emit: (event: GenerateEvent) => void = () => undefined;
  engine.addListener.mockImplementation((_name, listener) => {
    emit = listener;
    return { remove: jest.fn() };
  });
  engine.generate.mockImplementation((requestId: string) => {
    ["on", " the hi", "ll"].forEach((text) =>
      emit({ requestId, kind: "content", text }),
    );
    return Promise.resolve({ events: 3, stopReason: "complete" });
  });
  const texts: string[] = [];
  for await (const event of sendOnDeviceChatMessage(options)) {
    if (event.eventName === "chat") texts.push(event.content ?? "");
  }
  return texts;
}

describe("what a reply asks of the native engines", () => {
  const { requireOptionalNativeModule: engineNamed } = jest.requireMock<{
    requireOptionalNativeModule: (name: string) => MockEngine;
  }>("expo");
  const downloaded = engineNamed("OnDeviceLLM");
  const apple = engineNamed("AppleIntelligence");
  // A finished reply schedules an unload: left on the real clock it would run after the tests are over.
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it("asks the downloaded engine for its model, its thinking and the kept last turn, and shows text as it comes", async () => {
    const texts = await ask(downloaded, {
      model: DOWNLOADED,
      messages: [QUESTION],
      think: true,
    });
    expect(texts).toEqual(["on", " the hi", "ll"]);
    expect(downloaded.generate.mock.calls).toEqual([
      [
        expect.any(String),
        DOWNLOADED,
        [{ ...QUESTION, kept: "true" }],
        true,
        ON_DEVICE_MAX_TOKENS,
      ],
    ]);
    expect(apple.generate).not.toHaveBeenCalled();
  });

  it("marks a title as an aside with its own cap, and does not let it think", async () => {
    await ask(downloaded, {
      model: DOWNLOADED,
      messages: [QUESTION],
      isAside: true,
    });
    expect(downloaded.generate.mock.calls[0]?.slice(2)).toEqual([
      [{ ...QUESTION, kept: "true", aside: "true" }],
      false,
      ON_DEVICE_ASIDE_MAX_TOKENS,
    ]);
  });

  it("asks Apple for the turns alone, and holds each word back until it is whole", async () => {
    const texts = await ask(apple, {
      model: APPLE_INTELLIGENCE_MODEL,
      messages: [QUESTION],
    });
    expect(texts.filter((text) => text !== "").join("")).toBe("on the hill");
    expect(texts.at(-1)).toMatch(/hill$/);
    expect(apple.generate.mock.calls).toEqual([
      [expect.any(String), [QUESTION], 1, ON_DEVICE_MAX_TOKENS],
    ]);
    expect(downloaded.generate).not.toHaveBeenCalled();
  });

  it("continues from the last word on the downloaded engine, and in words on Apple's", async () => {
    const messages = withContinueInstruction(TURN);
    await ask(downloaded, { model: DOWNLOADED, messages, isContinuation: true });
    expect(downloaded.generate.mock.calls[0]?.[2]).toEqual(
      TURN.map((turn) => ({ ...turn, kept: "true" })),
    );
    await ask(apple, { model: APPLE_INTELLIGENCE_MODEL, messages, isContinuation: true });
    expect(apple.generate.mock.calls[0]?.slice(1, 3)).toEqual([messages, 3]);
  });

  it("continues in words on Android's engine", async () => {
    const { Platform } =
      jest.requireActual<typeof import("react-native")>("react-native");
    const platform = jest.replaceProperty(Platform, "OS", "android");
    const messages = withContinueInstruction(TURN);
    await ask(downloaded, { model: DOWNLOADED, messages, isContinuation: true });
    expect(downloaded.generate.mock.calls[0]?.[2]).toEqual(
      messages.map((turn) => ({ ...turn, kept: "true" })),
    );
    platform.restore();
  });

  it.each([
    [DOWNLOADED, downloaded, apple],
    [APPLE_INTELLIGENCE_MODEL, apple, downloaded],
  ])("stops %s on its own engine", async (model, own, other) => {
    const controller = new AbortController();
    own.addListener.mockReturnValue({ remove: jest.fn() });
    own.generate.mockImplementation(() => {
      controller.abort();
      return Promise.resolve({ events: 0, stopReason: "cancelled" });
    });
    const reply = sendOnDeviceChatMessage({
      model,
      messages: [QUESTION],
      signal: controller.signal,
    });
    await expect(reply.next()).rejects.toMatchObject({ name: "AbortError" });
    expect(own.cancel).toHaveBeenCalledWith(own.generate.mock.calls[0]?.[0]);
    expect(other.cancel).not.toHaveBeenCalled();
  });
});
