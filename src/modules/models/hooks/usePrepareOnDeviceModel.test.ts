import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, renderHook } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";
import { usePrepareOnDeviceModel } from "@/modules/models/hooks/usePrepareOnDeviceModel";

const mockPrepare = jest.fn<(model: string) => Promise<boolean>>();

const mockPrewarm = jest.fn<() => Promise<boolean>>();
const mockIdleListeners = new Set<() => void>();
const mockPullEndListeners = new Set<() => void>();
let mockHolds = 0;

jest.mock("@/lib/onDevice/onDeviceLLM", () => ({
  isOnDeviceModelName: (name: string): boolean =>
    name.includes("-mlx") || name === "apple-intelligence",
  subscribeOnDevicePullEnd: (listener: () => void): { remove: () => void } => {
    mockPullEndListeners.add(listener);
    return { remove: (): void => void mockPullEndListeners.delete(listener) };
  },
}));
jest.mock("@/lib/onDevice/onDeviceEngine", () => ({
  prepareOnDeviceModel: (model: string): Promise<boolean> => mockPrepare(model),
  holdOnDeviceModel: (): { remove: () => void } => {
    mockHolds += 1;
    return { remove: (): void => void (mockHolds -= 1) };
  },
  subscribeOnDeviceIdle: (listener: () => void): { remove: () => void } => {
    mockIdleListeners.add(listener);
    return { remove: (): void => void mockIdleListeners.delete(listener) };
  },
}));

jest.mock("@/lib/onDevice/appleIntelligence", () => ({
  isAppleIntelligenceModel: (name: string): boolean =>
    name === "apple-intelligence",
  prewarmAppleIntelligence: (): Promise<boolean> => mockPrewarm(),
}));

const stateListeners = new Set<(state: AppStateStatus) => void>();

function becomeIdle(): Promise<void> {
  return act(async () => mockIdleListeners.forEach((listener) => listener()));
}

function endPull(): Promise<void> {
  return act(async () => mockPullEndListeners.forEach((listener) => listener()));
}

