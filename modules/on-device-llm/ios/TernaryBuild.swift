import Foundation

// A ternary build with rotated weights (Bonsai 2), which Ollama publishes as GGUF alone. Its packed codes are the ones
// MLX reads at 2 bits, so they are laid out again for `PrismHadamardQwen35Model` without touching a single weight.
struct TernaryBuild {
  static let sourceName = "source.gguf"
  static let modelType = "prism_hadamard_qwen35"
  // Everything that rules a build out comes before its vocabulary, within this many bytes.
  static let metadataBytes = 256 << 10
  static let format = WeightFormat(groupSize: 128, bits: 2, mode: "affine")
  private static let weightsName = "model-00001.safetensors"
  // The input table when it is not the head as well: alone, so that `FlashEmbeddings` can put its file aside.
  private static let tableName = "model-00002.safetensors"
  private static let halfWrittenPrefix = ".unpacking-"
  private static let chunkBytes = 4 << 20
  private static let float32Type: UInt32 = 0
  private static let ternaryType: UInt32 = 42
  // One GGUF block: a float16 scale, then 64 codes of 2 bits. Two of them share one of MLX's groups.
  private static let blockWeights = 64
  private static let blockBytes = 18

  private enum Content {
    case ternary, plain, logOfNegative
    case signs(width: Int)
  }

  // Rows that lie together both in the source and in the result.
  private struct Run {
    let source: Int
    let target: Int
    let count: Int
  }

  private struct Output {
    let name: String
    let content: Content
    let shape: [Int]
    let rowBytes: Int
    var offset: Int64 = 0
    var runs: [Run] = []
  }

  private struct Problem: Error { let what: String }

  let configuration: [String: Any]
  private let signs: [Int: [Int]]
  private let shape: Shape

  // Sizes come from the metadata, and `ModelFamily` judges them before anything is worked out from them.
  private struct Shape {
    let layers, width, hidden, vocabulary, interval, block: Int
    let heads, kvHeads, headDim: Int
    let keyHeads, valueHeads, stateDim, kernel: Int
    let isTied: Bool
    var valueDim: Int { valueHeads * stateDim }
    var keyDim: Int { keyHeads * stateDim }
  }

