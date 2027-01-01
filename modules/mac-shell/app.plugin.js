// The Mac app is the same Xcode target built for Mac Catalyst. Nothing here runs unless EXPO_PUBLIC_MAC=1 is set for
// `expo prebuild`, so the iPhone and iPad project EAS generates stays as it was.
const fs = require("node:fs");
const path = require("node:path");
const {
  withAppDelegate,
  withDangerousMod,
  withExpoPlist,
  withInfoPlist,
  withPodfile,
  withXcodeProject,
} = require("expo/config-plugins");

const MODULE_PATH = "../modules/mac-shell";
// macOS 15, the release that matches iOS 18.
const DEPLOYMENT_TARGET = "18.0";
// iPhone, iPad and Mac: with 6 the app is drawn at 100% instead of iPad's 77%.
const DEVICE_FAMILY = '"1,2,6"';

const IMPORT = `internal import Expo
`;
const FACTORY_LINE = `    reactNativeFactory = factory
`;
const SURFACE_BLOCK = `    // Straight to React Native: Expo's own path answers through expo-updates, which is off here. The splash would cover
    // a second surface for good.
    MacShell.shared.makeSurface = { name in
      let view = factory.rootViewFactory as? ExpoReactRootViewFactory
      let surface = view?.superView(
        withModuleName: name, initialProperties: [:], launchOptions: [:], devMenuConfiguration: nil)
      surface?.subviews.filter { type(of: $0) == UIView.self }.forEach { $0.removeFromSuperview() }
      return surface ?? UIView()
    }
`;
const LINKING_ANCHOR = `  // Linking API
`;
const DELEGATE_METHODS = `  override func buildMenu(with builder: UIMenuBuilder) {
    super.buildMenu(with: builder)
    MacShell.shared.build(builder)
  }

  func application(
    _ application: UIApplication, configurationForConnecting session: UISceneSession,
    options: UIScene.ConnectionOptions
  ) -> UISceneConfiguration {
    MacShell.shared.configuration(for: session, options: options) ?? session.configuration
  }

`;
const START_LINE = `    app.reactNativeFactory?.startReactNative(withModuleName: "main", in: window, launchOptions: launchOptions)
`;
const REOPEN_LINE = `    if MacShell.shared.reopen(window, in: windowScene) { return }
`;
const ADOPT_LINE = `    MacShell.shared.adopt(window, in: windowScene)
`;

const CATALYST_OFF = ":mac_catalyst_enabled => false";
const TARGET_LINE = `  use_expo_modules!
`;
// The Mac's models run in the installed Ollama, so the in-process engine and its packages stay out of this build.
const MAC_TARGET_LINE = `  use_expo_modules!(exclude: ['on-device-llm'])
`;
const REPAIR_PHASE = `  script_phase :name => 'Repair the prebuilt Mac frameworks',
    :script => '[ "$PLATFORM_NAME" != macosx ] || "$SRCROOT/${MODULE_PATH}/scripts/repair-frameworks.sh" "$PODS_XCFRAMEWORKS_BUILD_DIR"',
    :execution_position => :before_compile,
    :always_out_of_date => '1'
`;

// Read by metro.config.js when Xcode bundles the JavaScript.
const BUNDLE_ENV = `[ "$PLATFORM_NAME" != macosx ] || export EXPO_PUBLIC_MAC=1
`;

function replaceOnce(contents, from, to) {
  if (contents.split(from).length !== 2) {
    throw new Error(
      `mac-shell: "${from.trim().split("\n")[0]}" is not in the generated project exactly once. Run "EXPO_PUBLIC_MAC=1 pnpm prebuild --clean"`,
    );
  }
  return contents.replace(from, () => to);
}

