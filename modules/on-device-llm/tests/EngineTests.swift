import Foundation
import MLX
import MLXLLM
import MLXLMCommon
import XCTest

@testable import OnDeviceLLMCore

// Unit tests for the on-device engine. They run on the macOS host (`xcodebuild test`), build every input themselves
// (synthetic safetensors, configs, model directories) and need no network.

private func temporaryDirectory() throws -> URL {
  let url = FileManager.default.temporaryDirectory.appending(path: "quock-engine-tests-\(UUID().uuidString)")
  try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
  return url
}

// Writes a safetensors file by hand, so a test controls the exact header (key names, metadata) a registry blob has.
private func writeSafetensors(
  _ url: URL, tensors: [(name: String, dtype: String, shape: [Int], bytes: [UInt8])], metadata: [String: String]? = nil
) throws {
  var header: [String: Any] = [:]
  var offset = 0
  var data = Data()
  for tensor in tensors {
    header[tensor.name] = ["dtype": tensor.dtype, "shape": tensor.shape, "data_offsets": [offset, offset + tensor.bytes.count]]
    offset += tensor.bytes.count
    data.append(contentsOf: tensor.bytes)
  }
  if let metadata { header["__metadata__"] = metadata }
  var headerData = try JSONSerialization.data(withJSONObject: header, options: [.sortedKeys])
  headerData.append(contentsOf: [UInt8](repeating: 0x20, count: (8 - headerData.count % 8) % 8))
  var length = UInt64(headerData.count).littleEndian
  var file = Data(bytes: &length, count: 8)
  file.append(headerData)
  file.append(data)
  try file.write(to: url)
}

private func readHeader(_ url: URL) throws -> (header: [String: Any], headerLength: Int, data: Data) {
  let file = try Data(contentsOf: url)
  let length = file.prefix(8).withUnsafeBytes { $0.loadUnaligned(as: UInt64.self) }.littleEndian
  let header = try JSONSerialization.jsonObject(with: file.subdata(in: 8 ..< 8 + Int(length))) as! [String: Any]
  return (header, Int(length), file.subdata(in: 8 + Int(length) ..< file.count))
}

private func writeConfig(_ directory: URL, _ config: [String: Any]) throws {
  try JSONSerialization.data(withJSONObject: config).write(to: directory.appending(path: "config.json"))
}

private func readConfig(_ directory: URL) throws -> [String: Any] {
  try JSONSerialization.jsonObject(with: Data(contentsOf: directory.appending(path: "config.json"))) as! [String: Any]
}

final class ModelReferenceTests: XCTestCase {
  func testParsesLibraryModelWithTag() throws {
    let ref = try ModelReference("qwen3.5:0.8b-mlx")
    XCTAssertEqual(ref.namespace, "library")
    XCTAssertEqual(ref.name, "qwen3.5")
    XCTAssertEqual(ref.tag, "0.8b-mlx")
    XCTAssertEqual(ref.display, "qwen3.5:0.8b-mlx")
  }

  func testDefaultsTagAndKeepsNamespace() throws {
    let ref = try ModelReference(" User/Model ")
    XCTAssertEqual(ref.namespace, "user")
    XCTAssertEqual(ref.name, "model")
    XCTAssertEqual(ref.tag, "latest")
    XCTAssertEqual(ref.display, "user/model:latest")
  }

  func testRejectsMalformedNames() {
    XCTAssertThrowsError(try ModelReference(""))
    XCTAssertThrowsError(try ModelReference("a/b/c:tag"))
    XCTAssertThrowsError(try ModelReference("a//b"))
  }
}

final class TensorHeaderTests: XCTestCase {
  func testRenamesOllamaScaleKeysAndKeepsTensorBytes() throws {
    let dir = try temporaryDirectory()
    let source = dir.appending(path: "blob")
    let destination = dir.appending(path: "model-00001.safetensors")
    let weight = [UInt8](0 ..< 16)
    let scale: [UInt8] = [7, 9]
    try writeSafetensors(
      source,
      tensors: [("layers.0.mlp.up_proj.weight", "U32", [2, 2], weight), ("layers.0.mlp.up_proj.weight.scale", "U8", [2, 1], scale)],
      metadata: ["quant_type": "mxfp8", "group_size": "32"])

    try OllamaRegistry.rewriteTensorHeader(from: source, to: destination)

    let (header, headerLength, data) = try readHeader(destination)
    XCTAssertNotNil(header["layers.0.mlp.up_proj.weight"])
    XCTAssertNotNil(header["layers.0.mlp.up_proj.scales"])
    XCTAssertNil(header["layers.0.mlp.up_proj.weight.scale"])
    XCTAssertEqual((header["__metadata__"] as? [String: String])?["quant_type"], "mxfp8")
    XCTAssertEqual(headerLength % 8, 0, "safetensors keeps the data section 8-byte aligned")
    XCTAssertEqual([UInt8](data), weight + scale, "only the header may change")
  }

  func testRenamesTheBiasOfAnAffineWeight() {
    XCTAssertEqual(TensorHeader.loaderKey(for: "a.up_proj.weight.bias"), "a.up_proj.biases")
    XCTAssertEqual(TensorHeader.loaderKey(for: "a.up_proj.bias"), "a.up_proj.bias", "a layer's own bias keeps its name")
  }
}

final class QuantizationConfigTests: XCTestCase {
  func testMostCommonFormatIsDefaultAndOutliersGetPerLayerEntries() throws {
    let dir = try temporaryDirectory()
    let mx = ["quant_type": "mxfp8", "group_size": "32"]
    for (index, name) in ["model.language_model.layers.0.mlp.up_proj", "model.language_model.layers.0.mlp.gate_proj"]
      .enumerated()
    {
      try writeSafetensors(
        dir.appending(path: "model-\(index).safetensors"), tensors: [(name + ".weight", "U32", [1, 1], [0, 0, 0, 0])],
        metadata: mx)
    }
    try writeSafetensors(
      dir.appending(path: "model-9.safetensors"),
      tensors: [("model.language_model.layers.0.mlp.down_proj.weight", "U32", [1, 1], [0, 0, 0, 0])],
      metadata: ["quant_type": "nvfp4", "group_size": "16"])

    let config = try XCTUnwrap(try OllamaRegistry.quantization(ofTensorsIn: dir))

    XCTAssertEqual(config["mode"] as? String, "mxfp8")
    XCTAssertEqual(config["bits"] as? Int, 8)
    XCTAssertEqual(config["group_size"] as? Int, 32)
    let outlier = try XCTUnwrap(config["language_model.model.layers.0.mlp.down_proj"] as? [String: Any])
    XCTAssertEqual(outlier["mode"] as? String, "nvfp4")
    XCTAssertEqual(outlier["bits"] as? Int, 4)
    XCTAssertNil(config["language_model.model.layers.0.mlp.up_proj"], "tensors matching the default need no entry")
  }

  func testAMissingGroupSizeIsReadFromTheFormat() throws {
    let dir = try temporaryDirectory()
    try writeSafetensors(
      dir.appending(path: "model-0.safetensors"),
      tensors: [("a.weight", "U32", [1, 8], .init(repeating: 0, count: 32)), ("a.scales", "U8", [1, 1], [0])],
      metadata: ["quant_type": "mxfp8"])
    try writeSafetensors(
      dir.appending(path: "model-1.safetensors"),
      tensors: [("b.weight", "U32", [1, 8], .init(repeating: 0, count: 32)), ("b.scales", "U8", [1, 4], [0, 0, 0, 0])],
      metadata: ["quant_type": "nvfp4"])
    let config = try XCTUnwrap(try OllamaRegistry.quantization(ofTensorsIn: dir), "a quantized build, not a full-precision one")
    let entries = [config, config["a"], config["b"]].compactMap { $0 as? [String: Any] }
    let groups = Dictionary(uniqueKeysWithValues: entries.map { ($0["mode"] as! String, $0["group_size"] as! Int) })
    XCTAssertEqual(groups, ["mxfp8": 32, "nvfp4": 16])
  }

  func testAHeaderNoRealTensorHasIsRefused() throws {
    func header(_ shape: [Int], _ offsets: [Int] = [0, 8]) throws -> TensorHeader {
      let entry: [String: Any] = ["dtype": "BF16", "shape": shape, "data_offsets": offsets]
      return try TensorHeader(json: try JSONSerialization.data(withJSONObject: ["a.weight": entry]), name: "a")
    }
    XCTAssertNoThrow(try header([Int(Int32.max), 1]))
    for shape in [[Int(Int32.max) + 1, 1], [Int.max, Int.max], [-1, 4], [Int](repeating: 1, count: 9)] {
      XCTAssertThrowsError(try header(shape), "\(shape)")
    }
    for offsets in [[-1, 8], [8, 0], [0, Int.max], [0]] { XCTAssertThrowsError(try header([4], offsets), "\(offsets)") }
  }

  func testAConfigEntryOutsideTheKnownFormatsIsRefused() {
    XCTAssertNotNil(WeightFormat(configEntry: ["group_size": 64, "bits": 6]))
    XCTAssertNotNil(WeightFormat(configEntry: ["mode": "mxfp8", "bits": 8]))
    for (group, bits) in [(Int.max, 4), (64, Int.max), (-64, 4), (64, 0), (0, 4)] {
      XCTAssertNil(WeightFormat(configEntry: ["group_size": group, "bits": bits]))
    }
    XCTAssertNil(WeightFormat(configEntry: ["mode": "mxfp8", "group_size": 64]))
  }

  func testAMatrixOfIntegersIsNotTakenForPlainWeights() throws {
    for dtype in ["I8", "I16", "I32", "F64"] {
      XCTAssertThrowsError(try TensorHeader(tensors: ["a.weight": .init(dtype: dtype, shape: [4, 64])]).weightFormats())
    }
    XCTAssertTrue(try TensorHeader(tensors: ["a.weight": .init(dtype: "BF16", shape: [4, 64])]).weightFormats().isEmpty)
  }

  func testAnInstallDropsTheEntriesOnlyTheAppMayWrite() throws {
    let dir = try temporaryDirectory()
    try writeSafetensors(dir.appending(path: "model-0.safetensors"), tensors: [("w.weight", "BF16", [1, 2], [0, 0, 0, 0])])
    let row = ["file": "../secret", "offset": 0, "rows": Int.max, "dims": Int.max] as [String: Any]
    try writeConfig(
      dir, ["model_type": "gemma4", "quantization": ["group_size": Int.max, "bits": 1], FlashEmbeddings.configKey: row])
    try LocalModelStore.patchConfiguration(in: dir)
    XCTAssertEqual(try readConfig(dir).keys.sorted(), ["model_type"])
  }

