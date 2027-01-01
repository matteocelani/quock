import UIKit

// The Models window: its own React surface under a toolbar with the two lists and Add Model.
final class MacModelsSceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?
  static weak var current: MacModelsSceneDelegate?
  static var toolbarState = MacToolbarState()
  private var place: MacWindowPlace?

  func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
    guard let scene = scene as? UIWindowScene else { return }
    Self.current = self
    let window = MacShell.shared.furnish(.models, in: scene)
    window.rootViewController?.view.backgroundColor = MacMetrics.page
    self.window = window
    scene.title = "Models"
    #if targetEnvironment(macCatalyst)
      // Toolbars of one name are kept in step, a closed window's too, so each window's has its own.
      let toolbar = NSToolbar(identifier: "\(MacSideWindow.models.rawValue)-\(UUID().uuidString)")
      toolbar.delegate = self
      toolbar.displayMode = .iconOnly
      scene.titlebar?.toolbar = toolbar
      scene.titlebar?.toolbarStyle = .unified
      scene.titlebar?.separatorStyle = .none
    #endif
    place = MacWindowPlace(
      scene, key: "MacShell.modelsWindowFrame", first: MacMetrics.modelsFirstSize, minimum: MacMetrics.modelsMinimumSize)
    window.makeKeyAndVisible()
  }

  func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) { MacShell.shared.passOn(contexts) }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) { MacShell.shared.passOn(userActivity) }

  func sceneDidDisconnect(_ scene: UIScene) {
    window = nil
    if Self.current === self { Self.current = nil }
  }

  func applyToolbarState() {
    #if targetEnvironment(macCatalyst)
      guard let toolbar = window?.windowScene?.titlebar?.toolbar else { return }
      toolbar.showDefaultItems()
      for item in toolbar.items { dress(item) }
    #endif
  }
}

#if targetEnvironment(macCatalyst)
  extension MacModelsSceneDelegate: NSToolbarDelegate {
    private static let segments = NSToolbarItem.Identifier("quock.segments")

    func toolbarDefaultItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
      let state = Self.toolbarState
      return [.flexibleSpace] + (state.segments == nil ? [] : [Self.segments])
        + state.buttons.map { NSToolbarItem.Identifier($0.id ?? "") }
    }

    func toolbarAllowedItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
      toolbarDefaultItemIdentifiers(toolbar)
    }

    func toolbar(
      _ toolbar: NSToolbar, itemForItemIdentifier identifier: NSToolbarItem.Identifier,
      willBeInsertedIntoToolbar flag: Bool
    ) -> NSToolbarItem? {
      let item: NSToolbarItem
      if identifier == Self.segments {
        let titles = Self.toolbarState.segments?.items ?? []
        item = NSToolbarItemGroup(
          itemIdentifier: identifier, titles: titles, selectionMode: .selectOne, labels: titles, target: self,
          action: #selector(segmentChanged(_:)))
        item.autovalidates = false
      } else {
        item = NSToolbarItem(itemIdentifier: identifier)
        item.target = self
        item.action = #selector(buttonPressed(_:))
        item.isBordered = true
        item.autovalidates = false
      }
      dress(item)
      return item
    }

    private func dress(_ item: NSToolbarItem) {
      let state = Self.toolbarState
      if let group = item as? NSToolbarItemGroup, let segments = state.segments {
        group.setSelected(true, at: segments.selected)
        // Set on the parts too: the group draws them itself.
        for part in [group] + group.subitems {
          part.autovalidates = false
          part.isEnabled = segments.isDisabled != true
        }
      } else if let button = state.buttons.first(where: { $0.id == item.itemIdentifier.rawValue }) {
        item.dress(as: button)
      }
    }

    @objc private func buttonPressed(_ sender: NSToolbarItem) {
      MacShell.shared.send(sender.itemIdentifier.rawValue, from: .models)
    }

    @objc private func segmentChanged(_ sender: NSToolbarItemGroup) {
      MacShell.shared.onEvent?("onSegment", ["index": sender.selectedIndex])
    }
  }
#endif