describe("usePrepareOnDeviceModel", () => {
  beforeEach(() => {
    mockPrepare.mockReset();
    mockPrepare.mockResolvedValue(true);
    mockPrewarm.mockReset();
    jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_type, listener) => {
        stateListeners.add(listener);
        return { remove: (): void => void stateListeners.delete(listener) };
      });
    mockPrewarm.mockResolvedValue(true);
  });

  it("prepares the chat's model once per model name", () => {
    const { rerender } = renderHook(
      ({ name }: { name: string | undefined }) => usePrepareOnDeviceModel(name),
      { initialProps: { name: "qwen3.5:2b-mlx-bf16" } },
    );
    rerender({ name: "qwen3.5:2b-mlx-bf16" });
    expect(mockPrepare).toHaveBeenCalledTimes(1);
    rerender({ name: "gemma4:e2b-mlx-bf16" });
    expect(mockPrepare).toHaveBeenLastCalledWith("gemma4:e2b-mlx-bf16");
  });

  it("asks again once the reply that kept the engine busy ends", async () => {
    mockPrepare.mockResolvedValueOnce(false);
    renderHook(() => usePrepareOnDeviceModel("qwen3.5:2b-mlx-bf16"));
    await act(async () => undefined);
    expect(mockPrepare).toHaveBeenCalledTimes(1);
    await becomeIdle();
    expect(mockPrepare).toHaveBeenCalledTimes(2);
    await becomeIdle();
    expect(mockPrepare).toHaveBeenCalledTimes(2);
  });

  it("does not miss a reply that ends before its refusal arrives", async () => {
    let refuse: (isReady: boolean) => void = () => undefined;
    mockPrepare.mockImplementationOnce(
      () => new Promise((resolve) => (refuse = resolve)),
    );
    renderHook(() => usePrepareOnDeviceModel("qwen3.5:2b-mlx-bf16"));
    await becomeIdle();
    expect(mockPrepare).toHaveBeenCalledTimes(1);
    await act(async () => refuse(false));
    expect(mockPrepare).toHaveBeenCalledTimes(2);
  });

  it("asks again when the app becomes active, for the model on screen only", async () => {
    mockPrepare.mockResolvedValue(false);
    const { unmount } = renderHook(() =>
      usePrepareOnDeviceModel("qwen3.5:2b-mlx-bf16"),
    );
    await act(async () => undefined);
    await act(async () => stateListeners.forEach((listener) => listener("inactive")));
    expect(mockPrepare).toHaveBeenCalledTimes(1);
    await act(async () => stateListeners.forEach((listener) => listener("active")));
    expect(mockPrepare).toHaveBeenCalledTimes(2);
    unmount();
    expect(stateListeners.size).toBe(0);
    expect(mockIdleListeners.size).toBe(0);
  });

  it("loads the model again after a stay in the background let it go", async () => {
    renderHook(() => usePrepareOnDeviceModel("qwen3.5:2b-mlx-bf16"));
    await act(async () => undefined);
    await becomeIdle();
    const pass = (...states: AppStateStatus[]): Promise<void> =>
      act(async () =>
        states.forEach((state) =>
          stateListeners.forEach((listener) => listener(state)),
        ),
      );
    // Control Center, a banner: the model never left.
    await pass("inactive", "active");
    expect(mockPrepare).toHaveBeenCalledTimes(1);
    await pass("inactive", "background", "inactive", "active");
    expect(mockPrepare).toHaveBeenCalledTimes(2);
    await pass("inactive", "active");
    expect(mockPrepare).toHaveBeenCalledTimes(2);
  });

  it("loads the model again once an install that let it go ends", async () => {
    const { unmount } = renderHook(() =>
      usePrepareOnDeviceModel("qwen3.5:2b-mlx-bf16"),
    );
    await act(async () => undefined);
    await endPull();
    expect(mockPrepare).toHaveBeenCalledTimes(2);
    await becomeIdle();
    expect(mockPrepare).toHaveBeenCalledTimes(2);
    unmount();
    expect(mockPullEndListeners.size).toBe(0);
  });

  it("waits for the reply that an install ended beside", async () => {
    renderHook(() => usePrepareOnDeviceModel("qwen3.5:2b-mlx-bf16"));
    await act(async () => undefined);
    // The engine refuses while it is busy.
    mockPrepare.mockResolvedValueOnce(false);
    await endPull();
    await becomeIdle();
    expect(mockPrepare).toHaveBeenCalledTimes(3);
    await becomeIdle();
    expect(mockPrepare).toHaveBeenCalledTimes(3);
  });

  it("does not load twice when an install ends during a load", async () => {
    let finish: (isReady: boolean) => void = () => undefined;
    mockPrepare.mockImplementationOnce(
      () => new Promise((resolve) => (finish = resolve)),
    );
    renderHook(() => usePrepareOnDeviceModel("qwen3.5:2b-mlx-bf16"));
    await endPull();
    await act(async () => finish(true));
    expect(mockPrepare).toHaveBeenCalledTimes(1);
  });

  it("holds the engine's model only while the chat uses a downloaded one", () => {
    const { rerender, unmount } = renderHook(
      ({ name }: { name: string }) => usePrepareOnDeviceModel(name),
      { initialProps: { name: "qwen3.5:2b-mlx-bf16" } },
    );
    expect(mockHolds).toBe(1);
    rerender({ name: "gemma4:e2b-mlx-bf16" });
    expect(mockHolds).toBe(1);
    rerender({ name: "kimi-k2" });
    expect(mockHolds).toBe(0);
    rerender({ name: "apple-intelligence" });
    expect(mockHolds).toBe(0);
    rerender({ name: "qwen3.5:2b-mlx-bf16" });
    unmount();
    expect(mockHolds).toBe(0);
  });

  it("asks iOS to load its own model for Apple Intelligence", async () => {
    renderHook(() => usePrepareOnDeviceModel("apple-intelligence"));
    await act(async () => undefined);
    await endPull();
    expect(mockPrewarm).toHaveBeenCalledTimes(1);
    expect(mockPrepare).not.toHaveBeenCalled();
  });

  it("does nothing without a model and swallows a failed prepare", async () => {
    renderHook(() => usePrepareOnDeviceModel(undefined));
    expect(mockPrepare).not.toHaveBeenCalled();
    const warn = jest
      .spyOn(console, "warn")
      .mockImplementation(() => undefined);
    mockPrepare.mockRejectedValueOnce(new Error("not enough memory"));
    renderHook(() => usePrepareOnDeviceModel("qwen3.5:0.8b-mlx-bf16"));
    await Promise.resolve();
    await Promise.resolve();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
