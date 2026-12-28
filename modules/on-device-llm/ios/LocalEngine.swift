import Foundation
import MLX
import MLXLLM
import MLXLMCommon
import os

enum LocalEngineError: LocalizedError {
  case notInstalled(String)
  case gpuFailed(String)
  case insufficientMemory(String, needed: UInt64, available: UInt64)

  var errorDescription: String? {
    switch self {
    case .notInstalled(let ref): "\(ref) is not downloaded on this device."
    case .gpuFailed: "The on-device model stopped because the GPU refused the work. Try again."
    case .insufficientMemory(let ref, _, _):
      "There is not enough free memory to run \(ref) right now. Close other apps and try again."
    }
  }
}

struct LocalTurn: Sendable {
  let role: String
  let content: String
}

enum LocalEvent: Sendable {
  case content(String)
  case thinking(String)
}

struct LocalStats: Sendable {
  let promptTokens: Int
  let generatedTokens: Int
  let promptSeconds: Double
  let generateSeconds: Double
  let loadSeconds: Double
  let peakMemoryBytes: Int
  // Why the reply ended: "complete"; "length" at the token cap; "cancelled"; "contextFull" when the context ran out
  // (with no reply, the turns that must stay did not fit); "inactive" / "lowMemory" when it ended to keep the app alive.
  var stopReason = "complete"
  var events = 0
  // Prompt tokens actually run this turn, the ones restored from the previous turn's snapshot instead, and the time
  // from the call to the first streamed token.
  var prefilledTokens = 0
  var reusedTokens = 0
  var firstTokenSeconds = 0.0
  // Oldest turns left out so the prompt fits the context.
  var droppedTurns = 0

  static func stopped(_ reason: String, promptTokens: Int = 0, loadSeconds: Double = 0) -> LocalStats {
    LocalStats(
      promptTokens: promptTokens, generatedTokens: 0, promptSeconds: 0, generateSeconds: 0, loadSeconds: loadSeconds,
      peakMemoryBytes: Memory.peakMemory, stopReason: reason)
  }

  var dictionary: [String: Any] {
    [
      "promptTokens": promptTokens,
      "generatedTokens": generatedTokens,
      "promptSeconds": promptSeconds,
      "generateSeconds": generateSeconds,
      "tokensPerSecond": generateSeconds > 0 ? Double(generatedTokens) / generateSeconds : 0,
      "loadSeconds": loadSeconds,
      "peakMemoryBytes": peakMemoryBytes,
      "events": events,
      "stopReason": stopReason,
      "prefilledTokens": prefilledTokens,
      "reusedTokens": reusedTokens,
      "firstTokenSeconds": firstTokenSeconds,
    ]
  }
}

// The cache as it stood after a turn's history, up to the assistant marker: the next turn of the same chat starts with
// exactly these tokens, so it restores this state and runs only what was added (the reply and the new message).
private final class PromptSnapshot: @unchecked Sendable {
  let ref: ModelReference
  let tokens: [Int]
  let cache: [KVCache]

  init(ref: ModelReference, tokens: [Int], cache: [KVCache]) {
    self.ref = ref
    self.tokens = tokens
    self.cache = cache
  }
}

private struct TurnOutcome: @unchecked Sendable {
  let stats: LocalStats
  let snapshots: [PromptSnapshot]
  var turns: [LocalTurn] = []
  var reply = ""
}

