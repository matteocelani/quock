import Foundation

// What a tensor file says about itself: its safetensors metadata, and each tensor's type and shape.
struct TensorHeader: Sendable {
  struct Tensor: Sendable, Equatable {
    let dtype: String
    let shape: [Int]
  }

  var metadata: [String: String] = [:]
  var tensors: [String: Tensor] = [:]

  // Far above any real model, and low enough that no arithmetic on what the registry says can overflow: Swift traps on
  // that, and on a dimension MLX's 32-bit shapes cannot hold.
  static let maxFileBytes: Int64 = 1 << 40
  private static let maxDimensions = 8
  private static let dimensionRange = 0 ... Int(Int32.max)
  private static let floatTypes: Set<String> = ["BF16", "F16", "F32"]

  init(metadata: [String: String] = [:], tensors: [String: Tensor] = [:]) {
    self.metadata = metadata
    self.tensors = tensors
  }

  // Keys come out as the loader reads them, so a header fetched from the registry and one on disk look the same.
  init(json: Data, name: String) throws {
    guard let object = try? JSONSerialization.jsonObject(with: json) as? [String: Any] else {
      throw OllamaRegistryError.malformedTensor(name)
    }
    metadata = object["__metadata__"] as? [String: String] ?? [:]
    for (key, value) in object where key != "__metadata__" {
      guard let entry = value as? [String: Any], let dtype = entry["dtype"] as? String,
        let shape = entry["shape"] as? [Int], shape.count <= Self.maxDimensions,
        shape.allSatisfy(Self.dimensionRange.contains),
        let offsets = entry["data_offsets"] as? [Int], offsets.count == 2,
        0 <= offsets[0], offsets[0] <= offsets[1], offsets[1] <= Self.maxFileBytes
      else { throw OllamaRegistryError.malformedTensor(name) }
      tensors[Self.loaderKey(for: key)] = Tensor(dtype: dtype, shape: shape)
    }
  }

  init(file: URL) throws {
    let handle = try FileHandle(forReadingFrom: file)
    defer { try? handle.close() }
    let name = file.lastPathComponent
    guard let lengthData = try handle.read(upToCount: 8), let length = Self.jsonLength(lengthData),
      let json = try handle.read(upToCount: length), json.count == length
    else { throw OllamaRegistryError.malformedTensor(name) }
    try self.init(json: json, name: name)
  }

  // A safetensors file opens with the length of its JSON header; anything past 64 MB is not a header.
  static func jsonLength(_ prefix: Data) -> Int? {
    guard prefix.count >= 8 else { return nil }
    let length = prefix.prefix(8).withUnsafeBytes { $0.loadUnaligned(as: UInt64.self) }.littleEndian
    return length > 0 && length < 64 << 20 ? Int(length) : nil
  }

  // Ollama stores a quantized tensor's parts as `<name>.weight.scale` and `.weight.bias`; mlx-swift-lm looks for
  // `<name>.scales` and `<name>.biases`.
  static func loaderKey(for key: String) -> String {
    for (suffix, replacement) in [(".weight.scale", ".scales"), (".weight.bias", ".biases")]
    where key.hasSuffix(suffix) {
      return String(key.dropLast(suffix.count)) + replacement
    }
    return key
  }

  // Whether MLX can quantize this weight: asked for anything else it returns nothing, and reading that result traps.
  static func isQuantizable(dtype: String, shape: [Int], groupSize: Int) -> Bool {
    floatTypes.contains(dtype) && shape.count == 2 && shape.allSatisfy { $0 > 0 } && shape[1] % groupSize == 0
  }

  // The format of every quantized weight in the file, by checkpoint module name. Throws when a matrix is neither plain
  // floats nor in a format the engine reads: MLX aborts the process on a format that does not match the tensor.
  func weightFormats() throws -> [String: WeightFormat] {
    var formats: [String: WeightFormat] = [:]
    for (key, weight) in tensors where key.hasSuffix(".weight") {
      let base = String(key.dropLast(".weight".count))
      let scales = tensors[base + ".scales"]
      guard scales != nil || (weight.shape.count == 2 && !Self.floatTypes.contains(weight.dtype)) || weight.dtype == "U32"
      else { continue }
      // The loader has no slot for NVFP4's extra per-tensor scale, and without it every value is off by that factor.
      guard tensors[key + ".global_scale"] == nil,
        let format = WeightFormat(metadata: metadata, weight: weight.shape, scales: scales?.shape)
      else { throw OllamaRegistryError.unreadableWeights(base) }
      formats[base] = format
    }
    return formats
  }
}

