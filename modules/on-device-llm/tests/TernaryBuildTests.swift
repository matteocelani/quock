import Foundation
import MLX
import MLXLLM
import MLXLMCommon
import MLXNN
import XCTest

@testable import OnDeviceLLMCore

// A two-layer ternary build as GGUF, small enough to write by hand and laid out the way Ollama's are.
struct TernaryFixture {
  enum Entry {
    case integer(UInt32), number(Float), flag(Bool), text(String), integers([Int32]), texts([String])
  }

  struct Tensor {
    var dimensions: [Int]
    var type: UInt32
    var bytes: [UInt8]
  }

  static let (width, hidden, block, state, keyHeads, valueHeads) = (256, 512, 64, 64, 2, 4)
  static let tokens = ["a", "b", "c", "Ġ", "ab", "Ġab", "\"", "\\", "é", "<|im_end|>", "<|endoftext|>", "[PAD]"]
  static let types: [Int32] = [1, 1, 1, 1, 1, 1, 1, 1, 1, 3, 3, 5]

  var entries: [String: Entry]
  var tensors: [String: Tensor] = [:]
  // Every weight as it stands in the file, by GGUF name.
  private(set) var weights: [String: [Float]] = [:]
  private var random = SystemRandomNumberGenerator()

  // Made once: its random weights take longer than any test that uses them.
  static let small = TernaryFixture()
  // The larger builds: a head of its own, here with the numbers of the input table.
  static let untied: TernaryFixture = {
    var fixture = small
    fixture.entries["prism.hadamard.version"] = .integer(1)
    fixture.entries["prism.hadamard.tied_output"] = nil
    fixture.tensors["output.weight"] = fixture.tensors["token_embd.weight"]
    if case .texts(let names) = fixture.entries["prism.hadamard.weight_names"] {
      fixture.entries["prism.hadamard.weight_names"] = .texts(names + ["output.weight"])
    }
    return fixture
  }()

  private init() {
    let (width, hidden, values) = (Self.width, Self.hidden, Self.valueHeads * Self.state)
    let widths = [width, hidden]
    entries = [
      "general.architecture": .text("qwen35"), "qwen35.block_count": .integer(2), "qwen35.context_length": .integer(1024),
      "qwen35.embedding_length": .integer(UInt32(width)), "qwen35.feed_forward_length": .integer(UInt32(hidden)),
      "qwen35.attention.head_count": .integer(4), "qwen35.attention.head_count_kv": .integer(2),
      "qwen35.attention.key_length": .integer(64), "qwen35.attention.layer_norm_rms_epsilon": .number(1e-6),
      "qwen35.rope.freq_base": .number(10000), "qwen35.rope.dimension_count": .integer(16),
      "qwen35.full_attention_interval": .integer(2), "qwen35.ssm.conv_kernel": .integer(4),
      "qwen35.ssm.state_size": .integer(UInt32(Self.state)), "qwen35.ssm.group_count": .integer(UInt32(Self.keyHeads)),
      "qwen35.ssm.time_step_rank": .integer(UInt32(Self.valueHeads)),
      "prism.hadamard.version": .integer(2), "prism.hadamard.tied_output": .flag(true),
      "prism.hadamard.block_size": .integer(UInt32(Self.block)),
      "prism.hadamard.transform": .text("normalized-sylvester-walsh-hadamard"),
      "prism.hadamard.axis": .text("input-last-dimension"), "prism.hadamard.sign_mode": .text("explicit"),
      "prism.hadamard.sign_widths": .integers(widths.map(Int32.init)),
      "prism.hadamard.sign_values": .integers((0 ..< width + hidden).map { $0 % 3 == 0 ? -1 : 1 }),
      "prism.hadamard.inverse_weight_names": .texts(["token_embd.weight"]), "prism.hadamard.gdn_v_grouped": .flag(true),
      "tokenizer.ggml.model": .text("gpt2"), "tokenizer.ggml.pre": .text("qwen35"),
      "tokenizer.ggml.tokens": .texts(Self.tokens), "tokenizer.ggml.token_type": .integers(Self.types),
      "tokenizer.ggml.merges": .texts(["a b", "Ġ ab"]), "tokenizer.ggml.eos_token_id": .integer(9),
      "tokenizer.ggml.padding_token_id": .integer(10), "tokenizer.ggml.add_bos_token": .flag(false),
      "tokenizer.chat_template": .text("{{ messages[0].content }}"),
    ]
    addPacked("token_embd.weight", width, Self.tokens.count)
    addPlain("output_norm.weight", [width])
    for layer in 0 ..< 2 {
      let prefix = "blk.\(layer)."
      addPlain(prefix + "attn_norm.weight", [width])
      addPlain(prefix + "post_attention_norm.weight", [width])
      addPacked(prefix + "ffn_gate.weight", width, hidden)
      addPacked(prefix + "ffn_up.weight", width, hidden)
      addPacked(prefix + "ffn_down.weight", hidden, width)
    }
    let qkv = 2 * Self.keyHeads * Self.state + values
    addPacked("blk.0.attn_qkv.weight", width, qkv)
    addPacked("blk.0.attn_gate.weight", width, values)
    addPacked("blk.0.ssm_out.weight", values, width)
    addPlain("blk.0.ssm_alpha.weight", [width, Self.valueHeads])
    addPlain("blk.0.ssm_beta.weight", [width, Self.valueHeads])
    addPlain("blk.0.ssm_conv1d.weight", [4, qkv])
    addPlain("blk.0.ssm_dt.bias", [Self.valueHeads])
    addPlain("blk.0.ssm_a", [Self.valueHeads], in: -16 ... -1)
    addPlain("blk.0.ssm_norm.weight", [Self.state])
    addPacked("blk.1.attn_q.weight", width, 512)
    addPacked("blk.1.attn_k.weight", width, 128)
    addPacked("blk.1.attn_v.weight", width, 128)
    addPacked("blk.1.attn_output.weight", 256, width)
    addPlain("blk.1.attn_q_norm.weight", [64])
    addPlain("blk.1.attn_k_norm.weight", [64])
    entries["prism.hadamard.weight_names"] = .texts(
      tensors.filter { $0.value.type == 42 && $0.key != "token_embd.weight" }.map(\.key).sorted())
  }

