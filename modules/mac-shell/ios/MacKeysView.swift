import ExpoModulesCore
import UIKit

// The part of the window one set of keys belongs to. Keys pressed anywhere inside it, a text field included, reach JS
// by name; with `isFocusable` the view can also hold the focus itself, as a list does.
final class MacKeysView: ExpoView {
  let onKey = EventDispatcher()
  let onFocusChange = EventDispatcher()
  let onType = EventDispatcher()

  private static let inputs: [String: String] = [
    "up": UIKeyCommand.inputUpArrow, "down": UIKeyCommand.inputDownArrow, "left": UIKeyCommand.inputLeftArrow,
    "right": UIKeyCommand.inputRightArrow, "escape": UIKeyCommand.inputEscape, "return": "\r", "delete": "\u{8}",
    "space": " ", "shiftSpace": " ", "pageUp": UIKeyCommand.inputPageUp, "pageDown": UIKeyCommand.inputPageDown,
    "home": UIKeyCommand.inputHome, "end": UIKeyCommand.inputEnd, "tab": "\t", "shiftTab": "\t",
  ]
  private static let shifted: Set<String> = ["shiftSpace", "shiftTab"]

  var keys: [String] = []
  var isFocusable = false

  override var canBecomeFirstResponder: Bool { isFocusable }

  // Held back while an input method is composing, whose own Return and arrows choose a word.
  override var keyCommands: [UIKeyCommand]? {
    if let text = UIResponder.quockCurrent as? UITextInput, text.markedTextRange != nil { return nil }
    return keys.compactMap { name in
      guard let input = Self.inputs[name] else { return nil }
      let flags: UIKeyModifierFlags = Self.shifted.contains(name) ? .shift : []
      let command = UIKeyCommand(input: input, modifierFlags: flags, action: #selector(keyPressed(_:)))
      command.wantsPriorityOverSystemBehavior = true
      return command
    }
  }

  @objc private func keyPressed(_ command: UIKeyCommand) {
    let isShifted = command.modifierFlags.contains(.shift)
    let found = Self.inputs.first { $0.value == command.input && Self.shifted.contains($0.key) == isShifted }
    guard let name = found?.key else { return }
    onKey(["key": name])
  }

  // A text field never runs the commands for these two, though it passes their press on.
  private static let pages: [UIKeyboardHIDUsage: String] = [.keyboardPageUp: "pageUp", .keyboardPageDown: "pageDown"]

  // For a letter pressed while the focus takes no text, such as on a reply with a selection.
  override func pressesBegan(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
    let current = UIResponder.quockCurrent
    let isTyping = current is UITextField || (current as? UITextView)?.isEditable == true
    if !isTyping, let key = presses.first?.key, key.modifierFlags.isDisjoint(with: [.command, .control]),
      key.characters.count == 1, let letter = key.characters.unicodeScalars.first,
      !CharacterSet.controlCharacters.union(.whitespacesAndNewlines).contains(letter)
    {
      onType(["text": key.characters])
    }
    if isTyping, let code = presses.first?.key?.keyCode, let page = Self.pages[code], keys.contains(page) {
      onKey(["key": page])
    }
    super.pressesBegan(presses, with: event)
  }

  override func becomeFirstResponder() -> Bool {
    let isTaken = super.becomeFirstResponder()
    if isTaken { onFocusChange(["isFocused": true]) }
    return isTaken
  }

  override func resignFirstResponder() -> Bool {
    let isLeft = super.resignFirstResponder()
    if isLeft { onFocusChange(["isFocused": false]) }
    return isLeft
  }

  // Takes the focus as it reaches the window, when a call from JS would still find no view.
  var hasAutoFocus = false

  func takeFocus() {
    _ = becomeFirstResponder()
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    guard window != nil else { return }
    DispatchQueue.main.async { if self.hasAutoFocus { self.takeFocus() } }
  }
}

extension UIResponder {
  private static weak var found: UIResponder?

  // UIKit has no getter for the view with the focus; an action sent to nobody reaches it first.
  static var quockCurrent: UIResponder? {
    found = nil
    UIApplication.shared.sendAction(#selector(quockFind(_:)), to: nil, from: nil, for: nil)
    return found
  }

  @objc private func quockFind(_ sender: Any?) {
    UIResponder.found = self
  }
}
