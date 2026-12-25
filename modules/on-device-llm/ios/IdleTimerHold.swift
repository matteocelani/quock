import Foundation
#if canImport(UIKit)
  import UIKit
#endif

// Keeps the screen from locking while a reply is written: a locked phone puts the app in the background, where iOS
// forbids GPU work and the reply ends. Counted, because a title can follow a reply before its hold is given back.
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
  private var valueBefore = false

  init(isDisabled: @escaping () -> Bool, setDisabled: @escaping (Bool) -> Void) {
    self.isDisabled = isDisabled
    self.setDisabled = setDisabled
  }

  func begin() {
    if holds == 0 {
      valueBefore = isDisabled()
      setDisabled(true)
    }
    holds += 1
  }

  func end() {
    guard holds > 0 else { return }
    holds -= 1
    if holds == 0 { setDisabled(valueBefore) }
  }
}