  private mutating func addPlain(_ name: String, _ dimensions: [Int], in range: ClosedRange<Float> = 0.5 ... 1.5) {
    let values = (0 ..< dimensions.reduce(1, *)).map { _ in Float.random(in: range, using: &random) }
    weights[name] = values
    tensors[name] = Tensor(dimensions: dimensions, type: 0, bytes: values.withUnsafeBytes { Array($0) })
  }

  private mutating func addPacked(_ name: String, _ inputs: Int, _ rows: Int) {
    var (bytes, values): ([UInt8], [Float]) = ([], [])
    for _ in 0 ..< inputs * rows / 128 {
      let scale = Float16(Float.random(in: 0.001 ... 0.1, using: &random))
      for _ in 0 ..< 2 {
        let codes = (0 ..< 64).map { _ in UInt8.random(in: 0 ... 2, using: &random) }
        withUnsafeBytes(of: scale.bitPattern.littleEndian) { bytes.append(contentsOf: $0) }
        for start in stride(from: 0, to: 64, by: 4) {
          bytes.append(codes[start] | codes[start + 1] << 2 | codes[start + 2] << 4 | codes[start + 3] << 6)
        }
        values += codes.map { (Float($0) - 1) * Float(scale) }
      }
    }
    weights[name] = values
    tensors[name] = Tensor(dimensions: [inputs, rows], type: 42, bytes: bytes)
  }

  private static func append<T>(_ value: T, to data: inout Data) { withUnsafeBytes(of: value) { data.append(contentsOf: $0) } }

  private static func append(_ text: String, to data: inout Data) {
    append(UInt64(text.utf8.count), to: &data)
    data.append(contentsOf: text.utf8)
  }

