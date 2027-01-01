import UIKit

// One menu entry as JS describes it. The menu bar, the menu buttons and the context menus are all built from it.
struct MacMenuNode: Decodable, Equatable {
  let id: String?
  let title: String?
  let subtitle: String?
  let symbol: String?
  // Drawn in a disc in place of a symbol, for an account.
  let letter: String?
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

  func enabledId(key: String, modifiers: [String]) -> String? {
    if let children { return children.lazy.compactMap { $0.enabledId(key: key, modifiers: modifiers) }.first }
    return self.key == key && self.modifiers == modifiers && isDisabled != true ? id : nil
  }

  private func submenu(_ build: (Int, MacMenuNode) -> UIMenuElement) -> UIMenu? {
    guard let children else { return nil }
    let options: UIMenu.Options = isSection == true ? .displayInline : []
    return UIMenu(title: title ?? "", options: options, children: children.enumerated().map(build))
  }

  // Entries of the menu bar: a command, so it can carry a key and travel the responder chain. The bar refuses two alike,
  // and a model can stand in two of its lists, so each carries its place beside its id.
  func command(at place: String) -> UIMenuElement {
    if let menu = submenu({ $1.command(at: "\(place).\($0)") }) { return menu }
    let property = [id ?? "", place]
    let state: UIMenuElement.State = isChecked == true ? .on : .off
    guard let input else {
      let command = UICommand(
        title: title ?? "", action: #selector(UIApplication.quockRunCommand(_:)), propertyList: property,
        attributes: attributes, state: state)
      command.subtitle = subtitle
      return command
    }
    let command = UIKeyCommand(
      title: title ?? "", action: #selector(UIApplication.quockRunCommand(_:)), input: input, modifierFlags: flags,
      propertyList: property, attributes: attributes, state: state)
    command.subtitle = subtitle
    // Needs MacCommandKeys: without a key's release UIKit would take its next press for the same one.
    if #available(iOS 26.0, *) { command.repeatBehavior = .nonRepeatable }
    return command
  }

  // Entries of a menu that opens in place, whose choice goes back to the view that owns it.
  func action(_ onPress: @escaping (String) -> Void) -> UIMenuElement {
    if let menu = submenu({ $1.action(onPress) }) { return menu }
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
    guard !isKeyHeld, let id = ((sender as? UICommand)?.propertyList as? [String])?.first else { return }
    MacShell.shared.send(id)
  }

  // A key held down runs its command once, before iOS 26 too, which has no `repeatBehavior`.
  private var isKeyHeld: Bool {
    let keyDown = 10
    guard let app = (NSClassFromString("NSApplication") as AnyObject?)?.value(forKey: "sharedApplication") as? NSObject,
      let event = app.value(forKey: "currentEvent") as? NSObject, event.value(forKey: "type") as? Int == keyDown
    else { return false }
    return event.value(forKey: "ARepeat") as? Bool == true
  }
}
