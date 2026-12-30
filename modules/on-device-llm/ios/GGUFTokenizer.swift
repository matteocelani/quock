import Foundation

// The tokenizer files an MLX build ships, written from the vocabulary a GGUF carries.
struct GGUFTokenizer {
  // A GGUF names the rule that splits text into words and leaves the rule itself to the reader: this is Qwen 3.5's, as
  // in the tokenizer.json of Ollama's own MLX builds of it.
  private static let splitPatterns = [
    "qwen35":
      #"(?i:'s|'t|'re|'ve|'m|'ll|'d)|[^\r\n\p{L}\p{N}]?[\p{L}\p{M}]+|\p{N}| ?[^\s\p{L}\p{M}\p{N}]+[\r\n]*|\s*[\r\n]+|\s+(?!\S)|\s+"#
  ]
  private enum TokenType { static let (normal, control, userDefined, unused) = (1, 3, 4, 5) }

  private let tokens: [String]
  private let types: [Int]
  private let merges: [String]
  private let pattern: String
  private let template: String
  private let end: Int
  private let padding: Int

  // The end of a turn, then the end of a text, which a model may write instead.
  var endTokens: [Int] { end == padding ? [end] : [end, padding] }

  init(_ header: GGUFHeader, vocabulary: Int) throws {
    let prefix = "tokenizer.ggml."
    guard header.text(prefix + "model") == "gpt2", let pattern = header.text(prefix + "pre").flatMap({ Self.splitPatterns[$0] }),
      let tokens = header.texts(prefix + "tokens"), tokens.count == vocabulary, Set(tokens).count == vocabulary,
      let types = header.integers(prefix + "token_type"), types.count == vocabulary,
      let merges = header.texts(prefix + "merges"), let end = header.integer(prefix + "eos_token_id"),
      let padding = header.integer(prefix + "padding_token_id"), tokens.indices.contains(end),
      tokens.indices.contains(padding), header.flag(prefix + "add_bos_token") != true,
      let template = header.text("tokenizer.chat_template"), !template.isEmpty,
      // The tokenizer ends the process on a merge that does not name two parts.
      merges.allSatisfy({ $0.utf8.split(separator: UInt8(ascii: " "), omittingEmptySubsequences: false).map(\.isEmpty) == [false, false] })
    else { throw OllamaRegistryError.malformedTensor("tokenizer") }
    (self.tokens, self.types, self.merges, self.pattern) = (tokens, types, merges, pattern)
    (self.template, self.end, self.padding) = (template, end, padding)
  }

  func write(in directory: URL) throws {
    let configuration: [String: Any] = [
      "tokenizer_class": "Qwen2Tokenizer", "chat_template": template, "eos_token": tokens[end],
      "pad_token": tokens[padding], "add_bos_token": false, "add_prefix_space": false,
      "clean_up_tokenization_spaces": false,
    ]
    try JSONSerialization.data(withJSONObject: configuration, options: [.prettyPrinted, .sortedKeys])
      .write(to: directory.appending(path: "tokenizer_config.json"), options: .atomic)
    try tokenizerJSON().write(to: directory.appending(path: "tokenizer.json"), options: .atomic)
  }

  // Written by hand: as Foundation objects its half a million strings would take a phone's memory while a model installs.
  private func tokenizerJSON() throws -> Data {
    let byteLevel: [String: Any] = ["type": "ByteLevel", "add_prefix_space": false, "trim_offsets": false, "use_regex": false]
    let frame: [String: Any] = [
      "version": "1.0", "normalizer": ["type": "NFC"], "decoder": byteLevel, "post_processor": byteLevel,
      "pre_tokenizer": [
        "type": "Sequence",
        "pretokenizers": [
          ["type": "Split", "pattern": ["Regex": pattern], "behavior": "Isolated", "invert": false] as [String: Any],
          byteLevel,
        ],
      ] as [String: Any],
      "added_tokens": tokens.indices.filter { [TokenType.control, TokenType.userDefined].contains(types[$0]) }.map { id in
        [
          "id": id, "content": tokens[id], "special": types[id] == TokenType.control, "normalized": false,
          "single_word": false, "lstrip": false, "rstrip": false,
        ] as [String: Any]
      },
    ]
    var json = try JSONSerialization.data(withJSONObject: frame, options: [.sortedKeys])
    json.removeLast()
    json.append(contentsOf: #","model":{"type":"BPE","ignore_merges":false,"vocab":{"#.utf8)
    var isFirst = true
    func separate() {
      if !isFirst { json.append(UInt8(ascii: ",")) }
      isFirst = false
    }
    for id in tokens.indices where types[id] == TokenType.normal {
      separate()
      Self.append(tokens[id], to: &json)
      json.append(contentsOf: ":\(id)".utf8)
    }
    json.append(contentsOf: #"},"merges":["#.utf8)
    isFirst = true
    for merge in merges {
      separate()
      Self.append(merge, to: &json)
    }
    json.append(contentsOf: "]}}".utf8)
    return json
  }

  private static func append(_ text: String, to json: inout Data) {
    json.append(UInt8(ascii: "\""))
    for byte in text.utf8 {
      switch byte {
      case UInt8(ascii: "\""), UInt8(ascii: "\\"): json.append(contentsOf: [UInt8(ascii: "\\"), byte])
      case 0 ..< 0x20: json.append(contentsOf: String(format: "\\u%04x", byte).utf8)
      default: json.append(byte)
      }
    }
    json.append(UInt8(ascii: "\""))
  }
}