  func header() -> Data {
    var data = Data("GGUF".utf8)
    Self.append(UInt32(3), to: &data)
    Self.append(UInt64(tensors.count), to: &data)
    Self.append(UInt64(entries.count), to: &data)
    // As in the real files: all that decides comes before the vocabulary.
    for (key, entry) in entries.sorted(by: { ($0.key.hasPrefix("tokenizer") ? 1 : 0, $0.key) < ($1.key.hasPrefix("tokenizer") ? 1 : 0, $1.key) }) {
      Self.append(key, to: &data)
      switch entry {
      case .integer(let value): Self.append(UInt32(4), to: &data); Self.append(value, to: &data)
      case .number(let value): Self.append(UInt32(6), to: &data); Self.append(value, to: &data)
      case .flag(let value): Self.append(UInt32(7), to: &data); data.append(value ? 1 : 0)
      case .text(let value): Self.append(UInt32(8), to: &data); Self.append(value, to: &data)
      case .integers(let values):
        for part in [UInt32(9), 5] { Self.append(part, to: &data) }
        Self.append(UInt64(values.count), to: &data)
        values.forEach { Self.append($0, to: &data) }
      case .texts(let values):
        for part in [UInt32(9), 8] { Self.append(part, to: &data) }
        Self.append(UInt64(values.count), to: &data)
        values.forEach { Self.append($0, to: &data) }
      }
    }
    var offset = 0
    for (name, tensor) in tensors.sorted(by: { $0.key < $1.key }) {
      Self.append(name, to: &data)
      Self.append(UInt32(tensor.dimensions.count), to: &data)
      tensor.dimensions.forEach { Self.append(UInt64($0), to: &data) }
      Self.append(tensor.type, to: &data)
      Self.append(UInt64(offset), to: &data)
      offset += Self.aligned(tensor.bytes.count)
    }
    return data
  }

  private static func aligned(_ count: Int) -> Int { (count + 31) / 32 * 32 }

  func file(header: Data? = nil) -> Data {
    var data = header ?? self.header()
    data.append(Data(count: Self.aligned(data.count) - data.count))
    for (_, tensor) in tensors.sorted(by: { $0.key < $1.key }) {
      data.append(contentsOf: tensor.bytes)
      data.append(Data(count: Self.aligned(tensor.bytes.count) - tensor.bytes.count))
    }
    return data
  }
}

final class TernaryBuildTests: XCTestCase {
  private let ref = try! ModelReference("bonsai-2:4b")

  private func unpack(_ file: Data) throws -> URL {
    let directory = FileManager.default.temporaryDirectory.appending(path: "quock-ternary-tests-\(UUID().uuidString)")
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    addTeardownBlock { try? FileManager.default.removeItem(at: directory) }
    try file.write(to: directory.appending(path: TernaryBuild.sourceName))
    try TernaryBuild.unpack(in: directory, of: ref)
    return directory
  }

  private func arrays(_ directory: URL) throws -> [String: MLXArray] {
    try loadArrays(url: directory.appending(path: "model-00001.safetensors"), stream: .cpu)
  }

  private func assertRefused(
    _ file: Data, because fragment: String = "", _ message: String = "", line: UInt = #line
  ) {
    XCTAssertThrowsError(try unpack(file), message, line: line) { error in
      guard let error = error as? OllamaRegistryError, error.isDefinitive else { return XCTFail("\(message): \(error)", line: line) }
      XCTAssertTrue(fragment.isEmpty || "\(error)".contains(fragment), "\(message): \(error)", line: line)
    }
  }

  // The value heads as GGUF stores them, back in the order of the key heads, worked out here by index alone.
  private func grouped(_ values: [Float], first: Int, rows: Int, columns: Int) -> [Float] {
    let (keys, perKey) = (TernaryFixture.keyHeads, TernaryFixture.valueHeads / TernaryFixture.keyHeads)
    var result = values
    for key in 0 ..< keys {
      for value in 0 ..< perKey {
        for index in 0 ..< rows * columns {
          result[(first + (key * perKey + value) * rows) * columns + index] =
            values[(first + (value * keys + key) * rows) * columns + index]
        }
      }
    }
    return result
  }

