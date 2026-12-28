import Foundation
#if canImport(UIKit)
  import UIKit
#endif

// Gives the memory of a model that is only kept warm back to the system: a suspended app holding gigabytes is the first
// one iOS kills. The next prepare or message loads it again.
@MainActor
final class IdleUnload {
  // Long enough for a glance at another app, and inside the half minute iOS grants a background task.
  nonisolated static let backgroundSeconds: TimeInterval = 20
  // Time for a held reply to notice that its grace is over and let go of the model.
  private static let heldReplySeconds: TimeInterval = 0.5

  private let delay: TimeInterval
  // Keeps the app running until the closure it returns is called.
  private let stayAwake: () -> () -> Void
  private let unload: @Sendable () async -> Void
  private var pending: Task<Void, Never>?
  private var observers: [NSObjectProtocol] = []

  init(
    delay: TimeInterval = backgroundSeconds, stayAwake: @escaping () -> () -> Void,
    unload: @escaping @Sendable () async -> Void
  ) {
    self.delay = delay
    self.stayAwake = stayAwake
    self.unload = unload
  }

  func enteredBackground() {
    pending?.cancel()
    let done = stayAwake()
    pending = Task { [delay, unload] in
      try? await Task.sleep(nanoseconds: UInt64(delay * 1e9))
      if !Task.isCancelled { await unload() }
      done()
    }
  }

  func willEnterForeground() {
    pending?.cancel()
    pending = nil
  }

  func receivedMemoryWarning() {
    ForegroundGate.shared.endGrace()
    Task { [unload] in
      try? await Task.sleep(nanoseconds: UInt64(Self.heldReplySeconds * 1e9))
      await unload()
    }
  }

  #if canImport(UIKit)
    func start() {
      guard observers.isEmpty else { return }
      let actions: [(Notification.Name, @MainActor (IdleUnload) -> Void)] = [
        (UIApplication.didEnterBackgroundNotification, { $0.enteredBackground() }),
        (UIApplication.willEnterForegroundNotification, { $0.willEnterForeground() }),
        (UIApplication.didReceiveMemoryWarningNotification, { $0.receivedMemoryWarning() }),
      ]
      observers = actions.map { name, action in
        NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
          MainActor.assumeIsolated { if let self { action(self) } }
        }
      }
    }
  #endif
}
