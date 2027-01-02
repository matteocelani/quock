import ObjectiveC
import UIKit

// On an iPad and an open iPhone Duo the header's controls sit in the strip where a tap sends a list to its top, so one
// tap did both. A tap that landed on a control now leaves the lists alone; one on an empty part of the bar still works.
final class ScrollToTopGuard: UIGestureRecognizer {
  // The system asks the list right after the tap; past this the touch is an older one and says nothing.
  private static let freshSeconds: TimeInterval = 0.3
  private static weak var touched: UIView?
  private static var touchedAt: TimeInterval = 0
  private static var isInstalled = false

  static func attach(to window: UIWindow) {
    let guardian = ScrollToTopGuard(target: nil, action: nil)
    guardian.cancelsTouchesInView = false
    guardian.delaysTouchesEnded = false
    window.addGestureRecognizer(guardian)
    install()
  }

  static var isTapOnControl: Bool {
    guard ProcessInfo.processInfo.systemUptime - touchedAt < freshSeconds else { return false }
    var view = touched
    while let current = view {
      if current is UIControl || current.accessibilityTraits.contains(.button) { return true }
      view = current.superview
    }
    return false
  }

  // Only notes where the touch landed: it never recognizes, so it holds no other gesture back.
  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    Self.touched = touches.first?.view
    Self.touchedAt = ProcessInfo.processInfo.systemUptime
    state = .failed
  }

  private static func install() {
    guard !isInstalled, let list = NSClassFromString("RCTScrollViewComponentView"),
      let original = class_getInstanceMethod(list, #selector(UIScrollViewDelegate.scrollViewShouldScrollToTop(_:))),
      let replacement = class_getInstanceMethod(UIView.self, #selector(UIView.quock_shouldScrollToTop(_:)))
    else { return }
    isInstalled = true
    method_exchangeImplementations(original, replacement)
  }
}

extension UIView {
  // After the swap this name calls the ORIGINAL implementation.
  @objc fileprivate func quock_shouldScrollToTop(_ scrollView: UIScrollView) -> Bool {
    guard !ScrollToTopGuard.isTapOnControl else { return false }
    // Told as the list sets off, not once it is there: a reply still being written would pull it back down first.
    (self as? UIScrollViewDelegate)?.scrollViewDidScrollToTop?(scrollView)
    return quock_shouldScrollToTop(scrollView)
  }
}