  func testEveryWeightComesOutAsItWas() throws {
    let fixture = TernaryFixture.small
    let arrays = try arrays(try unpack(fixture.file()))
    let state = TernaryFixture.state
    let linear = "language_model.model.layers.0.linear_attn."
    let attention = "language_model.model.layers.1.self_attn."
    var names = [
      "token_embd.weight": "language_model.model.embed_tokens.weight", "output_norm.weight": "language_model.model.norm.weight",
      "blk.0.attn_qkv.weight": linear + "in_proj_qkv.weight", "blk.0.attn_gate.weight": linear + "in_proj_z.weight",
      "blk.0.ssm_out.weight": linear + "out_proj.weight", "blk.0.ssm_alpha.weight": linear + "in_proj_a.weight",
      "blk.0.ssm_beta.weight": linear + "in_proj_b.weight", "blk.0.ssm_conv1d.weight": linear + "conv1d.weight",
      "blk.0.ssm_dt.bias": linear + "dt_bias", "blk.0.ssm_a": linear + "A_log", "blk.0.ssm_norm.weight": linear + "norm.weight",
      "blk.1.attn_q.weight": attention + "q_proj.weight", "blk.1.attn_k.weight": attention + "k_proj.weight",
      "blk.1.attn_v.weight": attention + "v_proj.weight", "blk.1.attn_output.weight": attention + "o_proj.weight",
      "blk.1.attn_q_norm.weight": attention + "q_norm.weight", "blk.1.attn_k_norm.weight": attention + "k_norm.weight",
    ]
    for layer in 0 ..< 2 {
      for (source, target) in [
        ("attn_norm", "input_layernorm"), ("post_attention_norm", "post_attention_layernorm"), ("ffn_gate", "mlp.gate_proj"),
        ("ffn_up", "mlp.up_proj"), ("ffn_down", "mlp.down_proj"),
      ] { names["blk.\(layer).\(source).weight"] = "language_model.model.layers.\(layer).\(target).weight" }
    }
    XCTAssertEqual(Set(names.keys), Set(fixture.tensors.keys))
    // First row, rows and width of what moves.
    let moved = [
      "blk.0.attn_qkv.weight": (2 * TernaryFixture.keyHeads * state, state, 256), "blk.0.attn_gate.weight": (0, state, 256),
      "blk.0.ssm_alpha.weight": (0, 1, 256), "blk.0.ssm_beta.weight": (0, 1, 256),
      "blk.0.ssm_conv1d.weight": (2 * TernaryFixture.keyHeads * state, state, 4), "blk.0.ssm_dt.bias": (0, 1, 1),
      "blk.0.ssm_a": (0, 1, 1),
    ]
    var seen: Set<String> = []
    for (source, target) in names {
      var expected = try XCTUnwrap(fixture.weights[source])
      if let (first, rows, columns) = moved[source] { expected = grouped(expected, first: first, rows: rows, columns: columns) }
      if source == "blk.0.ssm_a" { expected = expected.map { log(-$0) } }
      var array = try XCTUnwrap(arrays[target], target)
      seen.insert(target)
      if fixture.tensors[source]?.type == 42 {
        let base = String(target.dropLast(".weight".count))
        array = dequantized(
          array, scales: try XCTUnwrap(arrays[base + ".scales"]), biases: arrays[base + ".biases"], groupSize: 128, bits: 2,
          stream: .cpu)
        let signs = try XCTUnwrap(arrays[base + ".signs"]).asArray(Float.self)
        let start = signs.count == TernaryFixture.width ? 0 : TernaryFixture.width
        XCTAssertEqual(signs, (0 ..< signs.count).map { (start + $0) % 3 == 0 ? -1 : 1 }, base)
        seen.formUnion([".scales", ".biases", ".signs"].map { base + $0 })
      }
      XCTAssertEqual(array.asType(.float32, stream: .cpu).asArray(Float.self), expected, source)
    }
    XCTAssertEqual(seen, Set(arrays.keys), "nothing else is written")
    XCTAssertEqual(arrays[linear + "conv1d.weight"]?.shape, [512, 4, 1])
  }

  func testAnUntiedHeadIsKept() throws {
    var unnamed = TernaryFixture.untied
    unnamed.entries["prism.hadamard.weight_names"] = TernaryFixture.small.entries["prism.hadamard.weight_names"]
    assertRefused(unnamed.file(), because: "weight_names", "a rotated head has to be named")
    let directory = try unpack(TernaryFixture.untied.file())
    XCTAssertNotNil(try arrays(directory)["language_model.lm_head.signs"])
    let table = try loadArrays(url: directory.appending(path: "model-00002.safetensors"), stream: .cpu)
    let name = "language_model.model.embed_tokens."
    XCTAssertEqual(Set(table.keys), Set(["weight", "scales", "biases"].map { name + $0 }), "alone, to be put aside whole")
    let packed = try XCTUnwrap(table[name + "weight"])
    XCTAssertEqual(
      dequantized(
        packed, scales: try XCTUnwrap(table[name + "scales"]), biases: table[name + "biases"], groupSize: 128, bits: 2,
        stream: .cpu
      ).asType(.float32, stream: .cpu).asArray(Float.self), TernaryFixture.small.weights["token_embd.weight"])
  }

