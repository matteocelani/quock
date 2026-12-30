import { act, renderHook } from "@testing-library/react-native";
import React from "react";
import { WindowStoresContext, type WindowStores } from "@/lib/contexts/WindowStoresContext";
import type { AppleIntelligenceState } from "@/lib/onDevice/appleIntelligence";
import type { ToastOptions } from "@/lib/stores/toast.store";
import { createWindowStores } from "@/lib/stores/windowStores";
import { asChatId } from "@/lib/types/ids";
import type { CloudModel } from "@/modules/models/api/models";
import { SHEET_CLOSE_DELAY_MS } from "@/modules/models/constants";
import type { OnDeviceModelReady } from "@/modules/models/hooks/useCreateOnDeviceModel";
import { useModelPicker } from "@/modules/models/hooks/useModelPicker";
import { useOnDeviceDownloadsStore } from "@/modules/models/stores/onDeviceDownloads.store";
import type { UseModelPickerOptions } from "@/modules/models/types";

const CLOUD: CloudModel = { name: "glm-5.3" };
const LOCAL: CloudModel = { name: "qwen3:4b", isOnDevice: true, bytes: 2_500_000_000 };

const mockToast = jest.fn<void, [ToastOptions]>();
const mockSetDefault = jest.fn<void, [CloudModel]>();
const mockSetForChat = jest.fn<void, [CloudModel]>();
const mockSelection = jest.fn<void, []>();
let mockChatModel: CloudModel | null = CLOUD;
let mockIsEngineSupported = true;
let mockAppleState: AppleIntelligenceState = "notEligible";
// What each download-engine read was last told: whether to run at all.
const mockCatalogEnabled = jest.fn<void, [boolean]>();
const mockFreeDiskEnabled = jest.fn<void, [boolean]>();
// The latest callback the picker handed the download hook, as a finished download would call it.
let mockOnReady: ((ready: OnDeviceModelReady) => void) | undefined;

jest.mock("@/lib/onDevice/onDeviceLLM", () => ({
  isOnDeviceSupported: (): boolean => mockIsEngineSupported,
  canPauseOnDevicePull: (): boolean => true,
  isOnDeviceModelName: (): boolean => false,
}));
jest.mock("@/lib/hooks/useToast", () => ({
  useToast: (): ((options: ToastOptions) => void) => mockToast,
}));
jest.mock("@/lib/hooks/useHaptics", () => ({
  useHaptics: (): object => ({ selection: mockSelection }),
}));
jest.mock("@/modules/auth/hooks/useAuth", () => ({ useAuth: (): object => ({ isAuthenticated: true }) }));
jest.mock("@/modules/auth/hooks/useStartSignIn", () => ({ useStartSignIn: (): (() => void) => () => undefined }));
jest.mock("@/modules/models/hooks/useAppleIntelligence", () => ({ useAppleIntelligence: (): AppleIntelligenceState => mockAppleState }));
jest.mock("@/modules/models/hooks/useAvailableModels", () => ({
  useAvailableModels: (): object => ({ data: [CLOUD, LOCAL] }),
}));
jest.mock("@/modules/models/hooks/useCloudModels", () => ({
  useCloudModels: (): object => ({ isLoading: false, isError: false, error: null, refetch: () => Promise.resolve() }),
}));
jest.mock("@/modules/models/hooks/useCreateOnDeviceModel", () => ({
  useCreateOnDeviceModel: (onReady?: (ready: OnDeviceModelReady) => void): object => {
    mockOnReady = onReady;
    return { pull: jest.fn(), pause: jest.fn(), cancel: jest.fn(), redownload: jest.fn() };
  },
}));
jest.mock("@/modules/models/hooks/useDeleteOnDeviceModel", () => ({ useDeleteOnDeviceModel: (): object => ({ remove: jest.fn() }) }));
jest.mock("@/modules/models/hooks/useFreeDiskSpace", () => ({
  useFreeDiskSpace: (isEnabled: boolean): null => {
    mockFreeDiskEnabled(isEnabled);
    return null;
  },
}));
jest.mock("@/modules/models/hooks/useListPickerModelDetails", () => ({ useListPickerModelDetails: (): Map<string, never> => new Map<string, never>() }));
jest.mock("@/modules/models/hooks/useOnDeviceModels", () => ({
  useListOnDeviceCatalog: (isEnabled: boolean): object => {
    mockCatalogEnabled(isEnabled);
    return { data: [], isLoading: false };
  },
}));
jest.mock("@/modules/models/hooks/useRetryWhenSpaceFrees", () => ({ useRetryWhenSpaceFrees: (): Set<string> => new Set() }));
jest.mock("@/modules/models/hooks/useGetOnDeviceBuild", () => ({
  useGetOnDeviceBuild: (): object => ({
    start: jest.fn(),
    checkingModel: null,
  }),
}));
jest.mock("@/modules/models/hooks/useSelectedModel", () => ({
  useSelectedModel: (): object => ({ model: CLOUD, setModel: mockSetDefault }),
}));
jest.mock("@/modules/models/hooks/useChatModel", () => ({
  useChatModel: (): object => ({ model: mockChatModel, removedName: null, setForCurrentChat: mockSetForChat }),
}));