  func testShapesSettleWhatTheMetadataLeavesOut() {
    // 512 columns: 4 bits pack into 64 words, 8 bits into 128; one scale per 64 columns makes 8.
    XCTAssertEqual(
      WeightFormat(metadata: ["quant_type": "int4"], weight: [2, 64], scales: [2, 8]),
      WeightFormat(groupSize: 64, bits: 4, mode: "affine"))
    XCTAssertEqual(
      WeightFormat(metadata: ["quant_type": "int8", "group_size": "64"], weight: [2, 128], scales: [2, 8]),
      WeightFormat(groupSize: 64, bits: 8, mode: "affine"))
    XCTAssertEqual(
      WeightFormat(metadata: ["quant_type": "affine", "group_size": "64"], weight: [2, 64], scales: [2, 8]),
      WeightFormat(groupSize: 64, bits: 4, mode: "affine"))
  }

  func testAFormatTheShapesContradictIsNotGuessed() {
    XCTAssertNil(WeightFormat(metadata: ["quant_type": "mxfp8"], weight: [512, 256], scales: [512, 128]))
    XCTAssertNil(WeightFormat(metadata: ["quant_type": "nvfp4", "group_size": "64"], weight: [2, 64], scales: [2, 8]))
    XCTAssertNil(WeightFormat(metadata: ["quant_type": "affine"], weight: [2, 64], scales: [2, 8]))
    XCTAssertNil(WeightFormat(metadata: ["quant_type": "ternary"], weight: [2, 64], scales: [2, 8]))
    XCTAssertNil(WeightFormat(metadata: [:], weight: [2, 64], scales: [2, 8]))
  }

  func testReturnsNilForUnquantizedBuilds() throws {
    let dir = try temporaryDirectory()
    try writeSafetensors(dir.appending(path: "model-0.safetensors"), tensors: [("w.weight", "BF16", [1, 2], [0, 0, 0, 0])])
    XCTAssertNil(try OllamaRegistry.quantization(ofTensorsIn: dir))
  }
}

final class HeadQuantizerTests: XCTestCase {
  func testQuantizesTiedEmbeddingAndRecordsPerLayerEntry() throws {
    let dir = try temporaryDirectory()
    try writeConfig(dir, ["quantization": ["group_size": 32, "bits": 8, "mode": "mxfp8"]])
    let embedding = MLXRandom.normal([512, 256]).asType(.bfloat16)
    let file = dir.appending(path: "model-00001.safetensors")
    try save(arrays: ["model.language_model.embed_tokens.weight": embedding], url: file)

    let outcome = try XCTUnwrap(try HeadQuantizer.quantizeEmbedding(in: dir, bits: 8, groupSize: 128))

    XCTAssertEqual(outcome.modulePath, "language_model.model.embed_tokens")
    XCTAssertLessThan(outcome.bytesAfter, outcome.bytesBefore * 6 / 10, "8-bit + scales must be well under BF16")
    let arrays = try loadArrays(url: file)
    let packed = try XCTUnwrap(arrays["model.language_model.embed_tokens.weight"])
    let scales = try XCTUnwrap(arrays["model.language_model.embed_tokens.scales"])
    let biases = try XCTUnwrap(arrays["model.language_model.embed_tokens.biases"])
    XCTAssertEqual(packed.dtype, .uint32)
    let restored = dequantized(packed, scales: scales, biases: biases, groupSize: 128, bits: 8)
    let maxError = abs(restored.asType(.float32) - embedding.asType(.float32)).max().item(Float.self)
    XCTAssertLessThan(maxError, 0.05, "8-bit affine must reconstruct a unit-normal matrix closely")

    let quantization = try XCTUnwrap(try readConfig(dir)["quantization"] as? [String: Any])
    let entry = try XCTUnwrap(quantization["language_model.model.embed_tokens"] as? [String: Any])
    XCTAssertEqual(entry["bits"] as? Int, 8)
    XCTAssertEqual(entry["group_size"] as? Int, 128)
    XCTAssertEqual(entry["mode"] as? String, "affine")
    XCTAssertEqual(quantization["mode"] as? String, "mxfp8", "the body's default must survive")

    XCTAssertNil(try HeadQuantizer.quantizeEmbedding(in: dir, bits: 8, groupSize: 128), "a second pass is a no-op")
  }

  // Killed between replacing the file and writing its entry: the loader would then read packed bytes as a plain matrix.
  func testAHeadWithoutItsEntryGetsItBack() throws {
    let dir = try temporaryDirectory()
    let body: [String: Any] = ["quantization": ["group_size": 64, "bits": 6, "mode": "affine"]]
    try writeConfig(dir, body)
    let file = dir.appending(path: "model-00001.safetensors")
    let base = "model.language_model.embed_tokens"
    try save(arrays: [base + ".weight": MLXRandom.normal([64, 256]).asType(.bfloat16)], url: file)
    _ = try HeadQuantizer.quantizeEmbedding(in: dir, bits: 8, groupSize: 128)
    let expected = try readConfig(dir) as NSDictionary
    let packed = try Data(contentsOf: file)

    try writeConfig(dir, body)
    _ = try HeadQuantizer.quantizeEmbedding(in: dir, bits: 8, groupSize: 128)
    XCTAssertEqual(try readConfig(dir) as NSDictionary, expected)
    XCTAssertEqual(try Data(contentsOf: file), packed)

    // Ollama's own packed head says so in its metadata, and is not this step's to describe.
    try save(arrays: try loadArrays(url: file), metadata: ["quant_type": "int8"], url: file)
    try writeConfig(dir, body)
    XCTAssertNil(try HeadQuantizer.quantizeEmbedding(in: dir, bits: 8, groupSize: 128))
    XCTAssertEqual(try readConfig(dir) as NSDictionary, body as NSDictionary)
  }

  func testTensorsSharingTheEmbeddingsFileSurviveTheRewrite() throws {
    let dir = try temporaryDirectory()
    try writeConfig(dir, ["quantization": ["group_size": 32, "bits": 8, "mode": "mxfp8"]])
    let file = dir.appending(path: "model-00001.safetensors")
    let other = MLXRandom.normal([8, 64]).asType(.bfloat16)
    try save(
      arrays: ["model.language_model.embed_tokens.weight": MLXRandom.normal([128, 128]).asType(.bfloat16), "other.weight": other],
      url: file)
    _ = try HeadQuantizer.quantizeEmbedding(in: dir, bits: 8, groupSize: 64)
    let arrays = try loadArrays(url: file)
    XCTAssertEqual(try XCTUnwrap(arrays["other.weight"]).shape, [8, 64], "a neighbour in the same file must not be dropped")
    XCTAssertNotNil(arrays["model.language_model.embed_tokens.scales"])
  }

  func testModulePathMapsHuggingFaceLayout() {
    XCTAssertEqual(
      HeadQuantizer.modulePath(forCheckpointKey: "model.language_model.layers.3.mlp.down_proj"),
      "language_model.model.layers.3.mlp.down_proj")
    XCTAssertEqual(
      HeadQuantizer.modulePath(forCheckpointKey: "language_model.model.embed_tokens"), "language_model.model.embed_tokens")
  }
}

final class BodyQuantizerTests: XCTestCase {
  func testQuantizesLinearLayersKeepsSensitiveOnesWiderAndSkipsNorms() throws {
    let dir = try temporaryDirectory()
    try writeConfig(dir, ["model_type": "qwen3_5"])
    let up = "model.language_model.layers.0.mlp.up_proj.weight"
    let down = "model.language_model.layers.0.mlp.down_proj.weight"
    let norm = "model.language_model.layers.0.input_layernorm.weight"
    try save(arrays: [up: MLXRandom.normal([128, 256]).asType(.bfloat16)], url: dir.appending(path: "model-1.safetensors"))
    try save(arrays: [down: MLXRandom.normal([128, 256]).asType(.bfloat16)], url: dir.appending(path: "model-2.safetensors"))
    try save(arrays: [norm: MLXArray.ones([256]).asType(.bfloat16)], url: dir.appending(path: "model-3.safetensors"))

    let outcome = try BodyQuantizer.quantize(
      directory: dir, plan: .init(bits: 4, groupSize: 64, sensitive: ["mlp.down_proj"], sensitiveBits: 8))

    XCTAssertEqual(outcome.tensors, 2, "the norm vector is not a linear layer")
    let quantization = try XCTUnwrap(try readConfig(dir)["quantization"] as? [String: Any])
    XCTAssertEqual(quantization["bits"] as? Int, 4)
    XCTAssertEqual(quantization["mode"] as? String, "affine")
    XCTAssertEqual((quantization["language_model.model.layers.0.mlp.down_proj"] as? [String: Any])?["bits"] as? Int, 8)
    XCTAssertNil(quantization["language_model.model.layers.0.mlp.up_proj"], "default-width layers need no entry")
    XCTAssertNotNil(try loadArrays(url: dir.appending(path: "model-1.safetensors"))[up.replacingOccurrences(of: ".weight", with: ".scales")])
    XCTAssertEqual(try loadArrays(url: dir.appending(path: "model-3.safetensors"))[norm]?.dtype, .bfloat16)
  }

  func testSeveralTensorsInOneFileAreAllConvertedOrCarried() throws {
    let dir = try temporaryDirectory()
    try writeConfig(dir, ["model_type": "qwen3_5"])
    let up = "model.language_model.layers.0.mlp.up_proj.weight"
    let down = "model.language_model.layers.0.mlp.down_proj.weight"
    let norm = "model.language_model.layers.0.input_layernorm.weight"
    let file = dir.appending(path: "model-1.safetensors")
    try save(
      arrays: [
        up: MLXRandom.normal([128, 256]).asType(.bfloat16), down: MLXRandom.normal([128, 256]).asType(.bfloat16),
        norm: MLXArray.ones([256]).asType(.bfloat16),
      ], url: file)
    let outcome = try BodyQuantizer.quantize(directory: dir, plan: .init(bits: 6, groupSize: 64, sensitive: [], sensitiveBits: 6))
    XCTAssertEqual(outcome.tensors, 2)
    let arrays = try loadArrays(url: file)
    XCTAssertEqual(try XCTUnwrap(arrays[up]).dtype, .uint32)
    XCTAssertEqual(try XCTUnwrap(arrays[down]).dtype, .uint32)
    XCTAssertNotNil(arrays[up.replacingOccurrences(of: ".weight", with: ".scales")])
    XCTAssertNotNil(arrays[down.replacingOccurrences(of: ".weight", with: ".scales")])
    XCTAssertEqual(try XCTUnwrap(arrays[norm]).dtype, .bfloat16, "the norm sharing the file is carried unchanged")
  }

