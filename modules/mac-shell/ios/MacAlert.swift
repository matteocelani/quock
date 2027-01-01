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
    guard let under = root?.viewIfLoaded?.window, let scene = under.windowScene else { return false }
    // In a window of its own: over a sheet that closes meanwhile, UIKit would take the alert and leave the sheet.
    let own = UIWindow(windowScene: scene)
    own.windowLevel = .alert
    own.overrideUserInterfaceStyle = under.overrideUserInterfaceStyle
    let stage = UIViewController()
    own.rootViewController = stage
    own.isHidden = false
    let pending = PendingAnswer(answer, in: own, isOverMain: root === MacShell.shared.mainWindow)
    let alert = UIAlertController(title: title, message: message, preferredStyle: .alert)
    for (index, button) in buttons.enumerated() {
      let style: UIAlertAction.Style = button.style == "destructive" ? .destructive : button.style == "cancel" ? .cancel : .default
      let action = UIAlertAction(title: button.text ?? "", style: style) { _ in pending.give(index) }
      alert.addAction(action)
      if button.isPreferred == true { alert.preferredAction = action }
    }
    stage.present(alert, animated: true)
    return true
  }
}

// Held by the alert's buttons alone, so it goes with the alert and tells when nobody answered. It keeps the alert's
// window up until then, or until the window under it closes.
private final class PendingAnswer {
  private var answer: ((Int) -> Void)?
  private var window: UIWindow?
  private var closing: NSObjectProtocol?
  private var isOverMain: Bool

  init(_ answer: @escaping (Int) -> Void, in window: UIWindow, isOverMain: Bool) {
    self.answer = answer
    self.window = window
    self.isOverMain = isOverMain
    if isOverMain { MacShell.shared.alertsOverMain += 1 }
    closing = NotificationCenter.default.addObserver(
      forName: UIScene.didDisconnectNotification, object: window.windowScene, queue: .main
    ) { [weak self] _ in self?.leave() }
  }

  private func leave() {
    window?.isHidden = true
    window = nil
    if isOverMain { MacShell.shared.alertsOverMain -= 1 }
    isOverMain = false
  }

  func give(_ index: Int) {
    leave()
    answer?(index)
    answer = nil
  }

  deinit {
    if let closing { NotificationCenter.default.removeObserver(closing) }
    leave()
    answer?(MacAlert.unanswered)
  }
}
