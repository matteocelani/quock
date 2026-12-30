import Foundation
import MLX
import MLXLLM
import MLXLMCommon
import MLXNN

struct BuildInspection: Sendable {
  let isFullPrecision: Bool
  let isHeadQuantized: Bool
  // What a GGUF leaves on flash, which its manifest cannot say: it lists one file.
  var flashBytes: Int64 = 0
}

// Decides from a few small registry files whether a build will load once installed, so one that never could costs no
// download: a chat template, weights in a format MLX reads, and exactly the layers its architecture has.
enum BuildInspector {
  private static let concurrentRequests = 8
  // Two tensors of one kind (same name but for the layer number) hold the same thing when their files differ by no
  // more than the digits in the header.
  private static let headerSizeSlack: Int64 = 64

  // Verdicts by manifest digest, which pins every byte they came from: the catalogue's answer serves the pull too.
  private static let lock = NSLock()
  nonisolated(unsafe) private static var verdicts: [String: Result<BuildInspection, OllamaRegistryError>] = [:]

  // Throws `unsupportedBuild` when it cannot run here. `trustingSizes` takes a file as large as the full-precision tensor
  // for that tensor, which keeps the catalogue quick; integers can be as large, so a pull reads the headers.
  static func inspect(
    _ manifest: OllamaManifest, of ref: ModelReference, trustingSizes: Bool
  ) async throws -> BuildInspection {
    let read = headersKey(manifest)
    let known = lock.withLock { verdicts[read] ?? (trustingSizes ? verdicts[manifest.digest] : nil) }
    if let known { return try known.get() }
    let verdict: Result<BuildInspection, OllamaRegistryError>
    do {
      verdict = .success(try await examine(manifest, of: ref, trustingSizes: trustingSizes))
    } catch let error as OllamaRegistryError {
      guard case .unsupportedBuild = refusal(for: error, of: ref) else { throw error }
      verdict = .failure(refusal(for: error, of: ref))
    }
    lock.withLock { verdicts[trustingSizes ? manifest.digest : read] = verdict }
    return try verdict.get()
  }

  // The verdict both the catalogue and the pull look for first.
  private static func headersKey(_ manifest: OllamaManifest) -> String { manifest.digest + "+headers" }

