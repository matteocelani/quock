import ExpoModulesCore
import Foundation
import Metal
import UIKit
import MLX

public class OnDeviceLLMModule: Module {
  private let jobs = JobRegistry()
  private let pulls = PullRegistry()
  @MainActor private static let idleUnload = IdleUnload(
    stayAwake: {
      let grace = BackgroundGrace.begin(name: "quock.model-unload")
      return { grace.end() }
    },
    unload: { await LocalEngine.shared.unloadIfIdle() })

  public func definition() -> ModuleDefinition {
    Name("OnDeviceLLM")

    Events("onPullProgress", "onGenerateEvent")

    // iOS refuses GPU work from a backgrounded app and the failure is fatal inside Metal, so the gate ends a reply at
    // the last token it finished; the cloud path keeps streaming in the background, a local one cannot.
    OnCreate {
      MLXFailure.install()
      Task { @MainActor in
        ForegroundGate.shared.start()
        Self.idleUnload.start()
      }
      #if DEBUG || QUOCK_SELFTEST
        if let index = ProcessInfo.processInfo.arguments.firstIndex(of: "-QuockLLMSelfTest") {
          let args = ProcessInfo.processInfo.arguments
          let model = args.count > index + 1 ? args[index + 1] : "qwen3.5:0.8b-mlx"
          Task.detached(priority: .userInitiated) { await SpikeSelfTest.run(model: model) }
        }
      #endif
    }

    Function("isSupported") { () -> Bool in
      // MLX needs a real Metal GPU; the simulator and very old devices have none it can use.
      #if targetEnvironment(simulator)
        return false
      #else
        return MTLCreateSystemDefaultDevice() != nil
      #endif
    }

    Function("listInstalled") { () -> [[String: Any]] in
      LocalModelStore.list().map {
        [
          "model": $0.reference, "bytes": $0.bytes, "installedAt": $0.installedAt.timeIntervalSince1970 * 1000,
          "capabilities": $0.capabilities ?? ["completion"],
        ]
      }
    }

    AsyncFunction("catalog") { (models: [String]) -> [[String: Any]] in
      try await OllamaCatalog.fetch(models: models).map(\.dictionary)
    }

    // The most bytes a model may hold in memory here, by the catalogue's own rule: compare its loaded size with this.
    Function("memoryBudget") { () -> Double in Double(OllamaCatalog.memoryBudget) }

    AsyncFunction("pull") { [weak self, pulls] (model: String) -> [String: Any] in
      let ref = try ModelReference(model)
      // Leaving the app mid-download keeps the transfer alive for the grace window iOS allows; past it, the next tap
      // resumes from the files already verified.
      let grace = await BackgroundGrace.begin(name: "quock.model-pull")
      defer { Task { @MainActor in grace.end() } }
      // A task of its own, so `pausePull` and `cancelPull` can stop it without touching a reply that is running.
      let task = await pulls.start(ref.display) {
        try await LocalModelStore.pull(ref) { completed, total in
          self?.sendEvent("onPullProgress", ["model": ref.display, "completed": completed, "total": total])
        }
      }
      let installed = try await task.value
      return ["model": installed.reference, "bytes": installed.bytes]
    }

    // Pausing keeps every file and what the unfinished ones had; the next `pull` carries on from there.
    Function("supportsPause") { () -> Bool in true }

    AsyncFunction("pausePull") { [weak self] (model: String) in
      let ref = try ModelReference(model)
      await self?.pulls.cancel(ref.display)
      await LocalModelStore.pause(ref)
    }

    // What an earlier launch began and did not finish; `pull` carries on from there, `cancelPull` deletes it.
    AsyncFunction("unfinishedPulls") { () -> [[String: Any]] in
      await LocalModelStore.unfinished().map {
        ["model": $0.reference, "completed": $0.completed, "total": $0.total, "isActive": $0.isActive]
      }
    }

    // Cancelling also deletes what was downloaded: the transfers in the system daemon are stopped and the directory goes.
    AsyncFunction("cancelPull") { [weak self] (model: String) in
      let ref = try ModelReference(model)
      await self?.pulls.cancel(ref.display)
      try await LocalModelStore.remove(ref)
    }

    AsyncFunction("remove") { [weak self] (model: String) in
      let ref = try ModelReference(model)
      // A reply in flight on this model holds its files; stop it before they go. Another model's goes on.
      await self?.jobs.cancel(model: ref)
      await LocalEngine.shared.unload(ref)
      try await LocalModelStore.remove(ref)
    }

    // With the turns a chat's next message will follow, they are read ahead too, after this has answered.
    AsyncFunction("prepare") { (model: String, messages: [[String: String]]?, think: Bool?) -> Bool in
      try await LocalEngine.shared.prepare(
        try ModelReference(model), reading: (messages ?? []).map(LocalTurn.init(message:)), think: think)
    }

    AsyncFunction("unload") {
      await LocalEngine.shared.unload()
    }

    AsyncFunction("generate") {
      [weak self] (requestId: String, model: String, messages: [[String: String]], think: Bool?, maxTokens: Int)
        -> [String: Any] in
      guard let self else { return [:] }
      let ref = try ModelReference(model)
      let turns = messages.map(LocalTurn.init(message:))
      // Marked by JS on the turns a long chat must not lose; without the mark only the last one is held.
      let keptTurns = messages.filter { $0["kept"] == "true" }.count
      let isAside = messages.contains { $0["aside"] == "true" }
      let counter = EventCounter()
      await IdleTimerHold.shared.begin()
      defer { Task { @MainActor in IdleTimerHold.shared.end() } }
      let task = Task {
        try await LocalEngine.shared.generate(
          ref, turns: turns, think: think, maxTokens: maxTokens, keptTurns: keptTurns, isAside: isAside
        ) { [weak self] event in
          counter.increment()
          switch event {
          case .content(let text):
            self?.sendEvent("onGenerateEvent", ["requestId": requestId, "kind": "content", "text": text])
          case .thinking(let text):
            self?.sendEvent("onGenerateEvent", ["requestId": requestId, "kind": "thinking", "text": text])
          }
        }
      }
      await self.jobs.add(requestId, ref, task)
      defer { Task { await self.jobs.remove(requestId) } }
      var stats = try await task.value
      // Events and this promise reach JS on different paths; the count lets the caller wait for the stragglers.
      stats.events = counter.value
      return stats.dictionary
    }

    AsyncFunction("cancel") { [weak self] (requestId: String) in
      await self?.jobs.cancel(requestId)
    }
  }
}

extension LocalTurn {
  fileprivate init(message: [String: String]) {
    self.init(role: message["role"] ?? "user", content: message["content"] ?? "")
  }
}

private final class EventCounter: @unchecked Sendable {
  private let lock = NSLock()
  private var count = 0

  var value: Int { lock.withLock { count } }
  func increment() { lock.withLock { count += 1 } }
}

// A background task iOS lets expire without being ended gets the app killed, so expiry ends it too; the pull itself
// then fails on the dropped connection and resumes on the next tap.
@MainActor
private final class BackgroundGrace {
  private var id: UIBackgroundTaskIdentifier = .invalid

  static func begin(name: String) -> BackgroundGrace {
    let grace = BackgroundGrace()
    grace.id = UIApplication.shared.beginBackgroundTask(withName: name) { [weak grace] in grace?.end() }
    return grace
  }

  func end() {
    guard id != .invalid else { return }
    UIApplication.shared.endBackgroundTask(id)
    id = .invalid
  }
}