const onClose = jest.fn<void, []>();
const onUseReadyModel = jest.fn<void, [string]>();

function setup(): {
  result: { current: ReturnType<typeof useModelPicker> };
  setOpen: (isOpen: boolean) => void;
  stores: WindowStores;
  countRenders: () => number;
} {
  let renders = 0;
  const stores = createWindowStores();
  const wrapper = ({ children }: { children: React.ReactNode }): React.ReactElement =>
    React.createElement(WindowStoresContext.Provider, { value: stores }, children);
  const props = (isOpen: boolean): UseModelPickerOptions => ({ chatId: asChatId("chat-1"), isOpen, onClose, onUseReadyModel });
  const { result, rerender } = renderHook((p: UseModelPickerOptions) => {
    renders += 1;
    return useModelPicker(p);
  }, { wrapper, initialProps: props(false) });
  return { result, setOpen: (isOpen): void => rerender(props(isOpen)), stores, countRenders: () => renders };
}

// Opens the picker the way the header does: the request lands in the overlay store, then the sheet's isOpen flips.
function open(env: ReturnType<typeof setup>, mode: "default" | "current", tab: "local" | "cloud" | null = null): void {
  act(() => env.stores.overlay.getState().openModelPicker(mode, tab));
  env.setOpen(true);
}

function close(env: ReturnType<typeof setup>): void {
  act(() => env.stores.overlay.getState().close("modelPicker"));
  env.setOpen(false);
}

