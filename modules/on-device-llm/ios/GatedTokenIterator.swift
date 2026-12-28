import Foundation
import MLXLMCommon

// Holds the token loop while the app is inactive or briefly away, and ends it once the app is gone. It sits in the loop
// itself: the library generates ahead of whoever reads the stream, so a reader that waits does not stop the GPU.
struct GatedTokenIterator: TokenIteratorProtocol {
  private var base: TokenIterator
  private let gate: ForegroundGate

  init(_ base: TokenIterator, gate: ForegroundGate = .shared) {
    self.base = base
    self.gate = gate
  }

  mutating func next() -> Int? { gate.holdWhileInactive() ? base.next() : nil }

  var maxTokens: Int? { base.maxTokens }
  var tokenCount: Int { base.tokenCount }
  var promptPrefillTime: TimeInterval { base.promptPrefillTime }
  var state: LMOutput.State? { base.state }
  var lastLogProbabilities: DeferredTokenLogProbabilities? { base.lastLogProbabilities }
  var evictedTokenCount: Int { base.evictedTokenCount }
  var reasoningTokenCount: Int? { base.reasoningTokenCount }

  mutating func recordEmittedToken(_ token: Int) { base.recordEmittedToken(token) }
  mutating func discardGeneratedToken() { base.discardGeneratedToken() }
}
