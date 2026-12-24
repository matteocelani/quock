import ExpoModulesCore
import Foundation

#if canImport(FoundationModels)
  import FoundationModels
#endif

// The system model reports no token count, so the stats estimate one from the reply's length.
private let estimatedCharsPerToken = 4

// The system language model behind Apple Intelligence (iPhone 15 Pro and later, iOS 26+). The JS side only ever sees
// four availability words and the same content-event stream the MLX engine emits.
public class AppleIntelligenceModule: Module {
  private let jobs = AppleJobRegistry()

  public func definition() -> ModuleDefinition {
    Name("AppleIntelligence")

    Events("onGenerateEvent")

    // "available" | "off" | "notEligible" | "preparing"
    Function("availability") { () -> String in
      #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
          switch SystemLanguageModel.default.availability {
          case .available:
            return "available"
          case .unavailable(.appleIntelligenceNotEnabled):
            return "off"
          case .unavailable(.modelNotReady):
            return "preparing"
          case .unavailable:
            return "notEligible"
          }
        }
      #endif
      return "notEligible"
    }

    // Loads the model ahead of the first message so the reply starts sooner.
    AsyncFunction("prewarm") { () -> Bool in
      #if canImport(FoundationModels)
        if #available(iOS 26.0, *), SystemLanguageModel.default.isAvailable {
          LanguageModelSession(model: .default).prewarm()
          return true
        }
      #endif
      return false
    }

    AsyncFunction("generate") {
      [weak self] (requestId: String, messages: [[String: String]], maxTokens: Int) -> [String: Any] in
      guard let self else { return [:] }
      let counter = AppleEventCounter()
      let started = Date()
      let task = Task<String, Error> {
        #if canImport(FoundationModels)
          if #available(iOS 26.0, *) {
            return try await AppleChat.stream(messages: messages, maxTokens: maxTokens) { [weak self] text in
              counter.increment()
              self?.sendEvent(
                "onGenerateEvent", ["requestId": requestId, "kind": "content", "text": text])
            }
          }
        #endif
        throw AppleIntelligenceError.unavailable
      }
      await self.jobs.add(requestId, task)
      defer { Task { await self.jobs.remove(requestId) } }
      let reply = try await task.value
      let seconds = Date().timeIntervalSince(started)
      let tokens = reply.count / estimatedCharsPerToken
      // Same shape as the MLX engine, so the JS stream cannot tell which engine answered.
      return [
        "promptTokens": 0, "generatedTokens": tokens,
        "tokensPerSecond": seconds > 0 ? Double(tokens) / seconds : 0,
        "loadSeconds": 0, "peakMemoryBytes": 0, "events": counter.value, "stopReason": "complete",
      ]
    }

    AsyncFunction("cancel") { [weak self] (requestId: String) in
      await self?.jobs.cancel(requestId)
    }
  }
}

enum AppleIntelligenceError: LocalizedError {
  case unavailable

  var errorDescription: String? { "Apple Intelligence is not available on this iPhone" }
}

#if canImport(FoundationModels)
  @available(iOS 26.0, *)
  enum AppleChat {
    // The session takes instructions plus one prompt: system turns become the instructions, earlier turns are replayed
    // as text above them, and the last turn is the prompt.
    static func split(_ messages: [[String: String]]) -> (instructions: String, prompt: String) {
      var system: [String] = []
      var turns: [(role: String, content: String)] = []
      for m in messages {
        let role = m["role"] ?? "user"
        let content = m["content"] ?? ""
        if role == "system" { system.append(content) } else { turns.append((role, content)) }
      }
      let prompt = turns.popLast()?.content ?? ""
      let history = turns.map { "\($0.role == "assistant" ? "Assistant" : "User"): \($0.content)" }
      var parts = system
      if !history.isEmpty { parts.append("Conversation so far:\n" + history.joined(separator: "\n")) }
      return (parts.joined(separator: "\n\n"), prompt)
    }

    static func stream(
      messages: [[String: String]], maxTokens: Int, onDelta: @escaping @Sendable (String) -> Void
    ) async throws -> String {
      let parts = split(messages)
      let session = LanguageModelSession(
        model: .default, instructions: parts.instructions.isEmpty ? nil : parts.instructions)
      var sent = ""
      // Each snapshot carries the whole reply so far; JS wants only the new words.
      for try await snapshot in session.streamResponse(
        to: parts.prompt, options: GenerationOptions(maximumResponseTokens: maxTokens))
      {
        try Task.checkCancellation()
        let text = snapshot.content
        if text.hasPrefix(sent) {
          let delta = String(text.dropFirst(sent.count))
          if !delta.isEmpty { onDelta(delta) }
        } else if !text.isEmpty {
          onDelta(text)
        }
        sent = text
      }
      return sent
    }
  }
#endif

private actor AppleJobRegistry {
  private var tasks: [String: Task<String, Error>] = [:]

  func add(_ id: String, _ task: Task<String, Error>) { tasks[id] = task }
  func remove(_ id: String) { tasks[id] = nil }
  func cancel(_ id: String) { tasks.removeValue(forKey: id)?.cancel() }
}

private final class AppleEventCounter: @unchecked Sendable {
  private let lock = NSLock()
  private var count = 0

  var value: Int { lock.withLock { count } }
  func increment() { lock.withLock { count += 1 } }
}
