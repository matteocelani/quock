import UIKit

// The parts of a Mac window React Native does not draw. Each window keeps one React surface; the main one lies over an
// empty split view, which gives the system's sidebar material, its toggle and the toolbar that follows its edge.
public final class MacShell: NSObject {
  public static let shared = MacShell()
  static let settingsActivity = "com.matteocelani.quock.settings"
  static let settingsSurface = "MacSettings"
  static let settingsToolbar = "settings"
  private static let frameKey = "MacShell.mainWindowFrame"
  private static let sidebarKey = "MacShell.isSidebarWanted"

  // Set by the app delegate, the only one that knows React Native's factory.
  public var makeSurface: ((String) -> UIView)?
  var onEvent: ((String, [String: Any]) -> Void)?
  var menuGroups: [MacMenuGroup] = []
  var toolbarState = MacToolbarState()
  // Kept while its window is closed: the page opens again as it was, and the menu bar still has who answers it.
  private(set) var mainWindow: MacMainController?
  // Kept past the window and the launch: the sidebar opens again as it was left.
  var isSidebarWanted = UserDefaults.standard.object(forKey: MacShell.sidebarKey) as? Bool ?? true {
    didSet { UserDefaults.standard.set(isSidebarWanted, forKey: Self.sidebarKey) }
  }
  // Before the first run is over there is no sidebar to open with.
  var isSidebarKnown: Bool { UserDefaults.standard.object(forKey: Self.sidebarKey) != nil }
  var isOpeningSettings = false
  // "main", "settings", or "none" while Quock runs without a window.
  private(set) var front = "main" {
    didSet {
      let settings = MacSettingsSceneDelegate.current == nil ? [] : ["settings"]
      onEvent?("onWindow", ["front": front, "open": (isMainOpen ? ["main"] : []) + settings])
    }
  }
  private var isMainOpen = false
  private var onMainInFront: (() -> Void)?
  // UIKit calls an app active behind the others too, so AppKit says which app is in front. One just opened is.
  private(set) var isFront = true {
    didSet { onEvent?("onFront", ["isFront": isFront]) }
  }
  // In the window, for what opens at a click; nil when the last order came from the toolbar or the menu bar.
  var lastPress: CGPoint?

  override private init() {
    super.init()
    #if targetEnvironment(macCatalyst)
      watchWindows()
    #endif
  }

