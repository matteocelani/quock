import UIKit

// The parts of a Mac window React Native does not draw. Each window keeps one React surface; the main one lies over an
// empty split view, which gives the system's sidebar material, its toggle and the toolbar that follows its edge.
public final class MacShell: NSObject {
  public static let shared = MacShell()
  private static let sidebarKey = "MacShell.isSidebarWanted"

  // Set by the app delegate, the only one that knows React Native's factory.
  public var makeSurface: ((String) -> UIView)?
  var onEvent: ((String, [String: Any]) -> Void)?
  var menuGroups: [MacMenuGroup] = []
  private(set) var toolbarState = MacToolbarState()
  // False until the page has said what its toolbar holds, and with that whether this is the first run.
  private(set) var isToolbarKnown = false
  var isModelsWanted = false
  // Kept while its window is closed: the page opens again as it was, and the menu bar still has who answers it.
  private(set) var mainWindow: MacMainController?
  // Kept past the window and the launch: the sidebar opens again as it was left.
  var isSidebarWanted = UserDefaults.standard.object(forKey: MacShell.sidebarKey) as? Bool ?? true {
    didSet { UserDefaults.standard.set(isSidebarWanted, forKey: Self.sidebarKey) }
  }
  // Before the first run is over there is no sidebar to open with.
  var isSidebarKnown: Bool { UserDefaults.standard.object(forKey: Self.sidebarKey) != nil }
  var opening: Set<MacSideWindow> = []
  var areSurfacesNamed = false
  var waitingSurfaces: [() -> Void] = []
  // "main", a side window's name, or "none" while Quock runs without a window.
  private(set) var front = "main" {
    didSet { onEvent?("onWindow", windows) }
  }
  var windows: [String: Any] { ["front": front, "open": openWindows] }
  private(set) var isMainOpen = false
  var isMainOpening = false
  private var openWindows: [String] {
    (isMainOpen ? ["main"] : []) + MacSideWindow.allCases.filter(\.isOpen).map(\.rawValue)
  }
  private var mainPlace: MacWindowPlace?
  private var lastStyle = UIUserInterfaceStyle.unspecified
  var onMainInFront: (() -> Void)?
  // Each is in a window of its own, so the main window does not present them.
  var alertsOverMain = 0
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
    // A window is never a tab: the + of a tab bar, there where the person prefers tabs, would open a second main one.
    (NSClassFromString("NSWindow") as AnyObject?)?.setValue(false, forKey: "allowsAutomaticWindowTabbing")
    let center = NotificationCenter.default
    for name in [UIScene.willDeactivateNotification, UIScene.didEnterBackgroundNotification] {
      center.addObserver(self, selector: #selector(noteStyle(_:)), name: name, object: nil)
    }
    center.addObserver(self, selector: #selector(sayStyle(_:)), name: UIScene.willEnterForegroundNotification, object: nil)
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

  @objc private func noteStyle(_ note: Notification) {
    guard let window = (note.object as? UIWindowScene)?.windows.first else { return }
    lastStyle = window.overrideUserInterfaceStyle
  }

  // A locked screen puts the app in the background, where React Native drops a change of Light and Dark that UIKit still
  // draws: the system's own at sunset would leave JS in the old one. Said again, it is ignored if JS has it already.
  @objc private func sayStyle(_ note: Notification) {
    guard let window = (note.object as? UIWindowScene)?.windows.first else { return }
    NotificationCenter.default.post(
      name: Notification.Name("RCTUserInterfaceStyleDidChangeNotification"), object: window,
      userInfo: ["traitCollection": window.traitCollection])
  }

  // Quock's own Light or Dark. React Native gives it only to the windows there are when it is chosen, so a new one takes
  // it from the others, or from the last one that closed.
  func chosenStyle(besides scene: UIWindowScene) -> UIUserInterfaceStyle {
    let others = UIApplication.shared.connectedScenes.filter { $0 !== scene }.compactMap { $0 as? UIWindowScene }
    return others.lazy.compactMap(\.windows.first).first?.overrideUserInterfaceStyle ?? lastStyle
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

  // "main" or a side window's name for an AppKit window; nil for alerts and the system's panels, which have no toolbar.
  func surface(of window: NSObject) -> String? {
    #if targetEnvironment(macCatalyst)
      guard let toolbar = window.value(forKey: "toolbar") as? NSToolbar else { return nil }
      return MacSideWindow.allCases.first { toolbar.identifier.hasPrefix($0.rawValue) }?.rawValue ?? "main"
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
      // AppKit may have named the next window already.
      self.front = self.openWindows.contains(self.front) ? self.front : self.openWindows.first ?? "none"
    }
  }

  // `window` for a press in a side window's toolbar, which can come before that window is in front.
  func send(_ command: String, from window: MacSideWindow? = nil) {
    lastPress = nil
    var body = ["id": command]
    body["window"] = window?.rawValue
    onEvent?("onCommand", body)
  }

  // MARK: The main window

  func setToolbar(_ state: MacToolbarState) {
    toolbarState = state
    mainWindow?.followToolbarState()
    isToolbarKnown = true
    guard isModelsWanted else { return }
    isModelsWanted = false
    open(.models)
  }

  // False at launch. Later the page of the closed window moves into the new one: a second React root would share the
  // router with the first.
  public func reopen(_ window: UIWindow, in scene: UIWindowScene) -> Bool {
    guard let main = mainWindow, main.viewIfLoaded?.window?.windowScene == nil else { return false }
    main.viewIfLoaded?.window?.rootViewController = nil
    window.overrideUserInterfaceStyle = chosenStyle(besides: scene)
    main.isToolbarFilling = !toolbarState.isBare
    furnish(window, in: scene, with: main)
    window.makeKeyAndVisible()
    main.applyToolbarState()
    main.mendAfterReopening()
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
      mainPlace = MacWindowPlace(
        scene, key: "MacShell.mainWindowFrame", first: MacMetrics.firstSize, minimum: MacMetrics.minimumSize)
      isMainOpen = true
      isMainOpening = false
      // It took the keyboard before it was ours.
      front = "main"
    #endif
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
  // Long enough for React to bring back a sheet that was open.
  static let reopenSettle: TimeInterval = 0.5
  static let modelsFirstSize = CGSize(width: 760, height: 560)
  static let modelsMinimumSize = CGSize(width: 560, height: 400)
  static let profileDisc: CGFloat = 22
  static let profileLetter: CGFloat = 11
  static let settingsWidth: CGFloat = 560
  static let settingsHeight: CGFloat = 560
  // `fill-secondary` and `mac-content` in src/lib/design/colors.cjs.
  static let fillSecondary = UIColor {
    UIColor(red: 120 / 255, green: 120 / 255, blue: 128 / 255, alpha: $0.userInterfaceStyle == .dark ? 0.32 : 0.16)
  }
  static let page = UIColor { $0.userInterfaceStyle == .dark ? UIColor(white: 30 / 255, alpha: 1) : .white }
}
