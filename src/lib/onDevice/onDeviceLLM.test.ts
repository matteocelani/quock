import {
  canPauseOnDevicePull,
  cancelOnDevicePull,
  isOnDeviceModelName,
  pauseOnDevicePull,
  prepareOnDeviceModel,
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

describe("prepareOnDeviceModel", () => {
  it("resolves false where the native module is absent", async () => {
    await expect(prepareOnDeviceModel("qwen3.5:2b-mlx-bf16")).resolves.toBe(
      false,
    );
  });
});

describe("pausing and cancelling a download", () => {
  it("is a no-op where the native module is absent", async () => {
    expect(canPauseOnDevicePull()).toBe(false);
    await expect(pauseOnDevicePull("qwen3.5:2b-mlx-bf16")).resolves.toBeUndefined();
    await expect(cancelOnDevicePull("qwen3.5:2b-mlx-bf16")).resolves.toBeUndefined();
  });
});

describe("generateOnDevice", () => {
  afterEach(() => {
    jest.dontMock("expo");
    jest.resetModules();
  });

  it("marks the turns to keep inside the messages, in the five arguments every build accepts", async () => {
    const generate = jest.fn(() => Promise.resolve({}));
    jest.resetModules();
    jest.doMock("expo", () => ({
      requireOptionalNativeModule: (): unknown => ({ generate }),
    }));
    const { generateOnDevice } = jest.requireActual<
      typeof import("@/lib/onDevice/onDeviceLLM")
    >("@/lib/onDevice/onDeviceLLM");
    const old = { role: "user" as const, content: "old" };
    const last = { role: "user" as const, content: "last" };
    await generateOnDevice("r", "qwen3.5:0.8b", [old, last], false, 10, 1);
    await generateOnDevice("r", "qwen3.5:0.8b", [last], undefined, 10, 3);
    const kept = { ...last, kept: "true" };
    expect(generate.mock.calls).toEqual([
      ["r", "qwen3.5:0.8b", [old, kept], false, 10],
      ["r", "qwen3.5:0.8b", [kept], null, 10],
    ]);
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