describe("useModelPicker", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockChatModel = CLOUD;
    mockIsEngineSupported = true;
    mockAppleState = "notEligible";
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("every open lands on the full, unfiltered list", () => {
    const env = setup();
    open(env, "current");
    const { result } = env;
    act(() => {
      result.current.onQueryChange("glm");
      result.current.onLibraryQueryChange("qwen");
      result.current.cloud.onToggleFilter("vision");
      result.current.library.onToggleFits();
      result.current.onPageChange("library");
      result.current.local.actions.onRemove([LOCAL]);
    });
    expect(result.current).toMatchObject({ query: "glm", page: "library", dialog: { kind: "remove" } });
    close(env);
    open(env, "current");
    expect(result.current).toMatchObject({ query: "", libraryQuery: "", page: "list", dialog: null, confirmingName: null });
    expect(result.current.cloud.filters).toEqual([]);
    expect(result.current.library.isFitsOnly).toBe(true);
  });

  it("keeps the library listed while the sheet closes, and lets it go on the next open", () => {
    const env = setup();
    open(env, "current", "local");
    act(() => env.result.current.onPageChange("library"));
    close(env);
    expect(env.result.current.page).toBe("library");
    expect(mockCatalogEnabled).toHaveBeenLastCalledWith(true);
    open(env, "current", "local");
    expect(mockCatalogEnabled).toHaveBeenLastCalledWith(false);
  });

  describe("opening tab", () => {
    it("opens on the tab asked for", () => {
      const env = setup();
      open(env, "current", "local");
      expect(env.result.current.tab).toBe("local");
    });

    it("with no request, opens where the chat's model lives", () => {
      mockChatModel = LOCAL;
      const env = setup();
      open(env, "current");
      expect(env.result.current.tab).toBe("local");
    });

    it("is read once on open: a pick does not flip the tab under the user", () => {
      const env = setup();
      open(env, "current");
      expect(env.result.current.tab).toBe("cloud");
      mockChatModel = LOCAL;
      env.setOpen(true);
      expect(env.result.current.tab).toBe("cloud");
      close(env);
      open(env, "current");
      expect(env.result.current.tab).toBe("local");
    });
  });

  describe("what this device can run", () => {
    it.each([
      // The download engine alone keeps everything on, whatever Apple Intelligence says.
      [true, "notEligible", { isOnDeviceEnabled: true, isLibraryEnabled: true, canUseLocalModel: true, tab: "local" }],
      [true, "available", { isOnDeviceEnabled: true, isLibraryEnabled: true, canUseLocalModel: true, tab: "local" }],
      [false, "available", { isOnDeviceEnabled: true, isLibraryEnabled: false, canUseLocalModel: true, tab: "local" }],
      [false, "off", { isOnDeviceEnabled: true, isLibraryEnabled: false, canUseLocalModel: false, tab: "local" }],
      [false, "preparing", { isOnDeviceEnabled: true, isLibraryEnabled: false, canUseLocalModel: false, tab: "local" }],
      [false, "notEligible", { isOnDeviceEnabled: false, isLibraryEnabled: false, canUseLocalModel: false, tab: "cloud" }],
    ] as const)("engine %s, Apple Intelligence %s", (isEngineSupported, appleState, expected) => {
      mockIsEngineSupported = isEngineSupported;
      mockAppleState = appleState;
      const env = setup();
      open(env, "current", "local");
      expect(env.result.current).toMatchObject(expected);
      expect(env.result.current.local.appleState).toBe(appleState);
      act(() => env.result.current.onPageChange("library"));
      expect(mockCatalogEnabled).toHaveBeenLastCalledWith(isEngineSupported);
      expect(mockFreeDiskEnabled).toHaveBeenLastCalledWith(isEngineSupported);
    });
  });

  describe("a pick", () => {
    it("pins a cloud model to the chat and closes the sheet at once: its row draws no check", () => {
      const env = setup();
      open(env, "current");
      act(() => env.result.current.onPickCloud(CLOUD));
      expect(mockSetForChat).toHaveBeenCalledWith(CLOUD);
      expect(mockSetDefault).not.toHaveBeenCalled();
      expect(mockSelection).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
      act(() => jest.runOnlyPendingTimers());
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("shows a local model's check for a moment before the sheet closes", () => {
      const env = setup();
      open(env, "current", "local");
      act(() => env.result.current.local.actions.onUse(LOCAL));
      expect(mockSetForChat).toHaveBeenCalledWith(LOCAL);
      expect(env.result.current.confirmingName).toBe(LOCAL.name);
      expect(mockSelection).toHaveBeenCalledTimes(1);
      act(() => jest.advanceTimersByTime(SHEET_CLOSE_DELAY_MS - 1));
      expect(onClose).not.toHaveBeenCalled();
      act(() => jest.advanceTimersByTime(1));
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("in default mode moves the default instead", () => {
      const env = setup();
      open(env, "default");
      expect(env.result.current.isDefaultMode).toBe(true);
      act(() => env.result.current.onPickCloud(CLOUD));
      expect(mockSetDefault).toHaveBeenCalledWith(CLOUD);
      expect(mockSetForChat).not.toHaveBeenCalled();
    });

    it("Set as Default moves the default from the chat's picker too", () => {
      const env = setup();
      open(env, "current");
      act(() => env.result.current.local.actions.onSetDefault(LOCAL));
      expect(mockSetDefault).toHaveBeenCalledWith(LOCAL);
      expect(mockSetForChat).not.toHaveBeenCalled();
    });
  });

  describe("a download in progress", () => {
    const MODEL = "gemma4:e2b";
    const TICKS = 50;
    // How many times the picker rendered while a download reported its progress.
    function rendersWhileDownloading(env: ReturnType<typeof setup>): number {
      act(() => useOnDeviceDownloadsStore.getState().begin(MODEL));
      const before = env.countRenders();
      for (let tick = 1; tick <= TICKS; tick += 1)
        act(() =>
          useOnDeviceDownloadsStore.getState().setProgress(MODEL, tick, TICKS),
        );
      return env.countRenders() - before;
    }
    afterEach(() =>
      act(() => useOnDeviceDownloadsStore.getState().clear(MODEL)),
    );

    it("does not render the closed picker, or the cloud list, which show none of it", () => {
      const env = setup();
      expect(rendersWhileDownloading(env)).toBe(0);
      open(env, "current", "cloud");
      expect(rendersWhileDownloading(env)).toBe(0);
    });

    it("is followed on the Local tab and in the library, from where it already is", () => {
      const env = setup();
      expect(rendersWhileDownloading(env)).toBe(0);
      open(env, "current", "local");
      expect(env.result.current.local.downloads.get(MODEL)?.completed).toBe(
        TICKS,
      );
      expect(rendersWhileDownloading(env)).toBe(TICKS);
      act(() => env.result.current.onTabChange("cloud"));
      act(() => env.result.current.onPageChange("library"));
      expect(rendersWhileDownloading(env)).toBe(TICKS);
    });

    it("still tells the cloud list that one started, stopped or went", () => {
      const env = setup();
      open(env, "current", "cloud");
      const seen = (): string | undefined => {
        const download = env.result.current.local.downloads.get(MODEL);
        return (
          download &&
          (download.hasFailed
            ? "failed"
            : download.isPaused
              ? "paused"
              : "running")
        );
      };
      const store = useOnDeviceDownloadsStore.getState();
      act(() => store.setProgress(MODEL, 1, 2));
      expect(seen()).toBe("running");
      act(() => store.setPaused(MODEL));
      expect(seen()).toBe("paused");
      act(() => store.setFailed(MODEL, "offline"));
      expect(seen()).toBe("failed");
      act(() => store.clear(MODEL));
      expect(seen()).toBeUndefined();
    });

    it("asks to delete the bytes there are now, not those of the last render", () => {
      const env = setup();
      open(env, "current", "cloud");
      rendersWhileDownloading(env);
      act(() => env.result.current.local.actions.onCancelDownload(MODEL));
      expect(env.result.current.dialog).toEqual({
        kind: "cancel",
        model: MODEL,
        completedBytes: TICKS,
      });
    });
  });

  describe("a download that finishes", () => {
    const READY: OnDeviceModelReady = { model: "qwen3:4b", totalBytes: 2_500_000_000 };

    it("says nothing while the picker is open, whose row already says it", () => {
      const env = setup();
      open(env, "current");
      act(() => mockOnReady?.(READY));
      expect(mockToast).not.toHaveBeenCalled();
    });

    it("raises a toast once the picker is closed, whose Use pins the model", () => {
      const env = setup();
      open(env, "current");
      close(env);
      act(() => mockOnReady?.(READY));
      expect(mockToast).toHaveBeenCalledTimes(1);
      const toast = mockToast.mock.calls[0]?.[0];
      expect(toast?.tone).toBe("success");
      toast?.action?.onPress();
      expect(onUseReadyModel).toHaveBeenCalledWith("qwen3:4b");
    });
  });
});