  // Enough of the file for its metadata tells whether it can be converted; `outputs` then holds its tensors to it.
  init(metadata header: GGUFHeader) throws {
    func integer(_ key: String) throws -> Int {
      guard let value = header.integer("qwen35." + key), (1 ... Int(Int32.max)).contains(value) else { throw Problem(what: key) }
      return value
    }
    func require(_ condition: Bool, _ what: String) throws { if !condition { throw Problem(what: what) } }
    let rotation = "prism.hadamard."
    try require(header.text("general.architecture") == "qwen35", "architecture")
    let isTied = header.flag(rotation + "tied_output") ?? false
    try require(header.integer(rotation + "version") == (isTied ? 2 : 1), "version")
    try require(header.text(rotation + "transform") == "normalized-sylvester-walsh-hadamard", "transform")
    try require(header.text(rotation + "axis") == "input-last-dimension", "axis")
    try require(header.text(rotation + "sign_mode") == "explicit", "sign_mode")
    // The one order of heads the model class takes in the rotated output of its linear layers.
    try require(header.flag(rotation + "gdn_v_grouped") == true, "gdn_v_grouped")
    try require(header.texts(rotation + "inverse_weight_names") == ["token_embd.weight"], "inverse_weight_names")
    guard let ropeBase = header.number("qwen35.rope.freq_base"),
      let epsilon = header.number("qwen35.attention.layer_norm_rms_epsilon"), ropeBase.isFinite, epsilon.isFinite,
      let block = header.integer(rotation + "block_size"), let vocabulary = Self.vocabulary(of: header)
    else { throw Problem(what: "metadata") }

    shape = Shape(
      layers: try integer("block_count"), width: try integer("embedding_length"),
      hidden: try integer("feed_forward_length"), vocabulary: vocabulary,
      interval: try integer("full_attention_interval"), block: block, heads: try integer("attention.head_count"),
      kvHeads: try integer("attention.head_count_kv"), headDim: try integer("attention.key_length"),
      keyHeads: try integer("ssm.group_count"), valueHeads: try integer("ssm.time_step_rank"),
      stateDim: try integer("ssm.state_size"), kernel: try integer("ssm.conv_kernel"), isTied: isTied)
    let rotaryDims = try integer("rope.dimension_count")
    try require(rotaryDims <= shape.headDim, "rope.dimension_count")
    var configuration: [String: Any] = [
      "model_type": Self.modelType, "schema_version": 2, "base_model_type": "qwen3_5",
      "tensor_namespace": "mlx-vlm-qwen3_5", "gdn_activation_layout": "grouped",
      "quantization": Self.format.configEntry, "tie_word_embeddings": isTied,
      "text_config": [
        "model_type": "qwen3_5_text", "hidden_size": shape.width, "num_hidden_layers": shape.layers,
        "intermediate_size": shape.hidden, "vocab_size": vocabulary, "num_attention_heads": shape.heads,
        "num_key_value_heads": shape.kvHeads, "head_dim": shape.headDim, "full_attention_interval": shape.interval,
        "linear_num_key_heads": shape.keyHeads, "linear_num_value_heads": shape.valueHeads,
        "linear_key_head_dim": shape.stateDim, "linear_value_head_dim": shape.stateDim,
        "linear_conv_kernel_dim": shape.kernel, "rms_norm_eps": epsilon, "tie_word_embeddings": isTied,
        "max_position_embeddings": try integer("context_length"),
        "rope_parameters": [
          "rope_type": "default", "rope_theta": ropeBase,
          "partial_rotary_factor": Double(rotaryDims) / Double(shape.headDim),
        ],
      ] as [String: Any],
    ]
    // The model sizes its heads by the first count it reads: checked before the lists below multiply any of these.
    configuration["modules"] = [["path": "model.embed_tokens", "block": block, "embedding": true, "dtype": "float16"]]
    if let problem = ModelFamily.problem(in: configuration) { throw Problem(what: problem) }

    var signs: [Int: [Int]] = [:]
    var rest = (header.integers(rotation + "sign_values") ?? [])[...]
    for width in header.integers(rotation + "sign_widths") ?? [] {
      guard width > 0, width <= rest.count, signs[width] == nil else { throw Problem(what: "sign_widths") }
      signs[width] = Array(rest.prefix(width))
      rest = rest.dropFirst(width)
    }
    try require(rest.isEmpty && signs.values.allSatisfy { $0.allSatisfy { abs($0) == 1 } }, "sign_values")
    self.signs = signs

    let packed = Self.tensors(of: shape).filter { $0.isPacked }
    let rotated = packed.map(\.source).filter { $0 != "token_embd.weight" }
    let named = header.texts(rotation + "weight_names") ?? []
    try require(named.count == rotated.count && Set(named) == Set(rotated), "weight_names")
    for tensor in packed {
      let inputs = tensor.dimensions[0]
      try require(
        signs[inputs] != nil && inputs % block == 0 && inputs % Self.format.groupSize == 0, "width of " + tensor.source)
    }
    configuration["modules"] = packed.map { tensor in
      [
        "path": String(tensor.target.dropFirst("language_model.".count).dropLast(".weight".count)), "block": block,
        "embedding": tensor.source == "token_embd.weight", "dtype": "float16",
      ] as [String: Any]
    }
    self.configuration = configuration
  }

  // The vocabulary's length sits at its start, but a metadata prefix ends inside it: the sizes are checked against the
  // embedding once the whole header is there.
  private static func vocabulary(of header: GGUFHeader) -> Int? {
    guard header.isComplete else { return prefixVocabulary }
    guard let dimensions = header.tensors["token_embd.weight"]?.dimensions, dimensions.count == 2 else { return nil }
    return dimensions[1]
  }

  private static let prefixVocabulary = 1

  // MARK: - Tensors

  private struct Source {
    let source: String
    let target: String
    let dimensions: [Int]
    var isPacked = false
    var isNegatedExponential = false
    // First row and size of the value heads whose rows GGUF stores in an order of its own.
    var heads: (first: Int, rows: Int)?
  }

