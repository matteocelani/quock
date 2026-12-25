import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import { createElement, type ReactElement, type ReactNode } from "react";
import {
  useCreateOnDeviceModel,
  type UseCreateOnDeviceModelResult,
} from "@/modules/models/hooks/useCreateOnDeviceModel";
import {
  useOnDeviceDownloadsStore,
  type OnDeviceDownload,
} from "@/modules/models/stores/onDeviceDownloads.store";

const MODEL = "qwen3.5:0.8b-mlx-bf16";
interface MockPull {
  progress: (event: { completed: number; total: number }) => void;
  succeed: () => void;
  fail: (error: Error) => void;
}
const mockPulls: MockPull[] = [];
const mockCancel = jest.fn<() => Promise<void>>();

jest.mock("@/lib/onDevice/onDeviceLLM", () => ({
  pullOnDeviceModel: (
    _model: string,
    progress: MockPull["progress"],
  ): Promise<void> =>
    new Promise((resolve, reject) =>
      mockPulls.push({ progress, succeed: resolve, fail: reject }),
    ),
  pauseOnDevicePull: (): Promise<void> => Promise.resolve(),
  cancelOnDevicePull: (): Promise<void> => mockCancel(),
  listUnfinishedOnDevicePulls: (): Promise<never[]> => Promise.resolve([]),
}));
jest.mock("@/lib/hooks/useToast", () => ({ useToast: () => jest.fn() }));
jest.mock("@/modules/models/lib/freeDiskSpace", () => ({
  readFreeBytes: () => null,
}));

describe("a pull that ends after the next one began", () => {
  // A gc timer would outlive the test and keep Jest open.
  const client = new QueryClient({
    defaultOptions: { mutations: { gcTime: Infinity } },
  });
  const row = (): OnDeviceDownload | undefined =>
    useOnDeviceDownloadsStore.getState().downloads.get(MODEL);
  const settle = (): Promise<void> =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  const onReady = jest.fn();
  const render = (): UseCreateOnDeviceModelResult =>
    renderHook(() => useCreateOnDeviceModel(onReady), {
      wrapper: ({ children }: { children: ReactNode }): ReactElement =>
        createElement(QueryClientProvider, { client }, children),
    }).result.current;

  beforeEach(() => {
    mockPulls.length = 0;
    onReady.mockReset();
    mockCancel.mockReset().mockResolvedValue(undefined);
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    useOnDeviceDownloadsStore.getState().clear(MODEL);
    client.clear();
    jest.restoreAllMocks();
  });

  it.each(["pause", "cancel"] as const)(
    "does not fail the row after a quick %s and another start",
    async (stop) => {
      const downloads = render();
      act(() => downloads.pull(MODEL));
      await settle();
      act(() => downloads[stop](MODEL));
      act(() => downloads.pull(MODEL));
      await settle();
      expect(mockPulls).toHaveLength(2);

      mockPulls[0]?.fail(new Error("cancelled"));
      await settle();
      expect(row()?.hasFailed).toBe(false);

      mockPulls[1]?.fail(new Error("no network"));
      await settle();
      expect(row()?.hasFailed).toBe(true);
    },
  );

  it("does not bring a cancelled row back with progress already on its way", async () => {
    const downloads = render();
    act(() => downloads.pull(MODEL));
    await settle();
    act(() => downloads.cancel(MODEL));
    mockPulls[0]?.progress({ completed: 5, total: 10 });
    mockPulls[0]?.fail(new Error("cancelled"));
    await settle();
    expect(row()).toBeUndefined();
  });

  it("follows the pull again when it could not be cancelled", async () => {
    mockCancel.mockRejectedValue(new Error("no"));
    const downloads = render();
    act(() => downloads.pull(MODEL));
    await settle();
    act(() => downloads.cancel(MODEL));
    await settle();
    mockPulls[0]?.progress({ completed: 5, total: 10 });
    expect(row()?.completed).toBe(5);
  });

  it("announces a model once, with its size, when the paused pull finishes it", async () => {
    const refresh = jest.spyOn(client, "invalidateQueries");
    const downloads = render();
    act(() => downloads.pull(MODEL));
    await settle();
    mockPulls[0]?.progress({ completed: 10, total: 10 });
    act(() => downloads.pause(MODEL));
    act(() => downloads.pull(MODEL));
    await settle();

    mockPulls[0]?.succeed();
    await settle();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(row()?.total).toBe(10);
    expect(onReady).not.toHaveBeenCalled();

    mockPulls[1]?.succeed();
    await settle();
    expect(row()).toBeUndefined();
    expect(onReady.mock.calls).toEqual([[{ model: MODEL, totalBytes: 10 }]]);
  });

  it("does not fail a row that is starting over", async () => {
    let finishCancel = (): void => undefined;
    mockCancel.mockReturnValue(
      new Promise((resolve) => {
        finishCancel = resolve;
      }),
    );
    const downloads = render();
    act(() => downloads.pull(MODEL));
    await settle();
    act(() => downloads.redownload(MODEL));
    mockPulls[0]?.fail(new Error("cancelled"));
    await settle();
    expect(row()?.hasFailed).toBe(false);
    finishCancel();
    await settle();
    expect(mockPulls).toHaveLength(2);
  });
});
