import type { ViewStyle } from "react-native";

// Classes that place the control in its parent go on the outer touchable; the rest (fill, corners, the row its children
// form) on the inner animated view, so a translucent fill or an opacity paints once. Size classes go on both.
const OUTER_ONLY_CLASS = /^-?(m[trblxy]?-|absolute$|relative$|inset-|top-|left-|right-|bottom-|z-)/;
const SHARED_CLASS = /^(self-|w-|h-|flex-1$|flex-auto$|flex-none$|grow|shrink|basis-|min-w-|max-w-|min-h-|max-h-)/;
export interface PressableClassSplit {
  outer?: string;
  inner?: string;
}
export function splitPressableClass(className: string | undefined): PressableClassSplit {
  if (className === undefined) return {};
  const tokens = className.split(/\s+/).filter(Boolean);
  const outer = tokens.filter((t) => OUTER_ONLY_CLASS.test(t) || SHARED_CLASS.test(t));
  const inner = tokens.filter((t) => !OUTER_ONLY_CLASS.test(t));
  return { outer: outer.length > 0 ? outer.join(" ") : undefined, inner: inner.length > 0 ? inner.join(" ") : undefined };
}

// The same split for the style prop: placement on the outer touchable, size on both, paint on the inner view.
const OUTER_ONLY_STYLE = new Set(["margin", "marginTop", "marginBottom", "marginLeft", "marginRight", "marginHorizontal", "marginVertical", "position", "top", "left", "right", "bottom", "zIndex"]);
const SHARED_STYLE = new Set(["width", "height", "minWidth", "maxWidth", "minHeight", "maxHeight", "flex", "flexGrow", "flexShrink", "flexBasis", "alignSelf", "aspectRatio"]);
export interface PressableStyleSplit {
  outer?: ViewStyle;
  inner?: ViewStyle;
}
export function splitPressableStyle(style: ViewStyle | undefined): PressableStyleSplit {
  if (style === undefined) return {};
  const entries = Object.entries(style);
  const outer = entries.filter(([key]) => OUTER_ONLY_STYLE.has(key) || SHARED_STYLE.has(key));
  const inner = entries.filter(([key]) => !OUTER_ONLY_STYLE.has(key));
  return {
    outer: outer.length > 0 ? (Object.fromEntries(outer) as ViewStyle) : undefined,
    inner: inner.length > 0 ? (Object.fromEntries(inner) as ViewStyle) : undefined,
  };
}