  // One format named for a build that mixes two, and no group size: what made MLX abort the process at install.
  func testAMixedBuildIsUndoneWithEachFilesOwnFormat() throws {
    let dir = try temporaryDirectory()
    try writeConfig(dir, ["quantization": ["bits": 8, "mode": "mxfp8"]])
    let modes: [(String, QuantizationMode, Int, Int)] = [("up_proj", .mxfp8, 32, 8), ("down_proj", .nvfp4, 16, 4)]
    var originals: [String: MLXArray] = [:]
    for (name, mode, group, bits) in modes {
      let base = "model.language_model.layers.0.mlp.\(name)"
      let weight = MLXRandom.normal([64, 256]).asType(.bfloat16)
      let (packed, scales, _) = quantized(weight, groupSize: group, bits: bits, mode: mode)
      originals[name] = dequantized(packed, scales: scales, biases: nil, groupSize: group, bits: bits, mode: mode)
      try save(
        arrays: [base + ".weight": packed, base + ".scales": scales], metadata: ["quant_type": mode.rawValue],
        url: dir.appending(path: "model-\(name).safetensors"))
    }
    // As an earlier version left it: marked full precision, with none of the files converted yet.
    var state = InstallOptimizer.State.begin(in: dir, isFullPrecision: true)
    _ = try InstallOptimizer.optimize(directory: dir, isFullPrecision: true, state: &state)
    for (name, _, _, _) in modes {
      let base = "model.language_model.layers.0.mlp.\(name)"
      let arrays = try loadArrays(url: dir.appending(path: "model-\(name).safetensors"))
      let restored = dequantized(
        try XCTUnwrap(arrays[base + ".weight"]), scales: try XCTUnwrap(arrays[base + ".scales"]),
        biases: arrays[base + ".biases"], groupSize: InstallOptimizer.bodyGroupSize, bits: InstallOptimizer.bodyBits)
      let error = abs(restored.asType(.float32) - originals[name]!.asType(.float32)).max().item(Float.self)
      XCTAssertLessThan(error, 0.15, name)
    }
  }

  func testWeightsInAnUnreadableFormatFailTheInstallInsteadOfTheProcess() throws {
    let dir = try temporaryDirectory()
    try writeConfig(dir, ["quantization": ["bits": 8, "mode": "mxfp8"]])
    let base = "model.language_model.layers.0.mlp.up_proj"
    let (packed, scales, _) = quantized(MLXRandom.normal([64, 256]), groupSize: 16, bits: 4, mode: .nvfp4)
    try save(arrays: [base + ".weight": packed, base + ".scales": scales], url: dir.appending(path: "model-1.safetensors"))
    XCTAssertThrowsError(try InstallOptimizer.optimize(directory: dir, isFullPrecision: true))
  }

  // Metadata, weight and scales agree, so only MLX itself can object: unscoped, its objection ends the process.
  func testAnErrorInsideMLXFailsTheInstallInsteadOfTheProcess() throws {
    let dir = try temporaryDirectory()
    try writeConfig(dir, ["model_type": "qwen3_5"])
    let base = "model.language_model.layers.0.mlp.up_proj"
    let (packed, scales, _) = quantized(MLXRandom.normal([64, 256]), groupSize: 64, bits: 4)
    try save(
      arrays: [base + ".weight": packed, base + ".scales": scales, base + ".biases": MLXArray.zeros([64, 3])],
      metadata: ["quant_type": "int4", "group_size": "64"], url: dir.appending(path: "model-1.safetensors"))
    XCTAssertThrowsError(try InstallOptimizer.optimize(directory: dir, isFullPrecision: true))
  }

  // Raised by a step with no scope of its own, so only the one around the whole install stands before the process.
  func testAnErrorOutsideTheQuantizersFailsTheInstallToo() throws {
    let dir = try temporaryDirectory()
    try writeConfig(dir, ["model_type": "gemma4"])
    try writeSafetensors(
      dir.appending(path: "model-1.safetensors"), tensors: [("embed_tokens_per_layer.weight", "BF16", [2, -4], [0, 0])])
    // The head step would refuse the header before the table's step meets it.
    var state = InstallOptimizer.State(isFullPrecision: false, headDone: true)
    XCTAssertThrowsError(try InstallOptimizer.optimize(directory: dir, isFullPrecision: false, state: &state)) {
      XCTAssertTrue("\($0)".contains("Negative dimensions"), "\($0)")
    }
  }

  // Asked to quantize integers MLX answers with nothing, and reading that answer is a trap no error scope catches.
  func testIntegerWeightsFailTheInstallAndLeaveTheFileAlone() throws {
    for type in [DType.int8, .int16, .int32] {
      let dir = try temporaryDirectory()
      try writeConfig(dir, ["model_type": "qwen3_5"])
      let file = dir.appending(path: "model-1.safetensors")
      try save(arrays: ["model.language_model.layers.0.mlp.up_proj.weight": MLXArray.ones([64, 256], dtype: type)], url: file)
      let before = try Data(contentsOf: file)
      XCTAssertThrowsError(try InstallOptimizer.optimize(directory: dir, isFullPrecision: true), "\(type)")
      XCTAssertEqual(try Data(contentsOf: file), before)
      XCTAssertNotEqual(InstallOptimizer.State.load(in: dir)?.bodyDone, ["model-1.safetensors"])
    }
  }

  // The read fails only when the arrays are computed, inside the scope that wraps a whole install.
  func testAFailedComputationNeverReplacesTheGoodFile() throws {
    let dir = try temporaryDirectory()
    let source = dir.appending(path: "source.safetensors")
    let good = dir.appending(path: "good.safetensors")
    try save(arrays: ["w": MLXArray.ones([1024, 256])], url: source)
    try save(arrays: ["w": MLXArray.ones([4, 4])], url: good)
    let before = try Data(contentsOf: good)
    let arrays = try loadArrays(url: source, stream: .cpu)
    let handle = try FileHandle(forWritingTo: source)
    try handle.truncate(atOffset: 512)
    try handle.close()
    var wentOn = false
    XCTAssertThrowsError(
      try withError {
        try InstallOptimizer.replace(good, with: arrays.mapValues { $0.asType(.bfloat16, stream: .cpu) })
        wentOn = true
      })
    XCTAssertFalse(wentOn, "the caller would record the file as done")
    XCTAssertEqual(try Data(contentsOf: good), before)
    try InstallOptimizer.replace(good, with: ["w": MLXArray.zeros([2, 2], stream: .cpu)])
    XCTAssertEqual(try loadArrays(url: good)["w"]?.shape, [2, 2], "one failure must not spoil the next install")
  }

  // Killed after a file was replaced and before that was written down: the file is already in its final form.
  func testAConvertedFileThatWasNotRecordedIsKept() throws {
    let dir = try temporaryDirectory()
    try writeConfig(dir, ["model_type": "qwen3_5"])
    let file = dir.appending(path: "model-1.safetensors")
    try save(
      arrays: ["model.language_model.layers.0.mlp.up_proj.weight": MLXRandom.normal([64, 256]).asType(.bfloat16)], url: file)
    let plan = BodyQuantizer.Plan(bits: 6, groupSize: 64, sensitive: [], sensitiveBits: 6)
    _ = try BodyQuantizer.quantize(directory: dir, plan: plan)
    try writeConfig(dir, ["model_type": "qwen3_5"])
    let before = try Data(contentsOf: file)
    _ = try BodyQuantizer.quantize(directory: dir, plan: plan)
    XCTAssertEqual(try Data(contentsOf: file), before)
    XCTAssertEqual((try readConfig(dir)["quantization"] as? [String: Any])?["bits"] as? Int, 6)
  }

  func testFilesNamedAsDoneAreSkippedAndReported() throws {
    let dir = try temporaryDirectory()
    try writeConfig(dir, ["model_type": "qwen3_5"])
    let up = "model.language_model.layers.0.mlp.up_proj.weight"
    let down = "model.language_model.layers.0.mlp.down_proj.weight"
    try save(arrays: [up: MLXRandom.normal([128, 256]).asType(.bfloat16)], url: dir.appending(path: "model-1.safetensors"))
    try save(arrays: [down: MLXRandom.normal([128, 256]).asType(.bfloat16)], url: dir.appending(path: "model-2.safetensors"))
    var finished: [String] = []
    _ = try BodyQuantizer.quantize(
      directory: dir, plan: .init(bits: 6, groupSize: 64, sensitive: [], sensitiveBits: 6),
      skipping: ["model-1.safetensors"], onFileDone: { finished.append($0) })
    XCTAssertEqual(finished, ["model-2.safetensors"])
    XCTAssertEqual(try loadArrays(url: dir.appending(path: "model-1.safetensors"))[up]?.dtype, .bfloat16, "skipped, untouched")
    XCTAssertEqual(try loadArrays(url: dir.appending(path: "model-2.safetensors"))[down]?.dtype, .uint32)
  }
}

final class InstallResumeTests: XCTestCase {
  func testAKilledInstallResumesWithoutQuantizingTwiceOrRedownloading() throws {
    let dir = try temporaryDirectory()
    try writeConfig(dir, ["model_type": "qwen3_5"])
    let up = "model.language_model.layers.0.mlp.up_proj.weight"
    let down = "model.language_model.layers.0.mlp.down_proj.weight"
    try save(arrays: [up: MLXRandom.normal([128, 256]).asType(.bfloat16)], url: dir.appending(path: "model-1.safetensors"))
    try save(arrays: [down: MLXRandom.normal([128, 256]).asType(.bfloat16)], url: dir.appending(path: "model-2.safetensors"))
    FileManager.default.createFile(atPath: dir.appending(path: ".model-1.safetensors.0123456789ab").path, contents: nil)
    // First launch: the process dies right after the first file was rewritten.
    struct Killed: Error {}
    var state = InstallOptimizer.State.begin(in: dir, isFullPrecision: true)
    XCTAssertThrowsError(
      try BodyQuantizer.quantize(
        directory: dir, plan: .init(bits: 6, groupSize: 64, sensitive: [], sensitiveBits: 6), skipping: [],
        onFileDone: { name in
          state.bodyDone.insert(name)
          state.save(in: dir)
          throw Killed()
        }))
    // Second launch: state is read back, the finished file is not requantized, the other one is.
    var resumed = try XCTUnwrap(InstallOptimizer.State.load(in: dir))
    XCTAssertTrue(resumed.isFullPrecision)
    XCTAssertEqual(resumed.bodyDone.count, 1)
    let firstBefore = try Data(contentsOf: dir.appending(path: resumed.bodyDone.first!))
    _ = try InstallOptimizer.optimize(directory: dir, isFullPrecision: true, state: &resumed)
    XCTAssertEqual(try Data(contentsOf: dir.appending(path: resumed.bodyDone.sorted().first!)), firstBefore)
    XCTAssertEqual(try loadArrays(url: dir.appending(path: "model-2.safetensors"))[down]?.dtype, .uint32)
    XCTAssertNotNil(InstallOptimizer.State.load(in: dir), "kept until the caller declares the install finished")
    InstallOptimizer.State.clear(in: dir)
    XCTAssertNil(InstallOptimizer.State.load(in: dir))
  }
}

