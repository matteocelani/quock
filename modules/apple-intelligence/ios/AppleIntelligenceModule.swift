import ExpoModulesCore
import Foundation

#if canImport(FoundationModels)
  import FoundationModels
#endif

// The system model reports no token count, so the stats estimate one from the reply's length.
private let estimatedCharsPerToken = 4
// The window of every system model before iOS 27, for toolchains whose SDK cannot say.
private let fallbackContextTokens = 4096
// Older turns make way until a quarter of the window is free, so a full chat still gets an answer of some length.
private let replyShareOfContext = 4
// Before iOS 26.4 nothing counts tokens. Low for English, high for CJK and code: the retry below covers the rest.
private let estimatedBytesPerToken = 3
// No real text packs this many bytes in a token, so anything larger is over budget without paying to count it.
private let maxBytesPerToken = 16
// A capped reply counted again from its text can come out a few tokens short; the most seen on a real model was 2.
private let replyCapSlack = 4
// A prompt the window still refuses was estimated too low, so it is fitted again into this share of the budget.
private let retryBudgetShare = 0.75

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
      [weak self] (requestId: String, messages: [[String: String]], keptTurns: Int, maxTokens: Int) -> [String: Any] in
      guard let self else { return [:] }
      let counter = AppleEventCounter()
      let started = Date()
      let task = Task<AppleReply, Error> {
        #if canImport(FoundationModels)
          if #available(iOS 26.0, *) {
            return try await AppleChat.stream(
              messages: messages, keeping: keptTurns, maxTokens: maxTokens
            ) { [weak self] text in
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
      let tokens = reply.text.count / estimatedCharsPerToken
      // Same shape as the MLX engine, so the JS stream cannot tell which engine answered.
      return [
        "promptTokens": 0, "generatedTokens": tokens,
        "tokensPerSecond": seconds > 0 ? Double(tokens) / seconds : 0,
        "loadSeconds": 0, "peakMemoryBytes": 0, "events": counter.value,
        "stopReason": reply.stopReason,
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

// An Expo exception because JS tells it apart by its code, ERR_APPLE_INTELLIGENCE_DECLINED: Apple's text is localized.
final class AppleIntelligenceDeclinedException: Exception, @unchecked Sendable {
  override var reason: String { "Apple Intelligence declined this request" }
}

struct AppleReply: Sendable {
  let text: String
  // "complete", "length" at the reply cap, or "contextFull" when the window ran out: with no text, the turns that must
  // stay did not fit.
  let stopReason: String
}

#if canImport(FoundationModels)
  @available(iOS 26.0, *)
  enum AppleChat {
    struct Request {
      let instructions: String
      let prompt: String
      let droppedTurns: Int

      var bytes: Int { instructions.utf8.count + prompt.utf8.count }
    }

    // The session takes instructions plus one prompt: system turns become the instructions, earlier turns are replayed
    // as text above them, and the last turn is the prompt. A real Transcript lost the memory notes more often.
    static func split(_ messages: [[String: String]], droppingOldest dropped: Int = 0) -> Request {
      var system: [String] = []
      var turns: [(role: String, content: String)] = []
      for m in messages {
        let role = m["role"] ?? "user"
        let content = m["content"] ?? ""
        if role == "system" { system.append(content) } else { turns.append((role, content)) }
      }
      let prompt = turns.popLast()?.content ?? ""
      let history = turns.dropFirst(dropped).map {
        "\($0.role == "assistant" ? "Assistant" : "User"): \($0.content)"
      }
      var parts = system
      if !history.isEmpty { parts.append("Conversation so far:\n" + history.joined(separator: "\n")) }
      return Request(
        instructions: parts.joined(separator: "\n\n"), prompt: prompt, droppedTurns: dropped)
    }

    // The newest turns that fit the budget. The instructions and the turns that must stay do so even over it.
    static func fit(_ messages: [[String: String]], droppable: Int, into budget: Int) async -> Request {
      let whole = split(messages)
      if await fits(whole, budget) { return whole }
      var tooFew = 0
      var enough = droppable
      while enough - tooFew > 1 {
        let middle = (tooFew + enough) / 2
        if await fits(split(messages, droppingOldest: middle), budget) { enough = middle } else { tooFew = middle }
      }
      return split(messages, droppingOldest: enough)
    }

    private static func fits(_ request: Request, _ budget: Int) async -> Bool {
      if request.bytes > budget * maxBytesPerToken { return false }
      #if compiler(>=6.3)
        if #available(iOS 26.4, *) {
          let model = SystemLanguageModel.default
          if let instructions = try? await model.tokenCount(for: Instructions(request.instructions)),
            let prompt = try? await model.tokenCount(for: Prompt(request.prompt))
          {
            return instructions + prompt <= budget
          }
        }
      #endif
      return request.bytes / estimatedBytesPerToken <= budget
    }

    private static var contextTokens: Int {
      #if compiler(>=6.3)
        // A model the system cannot load answers 0, which would read as a message too long to send.
        let size = SystemLanguageModel.default.contextSize
        return size > 0 ? size : fallbackContextTokens
      #else
        return fallbackContextTokens
      #endif
    }

    private static func isContextFull(_ error: Error) -> Bool {
      if case LanguageModelSession.GenerationError.exceededContextWindowSize = error { return true }
      // iOS 27 replaced the session's error with one shared by every model.
      #if compiler(>=6.4)
        if #available(iOS 27.0, *), case LanguageModelError.contextSizeExceeded = error { return true }
      #endif
      return false
    }

    // Apple's safety filter stopped the turn, or the model itself said no: the same words would be refused again.
    private static func isDeclined(_ error: Error) -> Bool {
      switch error {
      case LanguageModelSession.GenerationError.guardrailViolation, LanguageModelSession.GenerationError.refusal:
        return true
      default: break
      }
      #if compiler(>=6.4)
        if #available(iOS 27.0, *) {
          switch error {
          case LanguageModelError.guardrailViolation, LanguageModelError.refusal: return true
          default: break
          }
        }
      #endif
      return false
    }

    // What iOS 27 says a reply has used so far, hidden reasoning included; 0 where the system does not say.
    private static func reportedTokens(_ snapshot: LanguageModelSession.ResponseStream<String>.Snapshot) -> Int {
      #if compiler(>=6.4)
        if #available(iOS 27.0, *) { return snapshot.usage.output.totalTokenCount }
      #endif
      return 0
    }

    // A capped reply ends its stream like a finished one, so its tokens are counted. Before iOS 26.4 nothing can tell.
    private static func isCapped(_ text: String, reported: Int, at maxTokens: Int) async -> Bool {
      if reported > 0 { return reported >= maxTokens }
      #if compiler(>=6.3)
        // A token is at least a byte, so a shorter reply is under the cap without counting it.
        if #available(iOS 26.4, *), text.utf8.count >= maxTokens - replyCapSlack {
          let model = SystemLanguageModel.default
          // The count wraps any text in a few tokens of its own, which an empty prompt gives.
          if let counted = try? await model.tokenCount(for: Prompt(text)),
            let wrapper = try? await model.tokenCount(for: Prompt(""))
          {
            return counted - wrapper >= maxTokens - replyCapSlack
          }
        }
      #endif
      return false
    }

    static func stream(
      messages: [[String: String]], keeping keptTurns: Int, maxTokens: Int,
      onDelta: @escaping @Sendable (String) -> Void
    ) async throws -> AppleReply {
      let droppable = max(0, messages.filter { $0["role"] != "system" }.count - keptTurns)
      let window = contextTokens
      var budget = window - min(maxTokens, window / replyShareOfContext)
      while true {
        let request = await fit(messages, droppable: droppable, into: budget)
        try Task.checkCancellation()
        // The model takes most of a minute to refuse a pasted book, so one this far over the window is never sent.
        if request.bytes > window * maxBytesPerToken { return AppleReply(text: "", stopReason: "contextFull") }
        let session = LanguageModelSession(
          model: .default, instructions: request.instructions.isEmpty ? nil : request.instructions)
        var sent = ""
        var reported = 0
        do {
          // Each snapshot carries the whole reply so far; JS wants only the new words.
          for try await snapshot in session.streamResponse(
            to: request.prompt, options: GenerationOptions(maximumResponseTokens: maxTokens))
          {
            try Task.checkCancellation()
            let text = snapshot.content
            let delta = textAdded(to: sent, in: text)
            if !delta.isEmpty { onDelta(delta) }
            sent = text
            reported = reportedTokens(snapshot)
          }
          let isCapped = await Self.isCapped(sent, reported: reported, at: maxTokens)
          return AppleReply(text: sent, stopReason: isCapped ? "length" : "complete")
        } catch where isContextFull(error) {
          // Words already on screen are kept, never written twice; past the droppable turns nothing is left to try.
          if !sent.isEmpty || request.droppedTurns >= droppable { return AppleReply(text: sent, stopReason: "contextFull") }
          budget = Int(Double(budget) * retryBudgetShare)
        } catch where isDeclined(error) {
          throw AppleIntelligenceDeclinedException()
        }
      }
    }
  }
#endif

private actor AppleJobRegistry {
  private var tasks: [String: Task<AppleReply, Error>] = [:]
  // Stopped before they were added: JS sends the two calls at once and nothing orders them here. One that comes after
  // its reply's end looks the same, so only the latest are kept.
  private var stoppedEarly: [String] = []
  private static let stopsKept = 16

  func add(_ id: String, _ task: Task<AppleReply, Error>) {
    guard let stop = stoppedEarly.firstIndex(of: id) else { return tasks[id] = task }
    stoppedEarly.remove(at: stop)
    task.cancel()
  }

  func remove(_ id: String) { tasks[id] = nil }

  func cancel(_ id: String) {
    if let task = tasks[id] { task.cancel() } else { stoppedEarly = (stoppedEarly + [id]).suffix(Self.stopsKept) }
  }
}

private final class AppleEventCounter: @unchecked Sendable {
  private let lock = NSLock()
  private var count = 0

  var value: Int { lock.withLock { count } }
  func increment() { lock.withLock { count += 1 } }
}
