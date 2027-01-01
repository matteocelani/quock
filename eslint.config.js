// Flat ESLint config; we layer project rules on top of `eslint-config-expo/flat` which already registers `@typescript-eslint`, so we DO NOT re-register the plugin here (pnpm's strict hoisting surfaces the duplicate as a hard error, npm's flat tree silently deduped it).

const expoConfig = require("eslint-config-expo/flat");

// The icon barrel has no tree-shaking under Metro, so one value import from it drags all ~1780 icons into the
// bundle. Types are erased at compile time, so `type LucideIcon` from the root stays allowed.
const LUCIDE_PATHS = [
  {
    name: "lucide-react-native",
    allowTypeImports: true,
    message: "Import each icon from its own module: lucide-react-native/icons/<kebab-name>.",
  },
  {
    // Matched exactly, so the per-icon subpaths below it stay allowed.
    name: "lucide-react-native/icons",
    allowTypeImports: true,
    message: "That is the barrel of every icon. Import one: lucide-react-native/icons/<kebab-name>.",
  },
];
const RN_PATHS = [
  {
    name: "react-native",
    importNames: ["TouchableOpacity", "TouchableHighlight", "TouchableWithoutFeedback"],
    message: "Use Pressable from src/components/ui/Pressable.",
  },
  {
    name: "react-native",
    importNames: ["Dimensions"],
    message: "The window belongs to src/lib/device/: read it through the device model, never Dimensions.",
  },
  {
    // `RN.Text` and `RN.Platform` through a default binding would pass every name-based rule here.
    name: "react-native",
    importNames: ["default"],
    message: "Import react-native by name (`import { View } from \"react-native\"`): a default or namespace binding hides what is used.",
  },
];
// Window, insets and platform belong to the device model (ARCHITECTURE.md › 0); lib/device and layout/ read them.
const DEVICE_PATHS = [
  {
    name: "react-native",
    importNames: ["useWindowDimensions", "Platform"],
    message: "Read the window and platform through src/lib/device/ (useDevice, useTextScale, isIOS).",
  },
  {
    name: "react-native-safe-area-context",
    importNames: ["useSafeAreaInsets", "useSafeAreaFrame"],
    message: "Read the insets through useDevice() from src/lib/device/.",
  },
];
// One native window per overlay, opened in one place (ARCHITECTURE.md › 3 · OverlayHost + Presenter).
const MODAL_PATH = {
  name: "react-native",
  importNames: ["Modal"],
  message: "Present it through Presenter from src/components/layout/Presenter: it is the one native window.",
};
// The atoms own text and press (ARCHITECTURE.md › 1): everything above ui/ draws them through the atoms.
const PRIMITIVE_PATHS = [
  {
    name: "react-native",
    importNames: ["Text", "Pressable"],
    message: "Draw text and presses with the atoms in src/components/ui/ (Text, Heading, Pressable, Button).",
  },
  {
    name: "react-native-gesture-handler",
    importNames: ["Pressable", "TouchableOpacity", "TouchableHighlight", "TouchableWithoutFeedback", "TouchableNativeFeedback"],
    message: "Draw presses with the atoms in src/components/ui/ (Pressable, Button); gestures stay on GestureDetector.",
  },
];
const DEV_PATTERN = {
  group: ["@/components/dev/**"],
  message: "Shipped code never imports src/components/dev/: previews mount from a development-only entry.",
};
// Group patterns are gitignore-style, which has no `{a,b}` braces, so each folder is spelled out.
const components = (...folders) => folders.map((folder) => `@/components/${folder}/**`);
const FEATURE_FOLDERS = components("chat", "models", "settings", "onboarding", "system");