  // Every tensor the architecture has, by name and size: one missing, one more or one of another size ends the install.
  private static func tensors(of shape: Shape) -> [Source] {
    let model = "language_model.model."
    var all = [
      Source(source: "token_embd.weight", target: model + "embed_tokens.weight", dimensions: [shape.width, shape.vocabulary], isPacked: true),
      Source(source: "output_norm.weight", target: model + "norm.weight", dimensions: [shape.width]),
    ]
    if !shape.isTied {
      all.append(
        Source(source: "output.weight", target: "language_model.lm_head.weight", dimensions: [shape.width, shape.vocabulary], isPacked: true))
    }
    for layer in 0 ..< shape.layers {
      func add(
        _ source: String, _ target: String, _ dimensions: [Int], packed: Bool = false, negatedExponential: Bool = false,
        heads: (first: Int, rows: Int)? = nil
      ) {
        all.append(
          Source(
            source: "blk.\(layer).\(source)", target: model + "layers.\(layer).\(target)", dimensions: dimensions,
            isPacked: packed, isNegatedExponential: negatedExponential, heads: heads))
      }
      add("attn_norm.weight", "input_layernorm.weight", [shape.width])
      add("post_attention_norm.weight", "post_attention_layernorm.weight", [shape.width])
      add("ffn_gate.weight", "mlp.gate_proj.weight", [shape.width, shape.hidden], packed: true)
      add("ffn_up.weight", "mlp.up_proj.weight", [shape.width, shape.hidden], packed: true)
      add("ffn_down.weight", "mlp.down_proj.weight", [shape.hidden, shape.width], packed: true)
      if (layer + 1) % shape.interval == 0 {
        // The queries come with their gate, hence twice the width.
        add("attn_q.weight", "self_attn.q_proj.weight", [shape.width, shape.heads * shape.headDim * 2], packed: true)
        add("attn_k.weight", "self_attn.k_proj.weight", [shape.width, shape.kvHeads * shape.headDim], packed: true)
        add("attn_v.weight", "self_attn.v_proj.weight", [shape.width, shape.kvHeads * shape.headDim], packed: true)
        add("attn_output.weight", "self_attn.o_proj.weight", [shape.heads * shape.headDim, shape.width], packed: true)
        add("attn_q_norm.weight", "self_attn.q_norm.weight", [shape.headDim])
        add("attn_k_norm.weight", "self_attn.k_norm.weight", [shape.headDim])
      } else {
        let (state, values, keys) = (shape.stateDim, shape.valueDim, shape.keyDim)
        add("attn_qkv.weight", "linear_attn.in_proj_qkv.weight", [shape.width, keys * 2 + values], packed: true, heads: (keys * 2, state))
        add("attn_gate.weight", "linear_attn.in_proj_z.weight", [shape.width, values], packed: true, heads: (0, state))
        add("ssm_out.weight", "linear_attn.out_proj.weight", [values, shape.width], packed: true)
        add("ssm_alpha.weight", "linear_attn.in_proj_a.weight", [shape.width, shape.valueHeads], heads: (0, 1))
        add("ssm_beta.weight", "linear_attn.in_proj_b.weight", [shape.width, shape.valueHeads], heads: (0, 1))
        add("ssm_conv1d.weight", "linear_attn.conv1d.weight", [shape.kernel, keys * 2 + values], heads: (keys * 2, state))
        add("ssm_dt.bias", "linear_attn.dt_bias", [shape.valueHeads], heads: (0, 1))
        add("ssm_a", "linear_attn.A_log", [shape.valueHeads], negatedExponential: true, heads: (0, 1))
        add("ssm_norm.weight", "linear_attn.norm.weight", [state])
      }
    }
    return all
  }

  // GGUF has the first value head of every key head, then the second of each; MLX has each key head's together.
  private static func runs(rows: Int, heads: (first: Int, rows: Int)?, shape: Shape) -> [Run] {
    let perKey = shape.valueHeads / shape.keyHeads
    guard let heads, perKey > 1 else { return [Run(source: 0, target: 0, count: rows)] }
    var runs = heads.first > 0 ? [Run(source: 0, target: 0, count: heads.first)] : []
    for key in 0 ..< shape.keyHeads {
      for value in 0 ..< perKey {
        runs.append(
          Run(
            source: heads.first + (value * shape.keyHeads + key) * heads.rows,
            target: heads.first + (key * perKey + value) * heads.rows, count: heads.rows))
      }
    }
    return runs
  }

