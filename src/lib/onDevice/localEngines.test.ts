import { engineOf } from "@/lib/onDevice/localEngines";

describe("engineOf", () => {
  it("answers for each engine, and with none for a cloud model", () => {
    const { Platform } =
      jest.requireActual<typeof import("react-native")>("react-native");
    const mlx = { canResume: true, canReadAhead: true, isShared: true };
    const apple = { canResume: false, canReadAhead: false, isShared: false };
    expect(engineOf("qwen3.5:2b-mlx-bf16")).toMatchObject(mlx);
    expect(engineOf("apple-intelligence")).toMatchObject(apple);
    expect(engineOf("apple-intelligence")?.hold).toBeUndefined();
    expect(engineOf("glm-5.2")).toBeNull();
    jest.replaceProperty(Platform, "OS", "android");
    expect(engineOf("qwen3.5:2b-mlx-bf16")).toMatchObject({
      canResume: false,
      canReadAhead: false,
      isShared: true,
    });
  });
});
