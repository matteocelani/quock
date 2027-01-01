import UIKit

// Two things AppKit does with a key while Command is down that UIKit never hears of, so they are seen to here.
enum MacCommandKeys {
  private typealias Handler = @convention(block) (NSObject) -> NSObject?
  private typealias AddMonitor = @convention(c) (AnyObject, Selector, UInt64, @escaping Handler) -> AnyObject?
  private static let keyDown = 10
  private static let keyUp = 11
  private static let modifiers: UInt = 0xFFFF_0000 & ~(1 << 16)
  private static let commandFlag: UInt = 1 << 20
  private static var monitor: AnyObject?
  private static var isStopHeld = false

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
      // AppKit drops a key's release: UIKit would take the key for held, run its shortcut again and again, and miss its
      // next press.
      if event.value(forKey: "type") as? Int == keyUp {
        _ = window.perform(NSSelectorFromString("sendEvent:"), with: event)
        return event
      }
      guard flags & modifiers == commandFlag, event.value(forKey: "characters") as? String == "." else { return event }
      // The first press turned Stop off. The repeats of a held key belong to it and never go on to AppKit.
      if event.value(forKey: "ARepeat") as? Bool == true { return isStopHeld ? nil : event }
      isStopHeld = stop(in: window)
      return isStopHeld ? nil : event
    }
  }

  // AppKit makes Command-period an old "cancel" no UIKit view answers, so the menu's Stop would never run. Only over the
  // main window and while Stop is on: in an alert or a panel the key is still its Cancel.
  private static func stop(in window: NSObject) -> Bool {
    let shell = MacShell.shared
    guard shell.surface(of: window) == "main", let id = shell.enabledCommand(key: ".", modifiers: ["cmd"]) else { return false }
    shell.send(id)
    return true
  }
}
