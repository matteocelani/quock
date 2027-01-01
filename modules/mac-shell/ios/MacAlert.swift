import UIKit

// A system alert over the window it is asked for. React Native's own goes to any window on screen.
struct MacAlert: Decodable {
  struct Button: Decodable {
    let text: String?
    let style: String?
    let isPreferred: Bool?
  }

  static let unanswered = -1

  let title: String
  let message: String?
  let buttons: [Button]

  // False when that window is not there. `answer` gets the button's place, or `unanswered` if the alert goes without one.
  func show(over window: String, then answer: @escaping (Int) -> Void) -> Bool {
    let root = MacSideWindow(rawValue: window).map { $0.scene?.windows.first?.rootViewController }
      ?? MacShell.shared.mainWindow
    guard var top = root, top.viewIfLoaded?.window != nil else { return false }
    while let next = top.presentedViewController, !next.isBeingDismissed { top = next }
    let pending = PendingAnswer(answer)
    let alert = UIAlertController(title: title, message: message, preferredStyle: .alert)
    for (index, button) in buttons.enumerated() {
      let style: UIAlertAction.Style = button.style == "destructive" ? .destructive : button.style == "cancel" ? .cancel : .default
      let action = UIAlertAction(title: button.text ?? "", style: style) { _ in pending.give(index) }
      alert.addAction(action)
      if button.isPreferred == true { alert.preferredAction = action }
    }
    top.present(alert, animated: true)
    return true
  }
}

// Held by the alert's buttons alone, so it goes with the alert and tells when nobody answered.
private final class PendingAnswer {
  private var answer: ((Int) -> Void)?

  init(_ answer: @escaping (Int) -> Void) { self.answer = answer }

  func give(_ index: Int) {
    answer?(index)
    answer = nil
  }

  deinit { answer?(MacAlert.unanswered) }
}
