// The system material must stay off wherever it cannot draw: Android, an iOS build without the module, iOS before 26.
// GlassOrb keys its whole recipe on this flag, so a wrong answer would blank every floating control.

interface Loaded {
  isNativeGlassSupported: boolean;
  hasSurface: boolean;
}

// The flag is read once at import, so each case loads a fresh copy of the module under its own platform and native module.
function load({
  isIOS,
  module,
  hasView = true,
  isViewBroken = false,
}: {
  isIOS: boolean;
  module: { isAvailable: () => boolean } | null;
  hasView?: boolean;
  isViewBroken?: boolean;
}): Loaded {
  let loaded: Loaded = { isNativeGlassSupported: false, hasSurface: false };
  const originalExpo = globalThis.expo;
  const viewConfig: NonNullable<
    ReturnType<typeof globalThis.expo.getViewConfig>
  > = { validAttributes: {}, directEventTypes: {} };
  globalThis.expo = {
    ...originalExpo,
    getViewConfig: jest.fn(() => (hasView ? viewConfig : null)),
  };
  try {
    jest.isolateModules(() => {
      jest.doMock("@/lib/device/platform", () => ({
        isIOS: () => isIOS,
        isAndroid: () => !isIOS,
      }));
      jest.doMock("expo", () => ({
        requireOptionalNativeModule: jest.fn(() => module),
        requireNativeView: jest.fn(() => {
          if (isViewBroken) throw new Error("view not registered");
          return (): null => null;
        }),
      }));
      /* eslint-disable @typescript-eslint/no-require-imports */
      const glass =
        require("@/lib/native/NativeGlass") as typeof import("@/lib/native/NativeGlass");
      /* eslint-enable @typescript-eslint/no-require-imports */
      loaded = {
        isNativeGlassSupported: glass.isNativeGlassSupported,
        hasSurface: glass.NativeGlassSurface !== null,
      };
    });
  } finally {
    globalThis.expo = originalExpo;
  }
  return loaded;
}

describe("isNativeGlassSupported", () => {
  it("is off on Android even if a module answered", () => {
    expect(load({ isIOS: false, module: { isAvailable: () => true } })).toEqual(
      { isNativeGlassSupported: false, hasSurface: false },
    );
  });

  it("is off on iOS when the module is not built", () => {
    expect(load({ isIOS: true, module: null })).toEqual({
      isNativeGlassSupported: false,
      hasSurface: false,
    });
  });

  it("is off on iOS before 26, where the module reports the material unavailable", () => {
    expect(load({ isIOS: true, module: { isAvailable: () => false } })).toEqual(
      { isNativeGlassSupported: false, hasSurface: false },
    );
  });

  it("is off when Expo has no synchronous registration for the view", () => {
    expect(
      load({
        isIOS: true,
        module: { isAvailable: () => true },
        hasView: false,
      }),
    ).toEqual({ isNativeGlassSupported: false, hasSurface: false });
  });

  it("is off when the module answers but its view fails to load", () => {
    const warn = jest
      .spyOn(console, "warn")
      .mockImplementation(() => undefined);
    expect(
      load({
        isIOS: true,
        module: { isAvailable: () => true },
        isViewBroken: true,
      }),
    ).toEqual({ isNativeGlassSupported: false, hasSurface: false });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("is on on iOS 26 and later", () => {
    expect(load({ isIOS: true, module: { isAvailable: () => true } })).toEqual({
      isNativeGlassSupported: true,
      hasSurface: true,
    });
  });
});