  // The same check on the files themselves, before any of them reaches MLX. A refusal replaces the verdict that let the
  // download start: otherwise the catalogue would go on offering the build, and the next tap would fetch it all again.
  static func check(downloadIn directory: URL, manifest: OllamaManifest, of ref: ModelReference) async throws {
    do {
      let data = try Data(contentsOf: directory.appending(path: "config.json"))
      let config = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
      var shadow = ShadowCheckpoint()
      let files = try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)
      for file in files where file.pathExtension == "safetensors" {
        try shadow.add(TensorHeader(file: file))
        try FlashEmbeddings.check(file)
      }
      try await refuseIfUnloadable(shadow, config: config ?? [:], ref: ref)
    } catch let error as OllamaRegistryError {
      throw remembered(error, manifest: manifest, of: ref)
    }
  }

  // Turns a downloaded GGUF into the files `check` reads.
  static func unpack(in directory: URL, manifest: OllamaManifest, of ref: ModelReference) throws {
    do {
      try TernaryBuild.unpack(in: directory, of: ref)
    } catch let error as OllamaRegistryError {
      throw remembered(error, manifest: manifest, of: ref)
    }
  }

  private static func remembered(
    _ error: OllamaRegistryError, manifest: OllamaManifest, of ref: ModelReference
  ) -> OllamaRegistryError {
    let refusal = refusal(for: error, of: ref)
    if case .unsupportedBuild = refusal {
      lock.withLock { for key in [headersKey(manifest), manifest.digest] { verdicts[key] = .failure(refusal) } }
    }
    return refusal
  }

  private static func refusal(for error: OllamaRegistryError, of ref: ModelReference) -> OllamaRegistryError {
    switch error {
    case .unreadableWeights, .malformedTensor:
      .unsupportedBuild(ref.display, reason: "its weights are in a format the app cannot read")
    default: error
    }
  }

  private static func refuseIfUnloadable(
    _ shadow: ShadowCheckpoint, config: [String: Any], ref: ModelReference
  ) async throws {
    if let problem = ModelFamily.problem(in: config) {
      throw OllamaRegistryError.unsupportedBuild(ref.display, reason: problem)
    }
    if let problem = await shadow.loadingProblem(config: config) {
      throw OllamaRegistryError.unsupportedBuild(ref.display, reason: "its layers do not match its architecture (\(problem))")
    }
  }

  private static func examine(
    _ manifest: OllamaManifest, of ref: ModelReference, trustingSizes: Bool
  ) async throws -> BuildInspection {
    if let gguf = manifest.gguf {
      let flashBytes = try TernaryBuild.check(prefix: try await OllamaRegistry.metadata(of: gguf, ref: ref), of: ref)
      return BuildInspection(isFullPrecision: false, isHeadQuantized: true, flashBytes: min(flashBytes, gguf.size))
    }
    let layers = OllamaRegistry.neededLayers(of: manifest)
    func json(_ name: String) async throws -> [String: Any]? {
      guard let layer = layers.first(where: { $0.name == name }) else { return nil }
      let data = try await OllamaRegistry.blob(layer.digest, of: ref)
      return try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    }
    let config = try await json("config.json") ?? [:]
    if let problem = ModelFamily.problem(in: config) {
      throw OllamaRegistryError.unsupportedBuild(ref.display, reason: problem)
    }
    guard let tokenizerConfig = try await json("tokenizer_config.json"),
      ChatTemplates.isCovered(tokenizerConfig: tokenizerConfig, modelType: config["model_type"] as? String)
    else { throw OllamaRegistryError.unsupportedBuild(ref.display, reason: "it comes without a chat template") }

    var shadow = ShadowCheckpoint()
    let shapes = trustingSizes ? await ShadowCheckpoint.parameterShapes(config: config) : ParameterShapes()
    var unknown: [OllamaLayer] = []
    for layer in layers where layer.mediaType == OllamaRegistry.tensorMediaType {
      if let tensor = shapes.plainTensor(for: layer), let name = layer.name {
        try shadow.add(TensorHeader(tensors: [name: tensor]))
      } else {
        unknown.append(layer)
      }
    }
    for header in try await headers(of: unknown, ref: ref) { try shadow.add(header) }
    try await refuseIfUnloadable(shadow, config: config, ref: ref)
    return BuildInspection(isFullPrecision: shadow.isFullPrecision, isHeadQuantized: shadow.isHeadQuantized)
  }

  // Every tensor's header, reading one file per kind of tensor: a model repeats the same few in each layer.
  private static func headers(of layers: [OllamaLayer], ref: ModelReference) async throws -> [TensorHeader] {
    var groups: [[OllamaLayer]] = []
    var groupsByKind: [String: [Int]] = [:]
    for layer in layers {
      let kind = (layer.name ?? layer.digest).split(separator: ".").map { Int($0) == nil ? String($0) : "#" }
        .joined(separator: ".")
      if let index = groupsByKind[kind]?.first(where: { abs(groups[$0][0].size - layer.size) <= headerSizeSlack }) {
        groups[index].append(layer)
      } else {
        groupsByKind[kind, default: []].append(groups.count)
        groups.append([layer])
      }
    }
    let samples = try await read(groups.map { $0[0] }, ref: ref)
    var headers: [TensorHeader] = []
    var unlike: [OllamaLayer] = []
    for (group, sample) in zip(groups, samples) {
      headers.append(sample)
      let name = TensorHeader.loaderKey(for: group[0].name ?? "")
      let base = name.hasSuffix(".weight") ? String(name.dropLast(".weight".count)) : name
      // A blob whose tensors are not named after it says nothing about its siblings' names.
      guard !base.isEmpty, sample.tensors.keys.allSatisfy({ $0.hasPrefix(base) }) else {
        unlike += group.dropFirst()
        continue
      }
      for layer in group.dropFirst() {
        let sibling = layer.name ?? ""
        let siblingBase = sibling.hasSuffix(".weight") ? String(sibling.dropLast(".weight".count)) : sibling
        headers.append(
          TensorHeader(
            metadata: sample.metadata,
            tensors: Dictionary(
              uniqueKeysWithValues: sample.tensors.map { (siblingBase + $0.key.dropFirst(base.count), $0.value) })))
      }
    }
    return headers + (try await read(unlike, ref: ref))
  }

  private static func read(_ layers: [OllamaLayer], ref: ModelReference) async throws -> [TensorHeader] {
    var headers = [TensorHeader?](repeating: nil, count: layers.count)
    try await withThrowingTaskGroup(of: (Int, TensorHeader).self) { group in
      var iterator = layers.enumerated().makeIterator()
      func enqueue() {
        guard let (index, layer) = iterator.next() else { return }
        group.addTask {
          do {
            return (index, try await OllamaRegistry.tensorHeader(layer, of: ref))
          } catch let error as URLError where error.code != .cancelled && error.code != .notConnectedToInternet {
            // Dozens of small requests on a phone's connection: one dropped must not cost the whole answer.
            return (index, try await OllamaRegistry.tensorHeader(layer, of: ref))
          }
        }
      }
      for _ in 0 ..< concurrentRequests { enqueue() }
      while let (index, header) = try await group.next() {
        headers[index] = header
        enqueue()
      }
    }
    return headers.compactMap { $0 }
  }
}

