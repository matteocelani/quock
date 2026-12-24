// Typed wrapper over modules/native-glass: the system's Liquid Glass (iOS 26+) as a surface.
// Null on Android (the module is iOS-only, so autolinking never builds it there), below iOS 26 and in Jest: callers keep their recipe.

import { requireNativeView, requireOptionalNativeModule } from "expo";
import type { ComponentType, ReactNode } from "react";
import type { StyleProp, ViewProps, ViewStyle } from "react-native";
import { isIOS } from "@/lib/device/platform";

export type NativeGlassVariant = "regular" | "clear";

export interface GlassSurfaceProps extends ViewProps {
  variant?: NativeGlassVariant;
  isInteractive?: boolean;
  glassTint?: string;
  cornerRadius?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

interface GlassSurfaceModule {
  isAvailable: () => boolean;
}

const SURFACE = "QuockGlassSurface";

function loadView<P>(name: string): ComponentType<P> | null {
  // requireNativeView resolves its registration lazily, so a synchronous config check is what makes the recipe fallback reliable.
  const viewConfig = globalThis.expo?.getViewConfig(name);
  if (viewConfig === null || viewConfig === undefined) return null;
  try {
    return requireNativeView<P>(name);
  } catch (err) {
    console.warn(`[native-glass] ${name} view unavailable:`, err);
    return null;
  }
}

const surfaceModule = isIOS()
  ? requireOptionalNativeModule<GlassSurfaceModule>(SURFACE)
  : null;

export const NativeGlassSurface: ComponentType<GlassSurfaceProps> | null =
  surfaceModule !== null && surfaceModule.isAvailable()
    ? loadView<GlassSurfaceProps>(SURFACE)
    : null;

// On only when the view itself loaded: a module that answers but whose view fails leaves callers on their recipe.
export const isNativeGlassSupported = NativeGlassSurface !== null;
