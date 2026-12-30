import Foundation
import MLX
import MLXLLM
import MLXLMCommon
import MLXNN

// Gemma 4's 4.5 GB per-layer embedding table is read one 17.5 KB row per token, so it stays on flash and e2b's
// resident memory drops from ~6.4 to ~2 GB; the shipped bytes are used as-is, so outputs are unchanged.
final class FlashEmbedding: Embedding {
  private let descriptor: Int32
  private let offset: Int
  private let rows: Int
  private let dims: Int
  private let rowBytes: Int

  init(file: URL, offset: Int, rows: Int, dims: Int) throws {
    let descriptor = open(file.path(percentEncoded: false), O_RDONLY)
    guard descriptor >= 0 else { throw FlashEmbeddingError.unreadable(file.lastPathComponent) }
    // Rows are read once per token and never again soon; caching them would only push weights out of memory.
    _ = fcntl(descriptor, F_NOCACHE, 1)
    self.descriptor = descriptor
    self.offset = offset
    self.rows = rows
    self.dims = dims
    self.rowBytes = dims * 2
    // The real table stays on disk; this placeholder is what the checkpoint carries in its place.
    super.init(weight: MLXArray.zeros([1, dims], dtype: .bfloat16))
    freeze()
  }

  deinit {
    close(descriptor)
  }

  override func callAsFunction(_ x: MLXArray) -> MLXArray {
    let ids = x.asType(.int32).asArray(Int32.self)
    var data = Data(count: ids.count * rowBytes)
    let isComplete = data.withUnsafeMutableBytes { buffer -> Bool in
      guard let base = buffer.baseAddress else { return false }
      for (index, id) in ids.enumerated() {
        let row = min(max(Int(id), 0), rows - 1)
        var done = 0
        while done < rowBytes {
          let read = pread(
            descriptor, base + index * rowBytes + done, rowBytes - done, off_t(offset + row * rowBytes + done))
          if read <= 0 { return false }
          done += read
        }
      }
      return true
    }
    // A failed read must never become silent zeros: it ends the reply as an engine error instead.
    if !isComplete { MLXFailure.record("flash embedding read failed") }
    return MLXArray(data, x.shape + [dims], dtype: .bfloat16)
  }
}

enum FlashEmbeddingError: LocalizedError {
  case unreadable(String)

  var errorDescription: String? {
    switch self {
    case .unreadable(let file): "The model file \(file) could not be opened."
    }
  }
}

enum FlashEmbeddings {
  static let configKey = "quock_flash_embedding"
  static let rowsFile = "flash-rows.bin"
  // The loader only reads files whose name starts with "model".
  private static let placeholderFile = "model-flash-placeholder.safetensors"
  private static let tableSuffix = "embed_tokens_per_layer.weight"

  // The model creator only sees config.json and the container path changes across updates, so the config stores a
  // file name and LocalEngine sets this folder before each load (the actor already serializes loads).
  nonisolated(unsafe) static var loadingDirectory: URL?

  // At install: keeps the per-layer table's file as is but out of the loader's sight, puts a one-row placeholder in
  // the checkpoint, and records where the rows start. Returns the bytes now left on flash.
  @discardableResult
  static func prepare(in directory: URL) throws -> Int64 {
    let rowsURL = directory.appending(path: rowsFile)
    let configURL = directory.appending(path: "config.json")
    let files = try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)
      .filter { $0.pathExtension == "safetensors" && !$0.lastPathComponent.hasPrefix(".") }
    guard var config = try JSONSerialization.jsonObject(with: Data(contentsOf: configURL)) as? [String: Any] else {
      throw OllamaRegistryError.malformedTensor("config.json")
    }
    let read = isPacked(config) ? readPackedTable : readTable
    // One row is this step's own placeholder, which must not be mistaken for the table and moved over the real one.
    let found = try files.compactMap { file in try read(file).map { (file: file, table: $0) } }
    let original = found.first { $0.table.rows > 1 }
    if let original {
      try? FileManager.default.removeItem(at: rowsURL)
      try FileManager.default.moveItem(at: original.file, to: rowsURL)
    }
    // Without an original, a run killed after the move is finished here, from the table it had already put aside.
    guard FileManager.default.fileExists(atPath: rowsURL.path), let table = try original?.table ?? read(rowsURL)
    else { return 0 }
    let placeholder = (original ?? found.first)?.file ?? directory.appending(path: placeholderFile)
    let temporary = directory.appending(path: "." + placeholderFile)
    try save(arrays: table.placeholder, url: temporary, stream: .cpu)
    try? FileManager.default.removeItem(at: placeholder)
    try FileManager.default.moveItem(at: temporary, to: placeholder)

    config[configKey] = try table.packed.map { try JSONSerialization.jsonObject(with: JSONEncoder().encode($0)) }
      ?? ["file": rowsFile, "offset": table.offset, "rows": table.rows, "dims": table.dims]
    try JSONSerialization.data(withJSONObject: config, options: [.prettyPrinted, .sortedKeys])
      .write(to: configURL, options: .atomic)
    return Int64((try? rowsURL.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0)
  }

  private struct Table {
    let key: String
    let rows: Int
    let dims: Int
    let offset: Int
    var packed: FlashPackedEmbedding.Layout?

    var placeholder: [String: MLXArray] {
      guard packed != nil else { return [key: MLXArray.zeros([1, dims], dtype: .bfloat16, stream: .cpu)] }
      let (format, base) = (TernaryBuild.format, key.dropLast(".weight".count))
      let scales = MLXArray.zeros([1, dims / format.groupSize], dtype: .float16, stream: .cpu)
      return [
        key: MLXArray.zeros([1, dims * format.bits / 32], dtype: .uint32, stream: .cpu), base + ".scales": scales,
        base + ".biases": scales,
      ]
    }
  }