// The shapes an architecture gives its parameters. A file exactly as large as one of them in full precision is that
// parameter, which spares the catalogue a request per tensor for the builds that are not quantized.
struct ParameterShapes {
  private static let headerBytes: ClosedRange<Int64> = 8 ... 1024
  // By every dotted ending of the path, since builds and models wrap the same names differently; nil when two disagree.
  private var bySuffix: [String: [Int]?] = [:]

  init(_ parameters: [(String, [Int])] = []) {
    for (path, shape) in parameters {
      for suffix in Self.suffixes(of: path) {
        if let known = bySuffix[suffix] {
          if known != shape { bySuffix[suffix] = .some(nil) }
        } else {
          bySuffix[suffix] = shape
        }
      }
    }
  }

  func plainTensor(for layer: OllamaLayer) -> TensorHeader.Tensor? {
    guard let name = layer.name, let shape = Self.suffixes(of: name).lazy.compactMap({ bySuffix[$0] }).first ?? nil
    else { return nil }
    let count = shape.reduce(Int64(1)) { $0 * Int64($1) }
    if Self.headerBytes.contains(layer.size - 2 * count) { return .init(dtype: "BF16", shape: shape) }
    if Self.headerBytes.contains(layer.size - 4 * count) { return .init(dtype: "F32", shape: shape) }
    return nil
  }

  // Longest first: "a.b.c", "b.c", "c".
  private static func suffixes(of path: String) -> [String] {
    let parts = path.split(separator: ".")
    return parts.indices.map { parts[$0...].joined(separator: ".") }
  }
}

// The checkpoint a build becomes once installed, with nothing in its tensors but their type and shape: enough to run
// the loader's own steps and see whether it accepts them.
struct ShadowCheckpoint {
  private var tensors: [String: TensorHeader.Tensor] = [:]
  private var formats: [String: WeightFormat] = [:]

  private static let dtypes: [String: DType] = [
    "BF16": .bfloat16, "F16": .float16, "F32": .float32, "U32": .uint32, "I32": .int32, "U8": .uint8, "I8": .int8,
    "I64": .int64, "BOOL": .bool,
  ]

  mutating func add(_ header: TensorHeader) throws {
    tensors.merge(header.tensors) { _, new in new }
    formats.merge(try header.weightFormats()) { _, new in new }
  }

  // The installer's own rule: a build with any quantized tensor keeps its body as Ollama made it.
  var isFullPrecision: Bool { formats.isEmpty }
  var isHeadQuantized: Bool { formats.keys.contains { ($0 + ".weight").hasSuffix(HeadQuantizer.embeddingSuffix) } }

  // Empty when the model cannot be built: `loadingProblem` then says why.
  static func parameterShapes(config: [String: Any]) async -> ParameterShapes {
    let parameters = try? await Device.withDefaultDevice(.cpu) {
      try await withError {
        try await model(for: config).model.parameters().flattened().map { ($0.0, $0.1.shape) }
      }
    }
    return ParameterShapes(parameters ?? [])
  }

  // The only place a model is built from a configuration the network sent: `ModelFamily` has the last word, and the app's
  // own entry, which makes the model open a file, is dropped.
  private static func model(for config: [String: Any]) async throws -> (model: any LanguageModel, configData: Data) {
    if let problem = ModelFamily.problem(in: config) { throw LoadingProblem(what: problem) }
    var config = config
    config[FlashEmbeddings.configKey] = nil
    let configData = try JSONSerialization.data(withJSONObject: config)
    let modelType = config["model_type"] as? String ?? ""
    return (try await LLMTypeRegistry.shared.createModel(configuration: configData, modelType: modelType), configData)
  }

  private struct LoadingProblem: LocalizedError {
    let what: String
    var errorDescription: String? { what }
  }

  // What the loader would object to, or nil when it takes the build.
  func loadingProblem(config: [String: Any]) async -> String? {
    let (tensors, formats) = installed()
    do {
      var config = config
      config["quantization"] = WeightFormat.quantizationConfig(
        Dictionary(formats.map { (HeadQuantizer.modulePath(forCheckpointKey: $0.key), $0.value) }) { first, _ in first })
      let shadowConfig = config
      // CPU, and nothing is evaluated: this runs while another model may be on the GPU, or in the background.
      try await Device.withDefaultDevice(.cpu) {
        try await withError {
          let (model, configData) = try await Self.model(for: shadowConfig)
          try Self.load(tensors, into: model, configData: configData)
        }
      }
      return nil
    } catch let error as UpdateError {
      switch error {
      case .unhandledKeys(let path, _, let keys): return "unknown " + (path + [keys.first ?? ""]).joined(separator: ".")
      case .keyNotFound(let path, _): return "missing " + path.joined(separator: ".")
      case .mismatchedSize(let path, _, _, _), .incompatibleItems(let path, _, _, _):
        return "unexpected " + path.joined(separator: ".")
      default: return error.localizedDescription
      }
    } catch {
      return error.localizedDescription
    }
  }

