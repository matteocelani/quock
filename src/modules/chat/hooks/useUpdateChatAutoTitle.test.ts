import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react-native";
import React from "react";
import { asChatId } from "@/lib/types/ids";
import type {
  GenerateEvent,
  OnDeviceStats,
} from "@/lib/onDevice/onDeviceLLM";
import { ReplyPausedError, sendOnDeviceChatMessage } from "@/modules/chat/api/onDeviceChat";
import {
  type AutoTitleChat,
  useUpdateChatAutoTitle,
} from "@/modules/chat/hooks/useUpdateChatAutoTitle";

interface Run {
  requestId: string;
  isAside: boolean;
  write: (text: string) => void;
  end: (stopReason: OnDeviceStats["stopReason"]) => void;
}

const mockRename = jest.fn<Promise<void>, [string, string]>();
const mockCloud = jest.fn<Promise<object>, []>();
// What the engine was asked for, in order: which request started and which was cancelled.
const mockCalls: string[] = [];
const mockRuns: Run[] = [];
const mockListeners = new Map<string, (event: GenerateEvent) => void>();

// One engine for both, as in the app: a cancelled request ends with what it had written.
function mockGenerate(
  requestId: string,
  isAside: boolean,
): Promise<OnDeviceStats> {
  mockCalls.push(isAside ? "start title" : "start reply");
  return new Promise((resolve) => {
    let events = 0;
    mockRuns.push({
      requestId,
      isAside,
      write: (text): void => {
        events += 1;
        mockListeners.get(requestId)?.({ requestId, kind: "content", text });
      },
      end: (stopReason): void =>
        resolve({
          promptTokens: 1,
          generatedTokens: events,
          tokensPerSecond: 1,
          loadSeconds: 0,
          peakMemoryBytes: 0,
          events,
          stopReason,
        }),
    });
  });
}
function mockCancel(requestId: string): Promise<void> {
  const run = mockRuns.find((r) => r.requestId === requestId);
  mockCalls.push(run?.isAside === false ? "cancel reply" : "cancel title");
  run?.end("cancelled");
  return Promise.resolve();
}
function mockSubscribe(
  requestId: string,
  listener: (event: GenerateEvent) => void,
): { remove: () => void } {
  mockListeners.set(requestId, listener);
  return { remove: (): void => void mockListeners.delete(requestId) };
}

jest.mock("@/lib/onDevice/onDeviceEngine", () => ({
  subscribeOnDeviceGeneration: mockSubscribe,
  cancelOnDeviceGeneration: mockCancel,
  generateOnDevice: (
    ...args: [string, string, unknown, boolean, number, number, boolean?]
  ): Promise<OnDeviceStats> => mockGenerate(args[0], args[6] === true),
}));
jest.mock("@/lib/onDevice/appleIntelligence", () => ({
  isAppleIntelligenceModel: (name: string): boolean =>
    name === "apple-intelligence",
  subscribeAppleIntelligenceGeneration: mockSubscribe,
  cancelAppleIntelligenceGeneration: mockCancel,
  // Apple's engine is not told which request is a title; here the first one is.
  generateAppleIntelligence: (requestId: string): Promise<OnDeviceStats> =>
    mockGenerate(requestId, mockRuns.length === 0),
}));
jest.mock("@/lib/onDevice/onDeviceLLM", () => ({
  isOnDeviceModelName: (name: string): boolean => name !== "glm-5.2",
}));
jest.mock("@/lib/contexts/ApiContext", () => ({
  useApi: (): object => ({ client: { json: mockCloud } }),
}));
jest.mock("@/lib/contexts/DbContext", () => {
  const db = {
    chats: {
      get: (): Promise<object> => Promise.resolve({ title: "Hi there" }),
      rename: (id: string, title: string): Promise<void> =>
        mockRename(id, title),
    },
    messages: { listByChat: (): Promise<object[]> => Promise.resolve(mockRows) },
  };
  return { useDb: (): object => db };
});

const CHAT = asChatId("chat-1");
const FIRST_TURN = [
  { role: "user", content: "Hi there" },
  { role: "assistant", content: "Hello!", status: "complete" },
];
let mockRows: object[] = FIRST_TURN;

function renderAutoTitle(): AutoTitleChat {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity } },
  });
  const wrapper = ({
    children,
  }: {
    children: React.ReactNode;
  }): React.ReactElement =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return renderHook(() => useUpdateChatAutoTitle(), { wrapper }).result.current;
}