  // The answer of a prompt and of the single tokens after it, which the model reads in a compiled step.
  private func answer(_ directory: URL, on type: Embedding.Type) async throws -> [MLXArray] {
    let configuration = try Data(contentsOf: directory.appending(path: "config.json"))
    await FlashEmbeddings.registerIfNeeded()
    FlashEmbeddings.loadingDirectory = directory
    defer { FlashEmbeddings.loadingDirectory = nil }
    let model = try await LLMTypeRegistry.shared.createModel(configuration: configuration, modelType: TernaryBuild.modelType)
    try await loadWeights(
      modelDirectory: directory, model: model,
      perLayerQuantization: try JSONDecoder().decode(BaseConfiguration.self, from: configuration).perLayerQuantization)
    let table = try XCTUnwrap(model.leafModules().flattened().first { $0.0.hasSuffix("embed_tokens") }?.1)
    XCTAssertTrue(Swift.type(of: table) == type, "\(Swift.type(of: table))")
    let cache = try model.newCache(parameters: GenerateParameters(maxKVSize: 64))
    var logits: [MLXArray] = []
    for tokens in [[3, 11, 0, 7], [5], [11], [0]] as [[Int32]] {
      let output = model(MLXArray(tokens).reshaped(1, tokens.count), cache: cache).asType(.float32)
      try checkedEval([output] + cache.flatMap(\.state))
      logits.append(output)
    }
    return logits
  }

  func testATableOnFlashAnswersTheSameAlsoWhenItsMoveWasCutShort() async throws {
    let whole = try unpack(TernaryFixture.untied.file())
    let expected = try await answer(whole, on: HadamardQuantizedEmbedding.self)
    XCTAssertGreaterThan(abs(expected[0]).max().item(Float.self), 0)

    for isMoved in [false, true] {
      let directory = try unpack(TernaryFixture.untied.file())
      let table = directory.appending(path: "model-00002.safetensors")
      if isMoved { try FileManager.default.moveItem(at: table, to: directory.appending(path: FlashEmbeddings.rowsFile)) }
      let bytes = try InstallOptimizer.optimize(directory: directory, isFullPrecision: false)
      XCTAssertGreaterThan(bytes, Int64(TernaryFixture.tokens.count * (64 + 8)), "what stays out of memory")
      let answered = try await answer(directory, on: FlashPackedEmbedding.self)
      for (index, logits) in answered.enumerated() {
        XCTAssertTrue(arrayEqual(logits, expected[index]).item(Bool.self), "moved \(isMoved), step \(index)")
      }
    }
    XCTAssertEqual(FlashPackedEmbedding.mapped.bytes, 0, "a model let go lets go of its file")
  }

  func testATableCutShortOrGoneIsRefusedInsteadOfRead() async throws {
    let directory = try unpack(TernaryFixture.untied.file())
    try InstallOptimizer.optimize(directory: directory, isFullPrecision: false)
    let rows = directory.appending(path: FlashEmbeddings.rowsFile)
    try Data(contentsOf: rows).dropLast(40).write(to: rows)
    for _ in 0 ..< 2 {
      do {
        _ = try await answer(directory, on: FlashPackedEmbedding.self)
        XCTFail("it must not load")
      } catch is FlashEmbeddingError {}
      try? FileManager.default.removeItem(at: rows)
    }
  }

  func testATableThatIsAlsoTheHeadStaysInMemory() async throws {
    let directory = try unpack(TernaryFixture.small.file())
    XCTAssertEqual(try InstallOptimizer.optimize(directory: directory, isFullPrecision: false), 0)
    _ = try await answer(directory, on: HadamardQuantizedEmbedding.self)
  }