  private func outputs(of header: GGUFHeader, fileBytes: Int64) throws -> [Output] {
    let sources = Self.tensors(of: shape)
    guard header.isComplete, header.tensors.count == sources.count else { throw Problem(what: "number of tensors") }
    var outputs: [Output] = []
    for source in sources {
      guard let tensor = header.tensors[source.source], tensor.dimensions == source.dimensions,
        tensor.type == (source.isPacked ? Self.ternaryType : Self.float32Type)
      else { throw Problem(what: source.source) }
      let inputs = source.dimensions[0]
      // A list of numbers is one a row, so that its heads can move like the rows of a matrix.
      let isList = source.dimensions.count == 1
      let (rows, columns) = isList ? (inputs, 1) : (source.dimensions[1], inputs)
      let rowBytes = source.isPacked ? columns / Self.blockWeights * Self.blockBytes : columns * 4
      guard tensor.offset + Int64(rows) * Int64(rowBytes) <= fileBytes else { throw Problem(what: source.source) }
      let isConvolution = source.source.hasSuffix("ssm_conv1d.weight")
      outputs.append(
        Output(
          name: source.target,
          content: source.isPacked ? .ternary : source.isNegatedExponential ? .logOfNegative : .plain,
          shape: isList ? [rows] : isConvolution ? [rows, columns, 1] : [rows, columns], rowBytes: rowBytes,
          offset: tensor.offset, runs: Self.runs(rows: rows, heads: source.heads, shape: shape)))
      if source.isPacked {
        outputs.append(
          Output(
            name: source.target.replacingSuffix(".weight", with: ".signs"), content: .signs(width: inputs), shape: [inputs],
            rowBytes: inputs * 4))
      }
    }
    return outputs
  }

  // MARK: - Conversion

  // Leaves beside the source what an MLX build ships: weights, configuration and tokenizer. The weights take their name
  // last, and only then may the caller let go of the source.
  static func unpack(in directory: URL, of ref: ModelReference) throws {
    let source = directory.appending(path: sourceName)
    do {
      let header = try GGUFHeader(file: source)
      let build = try TernaryBuild(metadata: header)
      let tokenizer = try GGUFTokenizer(header, vocabulary: build.shape.vocabulary)
      var configuration = build.configuration
      configuration["eos_token_id"] = tokenizer.endTokens
      try JSONSerialization.data(withJSONObject: configuration, options: [.prettyPrinted, .sortedKeys])
        .write(to: directory.appending(path: "config.json"), options: .atomic)
      try tokenizer.write(in: directory)
      try build.convert(source, header: header, in: directory)
    } catch let problem as Problem {
      throw refusal(problem, of: ref)
    }
  }

  // The same verdict from the start of the file alone, before it is downloaded, and the bytes it will leave on flash.
  @discardableResult
  static func check(prefix: Data, of ref: ModelReference) throws -> Int64 {
    let header = try GGUFHeader(prefix: prefix, name: ref.display)
    // Any other GGUF is for another engine.
    guard header.integer("prism.hadamard.version") != nil else { throw OllamaRegistryError.noMLXBuild(ref.display) }
    do {
      let shape = try TernaryBuild(metadata: header).shape
      guard !shape.isTied, let vocabulary = header.lengths["tokenizer.ggml.tokens"] else { return 0 }
      return Int64(vocabulary) * Int64(shape.width / blockWeights * blockBytes)
    } catch let problem as Problem {
      throw refusal(problem, of: ref)
    }
  }

  private static func refusal(_ problem: Problem, of ref: ModelReference) -> OllamaRegistryError {
    .unsupportedBuild(ref.display, reason: "its file does not match its architecture (\(problem.what))")
  }

  // One row of each part of a packed tensor, and where in the file it goes.
  private struct Parts {
    let codes, scales, biases: Int64
    let codeBytes, scaleBytes: Int
  }

  private func convert(_ source: URL, header: GGUFHeader, in directory: URL) throws {
    let input = try FileHandle(forReadingFrom: source)
    defer { try? input.close() }
    let outputs = try outputs(of: header, fileBytes: Int64(input.seekToEnd()))
    func isTable(_ output: Output) -> Bool {
      guard !shape.isTied, case .ternary = output.content else { return false }
      return output.name.hasSuffix(HeadQuantizer.embeddingSuffix)
    }
    let table = outputs.filter(isTable)
    if !table.isEmpty { try write(table, from: input, to: directory.appending(path: Self.tableName)) }
    try write(outputs.filter { !isTable($0) }, from: input, to: directory.appending(path: Self.weightsName))
  }

