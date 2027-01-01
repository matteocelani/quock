import UIKit

// The parts of a Mac window React Native does not draw. Each window keeps one React surface; the main one lies over an
// empty split view, which gives the system's sidebar material, its toggle and the toolbar that follows its edge.
public final class MacShell: NSObject {
  public static let shared = MacShell()
  static let settingsActivity = "com.matteocelani.quock.settings"
  static let settingsSurface = "MacSettings"
  private static let frameKey = "MacShell.mainWindowFrame"

  // Set by the app delegate, the only one that knows React Native's factory.
  public var makeSurface: ((String) -> UIView)?
  var onEvent: ((String, [String: Any]) -> Void)?
  var menuGroups: [MacMenuGroup] = []
  var toolbarState = MacToolbarState()
  private(set) weak var mainWindow: MacMainController?
  // Kept past the window, which opens again as it was left.
  var isSidebarWanted = false
  var isOpeningSettings = false

  func send(_ command: String) {
    onEvent?("onCommand", ["id": command])
  }

  // MARK: Windows

  public func configuration(for session: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration? {
    let isSettings =
      options.userActivities.contains { $0.activityType == Self.settingsActivity }
      || session.configuration.name == Self.settingsSurface
    guard isSettings else { return nil }
    let configuration = UISceneConfiguration(name: Self.settingsSurface, sessionRole: session.role)
    configuration.delegateClass = MacSettingsSceneDelegate.self
    return configuration
  }

  // Called once React Native has put its root view in the window.
  public func adopt(_ window: UIWindow, in scene: UIWindowScene) {
    #if targetEnvironment(macCatalyst)
      guard let react = window.rootViewController else { return }
      let main = MacMainController(react: react)
      window.rootViewController = main
      mainWindow = main
      scene.sizeRestrictions?.minimumSize = MacMetrics.minimumSize
      scene.title = toolbarState.title
      if let titlebar = scene.titlebar {
        let toolbar = NSToolbar(identifier: "main")
        toolbar.delegate = main
        toolbar.displayMode = .iconOnly
        titlebar.toolbar = toolbar
        titlebar.toolbarStyle = .unified
        titlebar.separatorStyle = .none
      }
      place(scene)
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
    let session = UIApplication.shared.openSessions.first { $0.configuration.name == Self.settingsSurface }
    UIApplication.shared.requestSceneSessionActivation(
      session, userActivity: NSUserActivity(activityType: Self.settingsActivity), options: nil
    ) { error in
      self.isOpeningSettings = false
      NSLog("MacShell: Settings did not open: %@", String(describing: error))
    }
  }

  func openMain() {
    let session = UIApplication.shared.openSessions.first { $0.configuration.name != Self.settingsSurface }
    UIApplication.shared.requestSceneSessionActivation(session, userActivity: nil, options: nil) { error in
      NSLog("MacShell: the main window did not open: %@", String(describing: error))
    }
  }

  // MARK: Menu bar

  func setMenus(_ groups: [MacMenuGroup]) {
    menuGroups = groups
    UIMenuSystem.main.setNeedsRebuild()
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
        let children = group.items.map { $0.command() }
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
  static let sidebarBesideFrom: CGFloat = 736
  static let dividerReach: CGFloat = 4
  static let settingsWidth: CGFloat = 560
  static let settingsHeight: CGFloat = 560
  // `mac-content` in src/lib/design/colors.cjs.
  static let page = UIColor { $0.userInterfaceStyle == .dark ? UIColor(white: 30 / 255, alpha: 1) : .white }
}
