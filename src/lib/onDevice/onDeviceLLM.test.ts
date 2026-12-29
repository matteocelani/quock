import {
  canPauseOnDevicePull,
  cancelOnDevicePull,
  isOnDeviceModelName,
  pauseOnDevicePull,
} from "@/lib/onDevice/onDeviceLLM";

describe("isOnDeviceModelName", () => {
  it("recognises Ollama's MLX builds by their tag", () => {
    expect(isOnDeviceModelName("qwen3.5:0.8b-mlx")).toBe(true);
    expect(isOnDeviceModelName("gemma4:e2b-mlx")).toBe(true);
    expect(isOnDeviceModelName("user/model:2b-mlx")).toBe(true);
    expect(isOnDeviceModelName("qwen3.5:0.8b-mlx-bf16")).toBe(true);
  });

  it("leaves cloud models and other builds to the cloud path", () => {
    expect(isOnDeviceModelName("glm-5.2")).toBe(false);
    expect(isOnDeviceModelName("qwen3-vl:235b-cloud")).toBe(false);
    expect(isOnDeviceModelName("qwen3.5:0.8b-nvfp4")).toBe(false);
    expect(isOnDeviceModelName("qwen3.5:0.8b-mlx-bf16-cloud")).toBe(false);
    expect(isOnDeviceModelName("mlx-model")).toBe(false);
  });
});

