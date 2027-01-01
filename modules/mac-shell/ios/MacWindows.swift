import UIKit

// The windows beside the main one. Each is a scene with a React surface of its own, and there is one of each.
enum MacSideWindow: String, CaseIterable {
  case models, settings

  // The name JS registers its surface under.
  var surface: String {
    switch self {
    case .models: return "MacModels"
    case .settings: return "MacSettings"
    }
  }

  var activity: String { "com.matteocelani.quock.\(rawValue)" }

  // The system gives a session made from a click no configuration name, so each carries its own mark.
  var mark: [String: Any] { ["surface": surface] }

  static func of(_ session: UISceneSession) -> MacSideWindow? {
    allCases.first { session.userInfo?["surface"] as? String == $0.surface }
  }

  var scene: UIWindowScene? {
    switch self {
    case .models: return MacModelsSceneDelegate.current?.window?.windowScene
    case .settings: return MacSettingsSceneDelegate.current?.window?.windowScene
    }
  }

  var isOpen: Bool { scene != nil }
}

extension MacShell {
  public func configuration(for session: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration? {
    let asked = MacSideWindow.allCases.first { window in
      options.userActivities.contains { $0.activityType == window.activity }
    }
    guard let window = asked ?? MacSideWindow.of(session) else { return nil }
    let configuration = UISceneConfiguration(name: window.surface, sessionRole: session.role)
    switch window {
    case .models: configuration.delegateClass = MacModelsSceneDelegate.self
    case .settings: configuration.delegateClass = MacSettingsSceneDelegate.self
    }
    return configuration
  }

  // A window on its own even where the system gathers new ones as tabs, as it does by default in full screen.
  private var onItsOwn: UIScene.ActivationRequestOptions {
    let options = UIScene.ActivationRequestOptions()
    #if targetEnvironment(macCatalyst)
      options.collectionJoinBehavior = .disallowed
    #endif
    return options
  }

  func open(_ window: MacSideWindow) {
    // The first run has one window. A link can ask before the page has said whether this is one.
    if window == .models && toolbarState.isBare {
      isModelsWanted = !isToolbarKnown
      return
    }
    // A second request before the window is up would open a second one.
    guard !opening.contains(window) else { return }
    if !window.isOpen { opening.insert(window) }
    let session = UIApplication.shared.openSessions.first { MacSideWindow.of($0) == window }
    UIApplication.shared.requestSceneSessionActivation(
      session, userActivity: NSUserActivity(activityType: window.activity), options: onItsOwn
    ) { error in
      self.opening.remove(window)
      NSLog("MacShell: %@ did not open: %@", window.surface, String(describing: error))
    }
  }

  func close(_ window: MacSideWindow) {
    guard let session = window.scene?.session else { return }
    UIApplication.shared.requestSceneSessionDestruction(session, options: nil) { error in
      NSLog("MacShell: %@ did not close: %@", window.surface, String(describing: error))
    }
  }

  func openMain(then next: (() -> Void)? = nil) {
    // The newest one asked: a plain request does not take its place.
    if let next { onMainInFront = next }
    // A second request before the window is up would open a second one.
    guard isMainOpen || !isMainOpening else { return }
    isMainOpening = !isMainOpen
    // The menu bar has a session too, which no window opens from.
    let session = UIApplication.shared.openSessions.first { $0.role == .windowApplication && MacSideWindow.of($0) == nil }
    UIApplication.shared.requestSceneSessionActivation(session, userActivity: nil, options: onItsOwn) { error in
      self.isMainOpening = false
      self.onMainInFront = nil
      NSLog("MacShell: the main window did not open: %@", String(describing: error))
    }
  }

  // Puts a side window's page in it. At launch the system may bring one back before the main window, or without it, and
  // only the main window's page starts JS and names the others' surfaces.
  func furnish(_ window: MacSideWindow, in scene: UIWindowScene) -> UIWindow {
    opening.remove(window)
    scene.session.userInfo = window.mark
    // A link or a file belongs to the main window.
    scene.activationConditions.canActivateForTargetContentIdentifierPredicate = NSPredicate(value: false)
    let view = UIWindow(windowScene: scene)
    view.overrideUserInterfaceStyle = chosenStyle(besides: scene)
    let controller = UIViewController()
    view.rootViewController = controller
    whenSurfacesAreNamed { [weak self, weak controller] in
      guard let controller, let surface = self?.makeSurface?(window.surface) else { return }
      self?.mainWindow?.dropSplash()
      surface.frame = controller.view.bounds
      surface.autoresizingMask = [.flexibleWidth, .flexibleHeight]
      controller.view.addSubview(surface)
    }
    DispatchQueue.main.async { if self.mainWindow == nil { self.openMain() } }
    return view
  }

  // What the system brings to a side window all the same.
  func passOn(_ contexts: Set<UIOpenURLContext>) {
    guard !contexts.isEmpty else { return }
    let app = UIApplication.shared
    for context in contexts { _ = app.delegate?.application?(app, open: context.url, options: [:]) }
    openMain()
  }

  func passOn(_ activity: NSUserActivity) {
    // Each side window is opened with an activity of its own, and gets it again when it is brought forward.
    guard !MacSideWindow.allCases.contains(where: { $0.activity == activity.activityType }) else { return }
    let app = UIApplication.shared
    _ = app.delegate?.application?(app, continue: activity, restorationHandler: { _ in })
    openMain()
  }

  private func whenSurfacesAreNamed(_ run: @escaping () -> Void) {
    if areSurfacesNamed { run() } else { waitingSurfaces.append(run) }
  }

  func surfacesAreNamed() {
    areSurfacesNamed = true
    waitingSurfaces.forEach { $0() }
    waitingSurfaces = []
  }
}

// Where a window stood last. The system restores a window only when the person lets it, so its place is kept here too.
final class MacWindowPlace: NSObject {
  private let key: String
  private let minimum: CGSize

  init(_ scene: UIWindowScene, key: String, first: CGSize, minimum: CGSize) {
    self.key = key
    self.minimum = minimum
    super.init()
    scene.sizeRestrictions?.minimumSize = minimum
    #if targetEnvironment(macCatalyst)
      var frame = UserDefaults.standard.string(forKey: key).map(NSCoder.cgRect(for:)) ?? .null
      if frame.width < minimum.width || frame.height < minimum.height {
        let screen = scene.screen.bounds.size
        frame = CGRect(
          x: max(0, (screen.width - first.width) / 2), y: max(0, (screen.height - first.height) / 2),
          width: first.width, height: first.height)
      }
      scene.requestGeometryUpdate(.Mac(systemFrame: frame))
      for name in [UIScene.willDeactivateNotification, UIScene.didEnterBackgroundNotification] {
        NotificationCenter.default.addObserver(self, selector: #selector(save(_:)), name: name, object: scene)
      }
    #endif
  }

  #if targetEnvironment(macCatalyst)
    @objc private func save(_ note: Notification) {
      guard let scene = note.object as? UIWindowScene else { return }
      let frame = scene.effectiveGeometry.systemFrame
      guard !scene.isFullScreen, frame.width >= minimum.width else { return }
      UserDefaults.standard.set(NSCoder.string(for: frame), forKey: key)
    }
  #endif
}
