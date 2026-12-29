import { act } from "@testing-library/react-native";
import { router, Slot, Stack } from "expo-router";
import { renderRouter } from "expo-router/testing-library";
import React from "react";
import { Keyboard } from "react-native";
import { asChatId } from "@/lib/types/ids";
import { SETTINGS_PRELOAD_DELAY_MS, SETTINGS_PRELOAD_RETRY_MS } from "@/modules/chat/constants";
import { useOpenMemory } from "@/modules/chat/hooks/useOpenMemory";
import { usePreloadSettings } from "@/modules/chat/hooks/usePreloadSettings";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";

let mockMayHoldModel = false;
jest.mock("@/lib/onDevice/onDeviceEngine", () => ({ mayHoldOnDeviceModel: (): boolean => mockMayHoldModel }));

// Jest's React Native has no idle callbacks.
global.requestIdleCallback = (run): number => Number(setTimeout(() => run({ didTimeout: false, timeRemaining: () => 0 }), 1));
global.cancelIdleCallback = (id): void => clearTimeout(id);

const setReplying = (isReplying: boolean): void =>
  act(() => useStreamingStore.setState({ streamingChatIds: new Set(isReplying ? [asChatId("chat")] : []) }));
let mounts = 0;
let openMemory: () => void;

function Page(): null {
  React.useEffect(() => {
    mounts += 1;
  }, []);
  return null;
}
function ChatSection(): React.ReactElement {
  usePreloadSettings();
  openMemory = useOpenMemory();
  return <Slot />;
}

// The app's own route shape: the chat section and Settings, itself a stack, side by side in the root stack.
function openApp(): ReturnType<typeof renderRouter> {
  return renderRouter(
    {
      _layout: () => <Stack />,
      "c/_layout": ChatSection,
      "c/index": () => null,
      "settings/_layout": () => <Stack />,
      "settings/index": Page,
      "settings/memory": () => null,
      login: () => null,
    },
    { initialUrl: "/c" },
  );
}
const pass = (ms: number): void => act(() => jest.advanceTimersByTime(ms));

describe("usePreloadSettings", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockMayHoldModel = false;
    mounts = 0;
  });
  afterEach(() => {
    setReplying(false);
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it("draws Settings ahead, and the tap opens that same page", () => {
    const app = openApp();
    pass(SETTINGS_PRELOAD_DELAY_MS - 1);
    expect(mounts).toBe(0);
    pass(100);
    expect(mounts).toBe(1);
    expect(app.getPathname()).toBe("/c");
    act(() => router.push("/settings"));
    expect(app.getPathname()).toBe("/settings");
    expect(mounts).toBe(1);
  });

  it("draws another once Settings closes", () => {
    openApp();
    pass(SETTINGS_PRELOAD_DELAY_MS + 100);
    act(() => router.push("/settings"));
    pass(SETTINGS_PRELOAD_DELAY_MS + 100);
    expect(mounts).toBe(1);
    act(() => router.back());
    pass(SETTINGS_PRELOAD_DELAY_MS + 100);
    expect(mounts).toBe(2);
  });

  it("leaves Back from Memory, opened from a chat, to return to the chat", () => {
    const app = openApp();
    pass(SETTINGS_PRELOAD_DELAY_MS + 100);
    act(() => openMemory());
    expect(app.getPathname()).toBe("/settings/memory");
    act(() => router.back());
    expect(app.getPathname()).toBe("/c");
  });

  it("keeps the page drawn ahead when Memory was opened instead, and draws no other", () => {
    openApp();
    pass(SETTINGS_PRELOAD_DELAY_MS + 100);
    act(() => openMemory());
    act(() => router.back());
    pass(SETTINGS_PRELOAD_DELAY_MS + 100);
    expect(mounts).toBe(1);
    act(() => router.push("/settings"));
    expect(mounts).toBe(1);
  });

  it("draws nothing under Welcome after Sign Out", () => {
    openApp();
    pass(SETTINGS_PRELOAD_DELAY_MS + 100);
    act(() => router.push("/settings"));
    act(() => router.replace("/login"));
    pass(SETTINGS_PRELOAD_DELAY_MS * 10);
    expect(mounts).toBe(1);
  });

  it("waits for the reply being written to end", () => {
    setReplying(true);
    openApp();
    pass(SETTINGS_PRELOAD_DELAY_MS * 10);
    expect(mounts).toBe(0);
    setReplying(false);
    pass(SETTINGS_PRELOAD_DELAY_MS + 100);
    expect(mounts).toBe(1);
  });

  it("waits while a local model is in memory, or the keyboard is up", () => {
    mockMayHoldModel = true;
    const isKeyboardUp = jest.spyOn(Keyboard, "isVisible").mockReturnValue(false);
    openApp();
    pass(SETTINGS_PRELOAD_RETRY_MS * 3);
    expect(mounts).toBe(0);
    mockMayHoldModel = false;
    isKeyboardUp.mockReturnValue(true);
    pass(SETTINGS_PRELOAD_RETRY_MS * 3);
    expect(mounts).toBe(0);
    isKeyboardUp.mockReturnValue(false);
    pass(SETTINGS_PRELOAD_RETRY_MS + 100);
    expect(mounts).toBe(1);
  });
});