final class FileIntegrityTests: XCTestCase {
  override func setUp() {
    setenv("QUOCK_LLM_MODELS_DIR", FileManager.default.temporaryDirectory.appending(path: "quock-engine-tests-store").path, 1)
  }

  private func installedDirectory() throws -> (ModelReference, URL) {
    let ref = try ModelReference("test/model:\(UUID().uuidString.prefix(8).lowercased())")
    let dir = LocalModelStore.directory(for: ref)
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    try Data("weights".utf8).write(to: dir.appending(path: "model-00001.safetensors"))
    try Data("{}".utf8).write(to: dir.appending(path: "config.json"))
    try LocalModelStore.recordFileHashes(in: dir)
    return (ref, dir)
  }

  func testUntouchedFilesVerify() throws {
    let (ref, _) = try installedDirectory()
    XCTAssertNoThrow(try LocalModelStore.verifyFiles(of: ref))
  }

  func testChangedFileIsRejected() throws {
    let (ref, dir) = try installedDirectory()
    try Data("weightz".utf8).write(to: dir.appending(path: "model-00001.safetensors"))
    XCTAssertThrowsError(try LocalModelStore.verifyFiles(of: ref))
  }

  func testMissingOrExtraFilesAreRejected() throws {
    let (ref, dir) = try installedDirectory()
    try Data("x".utf8).write(to: dir.appending(path: "model-00002.safetensors"))
    XCTAssertThrowsError(try LocalModelStore.verifyFiles(of: ref))
    try FileManager.default.removeItem(at: dir.appending(path: "model-00002.safetensors"))
    try FileManager.default.removeItem(at: dir.appending(path: "config.json"))
    XCTAssertThrowsError(try LocalModelStore.verifyFiles(of: ref))
  }

  func testChunkedDigestIsStableAndCatchesChangesInAnyChunk() throws {
    let dir = FileManager.default.temporaryDirectory.appending(path: "quock-digest-\(UUID().uuidString)")
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    let bytes = Data((0 ..< 1000).map { UInt8($0 % 251) })
    let file = dir.appending(path: "a.bin")
    let empty = dir.appending(path: "empty.bin")
    try bytes.write(to: file)
    try Data().write(to: empty)
    // 64-byte chunks: 16 work items for one file, so ordering and grouping across chunks and files are exercised.
    let first = try FileDigest.digests(of: [file, empty], chunkBytes: 64)
    XCTAssertEqual(first, try FileDigest.digests(of: [file, empty], chunkBytes: 64))
    XCTAssertTrue(first.allSatisfy { $0.hasPrefix(FileDigest.prefix) })
    XCTAssertNotEqual(first[0], first[1])
    XCTAssertEqual(try FileDigest.digests(of: [empty, file], chunkBytes: 64), [first[1], first[0]])

    var changed = bytes
    changed[900] ^= 1
    try changed.write(to: file)
    XCTAssertNotEqual(try FileDigest.digests(of: [file], chunkBytes: 64)[0], first[0])
    try bytes.prefix(960).write(to: file)
    XCTAssertNotEqual(try FileDigest.digests(of: [file], chunkBytes: 64)[0], first[0])
  }

  func testInstallsRecordedWithPlainSHA256StillVerify() throws {
    let (ref, dir) = try installedDirectory()
    var legacy: [String: String] = [:]
    for name in ["config.json", "model-00001.safetensors"] {
      legacy[name] = try OllamaRegistry.sha256(of: dir.appending(path: name))
    }
    try JSONEncoder().encode(legacy).write(to: dir.appending(path: LocalModelStore.fileHashesName))
    XCTAssertNoThrow(try LocalModelStore.verifyFiles(of: ref))
    try Data("weightz".utf8).write(to: dir.appending(path: "model-00001.safetensors"))
    XCTAssertThrowsError(try LocalModelStore.verifyFiles(of: ref))
  }

  func testResumeMarkersAreRemovedAndModelFilesKept() throws {
    let (ref, dir) = try installedDirectory()
    try Data("resume".utf8).write(to: dir.appending(path: ".model-00001.safetensors.0123456789ab.resume"))
    FileManager.default.createFile(atPath: dir.appending(path: ".model-00001.safetensors.0123456789ab").path, contents: nil)
    FileManager.default.createFile(atPath: dir.appending(path: ".config.json.ba9876543210").path, contents: nil)
    try LocalModelStore.removeResumeMarkers(in: dir)
    let left = try FileManager.default.contentsOfDirectory(atPath: dir.path).sorted()
    XCTAssertEqual(left, ["config.json", "model-00001.safetensors", "quock-files.json"])
    XCTAssertNoThrow(try LocalModelStore.verifyFiles(of: ref))
  }
}

final class AppMemoryTests: XCTestCase {
  func testLoadNeedsTheWeightsPlusOneGigabyteOfHeadroom() {
    XCTAssertEqual(AppMemory.neededToLoad(bytes: 100), 100 + (1 << 30))
    XCTAssertEqual(AppMemory.neededToLoad(bytes: -5), 1 << 30, "a corrupt negative size must not underflow")
  }

  func testTheLargestLoadIsExactlyWhatLoadingAccepts() {
    let limit: UInt64 = 3 << 30
    XCTAssertEqual(AppMemory.neededToLoad(bytes: AppMemory.largestLoad(within: limit)), limit)
    XCTAssertEqual(AppMemory.largestLoad(within: 5), 0)
  }

  func testTheBudgetTakesTheTighterOfShareAndFreeMemory() {
    let gigabyte: UInt64 = 1 << 30
    let shareOnly = Int64(4 * gigabyte) - Int64(256 << 20)
    XCTAssertEqual(OllamaCatalog.memoryBudget(physicalMemory: 8 * gigabyte, share: 0.5, freeOnceUnloaded: 100 * gigabyte), shareOnly)
    XCTAssertEqual(
      OllamaCatalog.memoryBudget(physicalMemory: 8 * gigabyte, share: 0.5, freeOnceUnloaded: 3 * gigabyte), Int64(2 * gigabyte))
    XCTAssertEqual(
      OllamaCatalog.memoryBudget(physicalMemory: 8 * gigabyte, share: 0.5, freeOnceUnloaded: nil), shareOnly,
      "the simulator has no free memory to read")
    XCTAssertEqual(OllamaCatalog.memoryBudget(physicalMemory: gigabyte, share: 0.1, freeOnceUnloaded: 5), 0)
  }

  func testOnlyWhatAnUnloadGivesBackCountsAsFree() {
    // A 6 GB iPhone: 2.0 GB free, a 1.0 GB model with 0.25 GB of cache, and 0.4 GB of React Native nobody frees.
    let gigabyte = 1 << 30
    XCTAssertEqual(
      AppMemory.freeOnceUnloaded(available: UInt64(2 * gigabyte), modelBytes: gigabyte, cachedBytes: gigabyte / 4),
      UInt64(3 * gigabyte + gigabyte / 4))
    XCTAssertEqual(AppMemory.freeOnceUnloaded(available: 5, modelBytes: -1, cachedBytes: 0), 5)
  }

  func testAModelAlreadyInMemoryDoesNotMoveTheLimit() throws {
    let slack = UInt64(96 << 20)
    // The first computation also loads MLX's GPU code, which stays for good.
    eval(MLXArray.ones([1 << 20], dtype: .uint8) + 1)
    let limit = try XCTUnwrap(AppMemory.freeOnceUnloaded)
    let free = AppMemory.available
    let loaded = MLXArray.ones([512 << 20], dtype: .uint8)
    eval(loaded)
    XCTAssertLessThan(AppMemory.available, free - UInt64(384 << 20), "what is free now does move")
    let after = try XCTUnwrap(AppMemory.freeOnceUnloaded)
    XCTAssertLessThan(max(after, limit) - min(after, limit), slack)
    XCTAssertLessThan(after, AppMemory.available + AppMemory.footprint, "the app's own memory is not up for grabs")
    XCTAssertEqual(loaded.size, 512 << 20)
  }
}

final class PullRegistryTests: XCTestCase {
  private actor Log {
    var lines: [String] = []
    func add(_ line: String) { lines.append(line) }
  }

  // The first pull ignores its cancellation, as optimizing does; the second is paused while it waits.
  func testAPullWaitsForTheOneBeforeItAndCanStillBeCancelled() async throws {
    let (registry, log) = (PullRegistry(), Log())
    let model = InstalledModel(
      reference: "m", bytes: 1, installedAt: Date(), capabilities: nil, manifestDigest: nil, format: nil, residentBytes: nil)
    @Sendable func work(_ name: String) async -> InstalledModel {
      await log.add(name + " began")
      await Task.detached { try? await Task.sleep(nanoseconds: 100_000_000) }.value
      await log.add(name + " ended")
      return model
    }
    let first = await registry.start("m") { await work("first") }
    while await log.lines.isEmpty { await Task.yield() }
    await registry.cancel("m")
    let second = await registry.start("m") { await work("second") }
    await registry.cancel("m")
    let third = await registry.start("m") { await work("third") }
    let fourth = await registry.start("m") { await work("fourth") }

    _ = try await fourth.value
    _ = try await (first.value, third.value)
    let result = await second.result
    XCTAssertThrowsError(try result.get()) { XCTAssertTrue($0 is CancellationError) }
    let lines = await log.lines
    XCTAssertEqual(lines, ["first", "third", "fourth"].flatMap { [$0 + " began", $0 + " ended"] })
  }
}

