import UIKit

// The Settings window: its own React surface, and its panes as the toolbar of a preferences window.
final class MacSettingsSceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?
  static weak var current: MacSettingsSceneDelegate?
  static var panes: [MacMenuNode] = []
  static var selectedPane = ""

  func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
    MacShell.shared.isOpeningSettings = false
    guard let scene = scene as? UIWindowScene, let surface = MacShell.shared.makeSurface?(MacShell.settingsSurface) else { return }
    session.userInfo = MacShell.settingsMark
    Self.current = self
    let window = UIWindow(windowScene: scene)
    let controller = UIViewController()
    controller.view = surface
    window.rootViewController = controller
    self.window = window
    #if targetEnvironment(macCatalyst)
      let toolbar = NSToolbar(identifier: MacShell.settingsToolbar)
      toolbar.delegate = self
      toolbar.displayMode = .iconAndLabel
      scene.titlebar?.toolbar = toolbar
      scene.titlebar?.toolbarStyle = .preference
      scene.sizeRestrictions?.allowsFullScreen = false
      scene.windowingBehaviors?.isMiniaturizable = false
    #endif
    setHeight(MacMetrics.settingsHeight)
    window.makeKeyAndVisible()
    applyPanes()
  }

  func sceneDidDisconnect(_ scene: UIScene) {
    window = nil
    if Self.current === self { Self.current = nil }
  }

  // The window follows its pane; equal limits keep it from being resized by hand.
  func setHeight(_ height: CGFloat) {
    let size = CGSize(width: MacMetrics.settingsWidth, height: height)
    window?.windowScene?.sizeRestrictions?.minimumSize = size
    window?.windowScene?.sizeRestrictions?.maximumSize = size
  }

  func applyPanes() {
    #if targetEnvironment(macCatalyst)
      guard let scene = window?.windowScene, let toolbar = scene.titlebar?.toolbar else { return }
      scene.title = Self.panes.first { $0.id == Self.selectedPane }?.title ?? "Settings"
      let wanted = toolbarDefaultItemIdentifiers(toolbar)
      if toolbar.items.map(\.itemIdentifier) != wanted {
        while !toolbar.items.isEmpty { toolbar.removeItem(at: 0) }
        for (index, identifier) in wanted.enumerated() { toolbar.insertItem(withItemIdentifier: identifier, at: index) }
      }
      toolbar.selectedItemIdentifier = NSToolbarItem.Identifier(Self.selectedPane)
    #endif
  }
}

#if targetEnvironment(macCatalyst)
  extension MacSettingsSceneDelegate: NSToolbarDelegate {
    func toolbarDefaultItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
      Self.panes.map { NSToolbarItem.Identifier($0.id ?? "") }
    }

    func toolbarAllowedItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
      toolbarDefaultItemIdentifiers(toolbar)
    }

    func toolbarSelectableItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
      toolbarDefaultItemIdentifiers(toolbar)
    }

    func toolbar(
      _ toolbar: NSToolbar, itemForItemIdentifier identifier: NSToolbarItem.Identifier,
      willBeInsertedIntoToolbar flag: Bool
    ) -> NSToolbarItem? {
      guard let pane = Self.panes.first(where: { $0.id == identifier.rawValue }) else { return nil }
      let item = NSToolbarItem(itemIdentifier: identifier)
      item.label = pane.title ?? ""
      item.image = pane.symbol.flatMap { UIImage(systemName: $0) }
      item.target = self
      item.action = #selector(panePressed(_:))
      return item
    }

    @objc private func panePressed(_ sender: NSToolbarItem) {
      MacShell.shared.onEvent?("onPane", ["id": sender.itemIdentifier.rawValue])
    }
  }
#endif
