import Foundation
import MLX
#if canImport(UIKit)
  import UIKit
#endif

// iOS forbids GPU work from a backgrounded app (Metal fatals) but not from one that is only inactive (Control Center,
// a call banner). Inactive also comes before every backgrounding, so a reply holds there and ends in the background.
final class ForegroundGate: @unchecked Sendable {
  enum Phase { case active, inactive, background }

  static let shared = ForegroundGate()
  // How often a held reply looks whether the app is active again: too short to notice, too long to cost anything.
  private static let pollSeconds = 0.05

  private let lock = NSLock()
  private var phaseValue = Phase.background
  private var observers: [NSObjectProtocol] = []

  var phase: Phase { lock.withLock { phaseValue } }
  var isActive: Bool { phase == .active }

  @MainActor
  func start() {
    #if !canImport(UIKit)
      // The macOS benchmark host has no app lifecycle to gate on.
      set(.active)
      return
    #else
    guard observers.isEmpty else { return }
    switch UIApplication.shared.applicationState {
    case .active: set(.active)
    case .inactive: set(.inactive)
    default: set(.background)
    }
    IdleTimerHold.shared.setActive(isActive)
    let phases: [(Notification.Name, Phase)] = [
      (UIApplication.didBecomeActiveNotification, .active),
      (UIApplication.willResignActiveNotification, .inactive),
      (UIApplication.didEnterBackgroundNotification, .background),
      (UIApplication.willEnterForegroundNotification, .inactive),
    ]
    observers = phases.map { name, phase in
      NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
        self?.set(phase)
        MainActor.assumeIsolated { IdleTimerHold.shared.setActive(phase == .active) }
      }
    }
    #endif
  }

  func set(_ value: Phase) {
    lock.withLock { phaseValue = value }
  }

  // Returns once the app is active, in the background, or the task is cancelled; the caller finds out which.
  func waitWhileInactive() async {
    while phase == .inactive, !Task.isCancelled {
      try? await Task.sleep(nanoseconds: UInt64(Self.pollSeconds * 1e9))
    }
  }

  // The same for the token loop, which is synchronous and has a thread of its own. False means no more GPU work.
  func holdWhileInactive() -> Bool {
    while !Task.isCancelled {
      // Read once a pass: read again for the answer, a phase that has just turned inactive would end the reply.
      switch phase {
      case .active: return true
      case .background: return false
      case .inactive: Thread.sleep(forTimeInterval: Self.pollSeconds)
      }
    }
    return false
  }
}

// MLX's default answer to any backend error is fatalError, which turns a GPU refusal into a crash. This handler records
// the failure instead; generation checks it after every token and stops with an error the chat can show.
enum MLXFailure {
  private static let lock = NSLock()
  nonisolated(unsafe) private static var message: String?

  static func install() {
    setErrorHandler({ cMessage, _ in
      MLXFailure.record(cMessage.map { String(cString: $0) } ?? "MLX error")
    })
  }

  static func record(_ text: String) {
    lock.withLock { message = text }
    FileHandle.standardError.write(Data("[OnDeviceLLM] MLX error: \(text)\n".utf8))
  }

  // Returns and clears the last failure, so one bad generation does not poison the next.
  static func take() -> String? {
    lock.withLock {
      defer { message = nil }
      return message
    }
  }
}
