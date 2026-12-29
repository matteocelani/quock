import { act, renderHook } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";
import type { OnDeviceOpening, OnDeviceTurn } from "@/lib/onDevice/onDeviceLLM";
import { asChatId } from "@/lib/types/ids";
import { useReadChatAhead } from "@/modules/chat/hooks/useReadChatAhead";

const mockPrepare = jest.fn<Promise<boolean>, [string, OnDeviceOpening?]>();
const mockReadOpening = jest.fn();
const mockIdle = new Set<() => void>();
const mockPullEnd = new Set<() => void>();
const mockDb = { messages: {}, attachments: {}, memory: {} };
let mockModel = "qwen3.5:2b-mlx-bf16";
let mockIsStreaming = false;
let mockTurns: OnDeviceTurn[] = [];

jest.mock("@/lib/contexts/DbContext", () => ({ useDb: (): object => mockDb }));
jest.mock("@/lib/onDevice/onDeviceEngine", () => ({
  canReadAheadOnDevice: (name: string): boolean => name.includes("-mlx"),
  prepareOnDeviceModel: (name: string, opening?: OnDeviceOpening) =>
    mockPrepare(name, opening),
  subscribeOnDeviceIdle: (listener: () => void): { remove: () => void } => {
    mockIdle.add(listener);
    return { remove: (): void => void mockIdle.delete(listener) };
  },
}));
jest.mock("@/lib/onDevice/onDeviceLLM", () => ({
  ...jest.requireActual<object>("@/lib/onDevice/onDeviceLLM"),
  subscribeOnDevicePullEnd: (listener: () => void): { remove: () => void } => {
    mockPullEnd.add(listener);
    return { remove: (): void => void mockPullEnd.delete(listener) };
  },
}));
jest.mock("@/modules/chat/hooks/useChatComposerModes", () => ({
  useChatComposerModes: (): object => ({ thinkEnabled: true }),
}));
jest.mock("@/modules/chat/hooks/useIsStreaming", () => ({
  useIsStreaming: (): boolean => mockIsStreaming,
}));
jest.mock("@/modules/chat/lib/chatOpening", () => ({
  readOnDeviceOpening: (...args: unknown[]): Promise<OnDeviceTurn[]> => {
    mockReadOpening(...args);
    return Promise.resolve(mockTurns);
  },
}));
jest.mock("@/modules/models/hooks/useChatModel", () => ({
  useChatModel: (): object => ({ sendModel: { name: mockModel } }),
}));
jest.mock("@/modules/models/hooks/useModelCapabilities", () => ({
  useHasConfirmedToolsCapability: (): boolean => false,
  useHasThinkingCapability: (): boolean => true,
  useHasVisionCapability: (): boolean => false,
}));

const CHAT = asChatId("chat-1");
const appStateListeners = new Set<(state: AppStateStatus) => void>();

function render(isWriting: boolean) {
  return renderHook(
    (props: { isWriting: boolean }) => useReadChatAhead(CHAT, props.isWriting),
    { initialProps: { isWriting } },
  );
}

const settle = (): Promise<void> => act(async () => undefined);

describe("useReadChatAhead", () => {
  beforeEach(() => {
    mockPrepare.mockReset();
    mockReadOpening.mockReset();
    mockPrepare.mockResolvedValue(true);
    mockModel = "qwen3.5:2b-mlx-bf16";
    mockIsStreaming = false;
    mockTurns = [{ role: "system", content: "notes" }];
    jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_type, listener) => {
        appStateListeners.add(listener);
        return { remove: (): void => void appStateListeners.delete(listener) };
      });
  });

  it("reads once the field is entered, not when the chat is opened nor on every render", async () => {
    const { rerender } = render(false);
    await settle();
    expect(mockPrepare).not.toHaveBeenCalled();
    rerender({ isWriting: true });
    rerender({ isWriting: true });
    await settle();
    expect(mockPrepare.mock.calls).toEqual([
      [mockModel, { turns: mockTurns, think: true }],
    ]);
  });

  it("waits for the chat's own reply to end", async () => {
    mockIsStreaming = true;
    const { rerender } = render(true);
    await settle();
    expect(mockPrepare).not.toHaveBeenCalled();
    mockIsStreaming = false;
    rerender({ isWriting: true });
    await settle();
    expect(mockPrepare).toHaveBeenCalledTimes(1);
  });

  it("asks again after another reply, a stay in the background or an install, until the field is left", async () => {
    const { rerender } = render(true);
    await settle();
    await act(async () => mockIdle.forEach((listener) => listener()));
    await act(async () => appStateListeners.forEach((l) => l("background")));
    expect(mockPrepare).toHaveBeenCalledTimes(2);
    await act(async () => appStateListeners.forEach((l) => l("active")));
    expect(mockPrepare).toHaveBeenCalledTimes(3);
    await act(async () => mockPullEnd.forEach((listener) => listener()));
    expect(mockPrepare).toHaveBeenCalledTimes(4);
    rerender({ isWriting: false });
    expect(mockIdle.size).toBe(0);
    expect(mockPullEnd.size).toBe(0);
    expect(appStateListeners.size).toBe(0);
  });

  it.each([
    ["qwen3.5:2b-mlx-bf16", true],
    ["qwen3.5:0.8b-mlx-bf16", false],
  ])("gives %s the facts only if the send does (%s)", async (model, isMemoryEnabled) => {
    mockModel = model;
    render(true);
    await settle();
    expect(mockReadOpening).toHaveBeenCalledWith(
      mockDb,
      CHAT,
      expect.objectContaining({ isMemoryEnabled }),
    );
  });

  it("has nothing to do for a cloud model", async () => {
    mockModel = "glm-5.2";
    render(true);
    await settle();
    expect(mockPrepare).not.toHaveBeenCalled();
  });

  it("has nothing to do for an empty chat without notes", async () => {
    mockTurns = [];
    render(true);
    await settle();
    expect(mockPrepare).not.toHaveBeenCalled();
  });
});