// One model resident at a time: an iPhone cannot hold two, and reloading costs seconds, so the last one stays warm.
actor LocalEngine {
  static let shared = LocalEngine()
  // MLX keeps freed buffers for reuse; on a phone that pool competes with the weights themselves.
  private static let bufferCacheLimit = 32 << 20
  // Caps the KV cache: a long chat would otherwise grow it until iOS kills the app. The oldest turns are dropped to fit
  // (ContextFit); left to rotate, the cache would lose the start of the prompt, memory notes included, without a word.
  private static let maxKVTokens = 8192
  // Free memory above the generation floor that the idle prefill (one more copy of the cache) needs to start.
  private static let followUpMemoryMargin: UInt64 = 256 << 20
  // A phone-sized model asked to reason can reason forever: qwen3.5:0.8b spent 1,500 tokens (37 s) on 17 × 23 without
  // answering. Past this budget the reasoning block is closed and the model must answer.
  private static let thinkingBudgetTokens = 768

  private var container: ModelContainer?
  private var loadedRef: ModelReference?
  // States a next turn can resume from: the prompt up to this turn's reply, and the history including the reply.
  private var snapshots: [PromptSnapshot] = []
  // The idle-time prefill of that history (prefillFollowUp); the next call waits for it instead of racing it.
  private var followUp: Task<Void, Never>?
  // Where the last chat too long for the context was cut.
  private var historyCut: HistoryCut?
  // Loading, replying and unloading take turns: the actor alone lets a second call in at every await, and a load that
  // starts while another model answers or loads would hold two in memory.
  private var isBusy = false
  private var waiting: [(id: UUID, turn: CheckedContinuation<Bool, Never>)] = []
  // The model being loaded, which is not `loadedRef` yet but already has its files open.
  private var loadingRef: ModelReference?
  // The model whose files are due a full read, and that read while it runs.
  private var checkDue: ModelReference?
  private var fullCheck: Task<Void, Never>?
  // Models already run once since they loaded: the first run also builds every GPU kernel it uses.
  private var warmed = Set<ModelReference>()
  // Prompt tokens prefilled per model call before the snapshot point.
  private static let prefillChunk = 512
  // Where each family's assistant turn starts: ChatML (Qwen) and Gemma 4.
  private static let assistantMarkers = ["<|im_start|>assistant", "<|turn>model"]

  // False when the caller was cancelled while it waited: it then has no turn to give back.
  private func takeTurn(first: Bool = false) async -> Bool {
    guard isBusy else {
      isBusy = true
      return true
    }
    let id = UUID()
    return await withTaskCancellationHandler {
      await withCheckedContinuation { turn in
        if Task.isCancelled { turn.resume(returning: false) } else { waiting.insert((id, turn), at: first ? 0 : waiting.count) }
      }
    } onCancel: {
      Task { await self.stopWaiting(id) }
    }
  }

  private func stopWaiting(_ id: UUID) {
    guard let index = waiting.firstIndex(where: { $0.id == id }) else { return }
    waiting.remove(at: index).turn.resume(returning: false)
  }

  private func endTurn() {
    guard waiting.isEmpty else { return waiting.removeFirst().turn.resume(returning: true) }
    isBusy = false
    startFullCheck()
  }

  // Once the engine is idle, so neither the load nor the reply it was for waits; one that starts meanwhile keeps the
  // fast cores. A mismatch lets the model go, and the next load reads its files first and ends in `corrupted`.
  private func startFullCheck() {
    guard let ref = checkDue, fullCheck == nil else { return }
    checkDue = nil
    fullCheck = Task.detached(priority: .utility) {
      var isWhole = false
      do {
        try LocalModelStore.verifyFiles(of: ref, inFull: true)
        isWhole = true
      } catch LocalModelStoreError.corrupted {
        await self.unload(ref)
      } catch {
        // A read that fails proves nothing: the model stays, and its next load asks for the read again.
      }
      await self.endFullCheck(of: ref, isWhole: isWhole)
    }
  }

  private func endFullCheck(of ref: ModelReference, isWhole: Bool) {
    fullCheck = nil
    // Loaded again while its files were read, it asked for the read that has just ended.
    if isWhole, checkDue == ref { checkDue = nil }
    // Another model's read may have come due meanwhile, and no turn has to end again to start it.
    if !isBusy { startFullCheck() }
  }

  // Only inside a turn.
  private func load(_ ref: ModelReference) async throws -> (ModelContainer, Double) {
    if let container, loadedRef == ref { return (container, 0) }
    loadingRef = ref
    defer { loadingRef = nil }
    await release()
    guard let installed = LocalModelStore.installed(ref) else { throw LocalEngineError.notInstalled(ref.display) }
    // Offering uses a fixed share of RAM; loading checks what is actually free now, which other apps can shrink.
    let needed = AppMemory.neededToLoad(bytes: installed.residentBytes ?? installed.bytes)
    let available = AppMemory.available
    guard needed <= available else {
      throw LocalEngineError.insufficientMemory(ref.display, needed: needed, available: available)
    }
    Memory.cacheLimit = Self.bufferCacheLimit
    let start = Date()
    checkDue = try LocalModelStore.verifyFiles(of: ref) ? ref : nil
    await FlashEmbeddings.registerIfNeeded()
    FlashEmbeddings.loadingDirectory = LocalModelStore.directory(for: ref)
    // The text-only factory by name: the generic loader picks whichever factory is linked first, and a multimodal one
    // would claim qwen3.5 (its config carries a vision tower) with a model this engine does not drive.
    let loaded: ModelContainer
    do {
      loaded = try await LLMModelFactory.shared.loadContainer(
        from: LocalModelStore.directory(for: ref), using: TransformersTokenizerLoader())
    } catch {
      // Everything is read right here: the read due after this turn would only repeat it.
      checkDue = nil
      // Files that look unchanged were trusted. The loader trips only over a damaged header or config, not over damaged
      // weights: this tells that damage apart from any other failure, and the weekly read finds the rest.
      try LocalModelStore.verifyFiles(of: ref, inFull: true)
      throw error
    }
    container = loaded
    loadedRef = ref
    return (loaded, Date().timeIntervalSince(start))
  }

  // The idle-time prefill holds the loaded model until its current chunk ends; releasing the model before it stops would
  // leave it in memory beside the next one (1.6 GB still allocated after unloading qwen3.5:2b on the Mac bench).
  private func stopFollowUp() async {
    followUp?.cancel()
    await followUp?.value
    followUp = nil
  }

  // Loads and warms the model so the first message pays neither (iPhone qwen3.5:2b: 1.2 s load + 1.1 s to first token
  // vs 0.3 s). False when busy or inactive: a reply must not wait for a warm-up, so the caller asks again later.
  @discardableResult
  func prepare(_ ref: ModelReference) async throws -> Bool {
    guard ForegroundGate.shared.isActive, !isBusy else { return false }
    isBusy = true
    defer { endTurn() }
    if loadedRef == ref, warmed.contains(ref) { return true }
    let (container, _) = try await load(ref)
    guard ForegroundGate.shared.isActive else { return false }
    try await container.perform { context in
      let input = UserInput(chat: [.user("Hello")], additionalContext: ["enable_thinking": false])
      let tokens = try await context.processor.prepare(input: input).text.tokens.flattened().asArray(Int.self)
      let cache = try context.model.newCache(parameters: GenerateParameters(maxKVSize: Self.maxKVTokens))
      // A prompt-shaped pass and a single-token one: prefill and decode run different kernels.
      let logits = context.model(MLXArray(tokens)[.newAxis], cache: cache)
      let next = argMax(logits[0, -1], axis: -1)
      eval(context.model(next.reshaped([1, 1]), cache: cache))
    }
    _ = MLXFailure.take()
    warmed.insert(ref)
    return true
  }

  // With a model, only if that one is loaded or loading. Waits for the reply in flight (whoever cannot cancels it first)
  // but not for those queued: a delete must not sit through a whole reply of another model.
  func unload(_ ref: ModelReference? = nil) async {
    guard ref == nil || loadedRef == ref || loadingRef == ref else { return }
    guard await takeTurn(first: true) else { return }
    defer { endTurn() }
    if ref == nil || loadedRef == ref { await release() }
  }

  // For a model that is only kept warm: a reply, a load or an unload in flight goes on, and this does nothing.
  func unloadIfIdle() async {
    guard !isBusy, loadedRef != nil else { return }
    isBusy = true
    defer { endTurn() }
    await release()
  }

  private func release() async {
    await stopFollowUp()
    container = nil
    loadedRef = nil
    snapshots = []
    historyCut = nil
    warmed = []
    Memory.clearCache()
  }

  // Why work on the GPU has to end here, if it does; while the app is only inactive it waits instead.
  private static func reasonToStop() async -> String? {
    await ForegroundGate.shared.waitWhileInactive()
    if Task.isCancelled { return "cancelled" }
    if ForegroundGate.shared.phase == .background { return "inactive" }
    return AppMemory.available < AppMemory.generationFloorBytes ? "lowMemory" : nil
  }

  // Asked before every chunk and once after the last: a long prompt takes a phone many seconds, and Stop, a lock or
  // memory running out must not wait for all of it. Returns why it stopped, if it did.
  static func prefill(
    _ tokens: [Int], from start: Int, to end: Int, into cache: [KVCache], model: any LanguageModel,
    until reasonToStop: () async -> String?
  ) async throws -> String? {
    for position in stride(from: start, to: end, by: prefillChunk) {
      if let reason = await reasonToStop() { return reason }
      let chunk = tokens[position ..< min(end, position + prefillChunk)]
      _ = model(MLXArray(Array(chunk))[.newAxis], cache: cache)
      eval(cache.flatMap(\.state))
      if let failure = MLXFailure.take() { throw LocalEngineError.gpuFailed(failure) }
    }
    return await reasonToStop()
  }

  // A cache that ran past its cap no longer describes the whole prefix, so it is not kept. Gemma's sliding layers drop
  // tokens by design, and what they hold is all the next token looks at: a chat past that window still resumes.
  static func hasLostTokens(_ cache: [KVCache]) -> Bool {
    cache.contains { $0.evictedTokenCount > 0 && ($0.maxSize ?? 0) >= maxKVTokens }
  }

  // A reply that ends inside an emoji is flushed with a replacement character, which Continue would build on.
  static func withoutCutCharacter(_ text: String) -> String {
    var text = text
    while text.last == "\u{FFFD}" { text.removeLast() }
    return text
  }

  private static func chat(_ turns: [LocalTurn]) -> [Chat.Message] {
    turns.map { turn in
      switch turn.role {
      case "system": .system(turn.content)
      case "assistant": .assistant(turn.content)
      default: .user(turn.content)
      }
    }
  }

  func generate(
    _ ref: ModelReference,
    turns: [LocalTurn],
    think: Bool?,
    maxTokens: Int,
    // How many of the last turns are never dropped to fit the context.
    keptTurns: Int = 1,
    // A request beside the chat (its title): it leaves the chat's cached prompt alone, and nothing follows it.
    isAside: Bool = false,
    // Benchmarks pin sampling (0 = greedy) so two variants of a model can be compared token for token.
    temperatureOverride: Float? = nil,
    onEvent: @escaping @Sendable (LocalEvent) -> Void
  ) async throws -> LocalStats {
    guard await takeTurn() else { return .stopped("cancelled") }
    defer { endTurn() }
    await followUp?.value
    followUp = nil
    // Loading moves the weights to the GPU too, so it waits for the foreground like generation does. Memory is judged
    // by the load itself, once the model before is gone.
    if let reason = await Self.reasonToStop(), reason != "lowMemory" { return .stopped(reason) }
    _ = MLXFailure.take()
    let (container, loadSeconds) = try await load(ref)
    Memory.peakMemory = 0
    // Chat turns that end on the assistant ask for the rest of that reply: its own words follow the opening of the turn,
    // so the model goes on from its last one instead of being told to, which made it repeat itself.
    let half = turns.count > 1 && turns.last?.role == "assistant" ? turns.last?.content : nil
    let think = half == nil ? think : false
    // No preference leaves the model's own template default in charge, exactly as an omitted `think` does on the cloud.
    let templateContext: [String: any Sendable]? = think.map { ["enable_thinking": $0] }
    // Qwen's published sampling defaults for each mode.
    let isThinking = think ?? true
    let parameters = GenerateParameters(
      maxTokens: maxTokens, maxKVSize: Self.maxKVTokens,
      temperature: temperatureOverride ?? (isThinking ? 0.6 : 0.7),
      topP: temperatureOverride == nil ? (isThinking ? 0.95 : 0.8) : 1.0)

    // QUOCK_LLM_NO_PREFIX_REUSE lets the benchmark measure the cold path against the reusing one.
    let previous = ProcessInfo.processInfo.environment["QUOCK_LLM_NO_PREFIX_REUSE"] == nil && !isAside ? snapshots : []
    if !isAside { snapshots = [] }
    let previousCut = isAside ? nil : historyCut
    let (outcome, cut): (TurnOutcome, HistoryCut?) = try await container.perform { [parameters] context in
      var parameters = parameters
      let start = Date()
      let fit: ContextFit
      do {
        fit = try await ContextFit.fit(
          turns, keeping: keptTurns, contextTokens: Self.maxKVTokens, maxTokens: maxTokens, previous: previousCut
        ) { turns in
          let asked = half == nil ? turns : Array(turns.dropLast())
          let input = UserInput(chat: Self.chat(asked), additionalContext: templateContext)
          let opening = try await context.processor.prepare(input: input).text.tokens.flattened().asArray(Int.self)
          return opening + (half.map { context.tokenizer.encode(text: $0, addSpecialTokens: false) } ?? [])
        }
      } catch is CancellationError {
        return (TurnOutcome(stats: .stopped("cancelled", loadSeconds: loadSeconds), snapshots: previous), previousCut)
      }
      let promptTokens = fit.prompt
      // Nothing was added to the cache of the turn before, so it still serves the next one, memory allowing.
      func stopped(_ reason: String) -> (TurnOutcome, HistoryCut?) {
        let stats = LocalStats.stopped(reason, promptTokens: promptTokens.count, loadSeconds: loadSeconds)
        return (TurnOutcome(stats: stats, snapshots: reason == "lowMemory" ? [] : previous), fit.cut)
      }
      if fit.isTooLong { return stopped("contextFull") }
      let replyTokens = min(maxTokens, Self.maxKVTokens - promptTokens.count)
      parameters.maxTokens = replyTokens
      let boundary = Self.reuseBoundary(of: promptTokens, tokenizer: context.tokenizer)
      let cache: [KVCache]
      var position = 0
      if let restored = previous
        .filter({ $0.ref == ref && $0.tokens.count <= boundary && promptTokens.starts(with: $0.tokens) })
        .max(by: { $0.tokens.count < $1.tokens.count })
      {
        cache = restored.cache.map { $0.copy() }
        position = restored.tokens.count
      } else {
        cache = try context.model.newCache(parameters: parameters)
      }
      if let reason = try await Self.prefill(
        promptTokens, from: position, to: boundary, into: cache, model: context.model, until: Self.reasonToStop)
      {
        return stopped(reason)
      }
      let nextSnapshot =
        isAside || Self.hasLostTokens(cache)
        ? nil
        : PromptSnapshot(ref: ref, tokens: Array(promptTokens[..<boundary]), cache: cache.map { $0.copy() })
      // The generator reads what is left with no gate, so a half answer is read here, up to the one token it needs.
      let readEnd = half == nil ? boundary : max(boundary, promptTokens.count - 1)
      if let reason = try await Self.prefill(
        promptTokens, from: boundary, to: readEnd, into: cache, model: context.model, until: Self.reasonToStop)
      {
        return stopped(reason)
      }
      // Templates that open the reasoning block themselves leave the model already inside it; without this the
      // whole reasoning would be routed to the answer.
      let isPrimedInsideReasoning =
        context.configuration.reasoningConfig.map {
          ReasoningEventEmitter.promptEndsInsideReasoning(
            promptTokens: promptTokens, config: $0, tokenizer: context.tokenizer)
        } ?? false
      var components = GenerationComponents()
      if think == true, let reasoning = context.configuration.reasoningConfig,
        let budget = try? ThinkingBudgetConfiguration(maximumTokenCount: Self.thinkingBudgetTokens),
        let processor = try? ThinkingBudgetProcessor(
          configuration: budget, reasoning: reasoning, tokenizer: context.tokenizer)
      {
        components = components.appendingLogitProcessor { processor }
      }
      let iterator = GatedTokenIterator(
        try TokenIterator(
          input: LMInput(tokens: MLXArray(Array(promptTokens[readEnd...]))), model: context.model, cache: cache,
          parameters: parameters, components: components))
      // generateTask hands back the producer as well as the stream: stopping reading is not enough, the producer
      // finishes its token on the GPU, so it is cancelled and awaited before this returns.
      let (stream, producer) = generateTask(
        promptTokenCount: promptTokens.count, modelConfiguration: context.configuration,
        tokenizer: context.tokenizer, iterator: iterator, toolCallPolicy: parameters.toolCallPolicy,
        reasoningPrimedInside: isPrimedInsideReasoning)

      var info: GenerateCompletionInfo?
      var stopReason = "complete"
      var failure: String?
      var firstToken: Double?
      var reply = ""
      for await item in stream {
        if Task.isCancelled { break }
        if let message = MLXFailure.take() {
          failure = message
          break
        }
        if AppMemory.available < AppMemory.generationFloorBytes {
          stopReason = "lowMemory"
          break
        }
        switch item {
        case .chunk(let chunk):
          let text = Self.withoutCutCharacter(chunk)
          if text.isEmpty { continue }
          if firstToken == nil { firstToken = Date().timeIntervalSince(start) }
          reply += text
          onEvent(.content(text))
        case .reasoning(let text):
          if firstToken == nil { firstToken = Date().timeIntervalSince(start) }
          onEvent(.thinking(text))
        case .info(let completion): info = completion
        default: break
        }
      }
      producer.cancel()
      await producer.value
      if let failure { throw LocalEngineError.gpuFailed(failure) }
      if stopReason == "complete" {
        switch info?.stopReason {
        case .stop: break
        case .length: stopReason = replyTokens < maxTokens ? "contextFull" : "length"
        // The loop ends early only for a cancel or, through its gate, for the background.
        default: stopReason = Task.isCancelled ? "cancelled" : "inactive"
        }
      }
      var stats = LocalStats(
        promptTokens: promptTokens.count,
        generatedTokens: info?.generationTokenCount ?? 0,
        promptSeconds: info?.promptTime ?? 0,
        generateSeconds: info?.generateTime ?? 0,
        loadSeconds: loadSeconds,
        peakMemoryBytes: Memory.peakMemory, stopReason: stopReason)
      stats.prefilledTokens = promptTokens.count - position
      stats.reusedTokens = position
      stats.firstTokenSeconds = firstToken ?? 0
      stats.droppedTurns = turns.count - fit.turns.count
      return (
        TurnOutcome(stats: stats, snapshots: nextSnapshot.map { [$0] } ?? [], turns: fit.turns, reply: reply), fit.cut)
    }
    if !isAside {
      snapshots = outcome.snapshots
      historyCut = cut
    } else if outcome.stats.stopReason == "lowMemory" {
      snapshots = []
    }
    guard outcome.stats.generatedTokens > 0 else { return outcome.stats }
    warmed.insert(ref)
    // Only after a finished reply: one at its token cap is followed by Continue, which needs the turn left open.
    if let base = outcome.snapshots.first, outcome.stats.stopReason == "complete",
      !outcome.reply.isEmpty,
      !Task.isCancelled, ProcessInfo.processInfo.environment["QUOCK_LLM_NO_PREFIX_REUSE"] == nil,
      // The extended copy of the cache is optional; it is not worth running a phone short of memory.
      AppMemory.available > AppMemory.generationFloorBytes + Self.followUpMemoryMargin
    {
      // A resumed reply is one turn: its first half and what was just added.
      let said = half == nil ? outcome.turns : Array(outcome.turns.dropLast())
      let history = Self.chat(said) + [.assistant((half ?? "") + outcome.reply)]
      followUp = Task { await self.prefillFollowUp(ref, container, history, templateContext, base) }
    }
    return outcome.stats
  }

  // While the reply is read, the next turn's history is prefilled into a copy of this cache up to where the next user
  // message begins, found by rendering two placeholder messages and keeping the shared tokens (template-agnostic).
  private func prefillFollowUp(
    _ ref: ModelReference, _ container: ModelContainer, _ history: [Chat.Message],
    _ templateContext: [String: any Sendable]?, _ base: PromptSnapshot
  ) async {
    let extended: PromptSnapshot?? = try? await container.perform { context in
      var renderings: [[Int]] = []
      for placeholder in ["?", "Ok."] {
        let input = UserInput(chat: history + [.user(placeholder)], additionalContext: templateContext)
        renderings.append(try await context.processor.prepare(input: input).text.tokens.flattened().asArray(Int.self))
      }
      let shared = zip(renderings[0], renderings[1]).prefix(while: { $0 == $1 }).count
      let tokens = Array(renderings[0][..<shared])
      guard tokens.count > base.tokens.count, tokens.starts(with: base.tokens) else { return nil }
      let cache = base.cache.map { $0.copy() }
      // Never on the GPU in the background, and never ahead of a turn the user is waiting for.
      let stopped = try await Self.prefill(
        tokens, from: base.tokens.count, to: tokens.count, into: cache, model: context.model
      ) { ForegroundGate.shared.isActive && !Task.isCancelled ? nil : "inactive" }
      guard stopped == nil, !Self.hasLostTokens(cache) else { return nil }
      return PromptSnapshot(ref: ref, tokens: tokens, cache: cache)
    }
    // The extended state covers everything the base one does and more, so it replaces it: keeping both held two copies
    // of a long chat's cache between turns. If the next prompt does not extend it, the next turn simply prefills.
    if let extended = extended ?? nil, !Task.isCancelled {
      snapshots = [extended]
    }
  }

  // Where this turn's snapshot ends: just after the last assistant marker (the start of the reply being generated),
  // which is where the next turn's prompt stops matching. At least one token is always left for the generator.
  static func reuseBoundary(of tokens: [Int], tokenizer: any Tokenizer) -> Int {
    let last = max(0, tokens.count - 1)
    var best: Int?
    for text in assistantMarkers {
      let marker = tokenizer.encode(text: text, addSpecialTokens: false)
      guard !marker.isEmpty, tokens.count > marker.count else { continue }
      var index = tokens.count - marker.count
      while index >= 0 {
        if tokens[index ..< index + marker.count].elementsEqual(marker) {
          best = max(best ?? 0, index + marker.count)
          break
        }
        index -= 1
      }
    }
    return min(best ?? last, last)
  }
}