// How a weight was quantized, checked against the shapes it was packed into.
struct WeightFormat: Hashable, Sendable {
  let groupSize: Int
  let bits: Int
  let mode: String

  // MLX fixes both numbers for its float formats, so a build that names only the format has still said everything.
  private static let floatFormats = [
    "mxfp8": WeightFormat(groupSize: 32, bits: 8, mode: "mxfp8"),
    "mxfp4": WeightFormat(groupSize: 32, bits: 4, mode: "mxfp4"),
    "nvfp4": WeightFormat(groupSize: 16, bits: 4, mode: "nvfp4"),
  ]
  // The affine widths and groups MLX ships GPU kernels for.
  private static let affineBits: Set<Int> = [2, 3, 4, 5, 6, 8]
  private static let affineGroups: Set<Int> = [32, 64, 128]
  private static let defaultAffineBits = 4

  init(groupSize: Int, bits: Int, mode: String) {
    self.groupSize = groupSize
    self.bits = bits
    self.mode = mode
  }

  // Nil when the metadata does not say enough, or says something the shapes contradict.
  init?(metadata: [String: String], weight: [Int], scales: [Int]?) {
    guard let type = metadata["quant_type"]?.lowercased() else { return nil }
    let statedGroup = metadata["group_size"].flatMap(Int.init)
    if let fixed = Self.floatFormats[type] {
      guard statedGroup == nil || statedGroup == fixed.groupSize else { return nil }
      self = fixed
    } else {
      guard type == "affine" || type.hasPrefix("q") || type.hasPrefix("int") else { return nil }
      let statedBits = metadata["bits"].flatMap(Int.init) ?? Int(type.drop { !$0.isNumber })
      // Packed 32-bit words per scale fix the product of the two numbers, so either one gives the other.
      var product: Int?
      if let width = weight.last, let groups = scales?.last, groups > 0, width * 32 % groups == 0 {
        product = width * 32 / groups
      }
      let bits = statedBits ?? statedGroup.flatMap { group in group > 0 ? product.map { $0 / group } : nil }
      let group = statedGroup ?? bits.flatMap { bits in bits > 0 ? product.map { $0 / bits } : nil }
      guard let group else { return nil }
      self.init(groupSize: group, bits: bits ?? Self.defaultAffineBits, mode: "affine")
      guard Self.affineBits.contains(self.bits), Self.affineGroups.contains(groupSize) else { return nil }
    }
    if let scales, !matches(weight: weight, scales: scales) { return nil }
  }

  // An entry of config.json's `quantization`, held to the same formats as the metadata.
  init?(configEntry entry: [String: Any]) {
    let mode = entry["mode"] as? String ?? "affine"
    let fixed = Self.floatFormats[mode]
    guard let bits = entry["bits"] as? Int ?? fixed?.bits, let group = entry["group_size"] as? Int ?? fixed?.groupSize,
      fixed.map({ $0.bits == bits && $0.groupSize == group })
        ?? (mode == "affine" && Self.affineBits.contains(bits) && Self.affineGroups.contains(group))
    else { return nil }
    self.init(groupSize: group, bits: bits, mode: mode)
  }

  var configEntry: [String: AnyHashable] { ["group_size": groupSize, "bits": bits, "mode": mode] }

  func matches(weight: [Int], scales: [Int]) -> Bool {
    guard weight.count >= 2, weight.count == scales.count, weight.dropLast() == scales.dropLast() else { return false }
    return weight[weight.count - 1] * 32 == scales[scales.count - 1] * groupSize * bits
  }

  // The `quantization` block mlx-swift-lm reads. A build can mix formats (an 8-bit layer inside a 4-bit body), so the
  // most common one becomes the default and every module that differs gets its own entry.
  static func quantizationConfig(_ byModule: [String: WeightFormat]) -> [String: Any]? {
    var counts: [WeightFormat: Int] = [:]
    for format in byModule.values { counts[format, default: 0] += 1 }
    guard let common = counts.max(by: { $0.value < $1.value })?.key else { return nil }
    var result: [String: Any] = common.configEntry
    for (module, format) in byModule where format != common { result[module] = format.configEntry }
    return result
  }
}