// Import-direction rules that hold at zero today (ARCHITECTURE.md › The levels); the rest is ledgered by
// scripts/check-imports.cjs. Flat config replaces a rule's options per block, so every block restates the shared ones.
function restrictedImports(
  patterns = [],
  { isDevAllowed = false, isDeviceAllowed = false, isDimensionsAllowed = false, isModalAllowed = false, isPrimitiveAllowed = false } = {},
) {
  return {
    paths: [
      ...LUCIDE_PATHS,
      ...RN_PATHS.filter((path) => !isDimensionsAllowed || !path.importNames.includes("Dimensions")),
      ...(isDeviceAllowed ? [] : DEVICE_PATHS),
      ...(isModalAllowed ? [] : [MODAL_PATH]),
      ...(isPrimitiveAllowed ? [] : PRIMITIVE_PATHS),
    ],
    patterns: [...(isDevAllowed ? [] : [DEV_PATTERN]), ...patterns],
  };
}

function scoped(files, patterns, options) {
  return { files, rules: { "@typescript-eslint/no-restricted-imports": ["error", restrictedImports(patterns, options)] } };
}

module.exports = [
  ...expoConfig,
  {
    ignores: [
      ".design/**",
      ".audit/**",
      "dist/**",
      "node_modules/**",
      ".expo/**",
      "codegen/**",
      // The marketing site is its own Next.js project with its own lint config.
      "website/**",
      // Native build output and fetched sources (llama.cpp, SwiftPM checkouts) are not ours to lint.
      "**/.cxx/**",
      "**/.build/**",
      "android/**",
      "ios/**",
    ],
  },
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "no-console": ["error", { allow: ["error", "warn", "info"] }],
      "import/no-named-as-default": "off",
      "@typescript-eslint/no-restricted-imports": ["error", restrictedImports()],
    },
  },
  scoped(["src/lib/**/*.{ts,tsx}"], [
    { group: ["@/components/**"], message: "lib/ never imports components/: move the shared logic into src/lib/." },
  ]),
  scoped(
    ["src/lib/device/**/*.{ts,tsx}"],
    [{ group: ["@/components/**"], message: "lib/ never imports components/: move the shared logic into src/lib/." }],
    { isDeviceAllowed: true },
  ),
  // The font scale alone: useWindowDimensions would render every text at each turn and resize.
  scoped(
    ["src/lib/device/textScale.ts", "src/lib/device/textScale.test.ts"],
    [{ group: ["@/components/**"], message: "lib/ never imports components/: move the shared logic into src/lib/." }],
    { isDeviceAllowed: true, isDimensionsAllowed: true },
  ),
  scoped(["src/modules/**/*.{ts,tsx}"], [
    {
      group: [...FEATURE_FOLDERS, ...components("layout", "patterns")],
      message: "modules/ never imports components/: return an intent and let the screen decide what opens.",
    },
  ]),
  scoped(["src/components/ui/**/*.{ts,tsx}"], [
    {
      group: components("chat", "models", "settings", "onboarding", "layout", "patterns"),
      message: "Atoms import only tokens and other atoms: take the piece as a prop or a slot.",
    },
    { group: ["@/modules/**"], message: "Atoms take data and callbacks as props: the feature screen calls the module hook." },
  ], { isPrimitiveAllowed: true }),
  scoped(["src/components/patterns/**/*.{ts,tsx}"], [
    {
      group: [...FEATURE_FOLDERS, ...components("layout"), "@/modules/**", "@/lib/stores/**"],
      message: "Patterns import only atoms and tokens, and take app state as props from their caller.",
    },
  ]),
  scoped(
    ["src/components/layout/**/*.{ts,tsx}"],
    [{ group: FEATURE_FOLDERS, message: "Layouts place slots: the feature screen passes its pieces in." }],
    { isDeviceAllowed: true },
  ),
  scoped(
    ["src/components/layout/Presenter.tsx"],
    [{ group: FEATURE_FOLDERS, message: "Layouts place slots: the feature screen passes its pieces in." }],
    { isDeviceAllowed: true, isModalAllowed: true },
  ),
  scoped(["src/components/dev/**/*.{ts,tsx}"], [], { isDevAllowed: true, isDeviceAllowed: true, isPrimitiveAllowed: true }),
  scoped(["app/_layout.tsx"], [], { isDevAllowed: true }),
];
