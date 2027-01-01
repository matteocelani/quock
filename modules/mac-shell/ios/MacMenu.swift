import UIKit

// One menu entry as JS describes it. The menu bar, the menu buttons and the context menus are all built from it.
struct MacMenuNode: Decodable {
  let id: String?
  let title: String?
  let subtitle: String?
  let symbol: String?
  let key: String?
  let modifiers: [String]?
  let isDisabled: Bool?
  let isChecked: Bool?
  let isDestructive: Bool?
  // A group shown in place between separators; without it, `children` open as a submenu.
  let isSection: Bool?
  let children: [MacMenuNode]?

  static func decode<T: Decodable>(_ json: String, as type: T.Type) -> T? {
    do {
      return try JSONDecoder().decode(type, from: Data(json.utf8))
    } catch {
      NSLog("MacShell: bad menu: %@", String(describing: error))
      return nil
    }
  }

  private var attributes: UIMenuElement.Attributes {
    var value: UIMenuElement.Attributes = []
    if isDisabled == true { value.insert(.disabled) }
    if isDestructive == true { value.insert(.destructive) }
    return value
  }

  private var flags: UIKeyModifierFlags {
    (modifiers ?? []).reduce(into: []) { flags, name in
      switch name {
      case "cmd": flags.insert(.command)
      case "shift": flags.insert(.shift)
      case "alt": flags.insert(.alternate)
      case "ctrl": flags.insert(.control)
      default: break
      }
    }
  }

  private var input: String? {
    switch key {
    case "delete": return "\u{8}"
    case "tab": return "\t"
    case let other: return other
    }
  }

  private func submenu(_ build: (MacMenuNode) -> UIMenuElement) -> UIMenu? {
    guard let children else { return nil }
    let options: UIMenu.Options = isSection == true ? .displayInline : []
    return UIMenu(title: title ?? "", options: options, children: children.map(build))
  }

  // Entries of the menu bar: a command, so it can carry a key and travel the responder chain.
  func command() -> UIMenuElement {
    if let menu = submenu({ $0.command() }) { return menu }
    let state: UIMenuElement.State = isChecked == true ? .on : .off
    guard let input else {
      let command = UICommand(
        title: title ?? "", action: #selector(UIApplication.quockRunCommand(_:)), propertyList: id ?? "",
        attributes: attributes, state: state)
      command.subtitle = subtitle
      return command
    }
    let command = UIKeyCommand(
      title: title ?? "", action: #selector(UIApplication.quockRunCommand(_:)), input: input, modifierFlags: flags,
      propertyList: id ?? "", attributes: attributes, state: state)
    command.subtitle = subtitle
    // A key held down runs its command once.
    if #available(iOS 26.0, *) { command.repeatBehavior = .nonRepeatable }
    return command
  }

  // Entries of a menu that opens in place, whose choice goes back to the view that owns it.
  func action(_ onPress: @escaping (String) -> Void) -> UIMenuElement {
    if let menu = submenu({ $0.action(onPress) }) { return menu }
    let image = symbol.flatMap { UIImage(systemName: $0) }
    return UIAction(
      title: title ?? "", subtitle: subtitle, image: image, attributes: attributes, state: isChecked == true ? .on : .off
    ) { _ in onPress(id ?? "") }
  }
}

// Where a group of commands goes in the menu bar. A `menu` the system does not have becomes a menu of its own.
struct MacMenuGroup: Decodable {
  let menu: String
  let title: String?
  let isAtEnd: Bool?
  let items: [MacMenuNode]
}

extension UIApplication {
  // The application closes every responder chain, so a menu command is found whatever has the focus.
  @objc func quockRunCommand(_ sender: Any?) {
    guard let id = (sender as? UICommand)?.propertyList as? String else { return }
    MacShell.shared.send(id)
  }
}
