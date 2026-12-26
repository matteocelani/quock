// The new words of a snapshot that carries the whole reply so far. Compared by Unicode scalar: a character still growing
// ("❤" then "❤️") is another Character, so a comparison by Character sent the whole reply again.
func textAdded(to sent: String, in snapshot: String) -> String {
  guard snapshot.unicodeScalars.starts(with: sent.unicodeScalars) else { return snapshot }
  return String(snapshot.unicodeScalars.dropFirst(sent.unicodeScalars.count))
}
