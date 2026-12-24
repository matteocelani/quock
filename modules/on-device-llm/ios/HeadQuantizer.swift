import Foundation
import MLX

// Qwen-style models tie the BF16 embedding to the LM head, so that matrix is read in full for every token (half of
// a 0.8B model's bytes); quantizing it once at install cuts that traffic without touching the body.
enum HeadQuantizer {
  struct Outcome: Sendable {
    let file: String
    let modulePath: String
    let bytesBefore: Int
    let bytesAfter: Int
  }

  static let embeddingSuffix = "embed_tokens.weight"
  static let floatTypes: Set<DType> = [.bfloat16, .float16, .float32]
  // Returns nil when the build has no full-precision embedding to quantize (already quantized, or none found).
  static func quantizeEmbedding(in directory: URL, bits: Int, groupSize: Int) throws -> Outcome? {
    for file in try safetensorFiles(in: directory) {
      let header = try TensorHeader(file: file)
      guard let (key, stored) = header.tensors.first(where: { $0.key.hasSuffix(embeddingSuffix) }) else { continue }
      let base = String(key.dropLast(".weight".count))
      let modulePath = Self.modulePath(forCheckpointKey: base)
      if let scales = header.tensors[base + ".scales"] {
        // This step's own output, from a run killed before the config named it: without the entry it cannot load.
        let target = WeightFormat(groupSize: groupSize, bits: bits, mode: "affine")
        if header.metadata["quant_type"] == nil, header.tensors[base + ".biases"] != nil,
          target.matches(weight: stored.shape, scales: scales.shape)
        {
          try addLayerQuantization(in: directory, modulePath: modulePath, bits: bits, groupSize: groupSize)
        }
        return nil
      }

      // CPU stream: this runs right after a download, possibly in the background, where iOS forbids GPU work.
      let arrays = try loadArrays(url: file, stream: .cpu)
      guard let weight = arrays[key], floatTypes.contains(weight.dtype),
        weight.ndim == 2, weight.size > 0, weight.dim(-1) % groupSize == 0
      else { return nil }
      let (packed, scales, biases) = quantized(
        weight, groupSize: groupSize, bits: bits, mode: .affine, stream: .cpu)
      // Whatever else shares the file is carried over unchanged.
      var output = arrays
      output[key] = packed
      output[base + ".scales"] = scales
      output[base + ".biases"] = biases
      try InstallOptimizer.replace(file, with: output)
      let before = weight.nbytes
      let after = packed.nbytes + scales.nbytes + (biases?.nbytes ?? 0)

      try addLayerQuantization(
        in: directory, modulePath: modulePath, bits: bits, groupSize: groupSize)
      return Outcome(file: file.lastPathComponent, modulePath: modulePath, bytesBefore: before, bytesAfter: after)
    }
    return nil
  }

  // Checkpoint keys name the language model either `model.language_model.*` (Hugging Face layout) or
  // `language_model.model.*` (already mapped); the per-layer quantization entry needs the model's module path.
  static func modulePath(forCheckpointKey base: String) -> String {
    if base.hasPrefix("model.language_model.") {
      return "language_model.model." + base.dropFirst("model.language_model.".count)
    }
    return base
  }

  private static func addLayerQuantization(in directory: URL, modulePath: String, bits: Int, groupSize: Int) throws {
    let url = directory.appending(path: "config.json")
    guard var config = try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any] else {
      throw OllamaRegistryError.malformedTensor("config.json")
    }
    var quantization = config["quantization"] as? [String: Any] ?? [:]
    quantization[modulePath] = ["group_size": groupSize, "bits": bits, "mode": "affine"]
    config["quantization"] = quantization
    try JSONSerialization.data(withJSONObject: config, options: [.prettyPrinted, .sortedKeys])
      .write(to: url, options: .atomic)
  }

  private static func safetensorFiles(in directory: URL) throws -> [URL] {
    try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)
      .filter { $0.pathExtension == "safetensors" && !$0.lastPathComponent.hasPrefix(".") }
  }
}