  func testTheModelTakesWhatIsWritten() async throws {
    let directory = try unpack(TernaryFixture.small.file())
    let manifest = try JSONDecoder().decode(OllamaManifest.self, from: Data(#"{"layers":[]}"#.utf8))
    try await BuildInspector.check(downloadIn: directory, manifest: manifest, of: ref)
    XCTAssertEqual(
      try OllamaRegistry.quantization(ofTensorsIn: directory)?["bits"] as? Int, 2, "an install must not quantize it again")
  }

  func testTheVocabularyBecomesATokenizer() async throws {
    let directory = try unpack(TernaryFixture.small.file())
    let tokenizer = try await TransformersTokenizerLoader().load(from: directory)
    XCTAssertEqual(tokenizer.encode(text: "ab ab<|im_end|>", addSpecialTokens: false), [4, 5, 9])
    XCTAssertEqual(tokenizer.encode(text: "\"\\", addSpecialTokens: false), [6, 7])
    XCTAssertEqual(tokenizer.eosToken, "<|im_end|>")
    let config = try JSONSerialization.jsonObject(with: Data(contentsOf: directory.appending(path: "config.json"))) as? [String: Any]
    XCTAssertEqual(config?["eos_token_id"] as? [Int], [9, 10])
  }

  func testTheStartOfTheFileIsEnoughToRefuse() throws {
    let fixture = TernaryFixture.small
    let header = fixture.header()
    let vocabulary = try XCTUnwrap(header.range(of: Data("tokenizer.ggml.tokens".utf8))).lowerBound
    XCTAssertNoThrow(try TernaryBuild.check(prefix: header.prefix(vocabulary + 60), of: ref))
    var other = fixture
    other.entries["prism.hadamard.version"] = nil
    XCTAssertThrowsError(try TernaryBuild.check(prefix: other.header(), of: ref)) { error in
      guard case OllamaRegistryError.noMLXBuild = error else { return XCTFail("\(error)") }
    }
  }

  // The catalogue decides on these bytes whether the phone has room, before the file is there.
  func testTheStartOfTheFileTellsWhatStaysOnFlash() throws {
    func flashBytes(_ fixture: TernaryFixture) throws -> Int64 {
      let header = fixture.header()
      let vocabulary = try XCTUnwrap(header.range(of: Data("tokenizer.ggml.tokens".utf8))).lowerBound
      return try TernaryBuild.check(prefix: header.prefix(vocabulary + 60), of: ref)
    }
    let table = Int64(try XCTUnwrap(TernaryFixture.untied.tensors["token_embd.weight"]).bytes.count)
    XCTAssertEqual(try flashBytes(.untied), table)
    XCTAssertEqual(try flashBytes(.small), 0, "a table that is also the head is loaded")

    let file = OllamaLayer(mediaType: GGUFHeader.mediaType, digest: "a", size: 10 * table, name: nil)
    let build = BuildInspection(isFullPrecision: false, isHeadQuantized: true, flashBytes: table)
    XCTAssertEqual(InstallOptimizer.estimatedBytes(of: [file], as: build), 9 * table)
  }

  func testMetadataItCannotHonourIsRefused() {
    let faults: [(String, TernaryFixture.Entry?)] = [
      ("general.architecture", .text("llama")), ("prism.hadamard.version", .integer(3)), ("prism.hadamard.version", .integer(1)),
      ("prism.hadamard.transform", .text("dct")), ("prism.hadamard.axis", .text("output")),
      ("prism.hadamard.sign_mode", .text("identity")), ("prism.hadamard.gdn_v_grouped", .flag(false)),
      ("prism.hadamard.gdn_v_grouped", nil), ("prism.hadamard.block_size", .integer(0)), ("prism.hadamard.block_size", .integer(96)),
      ("prism.hadamard.block_size", .integer(1024)), ("prism.hadamard.inverse_weight_names", .texts([])),
      ("prism.hadamard.weight_names", .texts(["blk.0.attn_qkv.weight"])), ("prism.hadamard.sign_widths", .integers([256])),
      ("prism.hadamard.sign_widths", .integers([-256, 512])), ("prism.hadamard.sign_widths", .integers([256, 256, 256])),
      ("prism.hadamard.sign_values", .integers([1, -1])),
      ("prism.hadamard.sign_values", .integers([Int32](repeating: 0, count: 768))),
      ("prism.hadamard.sign_values", .integers([Int32](repeating: .min, count: 768))),
      ("qwen35.block_count", .integer(0)), ("qwen35.block_count", .integer(.max)), ("qwen35.block_count", .text("2")),
      ("qwen35.embedding_length", .integer(255)), ("qwen35.attention.head_count", .integer(3)),
      ("qwen35.attention.key_length", .integer(.max)), ("qwen35.ssm.group_count", .integer(3)),
      ("qwen35.ssm.time_step_rank", .integer(8)), ("qwen35.ssm.conv_kernel", .integer(1)),
      ("qwen35.full_attention_interval", .integer(1)), ("qwen35.rope.dimension_count", .integer(65)),
      ("qwen35.rope.freq_base", .number(.infinity)), ("tokenizer.ggml.model", .text("llama")),
      ("tokenizer.ggml.pre", .text("other")), ("tokenizer.ggml.tokens", .texts(["a"])),
      ("tokenizer.ggml.token_type", .integers([1])), ("tokenizer.ggml.merges", .texts(["ab"])),
      ("tokenizer.ggml.merges", .texts(["a b c"])), ("tokenizer.ggml.merges", .texts(["a "])),
      ("tokenizer.ggml.eos_token_id", .integer(12)), ("tokenizer.chat_template", nil),
      ("tokenizer.ggml.add_bos_token", .flag(true)), ("general.alignment", .integer(0)), ("general.alignment", .integer(3)),
    ]
    for (key, entry) in faults {
      var fixture = TernaryFixture.small
      fixture.entries[key] = entry
      assertRefused(fixture.file(), "\(key) = \(String(describing: entry))")
    }
  }

  func testTensorsThatDoNotMatchTheArchitectureAreRefused() {
    func refused(_ message: String, because fragment: String = "", _ change: (inout TernaryFixture) -> Void) {
      var fixture = TernaryFixture.small
      change(&fixture)
      assertRefused(fixture.file(), because: fragment, message)
    }
    refused("a tensor missing") { $0.tensors["blk.0.ssm_a"] = nil }
    refused("a tensor too many") { $0.tensors["blk.0.other"] = $0.tensors["blk.0.ssm_a"] }
    refused("another name") { $0.tensors["blk.9.ssm_a"] = $0.tensors.removeValue(forKey: "blk.0.ssm_a") }
    refused("another size") { $0.tensors["blk.0.ssm_norm.weight"]?.dimensions = [32] }
    refused("another rank") { $0.tensors["blk.0.ssm_norm.weight"]?.dimensions = [64, 1] }
    refused("another type") { $0.tensors["blk.0.ssm_norm.weight"]?.type = 1 }
    refused("a size past any array") { $0.tensors["blk.0.ssm_norm.weight"]?.dimensions = [.max] }
    refused("two scales in one group", because: "scales of") { $0.tensors["blk.0.ffn_up.weight"]?.bytes[18] ^= 1 }
    refused("a scale that is no number", because: "scales of") {
      for block in 0 ..< 2 { $0.tensors["token_embd.weight"]?.bytes[block * 18 + 1] = 0x7E }
    }
    refused("a decay with no logarithm", because: "A_log") {
      $0.tensors["blk.0.ssm_a"]?.bytes = [Float](repeating: 1, count: 4).withUnsafeBytes { Array($0) }
    }
  }

  func testAFileCutAnywhereIsRefused() {
    let fixture = TernaryFixture.small
    let file = fixture.file()
    let header = fixture.header().count
    for length in Array(stride(from: 0, to: header, by: 97)) + [header - 1, header, header + 31, file.count / 2, file.count - 64] {
      assertRefused(file.prefix(length), "\(length) of \(file.count) bytes")
    }
  }

  // Whatever a byte turns into, the install ends or fails: it never ends the process.
  func testADamagedHeaderNeverTraps() {
    let fixture = TernaryFixture.small
    let (header, file) = (fixture.header(), fixture.file())
    var seed: UInt64 = 42
    func next(_ bound: Int) -> Int {
      seed = seed &* 6_364_136_223_846_793_005 &+ 1_442_695_040_888_963_407
      return Int(seed >> 33) % bound
    }
    for _ in 0 ..< 400 {
      var damaged = file
      for _ in 0 ... next(3) { damaged[next(header.count)] = [0, 0xFF, 0x7F, 0x80, UInt8(next(256))][next(5)] }
      do { _ = try unpack(damaged) } catch {}
    }
  }
}