function withMacDelegate(config) {
  return withAppDelegate(config, (delegateConfig) => {
    let contents = delegateConfig.modResults.contents;
    if (contents.includes("import MacShell")) return delegateConfig;
    contents = replaceOnce(
      contents,
      IMPORT,
      `${IMPORT}internal import MacShell
`,
    );
    contents = replaceOnce(
      contents,
      FACTORY_LINE,
      FACTORY_LINE + SURFACE_BLOCK,
    );
    contents = replaceOnce(
      contents,
      LINKING_ANCHOR,
      DELEGATE_METHODS + LINKING_ANCHOR,
    );
    delegateConfig.modResults.contents = replaceOnce(
      contents,
      START_LINE,
      REOPEN_LINE + START_LINE + ADOPT_LINE,
    );
    return delegateConfig;
  });
}

function withMacInfo(config) {
  return withInfoPlist(config, (plistConfig) => {
    const plist = plistConfig.modResults;
    plist.UIApplicationSceneManifest.UIApplicationSupportsMultipleScenes = true;
    plist.LSApplicationCategoryType = "public.app-category.productivity";
    // A Catalyst app lets the system end it unseen; a reply or a download may still be running with the window closed.
    plist.NSSupportsAutomaticTermination = false;
    plist.NSSupportsSuddenTermination = false;
    // Asking whether the Ollama app is here, and opening it after a click.
    plist.LSApplicationQueriesSchemes = [
      ...new Set([...(plist.LSApplicationQueriesSchemes ?? []), "ollama"]),
    ];
    return plistConfig;
  });
}

function withMacProject(config) {
  return withXcodeProject(config, (projectConfig) => {
    const configurations =
      projectConfig.modResults.pbxXCBuildConfigurationSection();
    for (const { buildSettings } of Object.values(configurations)) {
      if (!buildSettings?.PRODUCT_BUNDLE_IDENTIFIER) continue;
      Object.assign(buildSettings, {
        SUPPORTS_MACCATALYST: "YES",
        DERIVE_MACCATALYST_PRODUCT_BUNDLE_IDENTIFIER: "NO",
        TARGETED_DEVICE_FAMILY: DEVICE_FAMILY,
        IPHONEOS_DEPLOYMENT_TARGET: DEPLOYMENT_TARGET,
        '"CODE_SIGN_ENTITLEMENTS[sdk=macosx*]"': `"${MODULE_PATH}/QuockMac.entitlements"`,
      });
    }
    return projectConfig;
  });
}

function withMacPods(config) {
  return withPodfile(config, (podfileConfig) => {
    const contents = podfileConfig.modResults.contents;
    if (contents.includes("repair-frameworks.sh")) return podfileConfig;
    podfileConfig.modResults.contents = replaceOnce(
      replaceOnce(contents, CATALYST_OFF, ":mac_catalyst_enabled => true"),
      TARGET_LINE,
      MAC_TARGET_LINE + REPAIR_PHASE,
    );
    return podfileConfig;
  });
}

function withMacBundle(config) {
  return withDangerousMod(config, [
    "ios",
    (bundleConfig) => {
      const file = path.join(bundleConfig.modRequest.platformProjectRoot, ".xcode.env");
      const contents = fs.readFileSync(file, "utf8");
      if (!contents.includes(BUNDLE_ENV)) fs.writeFileSync(file, `${contents.trimEnd()}\n${BUNDLE_ENV}`);
      return bundleConfig;
    },
  ]);
}

// The Mac App Store forbids an app that updates itself, and the updates client ends this one on its second launch.
function withoutUpdates(config) {
  return withExpoPlist(config, (plistConfig) => {
    plistConfig.modResults.EXUpdatesEnabled = false;
    return plistConfig;
  });
}

module.exports = function withMacShell(config) {
  if (process.env.EXPO_PUBLIC_MAC !== "1") return config;
  return [
    withMacDelegate,
    withMacInfo,
    withMacProject,
    withMacPods,
    withMacBundle,
    withoutUpdates,
  ].reduce((current, plugin) => plugin(current), config);
};
