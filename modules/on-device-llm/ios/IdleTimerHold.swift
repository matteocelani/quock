import Foundation
#if canImport(UIKit)
  import UIKit
#endif

// Keeps the screen from locking while a reply is written: a locked phone puts the app in the background, where iOS
// forbids GPU work and the reply ends. Counted, because a title can follow a reply before its hold is given back.
// Given back while the app is inactive: the reply is paused then, and a phone left under an alert must still lock.
@MainActor
final class IdleTimerHold {
  #if canImport(UIKit)
    static let shared = IdleTimerHold(
      isDisabled: { UIApplication.shared.isIdleTimerDisabled },
      setDisabled: { UIApplication.shared.isIdleTimerDisabled = $0 })
  #endif

  private let isDisabled: () -> Bool
  private let setDisabled: (Bool) -> Void
  private var holds = 0
  private var isActive = true
  // The value to put back; nil while the timer is not held.
  private var valueBefore: Bool?

  init(isDisabled: @escaping () -> Bool, setDisabled: @escaping (Bool) -> Void) {
    self.isDisabled = isDisabled
    self.setDisabled = setDisabled
  }

  func begin() {
    holds += 1
    update()
  }

  func end() {
    guard holds > 0 else { return }
    holds -= 1
    update()
  }

  func setActive(_ value: Bool) {
    isActive = value
    update()
  }

  private func update() {
    if holds > 0, isActive {
      guard valueBefore == nil else { return }
      valueBefore = isDisabled()
      setDisabled(true)
    } else if let before = valueBefore {
      valueBefore = nil
      setDisabled(before)
    }
  }
}