// The title is being written, with its first word out.
async function startWritingTitle(
  model: string,
): Promise<{ title: Promise<void>; run: Run }> {
  const before = mockRuns.length;
  const title = renderAutoTitle().generate(CHAT, model);
  // Bounded, so a title that is never asked for fails the test instead of hanging it.
  for (let i = 0; i < 100 && mockRuns.length === before; i += 1) {
    await Promise.resolve();
  }
  const run = mockRuns[before];
  run.write("Friendly");
  return { title, run };
}

async function readReply(model: string): Promise<string> {
  let text = "";
  for await (const event of sendOnDeviceChatMessage({
    messages: [{ role: "user", content: "And now?" }],
    model,
  })) {
    if (event.eventName === "chat") text += event.content ?? "";
  }
  return text;
}

describe("a title written by a local model", () => {
  let warn: jest.SpyInstance;
  beforeEach(() => {
    mockCalls.length = 0;
    mockRuns.length = 0;
    mockRows = FIRST_TURN;
    mockRename.mockReset().mockResolvedValue(undefined);
    warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => warn.mockRestore());

  it.each(["qwen3.5:0.8b-mlx", "apple-intelligence"])(
    "is stopped by the next reply of %s and leaves the chat its title",
    async (model) => {
      const { title } = await startWritingTitle(model);
      const reply = readReply(model);
      expect(mockCalls).toEqual(["start title", "cancel title", "start reply"]);
      await title;
      expect(mockRename).not.toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();
      mockRuns[1]?.write("Right now.");
      mockRuns[1]?.end("complete");
      await expect(reply).resolves.toBe("Right now.");
      expect(mockCalls).toHaveLength(3);
    },
  );

  it("is asked for again once the next reply has landed", async () => {
    const stopped = await startWritingTitle("qwen3.5:0.8b-mlx");
    void readReply("qwen3.5:0.8b-mlx");
    await stopped.title;
    mockRuns[1].end("complete");
    mockRows = [...FIRST_TURN, ...FIRST_TURN];
    const { title, run } = await startWritingTitle("qwen3.5:0.8b-mlx");
    run.end("complete");
    await title;
    expect(mockRename).toHaveBeenCalledWith(CHAT, "Friendly");
  });

  it("is still owed when the person left the app while it was asked for again", async () => {
    const stopped = await startWritingTitle("qwen3.5:0.8b-mlx");
    const reply = readReply("qwen3.5:0.8b-mlx");
    await stopped.title;
    mockRuns[1].end("inactive");
    await expect(reply).rejects.toBeInstanceOf(ReplyPausedError);
    mockRows = [...FIRST_TURN, ...FIRST_TURN];
    const away = await startWritingTitle("qwen3.5:0.8b-mlx");
    away.run.end("inactive");
    await away.title;
    const { title, run } = await startWritingTitle("qwen3.5:0.8b-mlx");
    run.end("complete");
    await title;
    expect(mockRename).toHaveBeenCalledWith(CHAT, "Friendly");
  });

  it("is kept when it reached its cap, since its first line is what counts", async () => {
    const { title, run } = await startWritingTitle("qwen3.5:0.8b-mlx");
    run.write(" greeting\nThis title sums up");
    run.end("length");
    await title;
    expect(mockRename).toHaveBeenCalledWith(CHAT, "Friendly greeting");
  });

  it("is dropped when the engine cut it for another reason", async () => {
    const { title, run } = await startWritingTitle("qwen3.5:0.8b-mlx");
    run.end("lowMemory");
    await title;
    expect(mockRename).not.toHaveBeenCalled();
  });
});

describe("a title a model answered with nothing", () => {
  beforeEach(() => {
    mockRuns.length = 0;
    mockRows = FIRST_TURN;
    mockRename.mockReset().mockResolvedValue(undefined);
    mockCloud.mockReset().mockResolvedValue({ message: { content: "" } });
  });

  it("is not asked for again by the cloud's next reply", async () => {
    const { generate } = renderAutoTitle();
    await generate(CHAT, "glm-5.2");
    mockRows = [...FIRST_TURN, ...FIRST_TURN];
    await generate(CHAT, "glm-5.2");
    expect(mockCloud).toHaveBeenCalledTimes(1);
    expect(mockRename).not.toHaveBeenCalled();
  });
});
