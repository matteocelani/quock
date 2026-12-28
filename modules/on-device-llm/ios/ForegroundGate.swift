import Foundation
import MLX
#if canImport(UIKit)
  import UIKit
#endif

// iOS forbids GPU work from a backgrounded app (Metal fatals), so a reply holds from the moment the app turns inactive
// (Control Center, a call banner, the way out) and ends only once it has been in the background for the grace.
final class ForegroundGate: @unchecked Sendable {
  enum Phase { case active, inactive, background }

  static let shared = ForegroundGate()
  // How often a held reply looks whether the app is active again: too short to notice, too long to cost anything.
  private static let pollSeconds = 0.05

  // Ends before IdleUnload gives the model's memory back, so the reply is over and the model idle by then.
  static let defaultGrace: TimeInterval = IdleUnload.backgroundSeconds - 5
  var grace = defaultGrace

  private let lock = NSLock()
  private var phaseValue = Phase.background
  private var leftAt: Date?
  private var observers: [NSObjectProtocol] = []

  var phase: Phase {
    lock.withLock {
      guard phaseValue == .background, let leftAt, Date().timeIntervalSince(leftAt) < grace else { return phaseValue }
      return .inactive
    }
  }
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
    lock.withLock {
      // Only an app that was in use is away for a moment; one launched in the background has nothing to come back to.
      if value == .background, phaseValue != .background { leftAt = Date() }
      if value == .active { leftAt = nil }
      phaseValue = value
    }
  }

  // A phone short of memory cannot wait for a held reply: it ends now, and the model can go.
  func endGrace() { lock.withLock { leftAt = nil } }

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
