// An app built with the iOS 27 SDK only launches on iOS 27 through a UIKit scene, and the project Expo SDK 55 generates
// has none. Expo SDK 57 brings its own (`ios.enableSceneSupport`): this plugin goes when the app moves past it.
const { withAppDelegate, withInfoPlist } = require("expo/config-plugins");

const MARKER = "// @quock/scene-lifecycle";

const START_BLOCK = `    window = UIWindow(frame: UIScreen.main.bounds)
    factory.startReactNative(
      withModuleName: "main",
      in: window,
      launchOptions: launchOptions)
`;
const KEEP_OPTIONS_BLOCK = `    self.launchOptions = launchOptions
`;
const WINDOW_PROPERTY = `  var window: UIWindow?
`;
const OPTIONS_PROPERTY = `  var launchOptions: [UIApplication.LaunchOptionsKey: Any]?
`;

// The window stays on the app delegate too, where React Native and Expo's modules look for it.
const SCENE_DELEGATE = `
${MARKER}
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  private var app: AppDelegate? { UIApplication.shared.delegate as? AppDelegate }

  func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
    guard let windowScene = scene as? UIWindowScene, let app else { return }
    let window = UIWindow(windowScene: windowScene)
    self.window = window
    app.window = window
    // A link that opens the closed app comes here alone. React Native looks for it in the launch options, and Expo's
    // router in what the app delegate was told before JavaScript starts.
    var launchOptions = app.launchOptions ?? [:]
    if let url = options.urlContexts.first?.url { launchOptions[.url] = url }
    self.scene(scene, openURLContexts: options.urlContexts)
    for userActivity in options.userActivities { self.scene(scene, continue: userActivity) }
    app.reactNativeFactory?.startReactNative(withModuleName: "main", in: window, launchOptions: launchOptions)
  }

  func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) {
    for context in contexts { _ = app?.application(UIApplication.shared, open: context.url, options: [:]) }
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    _ = app?.application(UIApplication.shared, continue: userActivity, restorationHandler: { _ in })
  }
}
`;

const SCENE_MANIFEST = {
  UIApplicationSupportsMultipleScenes: false,
  UISceneConfigurations: {
    UIWindowSceneSessionRoleApplication: [
      {
        UISceneConfigurationName: "Default",
        UISceneDelegateClassName: "$(PRODUCT_MODULE_NAME).SceneDelegate",
      },
    ],
  },
};

function replaceOnce(contents, from, to) {
  if (contents.split(from).length !== 2) {
    throw new Error(
      `scene-lifecycle: "${from.trim().split("\n")[0]}" is not in AppDelegate.swift exactly once. If ios/ was generated or edited earlier, run "pnpm prebuild --clean"; otherwise Expo's template is no longer the SDK 55 one`,
    );
  }
  return contents.replace(from, () => to);
}

function moveLaunchToScene(contents) {
  if (contents.includes(MARKER)) return contents;
  const withProperty = replaceOnce(
    contents,
    WINDOW_PROPERTY,
    WINDOW_PROPERTY + OPTIONS_PROPERTY,
  );
  return (
    replaceOnce(withProperty, START_BLOCK, KEEP_OPTIONS_BLOCK) + SCENE_DELEGATE
  );
}

module.exports = function withSceneLifecycle(config) {
  const withManifest = withInfoPlist(config, (plistConfig) => {
    plistConfig.modResults.UIApplicationSceneManifest = SCENE_MANIFEST;
    return plistConfig;
  });
  return withAppDelegate(withManifest, (delegateConfig) => {
    delegateConfig.modResults.contents = moveLaunchToScene(
      delegateConfig.modResults.contents,
    );
    return delegateConfig;
  });
};