final class ModelFamilyTests: XCTestCase {
  // The fields the five shipped builds publish that their constructors read.
  private let qwen: [String: Any] = [
    "hidden_size": 1024, "num_hidden_layers": 4, "intermediate_size": 3584, "vocab_size": 248_320, "head_dim": 256,
    "num_attention_heads": 8, "num_key_value_heads": 2, "linear_num_key_heads": 16, "linear_num_value_heads": 16,
    "linear_key_head_dim": 128, "linear_value_head_dim": 128, "linear_conv_kernel_dim": 4, "num_experts": NSNull(),
    "rope_parameters": ["rope_type": "default", "rope_theta": 10_000_000, "partial_rotary_factor": 0.25],
  ]
  private let gemma: [String: Any] = [
    "hidden_size": 1536, "num_hidden_layers": 4, "intermediate_size": 6144, "num_attention_heads": 8, "head_dim": 256,
    "num_key_value_heads": 1, "num_global_key_value_heads": NSNull(), "num_kv_shared_layers": 2, "rms_norm_eps": 1e-06,
    "layer_types": ["sliding_attention", "full_attention", "sliding_attention", "full_attention"],
    "enable_moe_block": false, "vocab_size": 262_144,
    "rope_parameters": ["full_attention": ["partial_rotary_factor": 0.25, "rope_type": "proportional"]],
  ]

  private func problem(_ type: String, _ text: [String: Any], _ change: [String: Any] = [:]) -> String? {
    ModelFamily.problem(in: ["model_type": type, "text_config": text.merging(change) { $1 }])
  }

  func testTheShippedFamiliesPass() {
    XCTAssertNil(problem("qwen3_5", qwen))
    XCTAssertNil(problem("gemma4", gemma))
    XCTAssertNil(problem("gemma4_unified", gemma, ["num_kv_shared_layers": 0, "hidden_size_per_layer_input": 0]))
    XCTAssertNil(ModelFamily.problem(in: ["model_type": "gemma4"]), "the constructor's defaults are its own")
  }

  func testEachGemmaTrapIsNamed() {
    let faults: [(String, Any)] = [
      ("rms_norm_eps", 1e-5), ("num_kv_shared_layers", 5), ("num_kv_shared_layers", -1), ("num_hidden_layers", 5),
      ("sliding_window_pattern", 0), ("sliding_window_pattern", -1), ("enable_moe_block", true), ("hidden_size", Int.max),
      ("layer_types", ["sliding_attention", "sliding_attention", "sliding_attention", "full_attention"]),
      ("rope_parameters", ["full_attention": ["partial_rotary_factor": 1e30]]),
    ]
    for (field, value) in faults { XCTAssertNotNil(problem("gemma4", gemma, [field: value]), "\(field) \(value)") }
    XCTAssertNotNil(ModelFamily.problem(in: ["model_type": "gemma4", "vocab_size": -1, "text_config": gemma]))
  }

  func testTheTextModelIsJudgedByWhatItReads() {
    // `qwen3_5_text` ignores a nested text_config, so a sound one there must not vouch for the outer values.
    XCTAssertNotNil(ModelFamily.problem(in: ["model_type": "qwen3_5_text", "num_hidden_layers": -1, "text_config": qwen]))
    XCTAssertNotNil(ModelFamily.problem(in: ["model_type": "qwen3_5", "text_config": "nested"]))
  }
}

final class InstallOptimizerTests: XCTestCase {
  private let layers = [
    OllamaLayer(mediaType: "t", digest: "a", size: 1600, name: "model.language_model.embed_tokens.weight"),
    OllamaLayer(mediaType: "t", digest: "b", size: 1600, name: "model.language_model.layers.0.mlp.up_proj.weight"),
    OllamaLayer(mediaType: "t", digest: "c", size: 160, name: "model.language_model.layers.0.input_layernorm.weight"),
    OllamaLayer(mediaType: "j", digest: "d", size: 10, name: "config.json"),
  ]

  func testFullPrecisionBuildShrinksHeadAndLinearLayers() {
    // Head: 8 bits + a float16 scale and bias per 128 = 8.25/16 of BF16. Body: 6 bits + per-64 overhead = 6.5/16.
    XCTAssertEqual(InstallOptimizer.estimatedBytes(of: layers, isFullPrecision: true), 825 + 650 + 160 + 10)
  }

  func testQuantizedBuildShrinksOnlyTheHead() {
    XCTAssertEqual(InstallOptimizer.estimatedBytes(of: layers, isFullPrecision: false), 825 + 1600 + 160 + 10)
  }

  func testAHeadOllamaQuantizedDoesNotShrinkAgain() {
    XCTAssertEqual(
      InstallOptimizer.estimatedBytes(of: layers, isFullPrecision: false, isHeadQuantized: true), 1600 + 1600 + 160 + 10)
  }

  func testLinearWeightsExcludeNormsEmbeddingsAndRecurrenceParameters() {
    XCTAssertTrue(BodyQuantizer.isLinearWeight("model.language_model.layers.0.linear_attn.in_proj_qkv.weight"))
    XCTAssertFalse(BodyQuantizer.isLinearWeight("model.language_model.layers.0.input_layernorm.weight"))
    XCTAssertFalse(BodyQuantizer.isLinearWeight("model.language_model.embed_tokens.weight"))
    XCTAssertFalse(BodyQuantizer.isLinearWeight("model.language_model.layers.0.linear_attn.conv1d.weight"))
    XCTAssertFalse(BodyQuantizer.isLinearWeight("model.language_model.layers.0.linear_attn.A_log"))
  }
}

// A word-level stand-in: "<|im_start|>assistant" encodes to [1, 2], which is all the boundary search needs.
private struct StubTokenizer: MLXLMCommon.Tokenizer {
  func encode(text: String, addSpecialTokens: Bool) -> [Int] {
    switch text {
    case "<|im_start|>assistant": [1, 2]
    case "<|turn>model": [3, 4]
    default: []
    }
  }
  func decode(tokenIds: [Int], skipSpecialTokens: Bool) -> String { "" }
  func convertTokenToId(_ token: String) -> Int? { nil }
  func convertIdToToken(_ id: Int) -> String? { nil }
  var bosToken: String? { nil }
  var eosToken: String? { nil }
  var unknownToken: String? { nil }
  func applyChatTemplate(
    messages: [[String: any Sendable]], tools: [[String: any Sendable]]?, additionalContext: [String: any Sendable]?
  ) throws -> [Int] { [] }
}

final class PrefixReuseBoundaryTests: XCTestCase {
  func testBoundaryFollowsTheLastAssistantMarker() {
    // history ... <|im_start|> assistant (answer) ... <|im_start|> assistant \n
    let tokens = [9, 1, 2, 7, 7, 1, 2, 5]
    XCTAssertEqual(LocalEngine.reuseBoundary(of: tokens, tokenizer: StubTokenizer()), 7)
  }

  func testAtLeastOneTokenIsLeftForTheGenerator() {
    XCTAssertEqual(LocalEngine.reuseBoundary(of: [9, 1, 2], tokenizer: StubTokenizer()), 2)
  }

  func testWithoutAMarkerTheWholePromptButTheLastTokenIsKept() {
    XCTAssertEqual(LocalEngine.reuseBoundary(of: [4, 5, 6, 7], tokenizer: StubTokenizer()), 3)
    XCTAssertEqual(LocalEngine.reuseBoundary(of: [], tokenizer: StubTokenizer()), 0)
  }
}

extension PrefixReuseBoundaryTests {
  func testGemmaTurnMarkerIsRecognized() {
    XCTAssertEqual(LocalEngine.reuseBoundary(of: [9, 3, 4, 8, 8, 3, 4, 6], tokenizer: StubTokenizer()), 7)
  }
}

final class ChatTemplateTests: XCTestCase {
  func testMissingTemplateIsInstalledForGemma4() throws {
    let dir = try temporaryDirectory()
    try writeConfig(dir, ["model_type": "gemma4"])
    try JSONSerialization.data(withJSONObject: ["bos_token": "<bos>"]).write(to: dir.appending(path: "tokenizer_config.json"))
    try ChatTemplates.installIfMissing(in: dir)
    let config = try JSONSerialization.jsonObject(with: Data(contentsOf: dir.appending(path: "tokenizer_config.json"))) as? [String: Any]
    let template = try XCTUnwrap(config?["chat_template"] as? String)
    XCTAssertTrue(template.contains("<|turn>model"))
    XCTAssertTrue(template.contains("<|think|>"))
  }

  func testShippedTemplateIsNeverReplaced() throws {
    let dir = try temporaryDirectory()
    try writeConfig(dir, ["model_type": "gemma4"])
    try JSONSerialization.data(withJSONObject: ["chat_template": "mine"]).write(to: dir.appending(path: "tokenizer_config.json"))
    try ChatTemplates.installIfMissing(in: dir)
    let config = try JSONSerialization.jsonObject(with: Data(contentsOf: dir.appending(path: "tokenizer_config.json"))) as? [String: Any]
    XCTAssertEqual(config?["chat_template"] as? String, "mine")
  }

  func testUnknownFamiliesGetNoTemplate() {
    XCTAssertNil(ChatTemplates.template(forModelType: "qwen3_5"))
  }
}

final class FlashEmbeddingTests: XCTestCase {
  func testRowsReadFromFlashMatchTheTableAndTheCheckpointKeepsAPlaceholder() throws {
    let dir = try temporaryDirectory()
    try writeConfig(dir, ["model_type": "gemma4"])
    let table = MLXRandom.normal([64, 32]).asType(.bfloat16)
    let key = "model.language_model.embed_tokens_per_layer.weight"
    let file = dir.appending(path: "model-00007.safetensors")
    try save(arrays: [key: table], url: file)

    let movedBytes = try FlashEmbeddings.prepare(in: dir)

    XCTAssertGreaterThan(movedBytes, Int64(64 * 32 * 2 - 1))
    XCTAssertEqual(try loadArrays(url: file)[key]?.shape, [1, 32], "the loader sees a one-row placeholder")
    let config = try readConfig(dir)
    let spec = try XCTUnwrap(config[FlashEmbeddings.configKey] as? [String: Any])
    let flash = try FlashEmbedding(
      file: dir.appending(path: FlashEmbeddings.rowsFile), offset: spec["offset"] as! Int, rows: spec["rows"] as! Int,
      dims: spec["dims"] as! Int)
    let ids = MLXArray([Int32(0), 5, 63, 5]).reshaped(1, 4)
    let rows = flash(ids)
    XCTAssertEqual(rows.shape, [1, 4, 32])
    XCTAssertTrue(allClose(rows[0], table[MLXArray([Int32(0), 5, 63, 5])]).item(Bool.self), "bytes must be identical")
  }

