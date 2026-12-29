import {
  ON_DEVICE_ASIDE_MAX_TOKENS,
  ON_DEVICE_UNLOAD_DELAY_MS,
} from "@/lib/constants/magic-numbers";
import { prepareOnDeviceModel } from "@/lib/onDevice/onDeviceEngine";

describe("prepareOnDeviceModel", () => {
  it("resolves false where the native module is absent", async () => {
    await expect(prepareOnDeviceModel("qwen3.5:2b-mlx-bf16")).resolves.toBe(
      false,
    );
  });
});

describe("preparing beside a running reply", () => {
  // A finished reply schedules an unload: left on the real clock it would run after the tests are over.
  beforeEach(() => jest.useFakeTimers());

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.dontMock("expo");
    jest.resetModules();
  });

  it("loads only the last model asked for and says when the last reply ends", async () => {
    const finish: (() => void)[] = [];
    const prepare = jest.fn((_model: string) => Promise.resolve(true));
    const names = ["a:1-mlx", "b:1-mlx", "c:1-mlx"];
    jest.resetModules();
    jest.doMock("expo", () => ({
      requireOptionalNativeModule: (): unknown => ({
        listInstalled: () => names.map((model) => ({ model })),
        prepare,
        generate: () =>
          new Promise((resolve) => finish.push(() => resolve({}))),
      }),
    }));
    const lib = jest.requireActual<
      typeof import("@/lib/onDevice/onDeviceEngine")
    >("@/lib/onDevice/onDeviceEngine");
    const asked = names.map((name) => lib.prepareOnDeviceModel(name));
    await expect(Promise.all(asked)).resolves.toEqual([false, false, true]);
    expect(prepare.mock.calls).toEqual([["c:1-mlx"]]);
    expect(lib.mayHoldOnDeviceModel()).toBe(true);

    const onIdle = jest.fn();
    const subscription = lib.subscribeOnDeviceIdle(onIdle);
    const replies = ["r1", "r2"].map((id) =>
      lib.generateOnDevice(id, "a:1-mlx", [], false, 1, 1),
    );
    finish[0]?.();
    await replies[0];
    expect(onIdle).not.toHaveBeenCalled();
    finish[1]?.();
    await replies[1];
    expect(onIdle).toHaveBeenCalledTimes(1);
    subscription.remove();
  });
});

describe("a request beside the chat", () => {
  beforeEach(() => jest.useFakeTimers());

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.dontMock("expo");
    jest.resetModules();
  });

  it("has a short cap of its own, while a reply keeps the one it asked for", async () => {
    const generate = jest.fn((..._args: unknown[]) => Promise.resolve({}));
    jest.resetModules();
    jest.doMock("expo", () => ({
      requireOptionalNativeModule: (): unknown => ({ generate }),
    }));
    const lib = jest.requireActual<
      typeof import("@/lib/onDevice/onDeviceEngine")
    >("@/lib/onDevice/onDeviceEngine");
    await lib.generateOnDevice("title", "a:1-mlx", [], false, 2048, 1, true);
    await lib.generateOnDevice("reply", "a:1-mlx", [], false, 2048, 1);
    expect(generate.mock.calls.map((args) => args[4])).toEqual([
      ON_DEVICE_ASIDE_MAX_TOKENS,
      2048,
    ]);
  });
});

describe("reading a chat ahead", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.dontMock("expo");
    jest.resetModules();
  });

  it("hands the opening over on Apple alone, and never an argument more without one", async () => {
    const prepare = jest.fn(() => Promise.resolve(true));
    jest.resetModules();
    jest.doMock("expo", () => ({
      requireOptionalNativeModule: (): unknown => ({
        listInstalled: () => [{ model: "a:1-mlx" }],
        prepare,
      }),
    }));
    const lib = jest.requireActual<
      typeof import("@/lib/onDevice/onDeviceEngine")
    >("@/lib/onDevice/onDeviceEngine");
    const turns = [{ role: "system" as const, content: "notes" }];
    await lib.prepareOnDeviceModel("a:1-mlx");
    await lib.prepareOnDeviceModel("a:1-mlx", { turns, think: false });
    expect(prepare.mock.calls).toEqual([
      ["a:1-mlx"],
      ["a:1-mlx", turns, false],
    ]);

    expect(lib.canReadAheadOnDevice("a:1-mlx")).toBe(true);
    expect(lib.canReadAheadOnDevice("apple-intelligence")).toBe(false);
    expect(lib.canReadAheadOnDevice("glm-5.2")).toBe(false);
    const { Platform } =
      jest.requireActual<typeof import("react-native")>("react-native");
    jest.replaceProperty(Platform, "OS", "android");
    expect(lib.canReadAheadOnDevice("a:1-mlx")).toBe(false);
  });
});

describe("letting an unused model go", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.dontMock("expo");
    jest.resetModules();
  });

  it("unloads some time after the last chat that used it, never under a reply", async () => {
    jest.useFakeTimers();
    const unload = jest.fn(() => Promise.resolve());
    let finish: () => void = () => undefined;
    jest.resetModules();
    jest.doMock("expo", () => ({
      requireOptionalNativeModule: (): unknown => ({
        unload,
        generate: () =>
          new Promise((resolve) => (finish = (): void => resolve({}))),
      }),
    }));
    const lib = jest.requireActual<
      typeof import("@/lib/onDevice/onDeviceEngine")
    >("@/lib/onDevice/onDeviceEngine");
    const wait = (ms: number): Promise<void> =>
      jest.advanceTimersByTimeAsync(ms);

    expect(lib.mayHoldOnDeviceModel()).toBe(false);
    const first = lib.holdOnDeviceModel();
    first.remove();
    first.remove();
    await wait(ON_DEVICE_UNLOAD_DELAY_MS - 1);
    const next = lib.holdOnDeviceModel();
    await wait(ON_DEVICE_UNLOAD_DELAY_MS);
    expect(unload).not.toHaveBeenCalled();

    const reply = lib.generateOnDevice("r", "a:1-mlx", [], false, 1, 1);
    next.remove();
    await wait(ON_DEVICE_UNLOAD_DELAY_MS);
    expect(unload).not.toHaveBeenCalled();
    finish();
    await reply;
    expect(lib.mayHoldOnDeviceModel()).toBe(true);
    await wait(ON_DEVICE_UNLOAD_DELAY_MS);
    expect(unload).toHaveBeenCalledTimes(1);
    expect(lib.mayHoldOnDeviceModel()).toBe(false);
  });
});

describe("generateOnDevice", () => {
  // A finished reply schedules an unload: left on the real clock it would run after the tests are over.
  beforeEach(() => jest.useFakeTimers());

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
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
      typeof import("@/lib/onDevice/onDeviceEngine")
    >("@/lib/onDevice/onDeviceEngine");
    const old = { role: "user" as const, content: "old" };
    const last = { role: "user" as const, content: "last" };
    await generateOnDevice("r", "qwen3.5:0.8b", [old, last], false, 10, 1);
    await generateOnDevice("r", "qwen3.5:0.8b", [last], undefined, 10, 3);
    await generateOnDevice("r", "qwen3.5:0.8b", [last], false, 10, 1, true);
    const kept = { ...last, kept: "true" };
    expect(generate.mock.calls).toEqual([
      ["r", "qwen3.5:0.8b", [old, kept], false, 10],
      ["r", "qwen3.5:0.8b", [kept], null, 10],
      ["r", "qwen3.5:0.8b", [{ ...kept, aside: "true" }], false, 10],
    ]);
  });
});
