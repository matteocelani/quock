import {
  notifyManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import React from "react";
import type { OnDeviceModelInfo } from "@/lib/onDevice/onDeviceLLM";
import type { ToastOptions } from "@/lib/stores/toast.store";
import {
  useGetOnDeviceBuild,
  type UseGetOnDeviceBuildResult,
} from "@/modules/models/hooks/useGetOnDeviceBuild";
import type { LibrarySize } from "@/modules/models/lib/localLibrary";
import type { DownloadOffer } from "@/modules/models/lib/modelPicker";

const mockFetch = jest.fn<Promise<OnDeviceModelInfo[]>, [readonly string[]]>();
const mockToast = jest.fn<void, [ToastOptions]>();
let mockIsAndroid = false;
jest.mock("@/lib/device/platform", () => ({
  isAndroid: (): boolean => mockIsAndroid,
  isIOS: (): boolean => !mockIsAndroid,
}));
jest.mock("@/lib/onDevice/onDeviceLLM", () => ({
  fetchOnDeviceCatalog: (
    models: readonly string[],
  ): Promise<OnDeviceModelInfo[]> => mockFetch(models),
}));
jest.mock("@/lib/hooks/useToast", () => ({
  useToast: (): ((options: ToastOptions) => void) => mockToast,
}));

const MODEL = "qwen3.5:2b-mlx-bf16";
const SIZE: LibrarySize = { model: MODEL, label: "2b", bytes: 4, isFit: true };
const LIVE: OnDeviceModelInfo = {
  model: MODEL,
  bytes: 5,
  capabilities: ["completion"],
};
const onOffer = jest.fn<void, [DownloadOffer]>();

function setup(): {
  result: { current: UseGetOnDeviceBuildResult };
  leave: () => void;
} {
  const client = new QueryClient({
    defaultOptions: { mutations: { gcTime: Infinity } },
  });
  const wrapper = ({
    children,
  }: {
    children: React.ReactNode;
  }): React.ReactElement =>
    React.createElement(QueryClientProvider, { client }, children);
  const { result, rerender } = renderHook(
    (isShown: boolean) => useGetOnDeviceBuild(isShown, onOffer),
    {
      wrapper,
      initialProps: true,
    },
  );
  return { result, leave: (): void => rerender(false) };
}

describe("useGetOnDeviceBuild", () => {
  // Answers land inside act: React Query otherwise hands them out on a later timer.
  beforeAll(() => notifyManager.setScheduler((run) => run()));
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    mockIsAndroid = false;
    jest.restoreAllMocks();
  });

  it("asks about the tapped build alone, then offers it with its live size", async () => {
    let answer: (entries: OnDeviceModelInfo[]) => void = () => undefined;
    mockFetch.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { result } = setup();
    await act(async () => result.current.start(SIZE));
    await waitFor(() => expect(result.current.checkingModel).toBe(MODEL));
    await act(async () => answer([LIVE]));
    await waitFor(() => expect(onOffer).toHaveBeenCalledWith(LIVE));
    expect(mockFetch.mock.calls).toEqual([[[MODEL]]]);
    await waitFor(() => expect(result.current.checkingModel).toBeNull());
    expect(mockToast).not.toHaveBeenCalled();
  });

  it("says so when the build is gone or cannot run any more", async () => {
    mockFetch.mockResolvedValue([]);
    const { result } = setup();
    await act(async () => result.current.start(SIZE));
    await waitFor(() => expect(mockToast).toHaveBeenCalledTimes(1));
    expect(mockToast.mock.calls[0]?.[0]).toMatchObject({
      title: "Couldn't download qwen3.5:2b.",
      tone: "error",
    });
    expect(mockToast.mock.calls[0]?.[0].action).toBeUndefined();
    expect(onOffer).not.toHaveBeenCalled();
  });

  it("blames the connection when the check fails, and Try Again asks once more", async () => {
    mockFetch
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce([LIVE]);
    const { result } = setup();
    await act(async () => result.current.start(SIZE));
    await waitFor(() => expect(mockToast).toHaveBeenCalledTimes(1));
    const toast = mockToast.mock.calls[0]?.[0];
    expect(toast?.description).toContain("connection");
    await act(async () => toast?.action?.onPress());
    await waitFor(() => expect(onOffer).toHaveBeenCalledWith(LIVE));
  });

  it("asks nothing when Try Again is pressed after the library was left", async () => {
    mockFetch.mockRejectedValueOnce(new Error("offline"));
    const { result, leave } = setup();
    await act(async () => result.current.start(SIZE));
    leave();
    await act(async () => mockToast.mock.calls[0]?.[0].action?.onPress());
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(onOffer).not.toHaveBeenCalled();
  });

  it("drops an answer that lands after the library was left", async () => {
    let answer: (entries: OnDeviceModelInfo[]) => void = () => undefined;
    mockFetch.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { result, leave } = setup();
    await act(async () => result.current.start(SIZE));
    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    leave();
    await act(async () => answer([LIVE]));
    expect(onOffer).not.toHaveBeenCalled();
    expect(mockToast).not.toHaveBeenCalled();
  });

  it("on Android offers at once: its list came from the same check", async () => {
    mockIsAndroid = true;
    const { result } = setup();
    await act(async () => result.current.start(SIZE));
    expect(onOffer).toHaveBeenCalledWith({ model: MODEL, bytes: 4 });
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
