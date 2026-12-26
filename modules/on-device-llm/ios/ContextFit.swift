import Foundation

// Where a chat too long for the context was cut, so the next turn cuts there again and its prompt starts the same.
struct HistoryCut: Sendable {
  let droppedTurns: Int
  let promptTokens: Int
  // Tells the chat it was made for from another one: the turns up to the first kept one.
  let head: Int
}

// The prompt of a chat with its oldest turns left out until it fits. The same rule as the Android engine's
// (engine.cpp), so a chat behaves alike on both.
struct ContextFit {
  // A long prompt makes way until this share of the context is free, so a full chat still gets a reply of some length.
  private static let replyShareOfContext = 4
  // A new cut goes deeper than it must: cutting at every message would read the whole prompt again each time.
  private static let cutShareOfContext = 2
  // Room without which a prompt that takes the whole context could not be answered at all.
  private static let minimumReplyTokens = 8

  let turns: [LocalTurn]
  let prompt: [Int]
  let cut: HistoryCut?
  let isTooLong: Bool

  static func fit(
    _ turns: [LocalTurn], keeping keptTurns: Int, contextTokens: Int, maxTokens: Int, previous: HistoryCut?,
    render: ([LocalTurn]) async throws -> [Int]
  ) async throws -> ContextFit {
    let budget = contextTokens - min(maxTokens, contextTokens / replyShareOfContext)
    func result(_ turns: [LocalTurn], _ prompt: [Int], _ cut: HistoryCut?) -> ContextFit {
      ContextFit(
        turns: turns, prompt: prompt, cut: cut, isTooLong: prompt.count + minimumReplyTokens >= contextTokens)
    }
    let whole = try await render(turns)
    let spoken = turns.filter { $0.role != "system" }
    // Some templates refuse a chat that opens with the assistant, so a cut always lands on a user turn.
    let cuts = spoken.indices.dropFirst().filter {
      $0 + max(keptTurns, 1) <= spoken.count && spoken[$0].role == "user"
    }
    guard whole.count > budget, let deepest = cuts.last else { return result(turns, whole, previous) }

    func dropping(_ count: Int) async throws -> (turns: [LocalTurn], prompt: [Int]) {
      // Fitting a long chat renders it many times over, and Stop must not wait for that.
      try Task.checkCancellation()
      var left = count
      let kept = turns.filter { turn in
        guard turn.role != "system", left > 0 else { return true }
        left -= 1
        return false
      }
      return (kept, try await render(kept))
    }
    func head(_ cut: Int) -> Int {
      var hasher = Hasher()
      for turn in spoken[...cut] {
        hasher.combine(turn.role)
        hasher.combine(turn.content)
      }
      return hasher.finalize()
    }

    if let previous, cuts.contains(previous.droppedTurns), head(previous.droppedTurns) == previous.head {
      let again = try await dropping(previous.droppedTurns)
      // A retry, edit or branch near the old cut leaves less than it did when made; older turns fit again, so cut anew.
      if again.prompt.count <= budget, again.prompt.count >= previous.promptTokens {
        return result(again.turns, again.prompt, previous)
      }
    }

    // The fewest dropped turns that fit, or the most that may go when nothing does.
    let last = try await dropping(deepest)
    let limit = last.prompt.count <= contextTokens / cutShareOfContext ? contextTokens / cutShareOfContext : budget
    var best = (dropped: deepest, turns: last.turns, prompt: last.prompt)
    if last.prompt.count <= limit {
      var low = 0
      var high = cuts.count - 1
      while low < high {
        let middle = (low + high) / 2
        let candidate = try await dropping(cuts[middle])
        if candidate.prompt.count <= limit {
          high = middle
          best = (cuts[middle], candidate.turns, candidate.prompt)
        } else {
          low = middle + 1
        }
      }
    }
    // A message too long on its own is refused; the cut from before it still serves the shorter one that follows.
    let fits = best.prompt.count <= budget
    let cut = fits
      ? HistoryCut(droppedTurns: best.dropped, promptTokens: best.prompt.count, head: head(best.dropped)) : previous
    return result(best.turns, best.prompt, cut)
  }
}
