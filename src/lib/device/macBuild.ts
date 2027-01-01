// Whether this bundle is the Mac app's. Set at build time (metro.config.js), so an iPhone bundle folds it to false; free
// of imports, since the design tokens read it from Node too.
export const IS_MAC_BUILD = process.env.EXPO_PUBLIC_MAC === "1";