  private func write(_ outputs: [Output], from input: FileHandle, to destination: URL) throws {

    var entries: [String: Any] = [
      "__metadata__": [
        "format": "mlx", "quant_type": Self.format.mode, "bits": "\(Self.format.bits)",
        "group_size": "\(Self.format.groupSize)",
      ]
    ]
    var end: Int64 = 0
    func place(_ name: String, _ dtype: String, _ shape: [Int], rowBytes: Int) -> Int64 {
      let start = end
      end += Int64(rowBytes) * Int64(shape[0])
      entries[name] = ["dtype": dtype, "shape": shape, "data_offsets": [start, end]]
      return start
    }
    let parts = outputs.map { output -> Parts in
      guard case .ternary = output.content else {
        let rowBytes = output.shape.dropFirst().reduce(4, *)
        return Parts(codes: place(output.name, "F32", output.shape, rowBytes: rowBytes), scales: 0, biases: 0, codeBytes: rowBytes, scaleBytes: 0)
      }
      let (rows, columns) = (output.shape[0], output.shape[1])
      let (codeBytes, groups) = (columns / 4, columns / Self.format.groupSize)
      return Parts(
        codes: place(output.name, "U32", [rows, codeBytes / 4], rowBytes: codeBytes),
        scales: place(output.name.replacingSuffix(".weight", with: ".scales"), "F16", [rows, groups], rowBytes: groups * 2),
        biases: place(output.name.replacingSuffix(".weight", with: ".biases"), "F16", [rows, groups], rowBytes: groups * 2),
        codeBytes: codeBytes, scaleBytes: groups * 2)
    }
    var json = try JSONSerialization.data(withJSONObject: entries, options: [.sortedKeys])
    json.append(contentsOf: [UInt8](repeating: 0x20, count: (8 - json.count % 8) % 8))

    let temporary = destination.deletingLastPathComponent().appending(path: Self.halfWrittenPrefix + destination.lastPathComponent)
    try? FileManager.default.removeItem(at: temporary)
    // Half a file would keep the room a retry needs, on a disk that may just have filled up.
    var isWhole = false
    defer { if !isWhole { try? FileManager.default.removeItem(at: temporary) } }
    guard FileManager.default.createFile(atPath: temporary.path, contents: nil) else { throw CocoaError(.fileWriteUnknown) }
    let output = try FileHandle(forWritingTo: temporary)
    defer { try? output.close() }
    try output.write(contentsOf: withUnsafeBytes(of: UInt64(json.count).littleEndian) { Data($0) } + json)
    let start = Int64(8 + json.count)
    for (tensor, parts) in zip(outputs, parts) {
      try autoreleasepool { try copy(tensor, to: parts, from: start, input: input.fileDescriptor, output: output.fileDescriptor) }
    }
    isWhole = true
    _ = try FileManager.default.replaceItemAt(destination, withItemAt: temporary)
  }

  // What an app killed while unpacking leaves: a retry must find its gigabytes free.
  static func removeHalfWritten(in directory: URL) {
    for name in [weightsName, tableName] {
      try? FileManager.default.removeItem(at: directory.appending(path: halfWrittenPrefix + name))
    }
  }

