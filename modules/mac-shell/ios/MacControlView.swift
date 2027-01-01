import ExpoModulesCore
import UIKit

// A control React draws and UIKit operates: a clear button over the children that opens a native menu, or a plain
// tooltip and a right-click menu over them.
final class MacControlView: ExpoView, UIContextMenuInteractionDelegate {
  let onItemPress = EventDispatcher()
  let onHover = EventDispatcher()
  let onContextMenu = EventDispatcher()

  private let button = UIButton(type: .custom)
  private var tip: UIToolTipInteraction?
  private var menuItems: [MacMenuNode] = []
  private var contextItems: [MacMenuNode] = []
  private lazy var context = UIContextMenuInteraction(delegate: self)

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    button.showsMenuAsPrimaryAction = true
    button.isHidden = true
    // Filled as it opens: a menu replaced while it is open closes under the pointer, and a download changes it often.
    button.menu = UIMenu(children: [
      UIDeferredMenuElement.uncached { [weak self] fill in
        fill((self?.menuItems ?? []).map { $0.action { self?.onItemPress(["id": $0]) } })
      }
    ])
    addSubview(button)
    addGestureRecognizer(UIHoverGestureRecognizer(target: self, action: #selector(hovered(_:))))
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    button.frame = bounds
    bringSubviewToFront(button)
    button.accessibilityIdentifier = accessibilityIdentifier
    button.accessibilityLabel = accessibilityLabel
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window == nil { postContextMenu(isOpen: false) }
  }

  func setMenu(_ json: String?) {
    guard let json, let items = MacMenuNode.decode(json, as: [MacMenuNode].self) else {
      button.isHidden = true
      return
    }
    menuItems = items
    button.isHidden = false
  }

  func setContextMenu(_ json: String?) {
    contextItems = json.flatMap { MacMenuNode.decode($0, as: [MacMenuNode].self) } ?? []
    if contextItems.isEmpty { removeInteraction(context) } else if context.view == nil { addInteraction(context) }
  }

  func setTooltip(_ text: String?) {
    if let tip { removeInteraction(tip) }
    tip = text.map { UIToolTipInteraction(defaultToolTip: $0) }
    if let tip { addInteraction(tip) }
  }

  func setDisabled(_ isDisabled: Bool) {
    button.isEnabled = !isDisabled
  }

  func openMenu() {
    if #available(iOS 17.4, *) { button.performPrimaryAction() }
  }

  @objc private func hovered(_ recognizer: UIHoverGestureRecognizer) {
    switch recognizer.state {
    case .began: onHover(["isHovered": true])
    case .ended, .cancelled: onHover(["isHovered": false])
    default: break
    }
  }

  func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction, configurationForMenuAtLocation location: CGPoint
  ) -> UIContextMenuConfiguration? {
    MacShell.shared.lastPress = convert(location, to: nil)
    clearSelection(at: location)
    postContextMenu(isOpen: true)
    let items = contextItems
    return UIContextMenuConfiguration(identifier: nil, previewProvider: nil) { [weak self] _ in
      UIMenu(children: items.map { $0.action { self?.onItemPress(["id": $0]) } })
    }
  }

  func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction, willDisplayMenuFor configuration: UIContextMenuConfiguration,
    animator: UIContextMenuInteractionAnimating?
  ) {
    onContextMenu(["isOpen": true])
  }

  func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction, willEndFor configuration: UIContextMenuConfiguration,
    animator: UIContextMenuInteractionAnimating?
  ) {
    onContextMenu(["isOpen": false])
    postContextMenu(isOpen: false)
  }

  // While a field that takes pictures has the focus, macOS adds a nearby iPad's camera to every context menu. The
  // composer listens, in a module this one does not import, and takes none until this menu has closed.
  private func postContextMenu(isOpen: Bool) {
    NotificationCenter.default.post(name: Notification.Name("quock.contextMenu"), object: self, userInfo: ["isOpen": isOpen])
  }

  // A right click marks the word under it, though this menu acts on the whole reply. The mark lands after this call.
  private func clearSelection(at point: CGPoint) {
    var view = hitTest(point, with: nil)
    while let current = view, current !== self, !(current is UITextView) { view = current.superview }
    guard let text = view as? UITextView, !text.isEditable else { return }
    DispatchQueue.main.async { text.selectedTextRange = nil }
  }
}