  // Killed after the table was moved: before the placeholder, after it, and with an older version's first step undone.
  func testAMoveCutShortIsFinishedFromTheTableItself() throws {
    let key = "model.language_model.embed_tokens_per_layer.weight"
    let whole = try temporaryDirectory()
    try writeConfig(whole, ["model_type": "gemma4"])
    try save(arrays: [key: MLXRandom.normal([64, 32]).asType(.bfloat16)], url: whole.appending(path: "model-1.safetensors"))
    let bytes = try FlashEmbeddings.prepare(in: whole)
    let expected = try readConfig(whole)[FlashEmbeddings.configKey] as? NSDictionary
    let rows = try Data(contentsOf: whole.appending(path: FlashEmbeddings.rowsFile))
    XCTAssertNotNil(expected)

    for (index, kept) in [nil, "model-1.safetensors", FlashEmbeddings.rowsFile].enumerated() {
      let dir = try temporaryDirectory()
      try writeConfig(dir, ["model_type": "gemma4"])
      try rows.write(to: dir.appending(path: FlashEmbeddings.rowsFile))
      if let kept {
        try FileManager.default.copyItem(at: whole.appending(path: kept), to: dir.appending(path: "model-1.safetensors"))
      }
      XCTAssertEqual(try FlashEmbeddings.prepare(in: dir), bytes, "\(index)")
      XCTAssertEqual(try readConfig(dir)[FlashEmbeddings.configKey] as? NSDictionary, expected, "\(index)")
      XCTAssertEqual(try Data(contentsOf: dir.appending(path: FlashEmbeddings.rowsFile)), rows, "\(index)")
    }
  }

  private static let gemmaConfig: [String: Any] = [
    "model_type": "gemma4", "vocab_size": 64,
    "text_config": [
      "hidden_size": 128, "num_hidden_layers": 2, "intermediate_size": 128, "num_attention_heads": 2, "head_dim": 64,
      "global_head_dim": 64, "num_key_value_heads": 1, "num_kv_shared_layers": 0, "hidden_size_per_layer_input": 16,
      "vocab_size": 64, "vocab_size_per_layer_input": 64, "layer_types": ["sliding_attention", "full_attention"],
    ] as [String: Any],
  ]

  // Through the package's own loader, which picks the files itself and insists on every parameter.
  func testAGemmaKilledWhileItsTableMovedLoadsAndAnswersTheSame() async throws {
    let source = try temporaryDirectory()
    try writeConfig(source, Self.gemmaConfig)
    let stock = Gemma4Model(
      try JSONDecoder().decode(Gemma4Configuration.self, from: Data(contentsOf: source.appending(path: "config.json"))))
    var tableFile = ""
    for (index, (name, parameter)) in stock.parameters().flattened().enumerated() {
      let file = String(format: "model-%05d.safetensors", index + 1)
      if name.hasSuffix("embed_tokens_per_layer.weight") { tableFile = file }
      let values = MLXRandom.normal(parameter.shape, scale: 0.05).asType(.bfloat16)
      try save(arrays: [name: values], url: source.appending(path: file))
    }
    XCTAssertFalse(tableFile.isEmpty)

    func answer(killed: Bool) async throws -> MLXArray {
      let dir = try temporaryDirectory().appending(path: "model")
      try FileManager.default.copyItem(at: source, to: dir)
      var state = InstallOptimizer.State.begin(in: dir, isFullPrecision: true)
      if killed {
        try FileManager.default.moveItem(
          at: dir.appending(path: tableFile), to: dir.appending(path: FlashEmbeddings.rowsFile))
      }
      try InstallOptimizer.optimize(directory: dir, isFullPrecision: true, state: &state)
      let configData = try Data(contentsOf: dir.appending(path: "config.json"))
      await FlashEmbeddings.registerIfNeeded()
      FlashEmbeddings.loadingDirectory = dir
      defer { FlashEmbeddings.loadingDirectory = nil }
      let model = try await LLMTypeRegistry.shared.createModel(configuration: configData, modelType: "gemma4")
      try await loadWeights(
        modelDirectory: dir, model: model,
        perLayerQuantization: try JSONDecoder().decode(BaseConfiguration.self, from: configData).perLayerQuantization)
      XCTAssertTrue(model.leafModules().flattened().contains { $0.1 is FlashEmbedding })
      let logits = model(MLXArray([Int32(3), 41, 7]).reshaped(1, 3), cache: nil).asType(.float32)
      try checkedEval([logits])
      return logits
    }
    let whole = try await answer(killed: false)
    let resumed = try await answer(killed: true)
    XCTAssertEqual(whole.shape, [1, 3, 64])
    XCTAssertGreaterThan(abs(whole).max().item(Float.self), 0)
    XCTAssertTrue(arrayEqual(whole, resumed).item(Bool.self))
  }

  func testBothGemmaTypesReadTheTableFromFlash() async throws {
    let dir = try temporaryDirectory()
    try writeConfig(dir, Self.gemmaConfig)
    try save(
      arrays: ["model.language_model.embed_tokens_per_layer.weight": MLXArray.zeros([64, 32], dtype: .bfloat16)],
      url: dir.appending(path: "model-1.safetensors"))
    try FlashEmbeddings.prepare(in: dir)
    let configData = try Data(contentsOf: dir.appending(path: "config.json"))
    await FlashEmbeddings.registerIfNeeded()
    FlashEmbeddings.loadingDirectory = dir
    defer { FlashEmbeddings.loadingDirectory = nil }
    for modelType in ["gemma4", "gemma4_unified"] {
      let model = try await LLMTypeRegistry.shared.createModel(configuration: configData, modelType: modelType)
      XCTAssertTrue(model.leafModules().flattened().contains { $0.1 is FlashEmbedding }, modelType)
    }
  }

  func testNonBF16OrAbsentTablesAreLeftAlone() throws {
    let dir = try temporaryDirectory()
    try writeConfig(dir, ["model_type": "qwen3_5"])
    try save(arrays: ["model.embed_tokens.weight": MLXArray.zeros([4, 8], dtype: .bfloat16)], url: dir.appending(path: "model-1.safetensors"))
    XCTAssertEqual(try FlashEmbeddings.prepare(in: dir), 0)
    XCTAssertNil(try readConfig(dir)[FlashEmbeddings.configKey])
  }
}

extension InstallOptimizerTests {
  func testPerLayerEmbeddingTableIsNotResident() {
    let layers = [
      OllamaLayer(mediaType: "t", digest: "p", size: 4_000_000, name: "model.language_model.embed_tokens_per_layer.weight"),
      OllamaLayer(mediaType: "t", digest: "b", size: 1000, name: "model.language_model.layers.0.mlp.up_proj.weight"),
    ]
    XCTAssertEqual(InstallOptimizer.estimatedBytes(of: layers, isFullPrecision: false), 1000)
  }
}

final class PullProgressTests: XCTestCase {
  private final class Reports: @unchecked Sendable {
    var values: [Int64] = []
  }

  func testProgressIsByteLevelMonotonicAndCompletesExactly() {
    let reports = Reports()
    let big = OllamaLayer(mediaType: "application/vnd.ollama.image.tensor", digest: "sha256:big", size: 1000, name: nil)
    let small = OllamaLayer(mediaType: "application/vnd.ollama.image.tensor", digest: "sha256:small", size: 10, name: nil)
    let progress = PullProgress(total: 1010) { completed, _ in reports.values.append(completed) }
    progress.received(400, of: big)
    // A lost connection restarts the file from zero: nothing new counts until it passes 400 again.
    progress.received(100, of: big)
    progress.finished(small)
    progress.received(1500, of: big)
    progress.finished(big)
    XCTAssertEqual(reports.values.first, 400)
    XCTAssertEqual(reports.values.last, 1010)
    XCTAssertEqual(reports.values, reports.values.sorted())
  }
}

// A registry in memory: `URLSession.shared` asks it instead of the network, and it remembers what was asked.
private final class FakeRegistry: URLProtocol {
  enum Mode { case online, offline, failing(Int) }
  nonisolated(unsafe) static var mode = Mode.online
  nonisolated(unsafe) static var bodies: [String: Data] = [:]
  nonisolated(unsafe) private static var rangedRequests = 0
  private static let lock = NSLock()

  static var tensorsAsked: Int { lock.withLock { rangedRequests } }

  static func reset() {
    lock.withLock {
      mode = .online
      bodies = [:]
      rangedRequests = 0
    }
  }

  static func add(_ data: Data, type: String, name: String?) -> [String: Any] {
    let digest = OllamaRegistry.sha256(of: data)
    lock.withLock { bodies["blobs/" + digest] = data }
    var layer: [String: Any] = ["mediaType": "application/vnd.ollama.image." + type, "digest": digest, "size": data.count]
    layer["name"] = name
    return layer
  }

  override class func canInit(with request: URLRequest) -> Bool { request.url?.host() == OllamaRegistry.host.host() }
  override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
  override func stopLoading() {}

  override func startLoading() {
    let path = request.url!.pathComponents.suffix(2).joined(separator: "/")
    let model = request.url!.pathComponents.dropLast(2).last ?? ""
    let (mode, body) = Self.lock.withLock { (Self.mode, Self.bodies[path] ?? Self.bodies[model + "/" + path]) }
    var status = 200
    var data = body ?? Data()
    switch mode {
    case .offline: return client!.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet))
    case .failing(let code): (status, data) = (code, Data())
    case .online:
      if body == nil { status = 404 }
      if let range = request.value(forHTTPHeaderField: "Range"), let last = range.split(separator: "-").last.flatMap({ Int($0) }) {
        (status, data) = (206, data.prefix(last + 1))
      }
    }
    if request.value(forHTTPHeaderField: "Range") != nil { Self.lock.withLock { Self.rangedRequests += 1 } }
    let response = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!
    client!.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
    client!.urlProtocol(self, didLoad: data)
    client!.urlProtocolDidFinishLoading(self)
  }
}

// Builds of a two-layer qwen3_5_text, published to the registry above with the faults real ones have.
final class BuildInspectorTests: XCTestCase {
  private static let config: [String: Any] = [
    "model_type": "qwen3_5_text", "hidden_size": 256, "intermediate_size": 512, "num_hidden_layers": 2, "vocab_size": 64,
    "num_attention_heads": 2, "num_key_value_heads": 1, "head_dim": 128, "rms_norm_eps": 1e-6,
    "layer_types": ["linear_attention", "full_attention"], "full_attention_interval": 2, "tie_word_embeddings": true,
    "linear_conv_kernel_dim": 4, "linear_key_head_dim": 128, "linear_value_head_dim": 128, "linear_num_key_heads": 2,
    "linear_num_value_heads": 2, "max_position_embeddings": 1024,
    "rope_parameters": ["rope_type": "default", "rope_theta": 10000, "partial_rotary_factor": 0.25],
  ]

