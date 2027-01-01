const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);

// The Mac app bundles on its own with EXPO_PUBLIC_MAC=1: that gives it the Mac's type and measures, and every other
// build drops the Mac's screens instead of carrying them.
const isMacBuild = process.env.EXPO_PUBLIC_MAC === "1";
const MAC_ONLY = "@/components/mac/";

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// SVGR: import `.svg` as React components via react-native-svg-transformer (Lucide covers most icons; this is for brand glyphs Lucide does not ship). The transformer is applied BEFORE `withNativeWind` so the Babel chain composes correctly.
const { transformer, resolver } = config;
config.transformer = {
  ...transformer,
  babelTransformerPath: require.resolve("react-native-svg-transformer/expo"),
};
config.cacheVersion = isMacBuild ? "mac" : config.cacheVersion;
config.resolver = {
  ...resolver,
  assetExts: resolver.assetExts.filter((ext) => ext !== "svg"),
  sourceExts: [...resolver.sourceExts, "svg"],
  // The marketing site in website/ is a separate Next.js project with its own React; Metro must never crawl it.
  blockList: [
    ...resolver.blockList,
    new RegExp(`^${escapeRegExp(path.join(__dirname, "website"))}[\\\\/]`),
  ],
  resolveRequest: (context, moduleName, platform) =>
    !isMacBuild && moduleName.startsWith(MAC_ONLY)
      ? { type: "empty" }
      : (resolver.resolveRequest ?? context.resolveRequest)(context, moduleName, platform),
};

module.exports = withNativeWind(config, { input: "./global.css" });
