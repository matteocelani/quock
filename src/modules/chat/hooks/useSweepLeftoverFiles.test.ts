import { act, renderHook } from "@testing-library/react-native";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { asChatId } from "@/lib/types/ids";
import { FILE_SWEEP_DELAY_MS } from "@/modules/chat/constants";
import { useSweepLeftoverFiles } from "@/modules/chat/hooks/useSweepLeftoverFiles";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";

const mockSweep = jest.fn((): Promise<boolean> => Promise.resolve(true));
jest.mock("@/modules/chat/lib/attachmentFiles", () => ({ sweepAttachmentFiles: (): Promise<boolean> => mockSweep() }));
const mockForgetRequests = jest.fn();
jest.mock("@/modules/chat/lib/backgroundAssertion", () => ({ forgetRequests: (): void => mockForgetRequests() }));
const mockClearDiskCache = jest.fn((): Promise<boolean> => Promise.resolve(true));
jest.mock("expo-image", () => ({ Image: { clearDiskCache: (): Promise<boolean> => mockClearDiskCache() } }));
const mockDb = { attachments: {} };
jest.mock("@/lib/contexts/DbContext", () => ({ useDb: (): object => mockDb }));
jest.mock("expo-application", () => ({ nativeApplicationVersion: "0.3.0", nativeBuildVersion: "42" }));
const mockMacBuild = { IS_MAC_BUILD: false };
jest.mock("@/lib/device/macBuild", () => ({
  get IS_MAC_BUILD(): boolean {
    return mockMacBuild.IS_MAC_BUILD;
  },
}));
global.requestIdleCallback = (run): number => Number(setTimeout(() => run({ didTimeout: false, timeRemaining: () => 1 }), 0));
global.cancelIdleCallback = (id): void => clearTimeout(id);

const wait = (): Promise<void> => act(async () => void (await jest.advanceTimersByTimeAsync(FILE_SWEEP_DELAY_MS + 100)));

describe("useSweepLeftoverFiles", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockSweep.mockClear();
    mockClearDiskCache.mockClear();
    mockForgetRequests.mockClear();
    useSettingsStore.setState({ sweptFilesBuild: "0.3.0 (41)" });
    useStreamingStore.setState({ streamingChatIds: new Set() });
  });
  afterEach(() => jest.useRealTimers());

  it("sweeps once after an update, not at launch and not at the next one", async () => {
    const first = renderHook(() => useSweepLeftoverFiles());
    expect(mockSweep).not.toHaveBeenCalled();
    await wait();
    expect(mockSweep).toHaveBeenCalledTimes(1);
    first.unmount();
    renderHook(() => useSweepLeftoverFiles());
    await wait();
    expect(mockSweep).toHaveBeenCalledTimes(1);
    expect(mockClearDiskCache).toHaveBeenCalledTimes(1);
    expect(mockForgetRequests).toHaveBeenCalledTimes(1);
  });

  it("sweeps at every launch on a Mac, and empties the image cache after an update alone", async () => {
    mockMacBuild.IS_MAC_BUILD = true;
    renderHook(() => useSweepLeftoverFiles()).unmount();
    const first = renderHook(() => useSweepLeftoverFiles());
    await wait();
    await wait();
    expect(mockSweep).toHaveBeenCalledTimes(1);
    first.unmount();
    renderHook(() => useSweepLeftoverFiles());
    await wait();
    mockMacBuild.IS_MAC_BUILD = false;
    expect(mockSweep).toHaveBeenCalledTimes(2);
    expect(mockClearDiskCache).toHaveBeenCalledTimes(1);
  });

  it("tries again at the next launch when it could not read the chats", async () => {
    mockSweep.mockResolvedValueOnce(false);
    renderHook(() => useSweepLeftoverFiles()).unmount();
    const failed = renderHook(() => useSweepLeftoverFiles());
    await wait();
    failed.unmount();
    renderHook(() => useSweepLeftoverFiles());
    await wait();
    expect(mockSweep).toHaveBeenCalledTimes(2);
  });

  it("waits while a reply is being written", async () => {
    useStreamingStore.setState({ streamingChatIds: new Set([asChatId("chat")]) });
    renderHook(() => useSweepLeftoverFiles());
    await wait();
    expect(mockSweep).not.toHaveBeenCalled();
    act(() => useStreamingStore.setState({ streamingChatIds: new Set() }));
    await wait();
    expect(mockSweep).toHaveBeenCalledTimes(1);
  });
});
