import UIKit

// Two things AppKit does with a key while Command is down that UIKit never hears of, so they are handed to it here.
// A key's release: UIKit would take the key for held, run its shortcut again and again, and miss its next press.
// Command-period: AppKit turns it into an old "cancel" that no UIKit view answers, so Stop would never run.
enum MacCommandKeys {
  private typealias Handler = @convention(block) (NSObject) -> NSObject?
  private typealias AddMonitor = @convention(c) (AnyObject, Selector, UInt64, @escaping Handler) -> AnyObject?
  private static let keyDown = 10
  private static let keyUp = 11
  private static let modifiers: UInt = 0xFFFF_0000 & ~(1 << 16)
  private static let commandFlag: UInt = 1 << 20
  private static var monitor: AnyObject?

  static func watch() {
    let add = NSSelectorFromString("addLocalMonitorForEventsMatchingMask:handler:")
    guard monitor == nil, let events = NSClassFromString("NSEvent"), let method = class_getClassMethod(events, add) else {
      return
    }
    let mask: UInt64 = 1 << keyDown | 1 << keyUp
    monitor = unsafeBitCast(method_getImplementation(method), to: AddMonitor.self)(events, add, mask) { event in
      guard let flags = event.value(forKey: "modifierFlags") as? UInt, flags & commandFlag != 0,
        let window = event.value(forKey: "window") as? NSObject
      else { return event }
      if event.value(forKey: "type") as? Int == keyUp {
        _ = window.perform(NSSelectorFromString("sendEvent:"), with: event)
        return event
      }
      // Only where UIKit has the focus: in an alert, Command-period is still its Cancel.
      guard flags & modifiers == commandFlag, event.value(forKey: "characters") as? String == ".",
        let input = window.value(forKey: "firstResponder") as? NSObject, let view = NSClassFromString("UINSInputView"),
        input.isKind(of: view)
      else { return event }
      _ = input.perform(NSSelectorFromString("keyDown:"), with: event)
      return nil
    }
  }
}