  override func setUp() {
    setenv("QUOCK_LLM_MODELS_DIR", FileManager.default.temporaryDirectory.appending(path: "quock-engine-tests-store").path, 1)
    FakeRegistry.reset()
    URLProtocol.registerClass(FakeRegistry.self)
  }

  override func tearDown() { URLProtocol.unregisterClass(FakeRegistry.self) }

  private func blob(
    _ tensors: [(String, String, [Int])], metadata: [String: String]? = nil, byte: UInt8 = 0
  ) throws -> Data {
    let url = try temporaryDirectory().appending(path: "blob")
    let widths = ["U32": 4, "F32": 4, "BF16": 2, "I16": 2, "U8": 1]
    try writeSafetensors(
      url,
      tensors: tensors.map { ($0.0, $0.1, $0.2, [UInt8](repeating: byte, count: $0.2.reduce(widths[$0.1]!, *))) },
      metadata: metadata)
    return try Data(contentsOf: url)
  }

  // `quantType` packs every linear weight the way Ollama does; `extra` and `dropping` change the list of tensors.
  private func publish(
    _ model: String, quantType: String? = nil, hasGlobalScale: Bool = false, template: String? = "{{ messages }}",
    extra: [String] = [], dropping: String? = nil, fileType: String = "", integers: String? = nil,
    filled: String? = nil, served: [String: Any] = [:], manifestSize: Int64? = nil
  ) async throws -> ModelReference {
    let ref = try ModelReference(model)
    let configData = try JSONSerialization.data(withJSONObject: Self.config)
    let servedData = try JSONSerialization.data(withJSONObject: Self.config.merging(served) { $1 })
    let architecture = try await LLMTypeRegistry.shared.createModel(configuration: configData, modelType: "qwen3_5_text")
    var layers: [[String: Any]] = [
      FakeRegistry.add(servedData, type: "json", name: "config.json")
    ]
    var tokenizer: [String: Any] = ["tokenizer_class": "Qwen2Tokenizer"]
    tokenizer["chat_template"] = template
    layers.append(
      FakeRegistry.add(try JSONSerialization.data(withJSONObject: tokenizer), type: "json", name: "tokenizer_config.json"))
    for (name, parameter) in architecture.parameters().flattened().sorted(by: { $0.0 < $1.0 })
    where name != dropping {
      let shape = parameter.shape
      let data: Data
      if let quantType, shape.count == 2, BodyQuantizer.isLinearWeight(name) || name.hasSuffix(HeadQuantizer.embeddingSuffix) {
        let (bits, group) = quantType == "nvfp4" ? (4, 16) : (8, 32)
        var parts = [
          (name, "U32", [shape[0], shape[1] * bits / 32]), (name + ".scale", "U8", [shape[0], shape[1] / group]),
        ]
        if hasGlobalScale { parts.append((name + ".global_scale", "F32", [])) }
        data = try blob(parts, metadata: ["quant_type": quantType])
      } else {
        data = try blob([(name, name == integers ? "I16" : "BF16", shape)], byte: name == filled ? 0x3c : 0)
      }
      layers.append(FakeRegistry.add(data, type: "tensor", name: name))
    }
    for name in extra { layers.append(FakeRegistry.add(try blob([(name, "F32", [4, 4])]), type: "tensor", name: name)) }
    if let manifestSize { layers[layers.count - 1]["size"] = manifestSize }
    let blobConfig = FakeRegistry.add(
      try JSONSerialization.data(withJSONObject: ["file_type": fileType, "capabilities": ["completion", "thinking"]]),
      type: "config", name: nil)
    FakeRegistry.bodies["\(ref.name)/manifests/\(ref.tag)"] = try JSONSerialization.data(
      withJSONObject: ["config": blobConfig, "layers": layers])
    return ref
  }

  private func inspect(_ ref: ModelReference) async throws -> BuildInspection {
    try await BuildInspector.inspect(try await OllamaRegistry.manifest(for: ref), of: ref, trustingSizes: true)
  }

  private func assertRefused(
    _ ref: ModelReference, because fragment: String, file: StaticString = #filePath, line: UInt = #line
  ) async throws {
    // What an earlier version left half installed.
    let directory = LocalModelStore.directory(for: ref)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    try Data("x".utf8).write(to: directory.appending(path: "model-00001.safetensors"))
    InstallOptimizer.State.begin(in: directory, isFullPrecision: true)
    do {
      _ = try await LocalModelStore.pull(ref) { _, _ in XCTFail("nothing may be downloaded", file: file, line: line) }
      XCTFail("installed", file: file, line: line)
    } catch let error as OllamaRegistryError {
      guard case .unsupportedBuild(_, let reason) = error else { return XCTFail("\(error)", file: file, line: line) }
      XCTAssertTrue(reason.contains(fragment), reason, file: file, line: line)
    }
    XCTAssertFalse(FileManager.default.fileExists(atPath: directory.path), "leftovers must go", file: file, line: line)
    let offered = try await OllamaCatalog.fetch(models: [ref.display])
    XCTAssertTrue(offered.isEmpty, "the catalogue must agree with the pull", file: file, line: line)
  }

  func testAFullPrecisionBuildPasses() async throws {
    let build = try await inspect(try await publish("good:bf16"))
    XCTAssertTrue(build.isFullPrecision)
    XCTAssertFalse(build.isHeadQuantized)
  }

  func testQuantizedTensorsDecideWhateverTheFileTypeSays() async throws {
    for (index, label) in ["", "bf16"].enumerated() {
      let ref = try await publish("mislabelled-\(index):latest", quantType: "mxfp8", fileType: label)
      let build = try await inspect(ref)
      XCTAssertFalse(build.isFullPrecision)
      XCTAssertTrue(build.isHeadQuantized)
    }
  }

  func testABuildWithoutAChatTemplateIsRefused() async throws {
    try await assertRefused(try await publish("mute:latest", template: nil), because: "chat template")
    try await assertRefused(try await publish("blank:latest", template: ""), because: "chat template")
  }

  func testABuildWithLayersTheArchitectureLacksIsRefused() async throws {
    try await assertRefused(try await publish("headed:latest", extra: ["kev_head.k.weight"]), because: "kev_head")
  }

  func testABuildMissingALayerIsRefused() async throws {
    try await assertRefused(
      try await publish("short:latest", dropping: "model.layers.1.mlp.up_proj.weight"), because: "layers.1.mlp.up_proj")
  }