  // The tensors after `InstallOptimizer`, which is what the loader meets: quantizing gives a weight parts that only a
  // module of the right type has room for.
  private func installed() -> ([String: TensorHeader.Tensor], [String: WeightFormat]) {
    var tensors = tensors
    var formats = formats
    let body = WeightFormat(groupSize: InstallOptimizer.bodyGroupSize, bits: InstallOptimizer.bodyBits, mode: "affine")
    let head = WeightFormat(groupSize: InstallOptimizer.headGroupSize, bits: InstallOptimizer.headBits, mode: "affine")
    for (key, tensor) in self.tensors where key.hasSuffix(".weight") && tensor.shape.count == 2 {
      let base = String(key.dropLast(".weight".count))
      let isHead = key.hasSuffix(HeadQuantizer.embeddingSuffix)
      guard formats[base] == nil, isHead || (isFullPrecision && BodyQuantizer.isLinearWeight(key)) else { continue }
      let format = isHead ? head : body
      let (rows, columns) = (tensor.shape[0], tensor.shape[1])
      guard TensorHeader.isQuantizable(dtype: tensor.dtype, shape: tensor.shape, groupSize: format.groupSize) else { continue }
      tensors[key] = .init(dtype: "U32", shape: [rows, columns * format.bits / 32])
      tensors[base + ".scales"] = .init(dtype: tensor.dtype, shape: [rows, columns / format.groupSize])
      tensors[base + ".biases"] = .init(dtype: tensor.dtype, shape: [rows, columns / format.groupSize])
      formats[base] = format
    }
    return (tensors, formats)
  }

  // The same steps as mlx-swift-lm's `loadWeights`, minus reading the files.
  private static func load(
    _ tensors: [String: TensorHeader.Tensor], into model: any LanguageModel, configData: Data
  ) throws {
    // The model slices these without looking at their shape; no family the app builds has experts.
    if let name = tensors.keys.first(where: { $0.contains(".experts.") }) { throw LoadingProblem(what: "unknown " + name) }
    let excluded = model.excludedCheckpointNamespaces
    var weights: [String: MLXArray] = [:]
    for (name, tensor) in tensors where !excluded.contains(where: { name == $0 || name.hasPrefix($0 + ".") }) {
      guard let dtype = dtypes[tensor.dtype] else { throw OllamaRegistryError.malformedTensor(name) }
      // A rotated layer's signs are looked at while the checkpoint is prepared, and no sign is zero.
      weights[name] = name.hasSuffix(".signs") ? .ones(tensor.shape, dtype: dtype) : .zeros(tensor.shape, dtype: dtype)
    }
    let quantization = try JSONDecoder().decode(BaseConfiguration.self, from: configData).perLayerQuantization
    let checkpoint = try model.prepareCheckpoint(ModelCheckpoint(weights: weights, perLayerQuantization: quantization))
    try checkFit(checkpoint.weights, of: checkpoint.perLayerQuantization, in: model)
    if let quantization = checkpoint.perLayerQuantization {
      quantize(model: model) { path, _ in
        checkpoint.weights[path + ".scales"] == nil ? nil : quantization.quantization(layer: path)?.asTuple
      }
    }
    try model.update(parameters: ModuleParameters.unflattened(checkpoint.weights), verify: [.all])
  }

  // The two steps after this one trap on names and widths they do not expect: a layer number that is not a number, a
  // weight whose real width does not divide by the group its packed form claims.
  private static func checkFit(
    _ weights: [String: MLXArray], of quantization: BaseConfiguration.PerLayerQuantization?, in model: any LanguageModel
  ) throws {
    let shapes = Dictionary(model.parameters().flattened().map { ($0.0, $0.1.shape) }) { first, _ in first }
    for (name, array) in weights.sorted(by: { $0.key < $1.key }) {
      let parts = name.split(separator: ".", omittingEmptySubsequences: false)
      let isPart = ["scales", "biases"].contains(parts.last ?? "")
      let path = parts.dropLast().joined(separator: ".")
      guard shapes[name] != nil || (isPart && shapes[path + ".weight"] != nil) else {
        throw LoadingProblem(what: "unknown " + name)
      }
      // A module the model builds already packed has its scales among its own shapes, which `update` checks.
      guard parts.last == "scales", shapes[name] == nil else { continue }
      guard let format = quantization?.quantization(layer: path), let packed = weights[path + ".weight"],
        let dense = shapes[path + ".weight"], dense.count == 2, packed.ndim == 2, array.ndim == 2,
        dense[0] == packed.dim(0), dense[1] * format.bits == packed.dim(1) * 32,
        dense[1] == array.dim(1) * format.groupSize
      else { throw LoadingProblem(what: "unexpected " + path) }
    }
  }
}
