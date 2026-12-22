import ExpoModulesCore
import UIKit

struct ContextMenuItem: Decodable {
  let id: String
  let title: String
  let symbol: String?
  let isDestructive: Bool?
}

class ContextMenuView: ExpoView, UIContextMenuInteractionDelegate {
  let onItemPress = EventDispatcher()

  var cornerRadius: CGFloat = 0
  private var items: [ContextMenuItem] = []
  private var interaction: UIContextMenuInteraction?
  // While the menu is the tap's primary action, the long-press interaction stays out of the way.
  private var isPrimary = false
  private let tapButton = UIButton(type: .custom)

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    tapButton.backgroundColor = .clear
    tapButton.showsMenuAsPrimaryAction = true
    tapButton.isPointerInteractionEnabled = true
    tapButton.isHidden = true
    addSubview(tapButton)
    let context = UIContextMenuInteraction(delegate: self)
    addInteraction(context)
    interaction = context
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    // React inserts its children by index, so the tap layer is lifted back above them on every pass.
    tapButton.frame = bounds
    bringSubviewToFront(tapButton)
    // The tap layer is the element UI tests find, so it answers to the view's testID.
    tapButton.accessibilityIdentifier = accessibilityIdentifier
  }

  func apply(itemsJson: String) {
    guard let data = itemsJson.data(using: .utf8) else { return }
    do {
      items = try JSONDecoder().decode([ContextMenuItem].self, from: data)
    } catch {
      NSLog("ContextMenu: bad items: %@", String(describing: error))
      return
    }
    tapButton.menu = buildMenu()
  }

  // The tap layer covers the children, so it is the element VoiceOver lands on and must carry their name.
  func setMenuLabel(_ value: String?) {
    tapButton.accessibilityLabel = value
  }

  func setPrimary(_ value: Bool) {
    tapButton.isHidden = !value
    isPrimary = value
  }

  // Destructive items sit apart in their own inline group, as the design draws Delete Chat.
  private func buildMenu() -> UIMenu {
    func action(_ item: ContextMenuItem) -> UIAction {
      UIAction(
        title: item.title,
        image: item.symbol.flatMap { UIImage(systemName: $0) },
        attributes: item.isDestructive == true ? .destructive : []
      ) { [weak self] _ in
        self?.onItemPress(["id": item.id])
      }
    }
    let plain = items.filter { $0.isDestructive != true }.map(action)
    let destructive = items.filter { $0.isDestructive == true }.map(action)
    var children: [UIMenuElement] = plain
    if !destructive.isEmpty {
      children.append(UIMenu(options: .displayInline, children: destructive))
    }
    return UIMenu(children: children)
  }

  func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction, configurationForMenuAtLocation location: CGPoint
  ) -> UIContextMenuConfiguration? {
    if isPrimary { return nil }
    return UIContextMenuConfiguration(identifier: nil, previewProvider: nil) { [weak self] _ in
      self?.buildMenu()
    }
  }

  private func targetedPreview() -> UITargetedPreview {
    let parameters = UIPreviewParameters()
    parameters.backgroundColor = .clear
    parameters.visiblePath = UIBezierPath(roundedRect: bounds, cornerRadius: cornerRadius)
    return UITargetedPreview(view: self, parameters: parameters)
  }

  func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction,
    previewForHighlightingMenuWithConfiguration configuration: UIContextMenuConfiguration
  ) -> UITargetedPreview? {
    targetedPreview()
  }

  func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction,
    previewForDismissingMenuWithConfiguration configuration: UIContextMenuConfiguration
  ) -> UITargetedPreview? {
    targetedPreview()
  }
}
