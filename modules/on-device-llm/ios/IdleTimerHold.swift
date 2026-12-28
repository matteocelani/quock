import Foundation
#if canImport(UIKit)
  import UIKit
#endif

// A locked phone backgrounds the app, where iOS forbids GPU work, so the screen stays on while a reply is written.
// Counted, as a title can overlap its reply; given back while inactive, so a phone left under an alert still locks.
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