  func testLeftoversOfATagWithNoBuildLeftGo() async throws {
    let ref = try ModelReference("emptied:latest")
    FakeRegistry.bodies["emptied/manifests/latest"] = Data(#"{"layers": []}"#.utf8)
    let directory = LocalModelStore.directory(for: ref)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    do {
      _ = try await LocalModelStore.pull(ref) { _, _ in }
      XCTFail("installed")
    } catch OllamaRegistryError.noMLXBuild {}
    XCTAssertFalse(FileManager.default.fileExists(atPath: directory.path))
  }

  // The same size as a full-precision file, so only its header tells: the catalogue may miss it, the pull may not.
  func testIntegerWeightsAreRefusedBeforeTheDownload() async throws {
    try await assertRefused(
      try await publish("integers:latest", integers: "model.layers.0.mlp.up_proj.weight"), because: "format")
  }

  // Each of these ends the process while the empty model is built or filled, if it gets that far.
  func testAConfigurationTheConstructorTrapsOnIsRefused() async throws {
    let faults: [(String, Any)] = [
      ("num_hidden_layers", -1), ("num_hidden_layers", 1 << 40), ("vocab_size", 0), ("num_attention_heads", 0),
      ("linear_num_key_heads", 3), ("linear_key_head_dim", 1 << 40), ("num_experts", 4),
      ("rope_parameters", ["rope_type": "longrope"]), ("rope_parameters", ["partial_rotary_factor": 1e30]),
    ]
    for (index, (field, value)) in faults.enumerated() {
      let ref = try await publish("trap-\(index):latest", served: [field: value])
      try await assertRefused(ref, because: "configuration")
    }
  }

  func testAFamilyWhoseConstructorWasNotReadIsRefused() async throws {
    for type in ["nemotron_h", "llama", "made_up"] {
      let ref = try await publish("family-\(type):latest", served: ["model_type": type])
      try await assertRefused(ref, because: "not supported yet")
    }
  }

  func testAWidthThePackedWeightsContradictIsRefused() async throws {
    try await assertRefused(
      try await publish("narrow:latest", quantType: "mxfp8", served: ["hidden_size": 250]), because: "layers")
  }

  func testATensorNameThatBreaksTheLayerListIsRefused() async throws {
    for (index, name) in ["model.layers.x.mlp.up_proj.weight", "model.layers.99999999999.mlp.up_proj.weight"].enumerated() {
      try await assertRefused(try await publish("names-\(index):latest", extra: [name]), because: "unknown")
    }
  }

  func testAManifestWithAbsurdSizesIsRefused() async throws {
    for (index, size) in [Int64.max, Int64.min, -1].enumerated() {
      try await assertRefused(try await publish("sizes-\(index):latest", manifestSize: size), because: "manifest")
    }
  }

  // Before the download one file speaks for all of its kind; the others are read once they are on disk.
  func testEveryDownloadedFileAnswersForItself() async throws {
    let ref = try await publish("downloaded:latest")
    let dir = try temporaryDirectory()
    let manifest = try await OllamaRegistry.manifest(for: ref)
    let layers = OllamaRegistry.neededLayers(of: manifest)
    for (index, layer) in layers.enumerated() {
      let isTensor = layer.mediaType == OllamaRegistry.tensorMediaType
      try XCTUnwrap(FakeRegistry.bodies["blobs/" + layer.digest])
        .write(to: dir.appending(path: isTensor ? "model-\(index).safetensors" : layer.name ?? "other"))
    }
    try await BuildInspector.check(downloadIn: dir, manifest: manifest, of: ref)
    let last = try XCTUnwrap(layers.lastIndex { $0.name?.hasSuffix("up_proj.weight") == true })
    try blob([(try XCTUnwrap(layers[last].name), "I16", [512, 256])]).write(to: dir.appending(path: "model-\(last).safetensors"))
    do {
      try await BuildInspector.check(downloadIn: dir, manifest: manifest, of: ref)
      XCTFail("installed")
    } catch OllamaRegistryError.unsupportedBuild {}
    for trustingSizes in [true, false] {
      do {
        _ = try await BuildInspector.inspect(manifest, of: ref, trustingSizes: trustingSizes)
        XCTFail("offered, or fetched, again")
      } catch OllamaRegistryError.unsupportedBuild {}
    }
  }

  // The files the system's downloads would hand over, so a pull runs whole without a network.
  private func stage(_ ref: ModelReference, skipping: Int = 0) async throws {
    try FileManager.default.createDirectory(at: BackgroundDownloads.stagingDirectory, withIntermediateDirectories: true)
    for layer in OllamaRegistry.neededLayers(of: try await OllamaRegistry.manifest(for: ref)).dropFirst(skipping) {
      try XCTUnwrap(FakeRegistry.bodies["blobs/" + layer.digest]).write(to: BackgroundDownloads.stagedFile(for: layer.digest))
    }
  }

  // By file and by value: MLX writes the tensors of one file in no fixed order, so the bytes differ between runs.
  private func assertSameInstall(
    _ ref: ModelReference, _ other: ModelReference, file: StaticString = #filePath, line: UInt = #line
  ) throws {
    let (a, b) = (LocalModelStore.directory(for: ref), LocalModelStore.directory(for: other))
    func names(_ directory: URL) throws -> [String] {
      try FileManager.default.contentsOfDirectory(atPath: directory.path).sorted()
    }
    XCTAssertEqual(try names(a), try names(b), file: file, line: line)
    XCTAssertEqual(try readConfig(a) as NSDictionary, try readConfig(b) as NSDictionary, file: file, line: line)
    for name in try names(a) where name.hasSuffix(".safetensors") {
      let (x, y) = (try loadArrays(url: a.appending(path: name)), try loadArrays(url: b.appending(path: name)))
      XCTAssertEqual(x.keys.sorted(), y.keys.sorted(), name, file: file, line: line)
      for (key, value) in x {
        XCTAssertTrue(y[key].map { arrayEqual(value, $0).item(Bool.self) } ?? false, key, file: file, line: line)
      }
    }
  }

  private let changed = "model.layers.1.mlp.up_proj.weight"

  // Killed after optimizing, then the tag moved on: the record of what was done is about the old files.
  func testATagPublishedAgainDuringAnInstallStartsOver() async throws {
    let clean = try await publish("clean:latest", filled: changed)
    try? FileManager.default.removeItem(at: LocalModelStore.directory(for: clean))
    try await stage(clean)
    _ = try await LocalModelStore.pull(clean) { _, _ in }

    let old = try await publish("moved:latest")
    let directory = LocalModelStore.directory(for: old)
    try? FileManager.default.removeItem(at: directory)
    let obstacle = directory.appending(path: LocalModelStore.fileHashesName)
    try FileManager.default.createDirectory(at: obstacle, withIntermediateDirectories: true)
    try await stage(old)
    do {
      _ = try await LocalModelStore.pull(old) { _, _ in }
      XCTFail("installed")
    } catch {}
    XCTAssertNotNil(InstallOptimizer.State.load(in: directory))
    try FileManager.default.removeItem(at: obstacle)

    let new = try await publish("moved:latest", filled: changed)
    let files = OllamaRegistry.neededLayers(of: try await OllamaRegistry.manifest(for: new)).map {
      (BackgroundDownloads.stagedFile(for: $0.digest), FakeRegistry.bodies["blobs/" + $0.digest])
    }
    // Handed over as each run begins, since starting over also drops what was on its way.
    _ = try await LocalModelStore.pull(new) { completed, _ in
      if completed == 0 { for (file, data) in files { try? data?.write(to: file) } }
    }
    try assertSameInstall(new, clean)
  }

  // Only the missing files are staged, so asking for one already here would fail; a file of an older build goes.
  func testAnInterruptedDownloadKeepsWhatItHas() async throws {
    let clean = try await publish("whole:latest")
    try? FileManager.default.removeItem(at: LocalModelStore.directory(for: clean))
    try await stage(clean)
    _ = try await LocalModelStore.pull(clean) { _, _ in }

    let ref = try await publish("partial:latest")
    let directory = LocalModelStore.directory(for: ref)
    try? FileManager.default.removeItem(at: directory)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    let layers = OllamaRegistry.neededLayers(of: try await OllamaRegistry.manifest(for: ref))
    let have = 6
    var tensorIndex = 0
    for layer in layers.prefix(have) {
      let isTensor = layer.mediaType == OllamaRegistry.tensorMediaType
      if isTensor { tensorIndex += 1 }
      let name = isTensor ? String(format: "model-%05d.safetensors", tensorIndex) : layer.name ?? layer.digest
      let blob = directory.appending(path: "blob")
      try XCTUnwrap(FakeRegistry.bodies["blobs/" + layer.digest]).write(to: blob)
      if isTensor { try OllamaRegistry.rewriteTensorHeader(from: blob, to: directory.appending(path: name)) }
      else { try FileManager.default.copyItem(at: blob, to: directory.appending(path: name)) }
      try FileManager.default.removeItem(at: blob)
      try Data().write(to: directory.appending(path: ".\(name).\(layer.digest.suffix(12))"))
    }
    try blob([("model.layers.7.mlp.up_proj.weight", "BF16", [4, 4])])
      .write(to: directory.appending(path: "model-00999.safetensors"))
    try await stage(ref, skipping: have)
    for layer in layers.prefix(have) {
      try? FileManager.default.removeItem(at: BackgroundDownloads.stagedFile(for: layer.digest))
    }
    _ = try await LocalModelStore.pull(ref) { _, _ in }
    try assertSameInstall(ref, clean)
  }

  // Pause then Resume at 100%: the paused pull finishes while the new one asks the registry, whether or not it has
  // cleared its own record yet.
  func testAnInstallFinishedMeanwhileIsLeftAlone() async throws {
    for hasRecord in [false, true] {
      let ref = try await publish("meanwhile:latest")
      let directory = LocalModelStore.directory(for: ref)
      try? FileManager.default.removeItem(at: directory)
      try await stage(ref)
      _ = try await LocalModelStore.pull(ref) { _, _ in }
      try Data("rows".utf8).write(to: directory.appending(path: FlashEmbeddings.rowsFile))
      let names = try FileManager.default.contentsOfDirectory(atPath: directory.path)
      let marker = directory.appending(path: "quock-installed.json")
      let aside = try temporaryDirectory().appending(path: "marker")
      try FileManager.default.moveItem(at: marker, to: aside)
      if hasRecord { InstallOptimizer.State.begin(in: directory, isFullPrecision: true) }
      try await stage(ref)

      _ = try await LocalModelStore.pull(ref) { _, _ in try? FileManager.default.copyItem(at: aside, to: marker) }
      XCTAssertEqual(try Data(contentsOf: marker), try Data(contentsOf: aside), "\(hasRecord)")
      for name in names {
        XCTAssertTrue(FileManager.default.fileExists(atPath: directory.appending(path: name).path), "\(hasRecord) \(name)")
      }
      XCTAssertEqual(InstallOptimizer.State.load(in: directory) != nil, hasRecord, "nothing was started over")
    }
    try FileManager.default.removeItem(at: BackgroundDownloads.stagingDirectory)
  }

  // Killed while the finished files are hashed: the next pull must carry on from them, not from the registry.
  func testAnInstallKilledAtTheVeryEndResumesWithoutDownloading() async throws {
    let ref = try await publish("last-step:latest")
    let directory = LocalModelStore.directory(for: ref)
    try? FileManager.default.removeItem(at: directory)
    try await stage(ref)
    try FileManager.default.createDirectory(
      at: directory.appending(path: LocalModelStore.fileHashesName), withIntermediateDirectories: true)
    func hidden() throws -> [String] {
      try FileManager.default.contentsOfDirectory(atPath: directory.path).filter { $0.hasPrefix(".") }.sorted()
    }
    do {
      _ = try await LocalModelStore.pull(ref) { _, _ in }
      XCTFail("installed")
    } catch {}
    let files = OllamaRegistry.neededLayers(of: try await OllamaRegistry.manifest(for: ref)).count
    XCTAssertEqual(try hidden().count, files)
    XCTAssertEqual(InstallOptimizer.State.load(in: directory)?.flashDone, true)

    try FileManager.default.removeItem(at: directory.appending(path: LocalModelStore.fileHashesName))
    _ = try await LocalModelStore.pull(ref) { _, _ in }
    XCTAssertNotNil(LocalModelStore.installed(ref))
    XCTAssertNoThrow(try LocalModelStore.verifyFiles(of: ref))
    XCTAssertEqual(try hidden(), [])
    XCTAssertNil(InstallOptimizer.State.load(in: directory))
  }

  func testWeightsWithAGlobalScaleAreRefused() async throws {
    try await assertRefused(try await publish("scaled:latest", quantType: "nvfp4", hasGlobalScale: true), because: "format")
  }

  func testNoAnswerFromTheRegistryIsAnError() async throws {
    let ref = try await publish("reachable:latest")
    for mode in [FakeRegistry.Mode.offline, .failing(503)] {
      FakeRegistry.mode = mode
      do {
        _ = try await OllamaCatalog.fetch(models: [ref.display])
        XCTFail("an empty list would read as \"no models\"")
      } catch {}
    }
  }

  func testAModelThatIsGoneIsLeftOutQuietly() async throws {
    let entries = try await OllamaCatalog.fetch(models: ["vanished:latest"])
    XCTAssertTrue(entries.isEmpty)
  }

  func testAnswersInHandSurviveAnotherLookupsFailure() async throws {
    let entries = try await OllamaCatalog.fetch(models: ["a:1", "b:1", "c:1"]) { ref in
      if ref.name == "a" { throw URLError(.timedOut) }
      if ref.name == "b" { throw OllamaRegistryError.http(404, "b") }
      return CatalogEntry(model: ref.display, bytes: 1, capabilities: [])
    }
    XCTAssertEqual(entries.map(\.model), ["c:1"])
  }

  func testAFullPrecisionEntryAsksForNoTensor() async throws {
    let ref = try await publish("offered:latest")
    let entries = try await OllamaCatalog.fetch(models: [ref.display])
    XCTAssertEqual(entries.first?.capabilities, ["completion", "thinking"])
    XCTAssertEqual(FakeRegistry.tensorsAsked, 0, "sizes alone settle a full-precision build")
  }

  func testAQuantizedBuildCostsOneHeaderPerKindOfTensor() async throws {
    _ = try await inspect(try await publish("sampled:latest", quantType: "mxfp8"))
    XCTAssertGreaterThan(FakeRegistry.tensorsAsked, 0)
    XCTAssertLessThan(FakeRegistry.tensorsAsked, 20)
  }
}