  private func watchWindows() {
    let center = NotificationCenter.default
    // UIKit keeps a key window for each scene and says nothing on a change between two, so AppKit's word is taken.
    let cameToFront = Notification.Name("NSWindowDidBecomeKeyNotification")
    center.addObserver(self, selector: #selector(windowCame(_:)), name: cameToFront, object: nil)
    center.addObserver(self, selector: #selector(windowWent), name: UIScene.didDisconnectNotification, object: nil)
    for (name, isFront) in [("NSApplicationDidBecomeActiveNotification", true), ("NSApplicationDidResignActiveNotification", false)] {
      center.addObserver(forName: Notification.Name(name), object: nil, queue: .main) { [weak self] _ in
        self?.isFront = isFront
      }
    }
  }

  // Menus act on the window in front, and JS has to know which that is.
  @objc private func windowCame(_ note: Notification) {
    guard let window = note.object as? NSObject, let surface = surface(of: window) else { return }
    front = surface
    guard front == "main", let next = onMainInFront else { return }
    onMainInFront = nil
    // A window just opened has its toolbar from the next turn on.
    DispatchQueue.main.async(execute: next)
  }

  // "main" or "settings" for an AppKit window; nil for alerts and the system's panels, which have no toolbar.
  func surface(of window: NSObject) -> String? {
    #if targetEnvironment(macCatalyst)
      guard let toolbar = window.value(forKey: "toolbar") as? NSToolbar else { return nil }
      return toolbar.identifier == Self.settingsToolbar ? "settings" : "main"
    #else
      return nil
    #endif
  }

  @objc private func windowWent() {
    // The scene's own delegate lets go of its window in the same turn.
    DispatchQueue.main.async {
      // The app delegate holds the closed window until the next one opens, and the page has to be free for that one.
      if let window = self.mainWindow?.viewIfLoaded?.window, window.windowScene == nil { window.rootViewController = nil }
      self.isMainOpen = UIApplication.shared.connectedScenes.contains {
        ($0 as? UIWindowScene)?.windows.contains { $0.rootViewController is MacMainController } == true
      }
      self.front = self.isMainOpen ? "main" : MacSettingsSceneDelegate.current == nil ? "none" : "settings"
    }
  }

  func send(_ command: String) {
    lastPress = nil
    onEvent?("onCommand", ["id": command])
  }

  // MARK: Windows

  // The system gives a session made from a click no configuration name, so the Settings one carries its own mark.
  static let settingsMark: [String: Any] = ["surface": settingsSurface]

  private func isSettings(_ session: UISceneSession) -> Bool {
    session.userInfo?["surface"] as? String == Self.settingsSurface
  }

  public func configuration(for session: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration? {
    let isAsked = options.userActivities.contains { $0.activityType == Self.settingsActivity }
    guard isAsked || isSettings(session) else { return nil }
    let configuration = UISceneConfiguration(name: Self.settingsSurface, sessionRole: session.role)
    configuration.delegateClass = MacSettingsSceneDelegate.self
    return configuration
  }

  // False at launch. Later the page of the closed window moves into the new one: a second React root would share the
  // router with the first.
  public func reopen(_ window: UIWindow, in scene: UIWindowScene) -> Bool {
    guard let main = mainWindow, main.viewIfLoaded?.window?.windowScene == nil else { return false }
    main.viewIfLoaded?.window?.rootViewController = nil
    main.isToolbarFilling = !toolbarState.isBare
    furnish(window, in: scene, with: main)
    window.makeKeyAndVisible()
    main.applyToolbarState()
    return true
  }

  // Called once React Native has put its root view in the window.
  public func adopt(_ window: UIWindow, in scene: UIWindowScene) {
    guard let react = window.rootViewController else { return }
    furnish(window, in: scene, with: MacMainController(react: react))
  }

  private func furnish(_ window: UIWindow, in scene: UIWindowScene, with main: MacMainController) {
    #if targetEnvironment(macCatalyst)
      window.rootViewController = main
      mainWindow = main
      let presses = MacPressTracker()
      presses.cancelsTouchesInView = false
      window.addGestureRecognizer(presses)
      scene.sizeRestrictions?.minimumSize = MacMetrics.minimumSize
      scene.title = toolbarState.title
      if let titlebar = scene.titlebar {
        // Toolbars of one name are kept in step, a closed window's too, and a change under both can end the app.
        let toolbar = NSToolbar(identifier: "main-\(UUID().uuidString)")
        toolbar.delegate = main
        toolbar.displayMode = .iconOnly
        titlebar.toolbar = toolbar
        titlebar.toolbarStyle = .unified
        titlebar.separatorStyle = .none
      }
      place(scene)
      isMainOpen = true
      // It took the keyboard before it was ours.
      front = "main"
    #endif
  }

  #if targetEnvironment(macCatalyst)
    // The system restores a window only when the person lets it, so the last place is kept here too.
    private func place(_ scene: UIWindowScene) {
      var frame = CGRect.null
      if let saved = UserDefaults.standard.string(forKey: Self.frameKey) {
        frame = NSCoder.cgRect(for: saved)
      }
      if frame.width < MacMetrics.minimumSize.width || frame.height < MacMetrics.minimumSize.height {
        let screen = scene.screen.bounds.size
        let size = MacMetrics.firstSize
        frame = CGRect(
          x: max(0, (screen.width - size.width) / 2), y: max(0, (screen.height - size.height) / 2),
          width: size.width, height: size.height)
      }
      scene.requestGeometryUpdate(.Mac(systemFrame: frame))
      for name in [UIScene.willDeactivateNotification, UIScene.didEnterBackgroundNotification] {
        // The window of before is gone, and its watch with it.
        NotificationCenter.default.removeObserver(self, name: name, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(savePlace(_:)), name: name, object: scene)
      }
    }

    @objc private func savePlace(_ note: Notification) {
      guard let scene = note.object as? UIWindowScene else { return }
      let frame = scene.effectiveGeometry.systemFrame
      guard !scene.isFullScreen, frame.width >= MacMetrics.minimumSize.width else { return }
      UserDefaults.standard.set(NSCoder.string(for: frame), forKey: Self.frameKey)
    }
  #endif

  func openSettings() {
    // A second request before the window is up would open a second one.
    guard !isOpeningSettings else { return }
    isOpeningSettings = MacSettingsSceneDelegate.current == nil
    let session = UIApplication.shared.openSessions.first(where: isSettings)
    UIApplication.shared.requestSceneSessionActivation(
      session, userActivity: NSUserActivity(activityType: Self.settingsActivity), options: nil
    ) { error in
      self.isOpeningSettings = false
      NSLog("MacShell: Settings did not open: %@", String(describing: error))
    }
  }

  func closeSettings() {
    guard let session = MacSettingsSceneDelegate.current?.window?.windowScene?.session else { return }
    UIApplication.shared.requestSceneSessionDestruction(session, options: nil) { error in
      NSLog("MacShell: Settings did not close: %@", String(describing: error))
    }
  }

  func openMain(then next: (() -> Void)? = nil) {
    onMainInFront = next
    let session = UIApplication.shared.openSessions.first { !isSettings($0) }
    UIApplication.shared.requestSceneSessionActivation(session, userActivity: nil, options: nil) { error in
      NSLog("MacShell: the main window did not open: %@", String(describing: error))
    }
  }

  // MARK: Menu bar

  func setMenus(_ groups: [MacMenuGroup]) {
    menuGroups = groups
    UIMenuSystem.main.setNeedsRebuild()
  }

  // The id of the menu bar's command on this key, or nil while it is off.
  func enabledCommand(key: String, modifiers: [String]) -> String? {
    menuGroups.lazy.flatMap(\.items).compactMap { $0.enabledId(key: key, modifiers: modifiers) }.first
  }

  private static let systemMenus: [String: UIMenu.Identifier] = [
    "app": .application, "file": .file, "edit": .edit, "view": .view, "window": .window, "help": .help,
  ]

  public func build(_ builder: UIMenuBuilder) {
    #if targetEnvironment(macCatalyst)
      guard builder.system == .main else { return }
      // Quock has one main window, no documents and no rich text; its own commands replace the rest. Show Sidebar stays
      // the system's, which sends it to the window in front.
      let unused: [UIMenu.Identifier] = [.newScene, .document, .format, .find, .toolbar, .preferences]
      for menu in unused { builder.remove(menu: menu) }
      var lastOwn = UIMenu.Identifier.view
      for (index, group) in menuGroups.enumerated() {
        let children = group.items.enumerated().map { $1.command(at: "\(index).\($0)") }
        guard let system = Self.systemMenus[group.menu] else {
          let identifier = UIMenu.Identifier("quock.\(group.menu)")
          builder.insertSibling(
            UIMenu(title: group.title ?? "", identifier: identifier, children: children), afterMenu: lastOwn)
          lastOwn = identifier
          continue
        }
        let block = UIMenu(
          title: "", identifier: .init("quock.\(group.menu).\(index)"), options: .displayInline, children: children)
        if group.menu == "help" {
          // The system's own entry opens a Help book the app does not have.
          builder.replaceChildren(ofMenu: system) { _ in children }
        } else if group.menu == "app" {
          builder.insertSibling(block, afterMenu: .about)
        } else if group.isAtEnd == true {
          builder.insertChild(block, atEndOfMenu: system)
        } else {
          builder.insertChild(block, atStartOfMenu: system)
        }
      }
    #endif
  }
}

enum MacMetrics {
  static let firstSize = CGSize(width: 1080, height: 760)
  static let minimumSize = CGSize(width: 520, height: 440)
  static let sidebarMinimum: CGFloat = 200
  static let sidebarWidth: CGFloat = 240
  static let sidebarMaximum: CGFloat = 320
  static let sidebarInset: CGFloat = 8
  static let sidebarBesideFrom: CGFloat = 736
  static let dividerReach: CGFloat = 4
  static let sheetRetry: TimeInterval = 0.05
  static let settingsWidth: CGFloat = 560
  static let settingsHeight: CGFloat = 560
  // `mac-content` in src/lib/design/colors.cjs.
  static let page = UIColor { $0.userInterfaceStyle == .dark ? UIColor(white: 30 / 255, alpha: 1) : .white }
}