describe("isOnDeviceModelName for a model this phone has held", () => {
  const disk = new Map<string, string>();
  const native = {
    listInstalled: jest.fn<{ model: string }[], []>(),
    pull: jest.fn(async () => undefined),
    remove: jest.fn(async () => undefined),
    addListener: (): { remove: () => void } => ({ remove: () => undefined }),
  };

  // A fresh module registry over the same MMKV contents, which is what a relaunch is.
  function launch(
    installed: string[],
  ): typeof import("@/lib/onDevice/onDeviceLLM") {
    native.listInstalled.mockReturnValue(installed.map((model) => ({ model })));
    jest.resetModules();
    jest.doMock("expo", () => ({
      requireOptionalNativeModule: (name: string): unknown =>
        name === "OnDeviceLLM" ? native : null,
    }));
    jest.doMock("@/lib/stores/mmkv-storage", () => ({
      mmkvStorage: {
        getItem: (key: string): string | null => disk.get(key) ?? null,
        setItem: (key: string, value: string): void =>
          void disk.set(key, value),
        removeItem: (key: string): void => void disk.delete(key),
      },
    }));
    return jest.requireActual("@/lib/onDevice/onDeviceLLM");
  }

  beforeEach(() => {
    disk.clear();
    native.listInstalled.mockReset();
  });

  afterEach(() => {
    jest.dontMock("expo");
    jest.dontMock("@/lib/stores/mmkv-storage");
    jest.resetModules();
  });

  it("knows any installed tag from the first call after launch, and reads the disk once", () => {
    const llm = launch(["qwen3.5:0.8b", "qwen3.5:0.8b-nvfp4"]);
    expect(llm.isOnDeviceModelName("qwen3.5:0.8b")).toBe(true);
    expect(llm.isOnDeviceModelName("qwen3.5:0.8b-nvfp4")).toBe(true);
    expect(llm.isOnDeviceModelName("glm-5.2")).toBe(false);
    expect(llm.isOnDeviceModelName("gpt-oss:20b")).toBe(false);
    expect(native.listInstalled).toHaveBeenCalledTimes(1);
  });

  it("keeps the remembered facts from the models that misuse them, in any of their builds", () => {
    const llm = launch(["qwen3.5:0.8b", "qwen3.5:0.8b-nvfp4"]);
    expect(llm.takesMemoryFacts("qwen3.5:0.8b")).toBe(false);
    expect(llm.takesMemoryFacts("qwen3.5:0.8b-nvfp4")).toBe(false);
    expect(llm.takesMemoryFacts("qwen3.5:0.8b-mlx-bf16")).toBe(false);
    expect(llm.takesMemoryFacts("lfm3:1.7b-mlx-bf16")).toBe(false);
    expect(llm.takesMemoryFacts("qwen3.5:2b-mlx-bf16")).toBe(true);
    expect(llm.takesMemoryFacts("glm-5.2")).toBe(true);
  });

  it("knows a model as soon as its download lands", async () => {
    const llm = launch([]);
    expect(llm.isOnDeviceModelName("qwen3.5:0.8b")).toBe(false);
    await llm.pullOnDeviceModel("qwen3.5:0.8b", () => undefined);
    expect(llm.isOnDeviceModelName("qwen3.5:0.8b")).toBe(true);
  });

  it("says when a download ends, landed or not, until nobody listens", async () => {
    const llm = launch([]);
    const onEnd = jest.fn();
    const subscription = llm.subscribeOnDevicePullEnd(onEnd);
    await llm.pullOnDeviceModel("qwen3.5:0.8b", () => undefined);
    expect(onEnd).toHaveBeenCalledTimes(1);
    native.pull.mockRejectedValueOnce(new Error("stopped"));
    await expect(llm.pullOnDeviceModel("qwen3.5:0.8b", () => undefined)).rejects.toThrow("stopped");
    expect(onEnd).toHaveBeenCalledTimes(2);
    subscription.remove();
    await llm.pullOnDeviceModel("qwen3.5:0.8b", () => undefined);
    expect(onEnd).toHaveBeenCalledTimes(2);
  });

  it("still knows a removed model, in this launch and the next", async () => {
    const before = launch(["qwen3.5:0.8b"]);
    expect(before.isOnDeviceModelName("qwen3.5:0.8b")).toBe(true);
    await before.removeOnDeviceModel("qwen3.5:0.8b");
    expect(before.isOnDeviceModelName("qwen3.5:0.8b")).toBe(true);
    expect(launch([]).isOnDeviceModelName("qwen3.5:0.8b")).toBe(true);
  });

  it("takes a name on both sides as local, and its cloud spelling as cloud", () => {
    const llm = launch(["gpt-oss:20b"]);
    expect(llm.isOnDeviceModelName("gpt-oss:20b")).toBe(true);
    expect(llm.isOnDeviceModelName("gpt-oss:20b-cloud")).toBe(false);
    expect(llm.isOnDeviceModelName("gpt-oss:120b")).toBe(false);
  });

  it("asks the disk again after a failed read", () => {
    const warn = jest
      .spyOn(console, "warn")
      .mockImplementation(() => undefined);
    const llm = launch(["qwen3.5:0.8b"]);
    native.listInstalled.mockImplementationOnce(() => {
      throw new Error("disk");
    });
    expect(llm.isOnDeviceModelName("qwen3.5:0.8b")).toBe(false);
    expect(llm.isOnDeviceModelName("qwen3.5:0.8b")).toBe(true);
    warn.mockRestore();
  });
});

describe("pausing and cancelling a download", () => {
  it("is a no-op where the native module is absent", async () => {
    expect(canPauseOnDevicePull()).toBe(false);
    await expect(pauseOnDevicePull("qwen3.5:2b-mlx-bf16")).resolves.toBeUndefined();
    await expect(cancelOnDevicePull("qwen3.5:2b-mlx-bf16")).resolves.toBeUndefined();
  });
});

describe("isOnDeviceModelName on Android", () => {
  afterEach(() => {
    jest.dontMock("react-native");
    jest.resetModules();
  });

  it("names GGUF builds by the curated list, since they carry no -mlx tag", () => {
    jest.resetModules();
    jest.doMock("react-native", () => {
      const actual = jest.requireActual("react-native");
      return Object.setPrototypeOf(
        { Platform: { ...actual.Platform, OS: "android" } },
        actual,
      );
    });
    const { isOnDeviceModelName: isLocal } = jest.requireActual(
      "@/lib/onDevice/onDeviceLLM",
    );
    expect(isLocal("qwen3.5:0.8b")).toBe(true);
    expect(isLocal("gemma4:e2b")).toBe(true);
    expect(isLocal("qwen3.5:397b")).toBe(false);
    expect(isLocal("glm-5.2")).toBe(false);
  });
});