  private func copy(_ tensor: Output, to parts: Parts, from start: Int64, input: Int32, output: Int32) throws {
    if case .signs(let width) = tensor.content {
      let values = (signs[width] ?? []).map(Float.init)
      return try values.withUnsafeBytes { try Self.write($0, to: output, at: start + parts.codes) }
    }
    let rowsAtOnce = max(1, Self.chunkBytes / tensor.rowBytes)
    let row = UnsafeMutableRawBufferPointer.allocate(byteCount: rowsAtOnce * tensor.rowBytes, alignment: 16)
    defer { row.deallocate() }
    for run in tensor.runs {
      for first in stride(from: 0, to: run.count, by: rowsAtOnce) {
        let rows = min(rowsAtOnce, run.count - first)
        let bytes = UnsafeMutableRawBufferPointer(rebasing: row[..<(rows * tensor.rowBytes)])
        try Self.read(bytes, from: input, at: tensor.offset + Int64(run.source + first) * Int64(tensor.rowBytes))
        let target = Int64(run.target + first)
        if case .ternary = tensor.content {
          let packed = try Self.regroup(UnsafeRawBufferPointer(bytes), name: tensor.name)
          try packed.codes.withUnsafeBytes { try Self.write($0, to: output, at: start + parts.codes + target * Int64(parts.codeBytes)) }
          try packed.scales.withUnsafeBytes { try Self.write($0, to: output, at: start + parts.scales + target * Int64(parts.scaleBytes)) }
          try packed.biases.withUnsafeBytes { try Self.write($0, to: output, at: start + parts.biases + target * Int64(parts.scaleBytes)) }
          continue
        }
        let numbers = bytes.bindMemory(to: Float.self)
        for index in numbers.indices {
          // The recurrence reads the logarithm GGUF had undone.
          if case .logOfNegative = tensor.content { numbers[index] = log(-numbers[index]) }
          guard numbers[index].isFinite else { throw Problem(what: tensor.name) }
        }
        try Self.write(UnsafeRawBufferPointer(bytes), to: output, at: start + parts.codes + target * Int64(parts.codeBytes))
      }
    }
  }

  // A code c stands for (c - 1) × scale in GGUF and for c × scale + bias in MLX, so the bias is the scale negated. The
  // codes sit in the same bits of the same bytes.
  private static func regroup(
    _ blocks: UnsafeRawBufferPointer, name: String
  ) throws -> (codes: [UInt8], scales: [UInt16], biases: [UInt16]) {
    let pairBytes = 2 * blockBytes
    let codeBytes = blockBytes - 2
    let count = blocks.count / pairBytes
    var isExact = true
    var scales = [UInt16](repeating: 0, count: count)
    var biases = scales
    let codes = [UInt8](unsafeUninitializedCapacity: count * 2 * codeBytes) { codes, written in
      for pair in 0 ..< count {
        let offset = pair * pairBytes
        let scale = blocks.loadUnaligned(fromByteOffset: offset, as: UInt16.self)
        let second = blocks.loadUnaligned(fromByteOffset: offset + blockBytes, as: UInt16.self)
        let isFinite = UInt16(littleEndian: scale) & 0x7C00 != 0x7C00
        isExact = isExact && scale == second && isFinite
        scales[pair] = scale
        biases[pair] = (UInt16(littleEndian: scale) ^ 0x8000).littleEndian
        let target = UnsafeMutableRawPointer(codes.baseAddress! + pair * 2 * codeBytes)
        target.copyMemory(from: blocks.baseAddress! + offset + 2, byteCount: codeBytes)
        (target + codeBytes).copyMemory(from: blocks.baseAddress! + offset + blockBytes + 2, byteCount: codeBytes)
      }
      written = count * 2 * codeBytes
    }
    // Two blocks of one group with different scales have no exact form in it.
    guard isExact else { throw Problem(what: "scales of " + name) }
    return (codes, scales, biases)
  }

  private static func read(_ buffer: UnsafeMutableRawBufferPointer, from file: Int32, at offset: Int64) throws {
    var done = 0
    while done < buffer.count {
      let count = pread(file, buffer.baseAddress! + done, buffer.count - done, off_t(offset) + off_t(done))
      guard count > 0 else { throw count < 0 ? POSIXError(.init(rawValue: errno) ?? .EIO) : POSIXError(.EIO) }
      done += count
    }
  }

  private static func write(_ buffer: UnsafeRawBufferPointer, to file: Int32, at offset: Int64) throws {
    var done = 0
    while done < buffer.count {
      let count = pwrite(file, buffer.baseAddress! + done, buffer.count - done, off_t(offset) + off_t(done))
      guard count > 0 else { throw POSIXError(.init(rawValue: errno) ?? .EIO) }
      done += count
    }
  }
}

extension String {
  fileprivate func replacingSuffix(_ suffix: String, with replacement: String) -> String {
    hasSuffix(suffix) ? dropLast(suffix.count) + replacement : self
  }
}