  // Only a table that is not the head as well: that one is read in full for every token.
  private static func isPacked(_ config: [String: Any]) -> Bool {
    config["model_type"] as? String == TernaryBuild.modelType && config["tie_word_embeddings"] as? Bool == false
  }

  // The converter leaves this table in a file of its own, which can be put aside whole.
  private static func readPackedTable(_ file: URL) throws -> Table? {
    let (header, headerLength) = try readHeader(file)
    guard let key = header.keys.first(where: { $0.hasSuffix(HeadQuantizer.embeddingSuffix) }) else { return nil }
    let base = key.dropLast(".weight".count)
    func part(_ name: String) -> (shape: [Int], start: Int)? {
      guard let entry = header[name] as? [String: Any], let shape = entry["shape"] as? [Int], shape.count == 2,
        let offsets = entry["data_offsets"] as? [Int], offsets.count == 2
      else { return nil }
      return (shape, 8 + headerLength + offsets[0])
    }
    guard let codes = part(key), let scales = part(base + ".scales"), let biases = part(base + ".biases") else { return nil }
    let (rows, dims) = (codes.shape[0], codes.shape[1] * 32 / TernaryBuild.format.bits)
    return Table(
      key: key, rows: rows, dims: dims, offset: codes.start,
      packed: .init(file: rowsFile, rows: rows, dims: dims, codes: codes.start, scales: scales.start, biases: biases.start))
  }

  private static func readTable(_ file: URL) throws -> Table? {
    let (header, headerLength) = try readHeader(file)
    guard let key = header.keys.first(where: { $0.hasSuffix(tableSuffix) }),
      let entry = header[key] as? [String: Any], entry["dtype"] as? String == "BF16",
      let shape = entry["shape"] as? [Int], shape.count == 2,
      let offsets = entry["data_offsets"] as? [Int], offsets.count == 2
    else { return nil }
    let table = Table(key: key, rows: shape[0], dims: shape[1], offset: 8 + headerLength + offsets[0])
    let bytes = try file.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
    // The loader never opens this file, so nothing else would notice rows that are not there until a reply needs one.
    guard table.rows * table.dims * 2 <= bytes - table.offset else {
      throw OllamaRegistryError.malformedTensor(file.lastPathComponent)
    }
    return table
  }

  // Before the install begins, when a bad build can still be refused and removed.
  static func check(_ file: URL) throws { _ = try readTable(file) }

  private struct Spec: Decodable {
    let file: String
    let offset: Int
    let rows: Int
    let dims: Int
  }

  private struct Envelope<Spec: Decodable>: Decodable {
    let quock_flash_embedding: Spec?
  }

  private static var isRegistered = false

  // Replaces the stock Gemma 4 creators with one that builds the same model and, when the checkpoint was prepared
  // above, swaps the per-layer table for a FlashEmbedding before the weights load.
  static func registerIfNeeded() async {
    guard !isRegistered else { return }
    isRegistered = true
    for modelType in ["gemma4", "gemma4_unified"] {
      await LLMTypeRegistry.shared.registerModelType(modelType) { try makeModel(configData: $0) }
    }
    await LLMTypeRegistry.shared.registerModelType(TernaryBuild.modelType) { try makePackedModel(configData: $0) }
  }

  private static func makePackedModel(configData: Data) throws -> any LanguageModel {
    let decoder = JSONDecoder()
    let model = try PrismHadamardQwen35Model(
      decoder.decode(Qwen35Configuration.self, from: configData),
      manifest: decoder.decode(HadamardQuantizedManifest.self, from: configData))
    guard let layout = try decoder.decode(Envelope<FlashPackedEmbedding.Layout>.self, from: configData).quock_flash_embedding,
      let directory = loadingDirectory,
      let (path, module) = model.leafModules().flattened().first(where: { $0.1 is HadamardQuantizedEmbedding }),
      let embedding = module as? HadamardQuantizedEmbedding
    else { return model }
    let flash = try FlashPackedEmbedding(directory: directory, layout: layout, rotation: embedding.rotation)
    model.update(modules: ModuleChildren.unflattened([(path, flash)]))
    return model
  }

  private static func makeModel(configData: Data) throws -> any LanguageModel {
    let configuration = try JSONDecoder().decode(Gemma4Configuration.self, from: configData)
    let model = Gemma4Model(configuration)
    guard let spec = try JSONDecoder().decode(Envelope<Spec>.self, from: configData).quock_flash_embedding,
      let directory = loadingDirectory
    else { return model }
    let modules = model.leafModules().flattened()
    guard let path = modules.first(where: { $0.0.hasSuffix("embed_tokens_per_layer") })?.0 else { return model }
    let flash = try FlashEmbedding(
      file: directory.appending(path: spec.file), offset: spec.offset, rows: spec.rows, dims: spec.dims)
    model.update(modules: ModuleChildren.unflattened([(path, flash)]))
    return model
  }

  private static func readHeader(_ url: URL) throws -> ([String: Any], Int) {
    let handle = try FileHandle(forReadingFrom: url)
    defer { try? handle.close() }
    guard let lengthData = try handle.read(upToCount: 8), let length = TensorHeader.jsonLength(lengthData),
      let data = try handle.read(upToCount: length),
      let header = try JSONSerialization.jsonObject(with: data) as? [String: Any]
    else { return ([:], 0) }
    return (header, length)
  }
}
