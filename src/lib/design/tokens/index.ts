// Compatibility entrypoint: app code keeps importing @/lib/design/tokens while values live in sector modules.
import {
  attachPanel,
  attachStrip,
  composer,
  composerCard,
} from "@/lib/design/tokens/components/composer";
import {
  button,
  controlLens,
  glassOrb,
  glassBar,
  iconButton,
  pillToggle,
  scrollEdgeBlur,
  searchField,
  segmentedControl,
  shimmerText,
  tag,
  toggleSwitch,
} from "@/lib/design/tokens/components/controls";
import {
  codeBlock,
  markdownQuote,
  markdownTable,
  messageActions,
  reasoningRule,
  replyStatus,
  notice,
  branchBanner,
  versionPager,
  searchHit,
  sourceChip,
  thinkingPill,
  thinkingSteps,
  thread,
  userBubble,
} from "@/lib/design/tokens/components/conversation";
import { drawer } from "@/lib/design/tokens/components/drawer";
import { floatingHeader } from "@/lib/design/tokens/components/header";
import { modelPicker } from "@/lib/design/tokens/components/models";
import {
  consent,
  emptyState,
  launchOutline,
  welcome,
} from "@/lib/design/tokens/components/onboarding";
import { skeleton, stateView } from "@/lib/design/tokens/components/states";
import {
  actionSheet,
  aiDataStatus,
  alertDialog,
  chip,
  excerptMenu,
  factSheet,
  link,
  listSection,
  menu,
  photoViewer,
  row,
  themeMenu,
  tile,
  toast,
} from "@/lib/design/tokens/components/surfaces";

export { darkColors, lightColors } from "@/lib/design/tokens/colors";
export type { DesignColors, SyntaxColors } from "@/lib/design/tokens/colors";
export {
  boxShadow,
  iconSize,
  maskPaint,
  motion,
  opacity,
  shadow,
  size,
  spring,
  strokeWidth,
  timings,
  timingsNamed,
  zLayer,
} from "@/lib/design/tokens/foundation";
export type {
  CubicBezier,
  DesignBoxShadow,
  DesignBoxShadowGlass,
  DesignIconSize,
  DesignMotion,
  DesignOpacity,
  DesignShadowRecipe,
  DesignShadows,
  DesignSize,
  DesignStrokeWidth,
  DesignTimings,
  DesignTimingsNamed,
  DesignZLayer,
} from "@/lib/design/tokens/foundation";
export { modelSheetMetrics } from "@/lib/design/tokens/components/models";
export { nativeMenu, sheetPrimitive } from "@/lib/design/tokens/components/surfaces";
export { nativeText, typeAccent } from "@/lib/design/tokens/type";
export type {
  NativeTextStyle,
  NativeTextStyleKey,
} from "@/lib/design/tokens/type";

// Key order is retained so the generated design-token files stay byte-identical across the split.
export const componentLayout = {
  toast,
  composer,
  modelPicker,
  shimmerText,
  scrollEdgeBlur,
  drawer,
  toggleSwitch,
  segmentedControl,
  controlLens,
  listSection,
  floatingHeader,
  emptyState,
  tile,
  stateView,
  skeleton,
  searchHit,
  searchField,
  tag,
  pillToggle,
  composerCard,
  attachStrip,
  attachPanel,
  photoViewer,
  consent,
  launchOutline,
  welcome,
  codeBlock,
  thinkingPill,
  notice,
  branchBanner,
  versionPager,
  reasoningRule,
  replyStatus,
  sourceChip,
  thinkingSteps,
  messageActions,
  userBubble,
  thread,
  markdownTable,
  markdownQuote,
  themeMenu,
  actionSheet,
  factSheet,
  menu,
  iconButton,
  alertDialog,
  button,
  excerptMenu,
  glassBar,
  glassOrb,
  row,
  chip,
  link,
  aiDataStatus,
} as const;
export type DesignComponentLayout = typeof componentLayout;
