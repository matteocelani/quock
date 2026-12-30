import Foundation
import MLX
import MLXLLM
import MLXLMCommon
import Network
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
    // Parts that would name a folder outside the model's own, or the hidden one downloads are staged in.
    for name in ["..", "../a", "a/..", "a:..", "a:../b", "a:b/c", "a:.staging", "a:b\\c", "a:b c", "a\n:b", "a:b:c"] {
      XCTAssertThrowsError(try ModelReference(name), name)
    }
  }
}

final class TensorHeaderTests: XCTestCase {
  func testAHeaderThatCannotBeWrittenBackIsRefused() throws {
    let folder = try temporaryDirectory()
    let source = folder.appending(path: "blob")
    let header = Data(#"{"a":{"dtype":"U8","shape":[1],"data_offsets":[0,1],"unknown":-1e400}}"#.utf8)
    var length = UInt64(header.count).littleEndian
    try (Data(bytes: &length, count: 8) + header + Data(count: 1)).write(to: source)
    XCTAssertThrowsError(try OllamaRegistry.rewriteTensorHeader(from: source, to: folder.appending(path: "out")))
  }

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

  func testAnInstallLeavesTheEnginesOwnCacheLimit() throws {
    let before = Memory.cacheLimit
    defer { Memory.cacheLimit = before }
    // As in an app that has loaded no model yet.
    Memory.cacheLimit = 1 << 30
    let dir = try temporaryDirectory()
    try writeConfig(dir, ["model_type": "qwen3_5"])
    _ = try InstallOptimizer.optimize(directory: dir, isFullPrecision: false)
    XCTAssertEqual(Memory.cacheLimit, LocalEngine.bufferCacheLimit)
  }
}

final class FileIntegrityTests: XCTestCase {
  override func setUp() {
    setenv("QUOCK_LLM_MODELS_DIR", storeOfThisRun.path, 1)
  }

  override class func tearDown() { try? FileManager.default.removeItem(at: storeOfThisRun) }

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

  // Bytes swapped under the same size and date pass only if the file is not read.
  func testTheFirstLoadAfterAnInstallReadsNoFileAgain() throws {
    let (ref, dir) = try installedDirectory()
    let file = dir.appending(path: "model-00001.safetensors")
    let date = Date(timeIntervalSince1970: 1_000_000)
    try FileManager.default.setAttributes([.modificationDate: date], ofItemAtPath: file.path)
    try LocalModelStore.recordFileHashes(in: dir)
    try Data("weightz".utf8).write(to: file)
    try FileManager.default.setAttributes([.modificationDate: date], ofItemAtPath: file.path)
    XCTAssertNoThrow(try LocalModelStore.verifyFiles(of: ref))
    XCTAssertThrowsError(try LocalModelStore.verifyFiles(of: ref, inFull: true))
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

  private func assertCorrupted(_ ref: ModelReference, line: UInt = #line) {
    XCTAssertThrowsError(try LocalModelStore.verifyFiles(of: ref), line: line) { error in
      guard case LocalModelStoreError.corrupted = error else { return XCTFail("\(error)", line: line) }
    }
  }

  func testAMissingOrUnreadableRecordCountsAsDamage() throws {
    let (ref, dir) = try installedDirectory()
    let record = dir.appending(path: LocalModelStore.fileHashesName)
    try Data("{".utf8).write(to: record)
    assertCorrupted(ref)
    try FileManager.default.removeItem(at: record)
    assertCorrupted(ref)
  }

  // Bytes swapped under the same size and date stand for a file that was not read again.
  func testAVerifiedFileIsReadAgainOnlyOnceItLooksChanged() throws {
    let (ref, dir) = try installedDirectory()
    let file = dir.appending(path: "model-00001.safetensors")
    var date = Date(timeIntervalSince1970: 1_000_000)
    func overwrite(_ text: String, keepingDate: Bool) throws {
      if !keepingDate { date.addTimeInterval(1) }
      try Data(text.utf8).write(to: file)
      try FileManager.default.setAttributes([.modificationDate: date], ofItemAtPath: file.path)
    }
    try overwrite("weights", keepingDate: true)
    try LocalModelStore.verifyFiles(of: ref)
    try overwrite("weightz", keepingDate: true)
    XCTAssertNoThrow(try LocalModelStore.verifyFiles(of: ref))
    XCTAssertThrowsError(try LocalModelStore.verifyFiles(of: ref, inFull: true))
    // Found once, it is not trusted again.
    assertCorrupted(ref)
    try overwrite("weights", keepingDate: true)
    try LocalModelStore.verifyFiles(of: ref)
    try overwrite("weightz", keepingDate: false)
    assertCorrupted(ref)
    // A failed check leaves nothing to trust.
    assertCorrupted(ref)
    // A changed record of digests is not what the files were checked against.
    try overwrite("weights", keepingDate: false)
    try LocalModelStore.verifyFiles(of: ref)
    try JSONEncoder().encode(["config.json": "0", "model-00001.safetensors": "0"])
      .write(to: dir.appending(path: LocalModelStore.fileHashesName))
    assertCorrupted(ref)
  }

  func testAFullReadComesDueAWeekAfterTheLast() throws {
    let (ref, dir) = try installedDirectory()
    let start = Date()
    let week = LocalModelStore.fullCheckSeconds
    XCTAssertFalse(try LocalModelStore.verifyFiles(of: ref, now: start))
    XCTAssertFalse(try LocalModelStore.verifyFiles(of: ref, now: start + week - 1))
    XCTAssertTrue(try LocalModelStore.verifyFiles(of: ref, now: start + week + 1))
    XCTAssertTrue(try LocalModelStore.verifyFiles(of: ref, now: start - week - 1), "a clock set back")
    // One changed file read again says nothing about the others.
    try FileManager.default.setAttributes(
      [.modificationDate: Date(timeIntervalSince1970: 1_000_000)], ofItemAtPath: dir.appending(path: "config.json").path)
    XCTAssertTrue(try LocalModelStore.verifyFiles(of: ref, now: start + week + 1))
    XCTAssertFalse(try LocalModelStore.verifyFiles(of: ref, inFull: true, now: start + week + 1))
    XCTAssertFalse(try LocalModelStore.verifyFiles(of: ref, now: start + week + 2))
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

  // Spelled out, because downloads begun by earlier versions have these names on disk.
  func testADoneMarkerLeadsBackToItsFile() throws {
    let dir = try temporaryDirectory()
    let digest = "sha256:" + String(repeating: "0", count: 52) + "abcdef123456"
    let marker = LocalModelStore.doneMarker(for: "model-00001.safetensors", digest: digest)
    XCTAssertEqual(marker, ".model-00001.safetensors.abcdef123456")
    try Data().write(to: dir.appending(path: marker))
    try Data("x".utf8).write(to: dir.appending(path: "config.json"))
    let done = LocalModelStore.doneFiles(in: dir)
    XCTAssertEqual(done.mapValues(\.lastPathComponent), [LocalModelStore.markerKey(digest): "model-00001.safetensors"])
  }

  func testResumeMarkersAreRemovedAndModelFilesKept() throws {
    let (ref, dir) = try installedDirectory()
    try Data("resume".utf8).write(to: dir.appending(path: ".model-00001.safetensors.0123456789ab.resume"))
    FileManager.default.createFile(atPath: dir.appending(path: ".model-00001.safetensors.0123456789ab").path, contents: nil)
    FileManager.default.createFile(atPath: dir.appending(path: ".config.json.ba9876543210").path, contents: nil)
    try LocalModelStore.removeResumeMarkers(in: dir)
    let left = try FileManager.default.contentsOfDirectory(atPath: dir.path).sorted()
    XCTAssertEqual(left, ["config.json", "model-00001.safetensors", "quock-files.json", "quock-verified.json"])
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

  // What the iPhones report, a little under the 8 and 12 GB they are sold with, against the curated builds and the smallest
  // Qwen 9b, which is not one of them. Free memory is left out: it would cap the budget and hide a share set too high.
  func testALargeIPhoneHoldsTheLargeBuildsAndAnEightGigabyteOneDoesNot() {
    let gigabyte = Double(1 << 30)
    func budget(_ gigabytes: Double) -> Int64 {
      let memory = UInt64(gigabytes * gigabyte)
      return OllamaCatalog.memoryBudget(
        physicalMemory: memory, share: OllamaCatalog.phoneShare(physicalMemory: memory), freeOnceUnloaded: nil)
    }
    let (gemmaE2B, qwen4B, gemmaE4B, qwen9B): (Int64, Int64, Int64, Int64) =
      (1_956_000_000, 3_557_000_000, 3_966_000_000, 5_713_000_000)
    XCTAssertGreaterThan(budget(7.4), gemmaE2B)
    XCTAssertLessThan(budget(7.5), qwen4B)
    XCTAssertGreaterThan(budget(11.2), gemmaE4B)
    XCTAssertLessThan(budget(11.3), qwen9B)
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

  // This one has no nested text model.
  private let lfm3: [String: Any] = [
    "model_type": "lfm3", "hidden_size": 2048, "num_hidden_layers": 3, "intermediate_size": 7680, "vocab_size": 128_000,
    "num_attention_heads": 16, "num_key_value_heads": 4, "head_dim": 128, "conv_L_cache": 7, "sliding_window": 256,
    "layer_types": ["conv", "full_attention", "sliding_attention"],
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

  func testLFM3PassesAndItsTrapsAreNamed() {
    XCTAssertNil(ModelFamily.problem(in: lfm3))
    let faults: [(String, Any)] = [
      ("conv_L_cache", 1), ("hidden_size", Int.max), ("num_hidden_layers", NSNull()), ("num_attention_heads", 0),
      ("vocab_size", Int.max), ("intermediate_size", Int.max), ("num_key_value_heads", Int.max), ("head_dim", Int.max),
      ("sliding_window", Int.max),
    ]
    for (field, fault) in faults {
      XCTAssertNotNil(ModelFamily.problem(in: lfm3.merging([field: fault]) { $1 }), "\(field) \(fault)")
    }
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

  // Foundation reads the number as minus infinity, and writing that back ends the process.
  func testANumberThatCannotBeWrittenBackIsRefused() throws {
    let json = Data(#"{"model_type": "qwen3_5", "text_config": {"unknown": -1e400}}"#.utf8)
    let config = try XCTUnwrap(JSONSerialization.jsonObject(with: json) as? [String: Any])
    XCTAssertEqual(ModelFamily.problem(in: config), "its configuration is not valid (config.json)")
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

final class ThinkingLimitTests: XCTestCase {
  // Every word is one token, so a delimiter always has one.
  private struct WordTokenizer: MLXLMCommon.Tokenizer {
    func encode(text: String, addSpecialTokens: Bool) -> [Int] { text.isEmpty ? [] : [abs(text.hashValue % 1000)] }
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

  // The library declares a way out of the reasoning for Qwen alone, and used to refuse the limit for the others.
  func testEveryFamilyGetsTheLimit() {
    for reasoning in [QwenReasoningProtocol.qwen35, QwenReasoningProtocol.tagged, .gemma4, .thinkTagsWithEnableThinking] {
      XCTAssertNoThrow(try LocalEngine.thinkingLimit(reasoning, tokenizer: WordTokenizer()), reasoning.startDelimiter)
    }
  }

  // One token a character, and one for each mark, as in the families' own vocabularies.
  private struct MarkTokenizer: MLXLMCommon.Tokenizer {
    static let tokens = ["<think>", "</think>", "<tool_call>", "<|channel>", "<channel|>", "<|tool_call>", "\n", "x"]
    func encode(text: String, addSpecialTokens: Bool) -> [Int] {
      var rest = Substring(text)
      var ids: [Int] = []
      while let id = Self.tokens.firstIndex(where: { rest.hasPrefix($0) }) {
        ids.append(id)
        rest = rest.dropFirst(Self.tokens[id].count)
      }
      return ids
    }
    func decode(tokenIds: [Int], skipSpecialTokens: Bool) -> String { tokenIds.map { Self.tokens[$0] }.joined() }
    func convertTokenToId(_ token: String) -> Int? { Self.tokens.firstIndex(of: token) }
    func convertIdToToken(_ id: Int) -> String? { Self.tokens[id] }
    var bosToken: String? { nil }
    var eosToken: String? { nil }
    var unknownToken: String? { nil }
    func applyChatTemplate(
      messages: [[String: any Sendable]], tools: [[String: any Sendable]]?, additionalContext: [String: any Sendable]?
    ) throws -> [Int] { [] }
  }

  // What the limit has a model write that would reason forever.
  private func forced(_ reasoning: ReasoningConfig) throws -> String {
    let tokenizer = MarkTokenizer()
    var limit = try LocalEngine.thinkingLimit(reasoning, tokenizer: tokenizer)
    limit.prompt(MLXArray(tokenizer.encode(text: reasoning.startDelimiter, addSpecialTokens: false)))
    let wish = MLXArray((0 ..< MarkTokenizer.tokens.count).map { MarkTokenizer.tokens[$0] == "x" ? Float(1) : 0 })[.newAxis]
    var written = ""
    for _ in 0 ..< 1000 {
      let token = limit.process(logits: wish + 0).argMax(axis: -1)
      limit.didSample(token: token)
      written += tokenizer.decode(tokenIds: [token.item(Int.self)], skipSpecialTokens: false)
    }
    return written.replacingOccurrences(of: "x", with: "")
  }

  func testQwensBlockIsClosedAsItsTemplateDoesAndTheOthersWithTheirMarkAlone() throws {
    XCTAssertEqual(try forced(QwenReasoningProtocol.qwen35), "\n</think>\n\n")
    XCTAssertEqual(try forced(QwenReasoningProtocol.tagged), "</think>")
    XCTAssertEqual(try forced(.gemma4), "<channel|>")
  }
}

final class AnswerOnlyTests: XCTestCase {
  private struct MarkTokenizer: MLXLMCommon.Tokenizer {
    var marks = ["<think>": 3, "</think>": 4]
    func encode(text: String, addSpecialTokens: Bool) -> [Int] { [] }
    func decode(tokenIds: [Int], skipSpecialTokens: Bool) -> String { "" }
    func convertTokenToId(_ token: String) -> Int? { marks[token] ?? 0 }
    func convertIdToToken(_ id: Int) -> String? { marks.first { $0.value == id }?.key ?? "<unk>" }
    var bosToken: String? { nil }
    var eosToken: String? { nil }
    var unknownToken: String? { "<unk>" }
    func applyChatTemplate(
      messages: [[String: any Sendable]], tools: [[String: any Sendable]]?, additionalContext: [String: any Sendable]?
    ) throws -> [Int] { [] }
  }

  private var configuration: ModelConfiguration {
    var configuration = ModelConfiguration(id: "test/lfm3")
    configuration.reasoningConfig = QwenReasoningProtocol.tagged
    return configuration
  }

  func testTheClosingMarkEndsTheReplyAndNeitherMarkOpensIt() {
    let answer = LocalEngine.answerOnly(configuration, tokenizer: MarkTokenizer())
    XCTAssertEqual(answer.configuration.extraEOSTokens, ["</think>"])
    XCTAssertEqual(answer.banned.map(\.id), [3, 4])
    XCTAssertEqual(answer.banned.map(\.isFirstOnly), [false, true])
  }

  func testATokenizerWithoutTheMarksChangesNothing() {
    let answer = LocalEngine.answerOnly(configuration, tokenizer: MarkTokenizer(marks: [:]))
    XCTAssertTrue(answer.configuration.extraEOSTokens.isEmpty)
    XCTAssertTrue(answer.banned.isEmpty)
  }

  func testABannedTokenLosesItsOwnChanceAlone() {
    func choices(_ token: BannedToken) -> [Float] { token.process(logits: MLXArray.ones([1, 3])).asArray(Float.self) }
    var always = BannedToken(id: 1)
    var first = BannedToken(id: 1, isFirstOnly: true)
    XCTAssertEqual(choices(always), [1, -.infinity, 1])
    XCTAssertEqual(choices(first), [1, -.infinity, 1])
    always.didSample(token: MLXArray(0))
    first.didSample(token: MLXArray(0))
    XCTAssertEqual(choices(always), [1, -.infinity, 1])
    XCTAssertEqual(choices(first), [1, 1, 1])
  }

  static let config: [String: Any] = [
    "model_type": "lfm3", "vocab_size": 64, "hidden_size": 32, "num_hidden_layers": 1, "num_attention_heads": 2,
    "num_key_value_heads": 1, "head_dim": 16, "intermediate_size": 32, "layer_types": ["full_attention"],
    "sliding_window": 16, "norm_eps": 1e-5, "rope_parameters": ["full_attention": ["rope_theta": 10000]],
  ]

  func testLFM3GetsItsMakersSamplingAndTheOthersTheirs() throws {
    let lfm = LFM3Model(try JSONDecoder().decode(LFM3Configuration.self, from: JSONSerialization.data(withJSONObject: Self.config)))
    let gemma = Gemma4Model(
      try JSONDecoder().decode(
        Gemma4Configuration.self, from: JSONSerialization.data(withJSONObject: FlashEmbeddingTests.gemmaConfig)))
    for isThinking in [true, false] {
      func parameters(_ model: any LanguageModel, _ temperature: Float? = nil) -> GenerateParameters {
        LocalEngine.parameters(for: model, isThinking: isThinking, maxTokens: 9, temperatureOverride: temperature)
      }
      XCTAssertEqual(parameters(lfm).temperature, 0.1)
      XCTAssertEqual(parameters(lfm).topK, 50)
      XCTAssertEqual(parameters(lfm).repetitionPenalty, 1.1)
      XCTAssertEqual(parameters(gemma).temperature, isThinking ? 0.6 : 0.7)
      XCTAssertEqual(parameters(gemma).topP, isThinking ? 0.95 : 0.8)
      XCTAssertNil(parameters(gemma).repetitionPenalty)
      XCTAssertEqual(parameters(lfm, 0).temperature, 0)
      XCTAssertNil(parameters(lfm, 0).repetitionPenalty)
      XCTAssertEqual(parameters(lfm).maxTokens, 9)
    }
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

  func testMissingTemplateIsInstalledForLFM3() throws {
    let dir = try temporaryDirectory()
    try writeConfig(dir, ["model_type": "lfm3"])
    try JSONSerialization.data(withJSONObject: ["bos_token": "<bos>"]).write(to: dir.appending(path: "tokenizer_config.json"))
    try ChatTemplates.installIfMissing(in: dir)
    let config = try JSONSerialization.jsonObject(with: Data(contentsOf: dir.appending(path: "tokenizer_config.json"))) as? [String: Any]
    let template = try XCTUnwrap(config?["chat_template"] as? String)
    XCTAssertEqual(template, ChatTemplates.template(forModelType: "lfm3"))
  }

  func testShippedTemplateIsNeverReplaced() throws {
    let dir = try temporaryDirectory()
    try writeConfig(dir, ["model_type": "gemma4"])
    try JSONSerialization.data(withJSONObject: ["chat_template": "mine"]).write(to: dir.appending(path: "tokenizer_config.json"))
    try ChatTemplates.installIfMissing(in: dir)
    let config = try JSONSerialization.jsonObject(with: Data(contentsOf: dir.appending(path: "tokenizer_config.json"))) as? [String: Any]
    XCTAssertEqual(config?["chat_template"] as? String, "mine")
  }

  func testATokenizerThatCannotBeWrittenBackIsLeftAsItIs() throws {
    let dir = try temporaryDirectory()
    let file = dir.appending(path: "tokenizer_config.json")
    let shipped = Data(#"{"bos_token": "<bos>", "unknown": -1e400}"#.utf8)
    try writeConfig(dir, ["model_type": "gemma4"])
    try shipped.write(to: file)
    try ChatTemplates.installIfMissing(in: dir)
    XCTAssertEqual(try Data(contentsOf: file), shipped)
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

  func testATableShorterThanItSaysIsRefused() async throws {
    let dir = try temporaryDirectory()
    try writeConfig(dir, Self.gemmaConfig)
    let key = "model.language_model.embed_tokens_per_layer.weight"
    let file = dir.appending(path: "model-1.safetensors")
    try writeSafetensors(file, tensors: [(key, "BF16", [64, 32], [UInt8](repeating: 0, count: 64 * 32 * 2 - 1))])
    XCTAssertThrowsError(try FlashEmbeddings.prepare(in: dir))
    XCTAssertTrue(FileManager.default.fileExists(atPath: file.path), "not moved")
    var manifest = try JSONDecoder().decode(OllamaManifest.self, from: Data("{}".utf8))
    manifest.digest = UUID().uuidString
    do {
      try await BuildInspector.check(downloadIn: dir, manifest: manifest, of: try ModelReference("short:latest"))
      XCTFail("installed")
    } catch OllamaRegistryError.unsupportedBuild(_, let reason) {
      XCTAssertTrue(reason.contains("format"), reason)
    }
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

  static let gemmaConfig: [String: Any] = [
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
    progress.received(300, of: big)
    XCTAssertEqual(reports.values, [], "a resumed pull does not climb from zero again")
    progress.start()
    progress.received(400, of: big)
    // A lost connection restarts the file from zero: nothing new counts until it passes 400 again.
    progress.received(100, of: big)
    progress.finished(small)
    progress.received(1500, of: big)
    progress.finished(big)
    XCTAssertEqual(reports.values.first, 300)
    XCTAssertEqual(reports.values.last, 1010)
    XCTAssertEqual(reports.values, reports.values.sorted())
  }

  func testTheLastBytesAreReportedAtOnce() {
    let reports = Reports()
    let layer = OllamaLayer(mediaType: "application/vnd.ollama.image.tensor", digest: "sha256:big", size: 1000, name: nil)
    let progress = PullProgress(total: 1000) { completed, _ in reports.values.append(completed) }
    progress.start()
    progress.received(500, of: layer)
    progress.received(900, of: layer)
    progress.received(1000, of: layer)
    XCTAssertEqual(reports.values, [0, 500, 1000], "hashing it takes long, and nothing would say it is all in")
  }
}

// Serves blobs over HTTP on this Mac, to the download session itself: with ranges, and stopping where a test says.
private final class BlobServer: @unchecked Sendable {
  private let listener: NWListener
  private let queue = DispatchQueue(label: "blob-server")
  private var bodies: [String: Data] = [:]
  private var limits: [String: Int] = [:]
  private var open: [ObjectIdentifier: (NWConnection, key: String)] = [:]
  private var resumedFrom: [String: Int] = [:]
  private var unanswered: [String: () -> Void] = [:]

  init() throws {
    let parameters = NWParameters.tcp
    parameters.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: .any)
    listener = try NWListener(using: parameters)
    let ready = DispatchSemaphore(value: 0)
    listener.stateUpdateHandler = { if case .ready = $0 { ready.signal() } }
    listener.newConnectionHandler = { [weak self] in self?.accept($0) }
    listener.start(queue: queue)
    ready.wait()
  }

  func stop() {
    queue.sync {
      listener.cancel()
      open.values.forEach { $0.0.cancel() }
    }
  }

  // `limit` bytes are sent and then nothing more, with the connection left open; -1 does not answer until told again.
  func serve(_ body: Data, as key: String, limit: Int? = nil) {
    queue.sync {
      (bodies[key], limits[key]) = (body, limit)
      unanswered.removeValue(forKey: key)?()
    }
  }

  var openKeys: Set<String> { queue.sync { Set(open.values.map(\.key)) } }
  func resumeOffset(of key: String) -> Int? { queue.sync { resumedFrom[key] } }

  func request(_ key: String, isSmall: Bool = false) -> BackgroundDownloads.Request {
    .init(key: key, url: URL(string: "http://127.0.0.1:\(listener.port!.rawValue)/\(key)")!, isSmall: isSmall)
  }

  private func accept(_ connection: NWConnection) {
    connection.stateUpdateHandler = { [weak self] state in
      switch state {
      case .failed, .cancelled: self?.open[ObjectIdentifier(connection)] = nil
      default: break
      }
    }
    connection.start(queue: queue)
    connection.receive(minimumIncompleteLength: 1, maximumLength: 1 << 16) { [weak self] data, _, _, _ in
      guard let self, let head = data.map({ String(decoding: $0, as: UTF8.self) }) else { return connection.cancel() }
      let key = String(head.split(separator: " ")[1].dropFirst())
      open[ObjectIdentifier(connection)] = (connection, key)
      watch(connection)
      if limits[key] == -1 {
        unanswered[key] = { [weak self] in self?.answer(connection, key, head) }
      } else {
        answer(connection, key, head)
      }
    }
  }

  private func answer(_ connection: NWConnection, _ key: String, _ head: String) {
    let (body, limit) = (bodies[key] ?? Data(), limits[key])
    let range = head.split(separator: "\r\n").first { $0.lowercased().hasPrefix("range: bytes=") }
    let offset = range.flatMap { Int($0.dropFirst(13).split(separator: "-")[0]) } ?? 0
    if range != nil { resumedFrom[key] = offset }
    let status = range == nil ? "200 OK" : "206 Partial Content\r\nContent-Range: bytes \(offset)-\(body.count - 1)/\(body.count)"
    let header = "HTTP/1.1 \(status)\r\nContent-Length: \(body.count - offset)\r\nAccept-Ranges: bytes\r\nETag: \"\(key.suffix(8))\"\r\nConnection: close\r\n\r\n"
    let sent = body.dropFirst(offset).prefix(max(0, (limit ?? body.count) - offset))
    connection.send(content: Data(header.utf8) + sent, completion: .contentProcessed { _ in
      if limit == nil { connection.send(content: nil, isComplete: true, completion: .contentProcessed { _ in connection.cancel() }) }
    })
  }

  // Notices when the client goes away.
  private func watch(_ connection: NWConnection) {
    connection.receive(minimumIncompleteLength: 1, maximumLength: 1024) { _, _, isComplete, error in
      if isComplete || error != nil { connection.cancel() }
    }
  }
}

private func eventually(_ what: String, _ condition: () async -> Bool, file: StaticString = #filePath, line: UInt = #line) async {
  for _ in 0 ..< 200 {
    if await condition() { return }
    try? await Task.sleep(nanoseconds: 25_000_000)
  }
  XCTFail("never happened: " + what, file: file, line: line)
}

// Two runs at once, from two checkouts, took each other's files.
private let storeOfThisRun = FileManager.default.temporaryDirectory
  .appending(path: "quock-engine-tests-store-\(ProcessInfo.processInfo.processIdentifier)")

private final class ByteCounts: @unchecked Sendable {
  private let lock = NSLock()
  private var values: [Int64] = []
  func add(_ value: Int64) { lock.withLock { values.append(value) } }
  var all: [Int64] { lock.withLock { values } }
}

// The same delegate path as on the phone, over the ordinary session a Mac tool gets instead of a background one.
final class BackgroundDownloadsTests: XCTestCase {
  private var server: BlobServer!
  private var downloads: BackgroundDownloads!
  private let body = Data((0 ..< 300_000).map { UInt8(truncatingIfNeeded: $0) })

  override func setUpWithError() throws {
    setenv("QUOCK_LLM_MODELS_DIR", try temporaryDirectory().path, 1)
    server = try BlobServer()
    downloads = BackgroundDownloads()
  }

  override func tearDown() {
    downloads.session.invalidateAndCancel()
    server.stop()
  }

  private func exists(_ url: URL) -> Bool { FileManager.default.fileExists(atPath: url.path) }

  func testAPauseStopsEveryFileOfItsModelAndNoOther() async throws {
    for key in ["a1", "a2", "both", "b1"] { server.serve(body, as: key, limit: 100_000) }
    let received = ByteCounts()
    _ = await downloads.begin("a", keys: ["a1", "a2", "both"]) { key, bytes in if key == "a2" { received.add(bytes) } }
    _ = await downloads.begin("b", keys: ["both", "b1"]) { _, _ in }
    await downloads.start(["a1", "a2", "both", "b1"].map { server.request($0) })
    await eventually("a file nobody waits for is counted") { received.all.last == 100_000 }

    // The system takes its time to report the ends, and a resume must not find the files still running.
    downloads.session.delegateQueue.addOperation { Thread.sleep(forTimeInterval: 0.3) }
    await downloads.pause("a", keys: [])
    await eventually("only the other model's go on") { self.server.openKeys == ["both", "b1"] }
    XCTAssertTrue(exists(BackgroundDownloads.partialFile(for: "a2")))
    XCTAssertFalse(exists(BackgroundDownloads.partialFile(for: "both")))
    // As a new launch would find it.
    let relaunched = BackgroundDownloads()
    let held = await relaunched.begin("a", keys: ["a1", "a2"]) { _, _ in }
    XCTAssertEqual(held, ["a1": 100_000, "a2": 100_000])

    // Resumed at once: the file goes on from where it was, and the pause is not taken for its failure.
    server.serve(body, as: "a2")
    await downloads.start([server.request("a2")])
    let staged = try await downloads.collect(server.request("a2")) { _ in }
    XCTAssertEqual(try Data(contentsOf: staged), body)
    XCTAssertEqual(server.resumeOffset(of: "a2"), 100_000)
    XCTAssertFalse(exists(BackgroundDownloads.partialFile(for: "a2")))

    // Removed: what it staged and what it kept both go.
    await downloads.cancel("a", keys: ["a1", "a2"])
    XCTAssertFalse(exists(BackgroundDownloads.stagedFile(for: "a2")))
    XCTAssertFalse(exists(BackgroundDownloads.partialFile(for: "a1")))
    XCTAssertEqual(server.openKeys, ["both", "b1"])
  }

  // Their tasks carry the same numbers: each session counts its own.
  func testSmallAndLargeFilesArePausedCountedAndCancelledAlike() async throws {
    for key in ["large", "small"] { server.serve(body, as: key, limit: 100_000) }
    let (large, small) = (ByteCounts(), ByteCounts())
    _ = await downloads.begin("m", keys: ["large", "small"]) { key, bytes in (key == "small" ? small : large).add(bytes) }
    let requests = [server.request("large"), server.request("small", isSmall: true)]
    await downloads.start(requests)
    await eventually("the large one arrives") { large.all.last == 100_000 }
    await eventually("and the small one") { await self.downloads.quickSession.allTasks.first?.countOfBytesReceived == 100_000 }
    XCTAssertEqual(small.all, [], "a pause drops it, and the count must not go back")
    let numbers = await (downloads.session.allTasks + downloads.quickSession.allTasks).map(\.taskIdentifier)
    XCTAssertEqual(numbers.count, 2)
    XCTAssertEqual(Set(numbers).count, 1)

    let wait = Task { try await self.downloads.collect(requests[1]) { _ in } }
    await downloads.pause("m", keys: [])
    await eventually("both stop") { self.server.openKeys.isEmpty }
    // Only for a pause that missed it, which would wait here for ever.
    wait.cancel()
    let result = await wait.result
    XCTAssertThrowsError(try result.get())
    XCTAssertTrue(exists(BackgroundDownloads.partialFile(for: "large")))
    XCTAssertFalse(exists(BackgroundDownloads.partialFile(for: "small")), "too little to go on from")
    let held = await downloads.held(["large", "small"])
    XCTAssertEqual(held.received, ["large": 100_000])
    XCTAssertFalse(held.isTransferring)

    server.serve(body, as: "small")
    await downloads.start([requests[1]])
    let staged = try await downloads.collect(requests[1]) { _ in }
    XCTAssertEqual(try Data(contentsOf: staged), body)
    XCTAssertEqual(small.all.last, Int64(body.count))
    await downloads.cancel("m", keys: [])
    XCTAssertFalse(exists(staged))
  }

  // Gemma's table is 4.5 GB: Pause, Resume and Pause again before the connection is up must not cost it.
  func testPausingAgainBeforeAnythingArrivesKeepsWhatThereWas() async throws {
    server.serve(body, as: "table", limit: 100_000)
    let received = ByteCounts()
    _ = await downloads.begin("m", keys: ["table"]) { received.add($1) }
    await downloads.start([server.request("table")])
    await eventually("bytes arrive") { received.all.last == 100_000 }
    await downloads.pause("m", keys: [])

    server.serve(body, as: "table", limit: -1)
    await downloads.start([server.request("table")])
    await eventually("it asks again") { self.server.openKeys == ["table"] }
    await downloads.pause("m", keys: [])
    let unstarted = downloads.session.downloadTask(with: server.request("table").url)
    unstarted.taskDescription = "table"
    downloads.urlSession(downloads.session, task: unstarted, didCompleteWithError: URLError(.cancelled))
    let held = await downloads.begin("m", keys: ["table"]) { _, _ in }
    XCTAssertEqual(held, ["table": 100_000])

    server.serve(body, as: "table")
    await downloads.start([server.request("table")])
    let staged = try await downloads.collect(server.request("table")) { _ in }
    XCTAssertEqual(try Data(contentsOf: staged), body)
    XCTAssertEqual(server.resumeOffset(of: "table"), 100_000)
  }

  // The app was closed and the system went on: the transfer is there without this launch having started it.
  func testAnEarlierLaunchsTransferIsStoppedToo() async throws {
    server.serve(body, as: "left", limit: 100_000)
    let task = downloads.session.downloadTask(with: server.request("left").url)
    task.taskDescription = "left"
    task.resume()
    await eventually("it runs") { task.countOfBytesReceived == 100_000 }
    let held = await downloads.begin("m", keys: ["left"]) { _, _ in }
    XCTAssertEqual(held, ["left": 100_000])
    await downloads.pause("m", keys: [])
    await eventually("it stops") { self.server.openKeys.isEmpty }
    XCTAssertTrue(exists(BackgroundDownloads.partialFile(for: "left")))
  }

  private func task(_ key: String) async throws -> URLSessionTask {
    let tasks = await downloads.session.allTasks
    return try XCTUnwrap(tasks.first { $0.taskDescription == key && $0.state == .running })
  }

  private func hold(_ seconds: TimeInterval) {
    downloads.session.delegateQueue.addOperation { Thread.sleep(forTimeInterval: seconds) }
  }

  // Finished by the system while the app was closed, and heard of only once the file was asked for again.
  func testAFileThatArrivesLateEndsTheNewTransferOfIt() async throws {
    server.serve(body, as: "file", limit: 100_000)
    let received = ByteCounts()
    _ = await downloads.begin("m", keys: ["file"]) { received.add($1) }
    await downloads.start([server.request("file")])
    await eventually("the new one runs") { received.all.last == 100_000 }
    server.serve(body, as: "file")
    let old = downloads.session.downloadTask(with: server.request("file").url)
    old.taskDescription = "file"
    old.resume()
    let staged = try await downloads.collect(server.request("file")) { _ in }
    XCTAssertEqual(try Data(contentsOf: staged), body)
    await eventually("nothing transfers it again") { self.server.openKeys.isEmpty }
    await downloads.pause("m", keys: [])
    XCTAssertFalse(exists(BackgroundDownloads.partialFile(for: "file")))
  }

  // Closed right after a pause and opened again: what the transfer had is only known once its end is reported.
  func testATransferStillBeingStoppedIsKnown() async throws {
    server.serve(body, as: "file", limit: 100_000)
    let task = downloads.session.downloadTask(with: server.request("file").url)
    task.taskDescription = "file"
    task.resume()
    await eventually("it runs") { task.countOfBytesReceived == 100_000 }
    hold(0.5)
    task.cancel()
    XCTAssertEqual(task.state, .canceling)
    downloads.adopt([task])
    let began = Date()
    await downloads.pause("m", keys: ["file"])
    XCTAssertGreaterThan(Date().timeIntervalSince(began), 0.3, "its end is waited for")
  }

  func testAPauseDoesNotWaitForWhatAnotherPullStartsMeanwhile() async throws {
    for key in ["one", "two"] { server.serve(body, as: key, limit: 100_000) }
    _ = await downloads.begin("a", keys: ["one", "two"]) { _, _ in }
    await downloads.start(["one", "two"].map { server.request($0) })
    let one = try await task("one")
    await eventually("both run") { self.server.openKeys == ["one", "two"] }
    hold(0.6)
    let pause = Task { await self.downloads.pause("a", keys: []) }
    try await Task.sleep(nanoseconds: 100_000_000)
    downloads.urlSession(downloads.session, task: one, didCompleteWithError: URLError(.cancelled))
    _ = await downloads.begin("b", keys: ["one"]) { _, _ in }
    await downloads.start([server.request("one")])
    let began = Date()
    _ = await pause.value
    XCTAssertLessThan(Date().timeIntervalSince(began), 3)
    await eventually("the other's goes on") { self.server.openKeys == ["one"] }
  }

  // Should the system never report a stop, Resume still works, and a report that comes after all ends nothing new.
  func testAPauseDoesNotWaitForEver() async throws {
    server.serve(body, as: "file", limit: 100_000)
    let received = ByteCounts()
    _ = await downloads.begin("m", keys: ["file"]) { received.add($1) }
    await downloads.start([server.request("file")])
    await eventually("it runs") { received.all.last == 100_000 }
    downloads.stopTimeout = 0.2
    hold(1)
    let began = Date()
    await downloads.pause("m", keys: [])
    XCTAssertLessThan(Date().timeIntervalSince(began), 0.9)
    server.serve(body, as: "file", limit: 200_000)
    await downloads.start([server.request("file")])
    let new = await downloads.session.allTasks.max { $0.taskIdentifier < $1.taskIdentifier }
    await eventually("the new one is heard of") { received.all.last! > 100_000 }
    // It failed once in over a hundred runs, for a reason not known yet.
    XCTAssertGreaterThan(
      received.all.last!, 100_000,
      "received \(received.all), task \(new?.taskIdentifier ?? -1) in state \(new?.state.rawValue ?? -1) with "
        + "\(new?.countOfBytesReceived ?? -1) bytes, error \(String(describing: new?.error)), open \(server.openKeys)")
    XCTAssertEqual(server.openKeys, ["file"])
    downloads.stopTimeout = 10
    await downloads.pause("m", keys: [])
    XCTAssertTrue(exists(BackgroundDownloads.partialFile(for: "file")))
  }

  func testAPullWaitingForAFileNeverReportedEndsToo() async throws {
    server.serve(body, as: "file", limit: 100_000)
    _ = await downloads.begin("m", keys: ["file"]) { _, _ in }
    await downloads.start([server.request("file")])
    let wait = Task { try await self.downloads.collect(self.server.request("file")) { _ in } }
    try await Task.sleep(nanoseconds: 200_000_000)
    downloads.stopTimeout = 0.2
    hold(1)
    let began = Date()
    await downloads.pause("m", keys: [])
    let result = await wait.result
    XCTAssertThrowsError(try result.get()) { XCTAssertEqual(($0 as? URLError)?.code, .cancelled) }
    XCTAssertLessThan(Date().timeIntervalSince(began), 0.9)
    // The report that comes after all finds nobody to wake a second time.
    try await Task.sleep(nanoseconds: 1_000_000_000)
  }

  func testAFileThatIsNowhereIsNotWaitedFor() async throws {
    let wait = Task { try await self.downloads.collect(self.server.request("gone")) { _ in } }
    let ended = ByteCounts()
    Task {
      _ = await wait.result
      ended.add(1)
    }
    await eventually("it says so") { ended.all == [1] }
  }

  func testAFileIsClaimedByOneAtATime() async throws {
    try await downloads.claim("file")
    let order = ByteCounts()
    let second = Task {
      try await self.downloads.claim("file")
      order.add(2)
    }
    let cancelled = Task { try await self.downloads.claim("file") }
    cancelled.cancel()
    let result = await cancelled.result
    XCTAssertThrowsError(try result.get())
    try await Task.sleep(nanoseconds: 250_000_000)
    order.add(1)
    downloads.release("file")
    try await second.value
    XCTAssertEqual(order.all, [1, 2])
  }

  // A failed file ends its siblings' waits, not their transfers: the largest of them goes on without the app.
  func testAWaitThatIsCancelledLeavesTheTransferRunning() async throws {
    server.serve(body, as: "file", limit: 100_000)
    let request = server.request("file")
    await downloads.start([request])
    await eventually("it runs") { self.server.openKeys == ["file"] }
    for isEarly in [false, true] {
      let wait = Task {
        while isEarly, !Task.isCancelled { await Task.yield() }
        return try await self.downloads.collect(request) { _ in }
      }
      if !isEarly { try await Task.sleep(nanoseconds: 100_000_000) }
      wait.cancel()
      let result = await wait.result
      XCTAssertThrowsError(try result.get()) { XCTAssertTrue($0 is CancellationError, "\($0)") }
    }
    let held = await downloads.held(["file"])
    XCTAssertTrue(held.isTransferring)
    XCTAssertEqual(server.openKeys, ["file"])

    let wait = Task { try await self.downloads.collect(request) { _ in } }
    await downloads.cancel("m", keys: ["file"])
    let result = await wait.result
    XCTAssertThrowsError(try result.get())
    await eventually("a cancel does stop it") { self.server.openKeys.isEmpty }
    XCTAssertFalse(exists(BackgroundDownloads.partialFile(for: "file")))
  }

  func testNothingIsQueuedOnceCancelled() async throws {
    server.serve(body, as: "file", limit: 100_000)
    let start = Task {
      while !Task.isCancelled { await Task.yield() }
      await self.downloads.start([self.server.request("file")])
    }
    start.cancel()
    await start.value
    let held = await downloads.held(["file"])
    XCTAssertFalse(held.isTransferring)
  }

  // What was there before is not a sign that the link delivers, or one that never does is retried for ever.
  func testOnlyWhatArrivesCountsAsReceived() async throws {
    server.serve(body, as: "file", limit: 100_000)
    let received = ByteCounts()
    _ = await downloads.begin("m", keys: ["file"]) { received.add($1) }
    await downloads.start([server.request("file")])
    await eventually("bytes arrive") { received.all.last == 100_000 }
    let waited = ByteCounts()
    let wait = Task { try await self.downloads.collect(self.server.request("file")) { waited.add($0) } }
    try await Task.sleep(nanoseconds: 200_000_000)
    wait.cancel()
    let result = await wait.result
    XCTAssertThrowsError(try result.get())
    XCTAssertEqual(waited.all, [])
  }

  // Over while the system's list was being read, which still has it: taken for running, it would never be asked for again.
  func testATransferThatJustEndedIsNotTakenForRunning() async throws {
    server.serve(body, as: "over", limit: 100_000)
    let task = downloads.session.downloadTask(with: server.request("over").url)
    task.taskDescription = "over"
    task.resume()
    await eventually("it runs") { task.countOfBytesReceived == 100_000 }
    downloads.urlSession(downloads.session, task: task, didCompleteWithError: URLError(.networkConnectionLost))
    let held = await downloads.begin("m", keys: ["over"]) { _, _ in }
    XCTAssertEqual(held, [:])

    // Paused by a launch that was closed before it heard of it: this one keeps what it had, and how much that was.
    let relaunched = BackgroundDownloads()
    relaunched.urlSession(
      relaunched.session, task: task,
      didCompleteWithError: URLError(.cancelled, userInfo: [NSURLSessionDownloadTaskResumeData: Data([1])]))
    let kept = await relaunched.begin("m", keys: ["over"]) { _, _ in }
    XCTAssertEqual(kept, ["over": 100_000])
  }

  // Closed right after a pause, an app hears of the old transfers' end only when the new ones are already running.
  func testAnOldTransfersEndIsNotTheNewOnes() async throws {
    server.serve(body, as: "file", limit: 100_000)
    await downloads.start([server.request("file")])
    let old = downloads.session.downloadTask(with: server.request("file").url)
    old.taskDescription = "file"
    old.resume()
    await eventually("both run") { old.countOfBytesReceived == 100_000 }
    old.cancel { _ in }
    await eventually("the old one ends") { old.state == .completed }
    try await Task.sleep(nanoseconds: 200_000_000)
    XCTAssertFalse(exists(BackgroundDownloads.partialFile(for: "file")), "nor does it speak for what that has")
    let held = await downloads.begin("m", keys: ["file"]) { _, _ in }
    XCTAssertEqual(held, ["file": 100_000])
    await downloads.pause("m", keys: [])
    await eventually("the new one was still known") { self.server.openKeys.isEmpty }
  }
}

// A registry in memory: `URLSession.shared` asks it instead of the network, and it remembers what was asked.
private class FakeRegistry: URLProtocol {
  enum Mode { case online, offline, failing(Int), error(NSError) }
  nonisolated(unsafe) static var mode = Mode.online
  nonisolated(unsafe) static var bodies: [String: Data] = [:]
  nonisolated(unsafe) private static var rangedRequests = 0
  private static let lock = NSLock()

  // Asked for and never answered, until the caller gives up.
  nonisolated(unsafe) static var unanswered: String?
  nonisolated(unsafe) private(set) static var isWaiting = false

  static var tensorsAsked: Int { lock.withLock { rangedRequests } }

  static func reset() {
    lock.withLock {
      mode = .online
      bodies = [:]
      rangedRequests = 0
      (unanswered, isWaiting) = (nil, false)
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
    if let unanswered = Self.unanswered, path.hasSuffix(unanswered) { return Self.isWaiting = true }
    let model = request.url!.pathComponents.dropLast(2).last ?? ""
    let (mode, body) = Self.lock.withLock { (Self.mode, Self.bodies[path] ?? Self.bodies[model + "/" + path]) }
    var status = 200
    var data = body ?? Data()
    switch mode {
    case .offline: return client!.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet))
    case .failing(let code): (status, data) = (code, Data())
    case .error(let error): return client!.urlProtocol(self, didFailWithError: error)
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

// What the session for small files sees of it.
private final class QuickRegistry: FakeRegistry {
  enum Failure { case error(URLError.Code), refused(Int, retryAfter: String?), damaged }
  private static let quickLock = NSLock()
  nonisolated(unsafe) private static var state: (isSilent: Bool, asked: [String], failures: [Failure]) = (false, [], [])

  static var asked: [String] { quickLock.withLock { state.asked } }
  // The first requests meet the failures, one each.
  static func start(isSilent: Bool, failures: [Failure] = []) { quickLock.withLock { state = (isSilent, [], failures) } }

  override func startLoading() {
    let (isSilent, failure) = Self.quickLock.withLock { () -> (Bool, Failure?) in
      Self.state.asked.append(request.url!.lastPathComponent)
      return (Self.state.isSilent, Self.state.failures.isEmpty ? nil : Self.state.failures.removeFirst())
    }
    switch failure {
    case .error(let code): client!.urlProtocol(self, didFailWithError: URLError(code))
    case .refused(let status, let retryAfter): answer(status, retryAfter.map { ["Retry-After": $0] })
    case .damaged: answer(200, nil)
    case nil: if !isSilent { super.startLoading() }
    }
  }

  // With a body long enough to be reported as it arrives, as a proxy's error page is.
  private func answer(_ status: Int, _ headers: [String: String]?) {
    let response = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: headers)!
    client!.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
    client!.urlProtocol(self, didLoad: Data(count: 200_000))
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
    setenv("QUOCK_LLM_MODELS_DIR", storeOfThisRun.path, 1)
    FakeRegistry.reset()
    URLProtocol.registerClass(FakeRegistry.self)
    // Before the session is made from it.
    BackgroundDownloads.shared.quickConfiguration.protocolClasses = [QuickRegistry.self]
    QuickRegistry.start(isSilent: false)
  }

  override func tearDown() { URLProtocol.unregisterClass(FakeRegistry.self) }
  override class func tearDown() { try? FileManager.default.removeItem(at: storeOfThisRun) }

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

  private func publishGGUF(_ model: String, _ file: Data) throws -> ModelReference {
    let ref = try ModelReference(model)
    let config = try JSONSerialization.data(withJSONObject: ["model_format": "gguf", "parser": "qwen3.5"])
    FakeRegistry.bodies["\(ref.name)/manifests/\(ref.tag)"] = try JSONSerialization.data(withJSONObject: [
      "config": FakeRegistry.add(config, type: "config", name: nil),
      "layers": [
        FakeRegistry.add(file, type: "model", name: nil), FakeRegistry.add(Data("tower".utf8), type: "projector", name: nil),
        FakeRegistry.add(Data("Apache License".utf8), type: "license", name: nil),
      ],
    ])
    return ref
  }

  func testATernaryGGUFInstallsAsAnMLXBuild() async throws {
    let ref = try publishGGUF("ternary:4b", TernaryFixture.small.file())
    let offered = try await OllamaCatalog.fetch(models: [ref.display])
    XCTAssertEqual(offered.first?.capabilities, ["completion", "thinking"])
    let installed = try await LocalModelStore.pull(ref) { _, _ in }
    XCTAssertEqual(installed.capabilities, ["completion", "thinking"])
    let directory = LocalModelStore.directory(for: ref)
    let files = Set(try FileManager.default.contentsOfDirectory(atPath: directory.path).filter { !$0.hasPrefix("quock-") })
    XCTAssertEqual(
      files, ["config.json", "tokenizer.json", "tokenizer_config.json", "model-00001.safetensors", "LICENSE-1.txt"],
      "neither the source nor the vision tower stays")
    try LocalModelStore.verifyFiles(of: ref, inFull: true)
  }

  // Whatever stops it, a launch must not start it again by itself, and a retry needs no download.
  func testAnUnpackingThatFailedWaitsForTheUserAndKeepsItsSource() async throws {
    let ref = try publishGGUF("ternary-failed:9b", TernaryFixture.untied.file())
    let directory = LocalModelStore.directory(for: ref)
    let manifest = try await OllamaRegistry.manifest(for: ref)
    let source = try XCTUnwrap(manifest.gguf)
    func failedPull(_ message: String, blocking name: String) async throws {
      do {
        _ = try await LocalModelStore.pull(ref) { completed, total in
          guard completed == total else { return }
          let obstacle = directory.appending(path: name).appending(path: "in the way")
          try? FileManager.default.createDirectory(at: obstacle, withIntermediateDirectories: true)
        }
        XCTFail("installed, " + message)
      } catch {}
      XCTAssertTrue(
        FileManager.default.fileExists(atPath: directory.appending(path: TernaryBuild.sourceName).path), message)
      let found = await LocalModelStore.unfinished().first { $0.reference == ref.display }
      XCTAssertEqual(found?.completed, found?.total, message)
      XCTAssertEqual(found?.isActive, false, message)
      FakeRegistry.bodies["blobs/" + source.digest] = nil
    }
    // The first cannot write what it unpacks, the second has it all but cannot record it.
    try await failedPull("unpacking", blocking: "config.json")
    try await failedPull("recording", blocking: InstallOptimizer.State.fileName)
    try FileManager.default.removeItem(at: directory.appending(path: InstallOptimizer.State.fileName))

    _ = try await LocalModelStore.pull(ref) { _, _ in }
    try LocalModelStore.verifyFiles(of: ref, inFull: true)
    for name in [TernaryBuild.sourceName, LocalModelStore.unpackingName] {
      XCTAssertFalse(FileManager.default.fileExists(atPath: directory.appending(path: name).path), name)
    }
  }

  func testATagPublishedAgainForgetsAFailedUnpacking() async throws {
    let ref = try publishGGUF("ternary-moved:4b", TernaryFixture.untied.file())
    let directory = LocalModelStore.directory(for: ref)
    let mark = directory.appending(path: LocalModelStore.unpackingName).path
    let obstacle = directory.appending(path: "config.json").appending(path: "in the way")
    do {
      _ = try await LocalModelStore.pull(ref) { completed, total in
        if completed == total { try? FileManager.default.createDirectory(at: obstacle, withIntermediateDirectories: true) }
      }
      XCTFail("installed")
    } catch {}
    XCTAssertTrue(FileManager.default.fileExists(atPath: mark))

    _ = try publishGGUF("ternary-moved:4b", TernaryFixture.small.file())
    let marked = Recorder()
    _ = try await LocalModelStore.pull(ref) { completed, total in
      if completed == total { marked.add(FileManager.default.fileExists(atPath: mark) ? "marked" : "clear") }
    }
    XCTAssertEqual(marked.values.first, "clear", "the new file is in and nothing has begun on it")
  }

  func testTheRoomToUnpackIsAskedForAlsoWhenTheFileIsIn() {
    let gigabyte: Int64 = 1 << 30
    let gguf = OllamaLayer(mediaType: GGUFHeader.mediaType, digest: "g", size: 3 * gigabyte, name: nil)
    let vocabulary = Int64(GGUFHeader.maxBytes)
    let room = LocalModelStore.roomNeeded
    XCTAssertEqual(room([], [:], gguf), 3 * gigabyte + vocabulary)
    XCTAssertEqual(room([gguf], ["g": gigabyte], gguf), 5 * gigabyte + vocabulary)
    XCTAssertEqual(room([], [:], nil), LocalModelStore.installScratchBytes, "unpacked already, or no GGUF")
    XCTAssertEqual(room([gguf], [:], nil), 6 * gigabyte)
  }

  func testAKilledUnpackingStartsAgainFromTheFileItHas() async throws {
    let ref = try publishGGUF("ternary-killed:4b", TernaryFixture.small.file())
    let directory = LocalModelStore.directory(for: ref)
    _ = try await LocalModelStore.pull(ref) { _, _ in }
    let whole = try Data(contentsOf: directory.appending(path: "model-00001.safetensors"))
    let manifest = try await OllamaRegistry.manifest(for: ref)
    let source = try XCTUnwrap(manifest.gguf)
    // As a process killed while it wrote the weights leaves the folder: the source in, a half file beside it.
    try await LocalModelStore.remove(ref)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    try TernaryFixture.small.file().write(to: directory.appending(path: TernaryBuild.sourceName))
    try Data().write(
      to: directory.appending(path: LocalModelStore.doneMarker(for: TernaryBuild.sourceName, digest: source.digest)))
    for name in ["model-00001.safetensors", ".unpacking-model-00001.safetensors"] {
      try whole.prefix(1000).write(to: directory.appending(path: name))
    }
    FakeRegistry.bodies["blobs/" + source.digest] = TernaryFixture.small.file().prefix(TernaryBuild.metadataBytes)
    _ = try await LocalModelStore.pull(ref) { _, _ in }
    XCTAssertEqual(try Data(contentsOf: directory.appending(path: "model-00001.safetensors")), whole)
    let left = try FileManager.default.contentsOfDirectory(atPath: directory.path).filter { $0.hasPrefix(".") }
    XCTAssertEqual(left, [])
  }

  func testAGGUFThatCannotBeUnpackedLeavesNothingAndIsNotOfferedAgain() async throws {
    // Its metadata is sound, so only the file itself can tell.
    var fixture = TernaryFixture.small
    fixture.tensors["blk.0.ffn_up.weight"]?.bytes[18] ^= 1
    let ref = try publishGGUF("ternary-uneven:4b", fixture.file())
    let before = try await OllamaCatalog.fetch(models: [ref.display])
    XCTAssertEqual(before.count, 1)
    do {
      _ = try await LocalModelStore.pull(ref) { _, _ in }
      XCTFail("installed")
    } catch OllamaRegistryError.unsupportedBuild {}
    XCTAssertFalse(FileManager.default.fileExists(atPath: LocalModelStore.directory(for: ref).path))
    let after = try await OllamaCatalog.fetch(models: [ref.display])
    XCTAssertTrue(after.isEmpty)
  }

  func testAGGUFOfAnotherKindHasNoBuildHere() async throws {
    var fixture = TernaryFixture.small
    fixture.entries["prism.hadamard.version"] = nil
    let ref = try publishGGUF("plain-gguf:4b", fixture.file())
    do {
      _ = try await LocalModelStore.pull(ref) { _, _ in XCTFail("nothing may be downloaded") }
      XCTFail("installed")
    } catch OllamaRegistryError.noMLXBuild {}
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

  func testAManifestWhoseDigestIsNoDigestIsRefused() async throws {
    let valid = "sha256:" + String(repeating: "a", count: 64)
    for (index, digest) in ["../../../escaped", valid + "/..", valid.uppercased(), "sha256:abc", ""].enumerated() {
      let ref = try await publish("digests-\(index):latest")
      let key = "\(ref.name)/manifests/\(ref.tag)"
      let published = try JSONSerialization.jsonObject(with: try XCTUnwrap(FakeRegistry.bodies[key]))
      var manifest = try XCTUnwrap(published as? [String: Any])
      var layers = try XCTUnwrap(manifest["layers"] as? [[String: Any]])
      layers[layers.count - 1]["digest"] = digest
      manifest["layers"] = layers
      FakeRegistry.bodies[key] = try JSONSerialization.data(withJSONObject: manifest)
      try await assertRefused(ref, because: "manifest")
    }
  }

  // Before the download one file speaks for all of its kind; the others are read once they are on disk.
  func testEveryDownloadedFileAnswersForItself() async throws {
    // Its own file type: a refusal is remembered by content, and another test's identical build would share it.
    let ref = try await publish("downloaded:latest", fileType: "refused")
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

  // A pull with one file still to come, half of which the server gives until told otherwise.
  private func pullStoppedHalfway(
    _ model: String, _ server: BlobServer
  ) async throws -> (ref: ModelReference, layer: OllamaLayer, body: Data, task: Task<InstalledModel, Error>) {
    let ref = try await publish(model)
    try? FileManager.default.removeItem(at: LocalModelStore.directory(for: ref))
    try? FileManager.default.removeItem(at: BackgroundDownloads.stagingDirectory)
    let layers = OllamaRegistry.neededLayers(of: try await OllamaRegistry.manifest(for: ref))
    let big = try XCTUnwrap(layers.max { $0.size < $1.size })
    try await stage(ref)
    try FileManager.default.removeItem(at: BackgroundDownloads.stagedFile(for: big.digest))
    let body = try XCTUnwrap(FakeRegistry.bodies["blobs/" + big.digest])
    server.serve(body, as: big.digest, limit: body.count / 2)
    await BackgroundDownloads.shared.start([server.request(big.digest)])
    await eventually("half of it arrives") {
      await BackgroundDownloads.shared.session.allTasks.contains { Int($0.countOfBytesReceived) == body.count / 2 }
    }
    let counts = ByteCounts()
    let expected = layers.reduce(Int64(0)) { $0 + $1.size } - big.size + Int64(body.count / 2)
    let task = Task { try await LocalModelStore.pull(ref) { completed, _ in counts.add(completed) } }
    await eventually("half of it is in") { counts.all.last == expected }
    // Counted from the start, but moved into place one by one: until then a test that looks or stages meets them halfway.
    await eventually("the others are in place") {
      (try? FileManager.default.contentsOfDirectory(atPath: BackgroundDownloads.stagingDirectory.path)) == []
    }
    return (ref, big, body, task)
  }

  func testAnInstallLetsTheIdleModelGoFirst() async throws {
    ForegroundGate.shared.set(.active)
    let warm = try LocalEngineTests().install("warm")
    func loadSeconds() async throws -> Double {
      try await LocalEngine.shared.generate(
        warm, turns: [LocalTurn(role: "user", content: "hello")], think: false, maxTokens: 1) { _ in }.loadSeconds
    }
    _ = try await loadSeconds()
    let isWarm = try await loadSeconds()
    XCTAssertEqual(isWarm, 0)
    let ref = try await publish("beside:latest")
    try? FileManager.default.removeItem(at: LocalModelStore.directory(for: ref))
    try await stage(ref)
    _ = try await LocalModelStore.pull(ref) { _, _ in }
    let reloaded = try await loadSeconds()
    XCTAssertGreaterThan(reloaded, 0)
    await LocalEngine.shared.unload()
  }

  // A copy of each record one folder further down is met only by a walk through the models' own files.
  func testModelsAreListedWithoutWalkingTheirFiles() async throws {
    try? FileManager.default.removeItem(at: LocalModelStore.root)
    let installed = try await publish("walked:latest")
    try await stage(installed)
    _ = try await LocalModelStore.pull(installed) { _, _ in }
    let unfinished = LocalModelStore.directory(for: try ModelReference("half:latest"))
    try FileManager.default.createDirectory(at: unfinished, withIntermediateDirectories: true)
    try JSONEncoder().encode(["sha256:x": 1]).write(to: unfinished.appending(path: LocalModelStore.pullRecordName))
    for (directory, name) in [
      (LocalModelStore.directory(for: installed), "quock-installed.json"), (unfinished, LocalModelStore.pullRecordName),
    ] {
      let below = directory.appending(path: "below")
      try FileManager.default.createDirectory(at: below, withIntermediateDirectories: true)
      try FileManager.default.copyItem(at: directory.appending(path: name), to: below.appending(path: name))
    }
    XCTAssertEqual(LocalModelStore.list().map(\.reference), ["walked:latest"])
    let pulls = await LocalModelStore.unfinished()
    XCTAssertEqual(pulls.map(\.reference), ["half:latest"])
    try FileManager.default.removeItem(at: LocalModelStore.root)
  }

  // What a launch finds after the app was closed: the row is gone, the files and the transfers are not.
  func testAnUnfinishedPullIsListedUntilItIsInstalled() async throws {
    let server = try BlobServer()
    defer { server.stop() }
    let (ref, layer, body, pull) = try await pullStoppedHalfway("listed:latest", server)
    let total = OllamaRegistry.neededLayers(of: try await OllamaRegistry.manifest(for: ref)).reduce(Int64(0)) { $0 + $1.size }
    let held = total - layer.size + Int64(body.count / 2)
    func listed() async -> UnfinishedPull? { await LocalModelStore.unfinished().first { $0.reference == ref.display } }
    func entry(_ completed: Int64, of total: Int64, isActive: Bool) -> UnfinishedPull {
      UnfinishedPull(reference: ref.display, completed: completed, total: total, isActive: isActive)
    }
    var found = await listed()
    XCTAssertEqual(found, entry(held, of: total, isActive: true))

    pull.cancel()
    await LocalModelStore.pause(ref)
    _ = await pull.result
    found = await listed()
    XCTAssertEqual(found, entry(held, of: total, isActive: false))

    // Another model fetches a file they share: that does not take up a download the user paused.
    server.serve(body, as: layer.digest, limit: body.count / 2)
    await BackgroundDownloads.shared.start([server.request(layer.digest)])
    found = await listed()
    XCTAssertEqual(found?.isActive, false)
    await BackgroundDownloads.shared.pause("other", keys: [layer.digest])

    // Begun by a version that recorded no sizes.
    let record = LocalModelStore.directory(for: ref).appending(path: LocalModelStore.pullRecordName)
    let current = try Data(contentsOf: record)
    try JSONEncoder().encode(Array(try JSONDecoder().decode([String: Int64].self, from: current).keys)).write(to: record)
    found = await listed()
    XCTAssertEqual(found?.total, 0)
    XCTAssertGreaterThan(try XCTUnwrap(found).completed, layer.size / 2)
    try current.write(to: record)

    // Resumed, and closed again once everything was in: only the install is left, and it needs nobody.
    server.serve(body, as: layer.digest, limit: -1)
    let resumed = Task { try await LocalModelStore.pull(ref) { _, _ in } }
    await eventually("it runs again") { server.openKeys == [layer.digest] }
    resumed.cancel()
    _ = await resumed.result
    found = await listed()
    XCTAssertEqual(found?.isActive, true, "a small file stops with the app, so it goes on with the app")
    let old = try Data(contentsOf: record)
    try JSONEncoder().encode(["sha256:large-and-gone": 5_000_000]).write(to: record)
    found = await listed()
    XCTAssertEqual(found?.isActive, false, "nothing transfers")
    try old.write(to: record)
    try body.write(to: BackgroundDownloads.stagedFile(for: layer.digest))
    found = await listed()
    XCTAssertEqual(found, entry(total, of: total, isActive: true))
    // Unless that already ended with the app: it may be what ended it, and would again at every launch.
    let directory = LocalModelStore.directory(for: ref)
    InstallOptimizer.State.begin(in: directory, isFullPrecision: true)
    found = await listed()
    XCTAssertEqual(found, entry(total, of: total, isActive: false))
    InstallOptimizer.State.clear(in: directory)

    _ = try await LocalModelStore.pull(ref) { _, _ in }
    found = await listed()
    XCTAssertNil(found)
  }

  func testALaunchSweepsOnlyWhatNoDownloadWants() async throws {
    let server = try BlobServer()
    defer { server.stop() }
    try? FileManager.default.removeItem(at: LocalModelStore.root)
    let shared = BackgroundDownloads.shared
    func key(_ digit: String) -> String { "sha256:" + String(repeating: digit, count: 64) }
    func exists(_ url: URL) -> Bool { FileManager.default.fileExists(atPath: url.path) }
    let (ref, layer, body, pull) = try await pullStoppedHalfway("swept:latest", server)
    pull.cancel()
    await LocalModelStore.pause(ref)
    _ = await pull.result
    let resumable = BackgroundDownloads.partialFile(for: layer.digest)
    XCTAssertTrue(exists(resumable))

    let orphans = [BackgroundDownloads.stagedFile(for: key("a")), BackgroundDownloads.partialFile(for: key("b"))]
    // Of a pull that has begun but is in no record, of a transfer nobody waits for, and one still being written.
    let begun = BackgroundDownloads.stagedFile(for: key("c"))
    let transferring = BackgroundDownloads.partialFile(for: key("d"))
    let unnamed = BackgroundDownloads.stagingDirectory.appending(path: ".dat.nosync")
    for file in orphans + [begun, unnamed] { try Data("x".utf8).write(to: file) }
    _ = await shared.begin("begun", keys: [key("c")]) { _, _ in }
    server.serve(body, as: key("d"), limit: -1)
    await shared.start([server.request(key("d"))])
    try Data("x".utf8).write(to: transferring)

    // A model with a record that is unreadable: its files cannot be told from the orphans.
    let folder = LocalModelStore.directory(for: try ModelReference("unreadable:latest"))
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    for name in [LocalModelStore.pullRecordName, "quock-installed.json"] {
      let unreadable = folder.appending(path: name)
      try Data("{".utf8).write(to: unreadable)
      _ = await LocalModelStore.unfinished()
      XCTAssertTrue((orphans + [begun, unnamed, transferring, resumable]).allSatisfy(exists), name)
      try FileManager.default.removeItem(at: unreadable)
    }

    // The folder that is left has neither: an app killed while removing the model, or a pull that has just made it.
    try Data("x".utf8).write(to: folder.appending(path: "model-00001.safetensors"))
    _ = await LocalModelStore.unfinished()
    XCTAssertFalse(orphans.contains(where: exists))
    XCTAssertTrue([begun, unnamed, transferring, resumable].allSatisfy(exists))

    // The paused download goes on from the byte it had.
    shared.end("begun")
    await shared.pause("nobody", keys: [key("d")])
    server.serve(body, as: layer.digest)
    await shared.start([server.request(layer.digest)])
    _ = try await LocalModelStore.pull(ref) { _, _ in }
    XCTAssertEqual(server.resumeOffset(of: layer.digest), body.count / 2)
    try FileManager.default.removeItem(at: LocalModelStore.root)
  }

  func testACancelBeforeTheFirstFileLeavesNothing() async throws {
    let ref = try await publish("early:latest")
    let directory = LocalModelStore.directory(for: ref)
    try? FileManager.default.removeItem(at: directory)
    let manifest = try await OllamaRegistry.manifest(for: ref)
    FakeRegistry.unanswered = try XCTUnwrap(manifest.configDigest)
    let pull = Task { try await LocalModelStore.pull(ref) { _, _ in } }
    await eventually("it asks for the config") { FakeRegistry.isWaiting }
    pull.cancel()
    try await LocalModelStore.remove(ref)
    _ = await pull.result
    XCTAssertFalse(FileManager.default.fileExists(atPath: directory.path))
  }

  // The inspection asks for dozens of small files first: an app closed amid them must still list the download.
  func testADownloadIsListedWhileItsBuildIsStillInspected() async throws {
    let ref = try await publish("asked:latest", served: ["asked": true])
    let directory = LocalModelStore.directory(for: ref)
    try? FileManager.default.removeItem(at: directory)
    let layers = OllamaRegistry.neededLayers(of: try await OllamaRegistry.manifest(for: ref))
    FakeRegistry.unanswered = try XCTUnwrap(layers.first { $0.name == "config.json" }).digest
    let pull = Task { try await LocalModelStore.pull(ref) { _, _ in } }
    await eventually("the inspection asks for the config") { FakeRegistry.isWaiting }
    let found = await LocalModelStore.unfinished().first { $0.reference == ref.display }
    XCTAssertEqual(found?.total, layers.reduce(Int64(0)) { $0 + $1.size })

    pull.cancel()
    _ = await pull.result
    await LocalModelStore.pause(ref)
    let paused = await LocalModelStore.unfinished().first { $0.reference == ref.display }
    XCTAssertEqual(paused?.isActive, false)

    try await LocalModelStore.remove(ref)
    XCTAssertFalse(FileManager.default.fileExists(atPath: directory.path))
  }

  // The transfers can take seconds to stop, and the app can be closed in them.
  func testACancelledDownloadIsGoneBeforeItsTransfersStop() async throws {
    let server = try BlobServer()
    defer { server.stop() }
    // Other tests leave downloads that would want the same files.
    try? FileManager.default.removeItem(at: LocalModelStore.root)
    let (ref, layer, body, pull) = try await pullStoppedHalfway("closed:latest", server)
    let staged = BackgroundDownloads.stagedFile(for: layer.digest)
    try body.write(to: staged)
    let reports = DispatchSemaphore(value: 0)
    BackgroundDownloads.shared.session.delegateQueue.addOperation { _ = reports.wait(timeout: .now() + 8) }
    pull.cancel()
    let isOver = ByteCounts()
    let removal = Task {
      try await LocalModelStore.remove(ref)
      isOver.add(1)
    }
    await eventually("nothing is left to list") {
      !FileManager.default.fileExists(
        atPath: LocalModelStore.directory(for: ref).appending(path: LocalModelStore.pullRecordName).path)
        && !FileManager.default.fileExists(atPath: staged.path)
    }
    XCTAssertEqual(isOver.all, [], "the transfer has not stopped yet")
    reports.signal()
    try await removal.value
    _ = await pull.result
    XCTAssertFalse(FileManager.default.fileExists(atPath: LocalModelStore.directory(for: ref).path))
    XCTAssertEqual(try FileManager.default.contentsOfDirectory(atPath: BackgroundDownloads.stagingDirectory.path), [])
  }

  // Cancel can land while the pull is still queuing: what it queued after the removal looked is in no record.
  func testWhatARemovedPullStillHadGoes() async throws {
    let server = try BlobServer()
    defer { server.stop() }
    try? FileManager.default.removeItem(at: LocalModelStore.root)
    let (ref, _, _, pull) = try await pullStoppedHalfway("removed:latest", server)
    // The pull may still be finishing its last small file there, which makes a first try fail.
    await eventually("its folder goes") {
      try? FileManager.default.removeItem(at: LocalModelStore.directory(for: ref))
      return !FileManager.default.fileExists(atPath: LocalModelStore.directory(for: ref).path)
    }
    pull.cancel()
    _ = await pull.result
    await eventually("it stops") { server.openKeys.isEmpty }
    XCTAssertEqual(try FileManager.default.contentsOfDirectory(atPath: BackgroundDownloads.stagingDirectory.path), [])
  }

  func testAFailedPullLeavesItsOtherTransfersRunning() async throws {
    let server = try BlobServer()
    defer { server.stop() }
    let ref = try await publish("failed:latest")
    try? FileManager.default.removeItem(at: LocalModelStore.root)
    try await stage(ref)
    let layers = OllamaRegistry.neededLayers(of: try await OllamaRegistry.manifest(for: ref))
    let big = try XCTUnwrap(layers.max { $0.size < $1.size })
    let refused = try XCTUnwrap(layers.last { $0.digest != big.digest })
    for layer in [big, refused] { try FileManager.default.removeItem(at: BackgroundDownloads.stagedFile(for: layer.digest)) }
    let body = try XCTUnwrap(FakeRegistry.bodies["blobs/" + big.digest])
    server.serve(body, as: big.digest, limit: body.count / 2)
    await BackgroundDownloads.shared.start([server.request(big.digest)])
    await eventually("half of it arrives") {
      await BackgroundDownloads.shared.held([big.digest]).received[big.digest] == Int64(body.count / 2)
    }
    QuickRegistry.start(isSilent: false, failures: [.refused(404, retryAfter: nil)])
    do {
      _ = try await LocalModelStore.pull(ref) { _, _ in }
      XCTFail("installed")
    } catch OllamaRegistryError.http(404, _, _) {}
    let found = await LocalModelStore.unfinished().first { $0.reference == ref.display }
    XCTAssertEqual(found?.isActive, true)
    XCTAssertEqual(server.openKeys, [big.digest])

    await LocalModelStore.pause(ref)
    await eventually("a pause still stops it") { server.openKeys.isEmpty }
    XCTAssertTrue(FileManager.default.fileExists(atPath: BackgroundDownloads.partialFile(for: big.digest).path))
    try await LocalModelStore.remove(ref)
  }

  // Arrived whole after a resume, then no way to put it in place: fetching it all again would end the same.
  func testAResumedFileThatCannotBePlacedIsNotFetchedAgain() async throws {
    let server = try BlobServer()
    defer { server.stop() }
    let (ref, layer, body, pull) = try await pullStoppedHalfway("unplaced:latest", server)
    pull.cancel()
    _ = await pull.result
    XCTAssertTrue(FileManager.default.fileExists(atPath: BackgroundDownloads.partialFile(for: layer.digest).path))
    server.serve(body, as: layer.digest)
    let directory = LocalModelStore.directory(for: ref)
    try FileManager.default.setAttributes([.posixPermissions: 0o555], ofItemAtPath: directory.path)
    let result: Result<InstalledModel, Error>
    do { result = .success(try await LocalModelStore.pull(ref) { _, _ in }) } catch { result = .failure(error) }
    try FileManager.default.setAttributes([.posixPermissions: 0o755], ofItemAtPath: directory.path)
    XCTAssertThrowsError(try result.get()) { XCTAssertEqual(($0 as NSError).domain, NSCocoaErrorDomain, "\($0)") }
    XCTAssertEqual(server.resumeOffset(of: layer.digest), body.count / 2)
    XCTAssertEqual(QuickRegistry.asked, [], "from the start")
    try await LocalModelStore.remove(ref)
  }

  // Everything staged but one small file, whose requests fail in turn; the pull is ended after `limit` if it goes on.
  private func pullOneFile(_ failures: [QuickRegistry.Failure], limit: TimeInterval = 5) async throws -> Result<InstalledModel, Error> {
    let ref = try await publish("retried:latest")
    try? FileManager.default.removeItem(at: LocalModelStore.root)
    try await stage(ref, skipping: 1)
    LocalModelStore.retryBaseDelay = 0.01
    defer { LocalModelStore.retryBaseDelay = 1 }
    QuickRegistry.start(isSilent: false, failures: failures)
    let pull = Task { try await LocalModelStore.pull(ref) { _, _ in } }
    let end = Task {
      try await Task.sleep(for: .seconds(limit))
      pull.cancel()
    }
    defer { end.cancel() }
    return await pull.result
  }

  func testASmallFileOutlivesAChangeOfNetwork() async throws {
    for code in [URLError.cannotFindHost, .secureConnectionFailed, .networkConnectionLost] {
      let result = try await pullOneFile([.error(code)])
      XCTAssertNoThrow(try result.get(), "\(code)")
      XCTAssertEqual(QuickRegistry.asked.count, 2)
    }
  }

  func testARegistryThatKeepsRefusingIsNotAskedForEver() async throws {
    for failure in [QuickRegistry.Failure.refused(429, retryAfter: nil), .refused(503, retryAfter: nil), .damaged] {
      let result = try await pullOneFile(Array(repeating: failure, count: 1000), limit: 2)
      XCTAssertThrowsError(try result.get()) { XCTAssertTrue($0 is OllamaRegistryError, "\($0)") }
      XCTAssertEqual(QuickRegistry.asked.count, 4)
    }
  }

  func testTheRegistrySaysWhenToAskAgain() async throws {
    let began = Date()
    let result = try await pullOneFile([.refused(429, retryAfter: "1")])
    XCTAssertNoThrow(try result.get())
    XCTAssertGreaterThan(Date().timeIntervalSince(began), 1)
  }

  // Every file of this build is small. Killed or paused halfway, the next pull asks for the missing ones only.
  func testSmallFilesComeManyAtATimeAndAreNotAskedForTwice() async throws {
    let ref = try await publish("small:latest")
    try? FileManager.default.removeItem(at: LocalModelStore.directory(for: ref))
    try? FileManager.default.removeItem(at: BackgroundDownloads.stagingDirectory)
    let layers = OllamaRegistry.neededLayers(of: try await OllamaRegistry.manifest(for: ref))
    let total = layers.reduce(Int64(0)) { $0 + $1.size }
    XCTAssertGreaterThan(layers.count, 20)
    let shared = BackgroundDownloads.shared
    func listed() async -> UnfinishedPull? { await LocalModelStore.unfinished().first { $0.reference == ref.display } }

    // Four are in, and the rest hangs.
    let early = layers.prefix(4)
    try await stage(ref)
    for layer in layers.dropFirst(4) { try FileManager.default.removeItem(at: BackgroundDownloads.stagedFile(for: layer.digest)) }
    QuickRegistry.start(isSilent: true)
    let held = early.reduce(Int64(0)) { $0 + $1.size }
    for isPaused in [false, true] {
      let counts = ByteCounts()
      let pull = Task { try await LocalModelStore.pull(ref) { completed, _ in counts.add(completed) } }
      await eventually("sixteen at once") { await shared.quickSession.allTasks.count == 16 }
      let inDaemon = await shared.session.allTasks.count
      XCTAssertEqual(inDaemon, 0)
      XCTAssertEqual(counts.all.last, held)
      pull.cancel()
      if isPaused { await LocalModelStore.pause(ref) }
      _ = await pull.result
      let left = await shared.quickSession.allTasks.filter { $0.state == .running }.count
      XCTAssertEqual(left, 0)
      let found = await listed()
      XCTAssertEqual(
        found, UnfinishedPull(reference: ref.display, completed: held, total: total, isActive: !isPaused),
        "with only small files missing it goes on by itself, unless paused")
    }

    QuickRegistry.start(isSilent: false)
    let counts = ByteCounts()
    _ = try await LocalModelStore.pull(ref) { completed, _ in counts.add(completed) }
    XCTAssertEqual(counts.all.first, held)
    XCTAssertEqual(counts.all, counts.all.sorted())
    XCTAssertEqual(counts.all.last, total)
    XCTAssertEqual(QuickRegistry.asked.filter { digest in early.contains { $0.digest == digest } }, [])
    XCTAssertEqual(QuickRegistry.asked.count, layers.count - early.count)
    XCTAssertEqual(try FileManager.default.contentsOfDirectory(atPath: BackgroundDownloads.stagingDirectory.path), [])
  }

  func testATransferCancelledFromElsewhereIsTakenUpAgain() async throws {
    let server = try BlobServer()
    defer { server.stop() }
    let (ref, layer, body, pull) = try await pullStoppedHalfway("cancelled:latest", server)
    server.serve(body, as: layer.digest)
    for case let task as URLSessionDownloadTask in await BackgroundDownloads.shared.session.allTasks { task.cancel { _ in } }
    _ = try await pull.value
    XCTAssertNotNil(LocalModelStore.installed(ref))
    XCTAssertEqual(server.resumeOffset(of: layer.digest), body.count / 2)
  }

  // Nearly full, with most of the model in: a resume needs room for the rest only.
  func testAResumeNeedsRoomForWhatIsMissingOnly() async throws {
    let server = try BlobServer()
    defer { server.stop() }
    let ref = try await publish("roomy:latest")
    let directory = LocalModelStore.directory(for: ref)
    try? FileManager.default.removeItem(at: directory)
    try? FileManager.default.removeItem(at: BackgroundDownloads.stagingDirectory)
    let key = "roomy/manifests/latest"
    var manifest = try XCTUnwrap(
      JSONSerialization.jsonObject(with: try XCTUnwrap(FakeRegistry.bodies[key])) as? [String: Any])
    var layers = try XCTUnwrap(manifest["layers"] as? [[String: Any]])
    let index = try XCTUnwrap(layers.firstIndex { $0["name"] as? String == "tokenizer_config.json" })
    let digest = try XCTUnwrap(layers[index]["digest"] as? String)
    let free = try XCTUnwrap(LocalModelStore.availableDiskBytes(at: FileManager.default.temporaryDirectory))
    try await stage(ref)
    try FileManager.default.removeItem(at: BackgroundDownloads.stagedFile(for: digest))
    server.serve(Data(), as: digest, limit: -1)
    await BackgroundDownloads.shared.start([server.request(digest)])

    // One file against most of this disk, as much of it in as its partial says. Its copy needs its whole size again.
    let (fits, tooLarge) = (free / 10 * 7, free / 10 * 11)
    for (size, kept, isRefused) in [(fits, fits - 1000, false), (fits, 0, true), (tooLarge, tooLarge, true)] {
      layers[index]["size"] = size
      manifest["layers"] = layers
      FakeRegistry.bodies[key] = try JSONSerialization.data(withJSONObject: manifest)
      try PropertyListSerialization.data(
        fromPropertyList: ["bytes": kept, "resumeData": Data()], format: .binary, options: 0
      ).write(to: BackgroundDownloads.partialFile(for: digest))
      // An app killed while copying it into place left this.
      let halfWritten = directory.appending(path: "tokenizer_config.json")
      try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
      try Data(count: 1000).write(to: halfWritten)
      let pull = Task { try await LocalModelStore.pull(ref) { _, _ in } }
      if !isRefused {
        await eventually("it goes on") {
          let names = (try? FileManager.default.contentsOfDirectory(atPath: directory.path)) ?? []
          return names.contains("config.json")
        }
        pull.cancel()
      }
      do {
        _ = try await pull.value
        XCTFail("installed")
      } catch {
        if case LocalModelStoreError.insufficientSpace = error { XCTAssertTrue(isRefused) } else { XCTAssertFalse(isRefused) }
      }
      XCTAssertFalse(FileManager.default.fileExists(atPath: halfWritten.path))
      XCTAssertTrue(FileManager.default.fileExists(atPath: directory.appending(path: "config.json").path))
    }
    try await LocalModelStore.remove(ref)
  }

  func testACopyThatFailsHalfwayLeavesNothing() throws {
    let folder = try temporaryDirectory()
    let (source, destination) = (folder.appending(path: "source"), folder.appending(path: "destination"))
    let header = Data(#"{"a":{"dtype":"U8","shape":[4194304],"data_offsets":[0,4194304]}}"#.utf8)
    var length = UInt64(header.count).littleEndian
    try (Data(bytes: &length, count: 8) + header + Data(count: 4 << 20)).write(to: source)
    // The system refuses to write past this size, as it does on a full disk.
    var limit = rlimit()
    getrlimit(RLIMIT_FSIZE, &limit)
    let handler = signal(SIGXFSZ, SIG_IGN)
    var low = rlimit(rlim_cur: 2 << 20, rlim_max: limit.rlim_max)
    XCTAssertEqual(setrlimit(RLIMIT_FSIZE, &low), 0)
    XCTAssertThrowsError(try OllamaRegistry.rewriteTensorHeader(from: source, to: destination))
    setrlimit(RLIMIT_FSIZE, &limit)
    signal(SIGXFSZ, handler)
    XCTAssertFalse(FileManager.default.fileExists(atPath: destination.path))
    try OllamaRegistry.rewriteTensorHeader(from: source, to: destination)
    XCTAssertTrue(FileManager.default.fileExists(atPath: destination.path))
  }

  func testADiskThatFillsUpIsReportedAsSuch() async throws {
    let ref = try await publish("full:latest")
    let posix = NSError(domain: NSPOSIXErrorDomain, code: Int(ENOSPC))
    FakeRegistry.mode = .error(NSError(domain: NSCocoaErrorDomain, code: 512, userInfo: [NSUnderlyingErrorKey: posix]))
    do {
      _ = try await LocalModelStore.pull(ref) { _, _ in }
      XCTFail("installed")
    } catch LocalModelStoreError.diskFull {}
    XCTAssertTrue(LocalModelStore.isDiskFull(NSError(domain: NSCocoaErrorDomain, code: NSFileWriteOutOfSpaceError)))
    XCTAssertFalse(LocalModelStore.isDiskFull(URLError(.networkConnectionLost)))
  }

  // Its record is all that names the old build's files: overwritten, they transfer and stay in staging for good.
  func testWhatOnlyAReplacedBuildNeededGoes() async throws {
    let server = try BlobServer()
    defer { server.stop() }
    let ref = try await publish("republished:latest")
    let directory = LocalModelStore.directory(for: ref)
    let paused = LocalModelStore.directory(for: try ModelReference("neighbour:latest"))
    defer { try? FileManager.default.removeItem(at: paused) }
    try? FileManager.default.removeItem(at: directory)
    for (folder, digests) in [
      (directory, ["old-staged", "old-running", "old-shared-by-one", "old-installed-0123"]),
      (paused, ["old-shared-by-one", "old-installed-0123"]),
    ] {
      try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
      try JSONEncoder().encode(digests).write(to: folder.appending(path: LocalModelStore.pullRecordName))
    }
    try Data().write(to: paused.appending(path: ".model-00001.safetensors.stalled-0123"))
    try await stage(ref)
    for key in ["old-staged", "old-shared-by-one", "old-installed-0123"] { try Data(key.utf8).write(to: BackgroundDownloads.stagedFile(for: key)) }
    server.serve(Data(count: 300_000), as: "old-running", limit: 100_000)
    await BackgroundDownloads.shared.start([server.request("old-running")])
    await eventually("it runs") { server.openKeys == ["old-running"] }

    _ = try await LocalModelStore.pull(ref) { _, _ in }
    await eventually("the old build's transfer stops") { server.openKeys.isEmpty }
    let left = try FileManager.default.contentsOfDirectory(atPath: BackgroundDownloads.stagingDirectory.path)
    XCTAssertEqual(left.filter { $0.hasPrefix("old-") }, ["old-shared-by-one"])

    // The same when a model is removed.
    try JSONEncoder().encode(["old-shared-by-one"]).write(to: directory.appending(path: LocalModelStore.pullRecordName))
    try await LocalModelStore.remove(ref)
    XCTAssertTrue(FileManager.default.fileExists(atPath: BackgroundDownloads.stagedFile(for: "old-shared-by-one").path))
    try FileManager.default.removeItem(at: BackgroundDownloads.stagedFile(for: "old-shared-by-one"))
  }

  // Two sizes of a family have the same tokenizer, and Gemma's two over a thousand files.
  func testTwoModelsDownloadedAtOnceShareAFile() async throws {
    let server = try BlobServer()
    defer { server.stop() }
    let (first, layer, body, pull) = try await pullStoppedHalfway("shared:one", server)
    let second = try await publish("shared:two")
    try? FileManager.default.removeItem(at: LocalModelStore.directory(for: second))
    try await stage(second)
    try FileManager.default.removeItem(at: BackgroundDownloads.stagedFile(for: layer.digest))
    let counts = ByteCounts()
    let other = Task { try await LocalModelStore.pull(second) { completed, _ in counts.add(completed) } }
    let total = OllamaRegistry.neededLayers(of: try await OllamaRegistry.manifest(for: second)).reduce(Int64(0)) { $0 + $1.size }
    await eventually("both wait for it") { counts.all.last == total - layer.size + Int64(body.count / 2) }

    // Once one is done with its copy the other asks again, here and not at the registry.
    let again = Task {
      while !Task.isCancelled {
        await BackgroundDownloads.shared.start([server.request(layer.digest)])
        await Task.yield()
      }
    }
    server.serve(body, as: layer.digest)
    for case let task as URLSessionDownloadTask in await BackgroundDownloads.shared.session.allTasks { task.cancel { _ in } }
    let ends = Task { _ = try await (pull.value, other.value) }
    await eventually("both are installed") {
      LocalModelStore.installed(first) != nil && LocalModelStore.installed(second) != nil
    }
    again.cancel()
    ends.cancel()
    pull.cancel()
    other.cancel()
  }

  // Pause while a large file is being hashed: the pull itself ends only after that.
  func testAPauseStopsTheTransfersBeforeThePullEnds() async throws {
    let server = try BlobServer()
    defer { server.stop() }
    let (ref, layer, _, pull) = try await pullStoppedHalfway("hashing:latest", server)
    await LocalModelStore.pause(ref)
    XCTAssertTrue(FileManager.default.fileExists(atPath: BackgroundDownloads.partialFile(for: layer.digest).path))
    await eventually("the server sees it go") { server.openKeys.isEmpty }
    pull.cancel()
    let result = await pull.result
    XCTAssertThrowsError(try result.get())
  }

  // One model has a shared file in place, the other is still fetching it: pausing that one stops it.
  func testAFinishedFileIsNotKeptGoingForThePullThatHasIt() async throws {
    let server = try BlobServer()
    defer { server.stop() }
    var (ref, big, _, pull) = try await pullStoppedHalfway("finished:latest", server)
    let layers = OllamaRegistry.neededLayers(of: try await OllamaRegistry.manifest(for: ref))
    let shared = try XCTUnwrap(layers.first { $0.digest != big.digest }).digest
    // Right after it was installed, then in a later run that finds it so.
    for isLaterRun in [false, true] {
      if isLaterRun {
        pull.cancel()
        _ = await pull.result
        let counts = ByteCounts()
        pull = Task { try await LocalModelStore.pull(ref) { completed, _ in counts.add(completed) } }
        await eventually("it runs again") { !counts.all.isEmpty && server.openKeys == [big.digest] }
        XCTAssertEqual(counts.all, counts.all.sorted())
      }
      await eventually("it is done with the file") {
        let names = try? FileManager.default.contentsOfDirectory(atPath: LocalModelStore.directory(for: ref).path)
        return names?.contains { $0.hasSuffix(shared.suffix(12)) } == true
          && !FileManager.default.fileExists(atPath: BackgroundDownloads.stagedFile(for: shared).path)
      }
      server.serve(Data(count: 300_000), as: shared, limit: 100_000)
      _ = await BackgroundDownloads.shared.begin("other", keys: [shared]) { _, _ in }
      await BackgroundDownloads.shared.start([server.request(shared)])
      await eventually("the other model fetches it") { server.openKeys == [big.digest, shared] }
      await BackgroundDownloads.shared.pause("other", keys: [])
      BackgroundDownloads.shared.end("other")
      await eventually("it stops") { server.openKeys == [big.digest] }
      try? FileManager.default.removeItem(at: BackgroundDownloads.partialFile(for: shared))
    }
    pull.cancel()
    _ = await pull.result
    // The other tests' models have the same files.
    try await LocalModelStore.remove(ref)
  }

  // What the phone showed: paused, resumed, and stuck at 1 MB while hundreds of files arrived that nobody waited for.
  func testAPausedPullStopsAndCarriesOnFromTheSameCount() async throws {
    for isPausedByAnOlderVersion in [false, true] { try await pauseAndResume(isPausedByAnOlderVersion) }
  }

  private func pauseAndResume(_ isPausedByAnOlderVersion: Bool) async throws {
    let ref = try await publish("paused:latest")
    try? FileManager.default.removeItem(at: LocalModelStore.directory(for: ref))
    try? FileManager.default.removeItem(at: BackgroundDownloads.stagingDirectory)
    let server = try BlobServer()
    defer { server.stop() }
    let layers = OllamaRegistry.neededLayers(of: try await OllamaRegistry.manifest(for: ref))
    let total = layers.reduce(Int64(0)) { $0 + $1.size }
    // The first four never answer, and the largest of the others comes in part, once the rest is there.
    let big = try XCTUnwrap(layers.dropFirst(4).max { $0.size < $1.size })
    let part = 100_000
    for (index, layer) in layers.enumerated() {
      let body = try XCTUnwrap(FakeRegistry.bodies["blobs/" + layer.digest])
      server.serve(body, as: layer.digest, limit: index < 4 || layer.digest == big.digest ? -1 : nil)
    }
    // Already on their way when the pull asks, so it takes them as its own and never calls the registry.
    await BackgroundDownloads.shared.start(layers.map { server.request($0.digest) })
    let rest = layers.dropFirst(4).filter { $0.digest != big.digest }
    await eventually("the rest is in") {
      rest.allSatisfy { FileManager.default.fileExists(atPath: BackgroundDownloads.stagedFile(for: $0.digest).path) }
    }
    let before = ByteCounts()
    let pull = Task { try await LocalModelStore.pull(ref) { completed, _ in before.add(completed) } }
    let expected = total - layers.prefix(4).reduce(Int64(0)) { $0 + $1.size } - big.size + Int64(part)
    await eventually("what was in is counted") { before.all.last == expected - Int64(part) }
    try await Task.sleep(nanoseconds: 300_000_000)
    server.serve(try XCTUnwrap(FakeRegistry.bodies["blobs/" + big.digest]), as: big.digest, limit: part)
    await eventually("and what arrives, though nobody waits for it") { before.all.last == expected }

    pull.cancel()
    let result = await pull.result
    XCTAssertThrowsError(try result.get())
    let left = await BackgroundDownloads.shared.session.allTasks.filter { $0.state == .running }
    XCTAssertEqual(left, [], "the pull ends once nothing transfers")
    await eventually("the server sees them go") { server.openKeys.isEmpty }

    for layer in layers { server.serve(try XCTUnwrap(FakeRegistry.bodies["blobs/" + layer.digest]), as: layer.digest) }
    // Only what kept nothing: the rest is the pull's own to resume, at the address its resume data holds.
    let kept = layers.filter { FileManager.default.fileExists(atPath: BackgroundDownloads.partialFile(for: $0.digest).path) }
    XCTAssertEqual(kept.map(\.digest), [big.digest])
    // Nor what the first run put in place meanwhile, which no pull asks for again.
    let names = try FileManager.default.contentsOfDirectory(atPath: LocalModelStore.directory(for: ref).path)
    let missing = layers.filter { layer in !names.contains { $0.hasSuffix("." + layer.digest.suffix(12)) } }
    await BackgroundDownloads.shared.start(missing.filter { $0.digest != big.digest }.map { server.request($0.digest) })
    if isPausedByAnOlderVersion {
      let partial = BackgroundDownloads.partialFile(for: big.digest)
      let saved = try PropertyListSerialization.propertyList(from: Data(contentsOf: partial), format: nil) as? [String: Any]
      let tensors = layers.filter { $0.mediaType.hasSuffix(".tensor") }
      let index = try XCTUnwrap(tensors.firstIndex { $0.digest == big.digest }) + 1
      let old = String(format: ".model-%05d.safetensors.", index) + big.digest.suffix(12) + ".resume"
      try XCTUnwrap(saved?["resumeData"] as? Data).write(to: LocalModelStore.directory(for: ref).appending(path: old))
      try FileManager.default.removeItem(at: partial)
    }
    let after = ByteCounts()
    _ = try await LocalModelStore.pull(ref) { completed, _ in after.add(completed) }
    XCTAssertGreaterThanOrEqual(try XCTUnwrap(after.all.first), expected - (isPausedByAnOlderVersion ? Int64(part) : 0))
    XCTAssertEqual(after.all, after.all.sorted())
    XCTAssertEqual(after.all.last, total)
    XCTAssertEqual(server.resumeOffset(of: big.digest), part)
    XCTAssertNotNil(LocalModelStore.installed(ref))
    XCTAssertEqual(try FileManager.default.contentsOfDirectory(atPath: BackgroundDownloads.stagingDirectory.path), [])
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

private func turns(_ count: Int, words: Int, system: String? = nil) -> [LocalTurn] {
  (system.map { [LocalTurn(role: "system", content: $0)] } ?? [])
    + (0 ..< count).map { index in
      LocalTurn(
        role: index % 2 == 0 ? "user" : "assistant",
        content: "\(index) " + Array(repeating: "w", count: words - 1).joined(separator: " "))
    }
}

final class ContextFitTests: XCTestCase {
  // One token a word, numbered by the turn, so a prompt says which turns it holds.
  private func fit(
    _ turns: [LocalTurn], keeping kept: Int = 1, context: Int = 1000, maxTokens: Int = 2048, previous: HistoryCut? = nil
  ) async throws -> ContextFit {
    try await ContextFit.fit(turns, keeping: kept, contextTokens: context, maxTokens: maxTokens, previous: previous) {
      $0.flatMap { turn in turn.content.split(separator: " ").map { Int($0) ?? -1 } }
    }
  }

  func testAChatThatFitsIsLeftWhole() async throws {
    let result = try await fit(turns(7, words: 100))
    XCTAssertEqual(result.turns.count, 7)
    XCTAssertNil(result.cut)
    XCTAssertFalse(result.isTooLong)
  }

  func testTheOldestTurnsGoAndTheSystemTextStays() async throws {
    let result = try await fit(turns(9, words: 100, system: "-2 memory"))
    XCTAssertEqual(result.turns.first?.role, "system")
    XCTAssertEqual(result.turns.dropFirst().first?.role, "user")
    XCTAssertEqual(result.turns.last?.content.hasPrefix("8 "), true)
    // Down to half the context, not just under the budget, or every later message would cut again.
    XCTAssertEqual(result.prompt.count, 302)
  }

  func testTheNextTurnCutsInTheSamePlace() async throws {
    let first = try await fit(turns(9, words: 100))
    let next = try await fit(turns(11, words: 100), previous: first.cut)
    XCTAssertTrue(next.prompt.starts(with: first.prompt))
    XCTAssertEqual(next.cut?.droppedTurns, first.cut?.droppedTurns)
    // Another chat, or this one shorter than when it was cut, is judged anew.
    let other = turns(9, words: 100).map { LocalTurn(role: $0.role, content: $0.content + " x") }
    let judged = try await fit(other, previous: first.cut)
    XCTAssertNotEqual(judged.cut?.head, first.cut?.head)
  }

  func testAContinuationKeepsItsQuestion() async throws {
    let chat = turns(5, words: 180)
    let held = try await fit(chat, keeping: 3)
    XCTAssertEqual(held.turns.map { $0.content.prefix(1) }, ["2", "3", "4"])
  }

  func testAMessageThatCannotFitIsTooLongAndKeepsTheCut() async throws {
    let first = try await fit(turns(9, words: 100))
    let book = turns(8, words: 100) + turns(1, words: 995)
    let result = try await fit(book, previous: first.cut)
    XCTAssertTrue(result.isTooLong)
    XCTAssertEqual(result.turns.count, 1)
    XCTAssertEqual(result.cut?.head, first.cut?.head)
  }

  func testStopEndsTheFitting() async throws {
    let task = Task {
      withUnsafeCurrentTask { $0?.cancel() }
      _ = try await fit(turns(9, words: 100))
    }
    do {
      try await task.value
      XCTFail("went on")
    } catch { XCTAssertTrue(error is CancellationError) }
  }
}

final class IdleTimerHoldTests: XCTestCase {
  @MainActor
  func testTheScreenMayLockAgainOnlyAfterTheLastReply() {
    for before in [false, true] {
      var isDisabled = before
      let hold = IdleTimerHold(isDisabled: { isDisabled }, setDisabled: { isDisabled = $0 })
      hold.begin()
      hold.begin()
      hold.end()
      XCTAssertTrue(isDisabled)
      hold.end()
      XCTAssertEqual(isDisabled, before)
      hold.end()
      XCTAssertEqual(isDisabled, before)
    }
  }

  @MainActor
  func testAPausedReplyLetsTheScreenLock() {
    var isDisabled = false
    let hold = IdleTimerHold(isDisabled: { isDisabled }, setDisabled: { isDisabled = $0 })
    hold.begin()
    hold.setActive(false)
    XCTAssertFalse(isDisabled)
    // A reply asked for or ended meanwhile changes nothing until the app is back.
    hold.begin()
    hold.end()
    XCTAssertFalse(isDisabled)
    hold.setActive(true)
    XCTAssertTrue(isDisabled)
    hold.end()
    XCTAssertFalse(isDisabled)
  }
}

final class IdleUnloadTests: XCTestCase {
  @MainActor
  func testAShortVisitToAnotherAppKeepsTheModel() async throws {
    let unloads = Recorder()
    var awake = 0
    let idle = IdleUnload(
      delay: 0.2,
      stayAwake: {
        awake += 1
        return { awake -= 1 }
      }, unload: { unloads.add("") })
    idle.enteredBackground()
    XCTAssertEqual(awake, 1)
    idle.willEnterForeground()
    try await Task.sleep(nanoseconds: 400_000_000)
    XCTAssertEqual(unloads.values.count, 0)
    idle.enteredBackground()
    try await Task.sleep(nanoseconds: 400_000_000)
    XCTAssertEqual(unloads.values.count, 1)
    // A background task left open gets the app killed.
    XCTAssertEqual(awake, 0)
  }
}

final class JobRegistryTests: XCTestCase {
  func testRemovingAModelStopsItsRepliesOnly() async throws {
    let registry = JobRegistry()
    func job(_ id: String, _ model: String) async throws -> Task<LocalStats, Error> {
      let task = Task<LocalStats, Error> {
        try await Task.sleep(nanoseconds: 300_000_000)
        return .stopped("complete")
      }
      await registry.add(id, try ModelReference(model), task)
      return task
    }
    let kept = try await job("1", "a:x")
    let stopped = try await job("2", "b:x")
    await registry.cancel(model: try ModelReference("b:x"))
    XCTAssertTrue(stopped.isCancelled)
    XCTAssertFalse(kept.isCancelled)
    let stats = try await kept.value
    XCTAssertEqual(stats.stopReason, "complete")
  }

  func testAStopThatArrivesBeforeItsReplyStillCounts() async throws {
    let registry = JobRegistry()
    await registry.cancel("1")
    let tasks = (0 ..< 2).map { _ in Task<LocalStats, Error> { .stopped("complete") } }
    await registry.add("1", try ModelReference("a:x"), tasks[0])
    await registry.add("2", try ModelReference("a:x"), tasks[1])
    XCTAssertTrue(tasks[0].isCancelled)
    XCTAssertFalse(tasks[1].isCancelled)
  }

  func testStopsThatCameTooLateDoNotPileUp() async throws {
    let registry = JobRegistry()
    await registry.cancel("late")
    for index in 0 ..< JobRegistry.stopsKept { await registry.cancel("\(index)") }
    let tasks = (0 ..< 2).map { _ in Task<LocalStats, Error> { .stopped("complete") } }
    await registry.add("late", try ModelReference("a:x"), tasks[0])
    await registry.add("0", try ModelReference("a:x"), tasks[1])
    XCTAssertFalse(tasks[0].isCancelled, "forgotten")
    XCTAssertTrue(tasks[1].isCancelled)
  }
}

private final class Recorder: @unchecked Sendable {
  private let lock = NSLock()
  private var stored: [String] = []
  var values: [String] { lock.withLock { stored } }
  @discardableResult
  func add(_ value: String) -> Int {
    lock.withLock {
      stored.append(value)
      return stored.count
    }
  }
}

// The whole engine on tiny models with one token a letter. The Gemma has random weights: what it says is noise, how it
// stops is not.
final class LocalEngineTests: XCTestCase {
  private static let letters = Array("abcdefghijklmnopqrstuvwxyz").map(String.init)
  private let engine = LocalEngine()

  override func setUp() {
    setenv("QUOCK_LLM_MODELS_DIR", storeOfThisRun.path, 1)
    ForegroundGate.shared.set(.active)
  }

  override func tearDown() async throws {
    ForegroundGate.shared.set(.active)
    await engine.unload()
  }

  private static let gemmaVocabulary =
    ["<unk>", "<eos>", "<|im_start|>", "\u{0120}", "?"] + letters + (31 ..< 64).map { "<x\($0)>" }

  // Its weights are zero, so every token is as likely as the others and the reply takes the first one left: the mark
  // that closes a reasoning block, wherever nothing keeps it out.
  private func installLFM3() throws -> ModelReference {
    let marks = ["</think>", "<think>"]
    let rest = ["<unk>", "<eos>", "<bos>", "<|im_start|>", "<|im_end|>", "\u{0120}", "\u{010A}"]
    let vocabulary = marks + Self.letters + rest + (marks.count + Self.letters.count + rest.count ..< 64).map { "<x\($0)>" }
    let configuration = try JSONDecoder().decode(
      LFM3Configuration.self, from: JSONSerialization.data(withJSONObject: AnswerOnlyTests.config))
    let weights = LFM3Model(configuration).parameters().flattened().map { ($0, MLXArray.zeros($1.shape, type: Float16.self)) }
    return try install(
      "lfm", AnswerOnlyTests.config, weights, vocabulary, template: try XCTUnwrap(ChatTemplates.template(forModelType: "lfm3")))
  }

  fileprivate func install(_ name: String) throws -> ModelReference {
    let config = try JSONSerialization.data(withJSONObject: FlashEmbeddingTests.gemmaConfig)
    let model = Gemma4Model(try JSONDecoder().decode(Gemma4Configuration.self, from: config))
    MLXRandom.seed(7)
    let weights = model.parameters().flattened().map { ($0, MLXRandom.normal($1.shape, scale: 0.05).asType(.bfloat16)) }
    return try install(
      name, FlashEmbeddingTests.gemmaConfig, weights, Self.gemmaVocabulary,
      template: "{% for m in messages %}<|im_start|>{{ m.role }} {{ m.content }} {% endfor %}<|im_start|>assistant ")
  }

  private func install(
    _ name: String, _ config: [String: Any], _ weights: [(String, MLXArray)], _ vocabulary: [String], template: String
  ) throws -> ModelReference {
    let ref = try ModelReference("test/\(name):\(UUID().uuidString.prefix(8).lowercased())")
    let dir = LocalModelStore.directory(for: ref)
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    try writeConfig(dir, config)
    try save(arrays: Dictionary(uniqueKeysWithValues: weights), url: dir.appending(path: "model-00001.safetensors"))

    let special = vocabulary.enumerated().filter { $1.hasPrefix("<") && !$1.hasPrefix("<x") }.map { id, text in
      ["id": id, "content": text, "special": true, "lstrip": false, "rstrip": false, "normalized": false,
        "single_word": false] as [String: Any]
    }
    try JSONSerialization.data(withJSONObject: [
      "version": "1.0", "added_tokens": special,
      "pre_tokenizer": ["type": "ByteLevel", "add_prefix_space": false, "trim_offsets": true, "use_regex": true],
      "decoder": ["type": "ByteLevel", "add_prefix_space": false, "trim_offsets": true, "use_regex": true],
      "model": [
        "type": "BPE", "unk_token": "<unk>", "merges": [String](),
        "vocab": Dictionary(uniqueKeysWithValues: vocabulary.enumerated().map { ($1, $0) }),
      ] as [String: Any],
    ] as [String: Any]).write(to: dir.appending(path: "tokenizer.json"))
    try JSONSerialization.data(withJSONObject: [
      "tokenizer_class": "Qwen2Tokenizer", "eos_token": "<eos>", "unk_token": "<unk>",
      "bos_token": vocabulary.contains("<bos>") ? "<bos>" : "<unk>", "chat_template": template,
    ]).write(to: dir.appending(path: "tokenizer_config.json"))
    try LocalModelStore.recordFileHashes(in: dir)
    let marker = InstalledModel(
      reference: ref.display, bytes: 1 << 20, installedAt: Date(), capabilities: nil, manifestDigest: nil, format: nil,
      residentBytes: nil)
    try JSONEncoder().encode(marker).write(to: dir.appending(path: "quock-installed.json"))
    return ref
  }

  private func reply(
    _ ref: ModelReference, _ turns: [LocalTurn] = [LocalTurn(role: "user", content: "hello there")], maxTokens: Int = 40,
    isAside: Bool = false, think: Bool = false, onEvent: @escaping @Sendable (LocalEvent) -> Void = { _ in }
  ) async throws -> LocalStats {
    try await engine.generate(
      ref, turns: turns, think: think, maxTokens: maxTokens, isAside: isAside, temperatureOverride: 0, onEvent: onEvent)
  }

  func testLFM3sReplyEndsAtTheMarkItWritesAfterItsAnswer() async throws {
    let said = Recorder()
    let stats = try await reply(try installLFM3()) { if case .content(let text) = $0 { said.add(text) } }
    XCTAssertEqual(stats.stopReason, "complete")
    XCTAssertEqual(said.values, ["a"])
  }

  func testLFM3sMarkEndsNothingWhileItReasons() async throws {
    let stats = try await reply(try installLFM3(), maxTokens: 9, think: true)
    XCTAssertEqual(stats.stopReason, "length")
  }

  func testLFM3sTemplateLaysOutTheWholeChat() async throws {
    let dir = LocalModelStore.directory(for: try installLFM3())
    let tokenizer = try await TransformersTokenizerLoader().load(from: dir)
    let turns = [("system", ""), ("system", "be brief"), ("user", "hello"), ("assistant", "hey"), ("user", "bye")]
    let messages: [[String: any Sendable]] = turns.map { ["role": $0, "content": $1] }
    let chat = """
      <bos><|im_start|>system
      be brief<|im_end|>
      <|im_start|>user
      hello<|im_end|>
      <|im_start|>assistant
      <think></think>hey<|im_end|>
      <|im_start|>user
      bye<|im_end|>
      <|im_start|>assistant
      <think>
      """
    for (isThinking, end) in [(true, ""), (false, "</think>")] {
      let tokens = try tokenizer.applyChatTemplate(
        messages: messages, tools: nil, additionalContext: ["enable_thinking": isThinking])
      XCTAssertEqual(tokenizer.decode(tokenIds: tokens, skipSpecialTokens: false), chat + end)
    }
  }

  func testAReplyAtItsTokenCapSaysSo() async throws {
    let stats = try await reply(try install("cap"))
    XCTAssertEqual(stats.stopReason, "length")
    XCTAssertEqual(stats.generatedTokens, 40)
  }

  func testAnInactiveAppHoldsTheReplyAndActiveResumesIt() async throws {
    let ref = try install("hold")
    // Long enough that the reply cannot be finished ahead of its reader before the app turns inactive.
    let whole = Recorder()
    _ = try await reply(ref, maxTokens: 1000) { if case .content(let text) = $0 { whole.add(text) } }
    let held = Recorder()
    let task = Task {
      try await reply(ref, maxTokens: 1000) {
        if case .content(let text) = $0, held.add(text) == 5 { ForegroundGate.shared.set(.inactive) }
      }
    }
    try await Task.sleep(nanoseconds: 400_000_000)
    let count = held.values.count
    XCTAssertGreaterThanOrEqual(count, 5)
    XCTAssertLessThan(count, whole.values.count)
    try await Task.sleep(nanoseconds: 300_000_000)
    XCTAssertEqual(held.values.count, count)
    ForegroundGate.shared.set(.active)
    let stats = try await task.value
    XCTAssertEqual(stats.stopReason, "length")
    XCTAssertEqual(held.values.joined(), whole.values.joined())
  }

  func testAShortTripToAnotherAppOnlyPausesTheReply() async throws {
    let ref = try install("away")
    let whole = Recorder()
    _ = try await reply(ref, maxTokens: 1000) { if case .content(let text) = $0 { whole.add(text) } }
    let paused = Recorder()
    let task = Task {
      try await reply(ref, maxTokens: 1000) {
        if case .content(let text) = $0, paused.add(text) == 5 {
          ForegroundGate.shared.set(.inactive)
          ForegroundGate.shared.set(.background)
        }
      }
    }
    try await Task.sleep(nanoseconds: 400_000_000)
    let count = paused.values.count
    XCTAssertLessThan(count, whole.values.count)
    try await Task.sleep(nanoseconds: 300_000_000)
    XCTAssertEqual(paused.values.count, count)
    ForegroundGate.shared.set(.active)
    let stats = try await task.value
    XCTAssertEqual(stats.stopReason, "length")
    XCTAssertEqual(paused.values.joined(), whole.values.joined())
  }

  func testAnAppLeftWhileTheModelLoadsEndsTheReplyBeforeItsPromptIsRead() async throws {
    let ref = try install("loading")
    let directory = LocalModelStore.directory(for: ref)
    let gate = directory.appending(path: "gate.bin")
    try Data().write(to: gate)
    try LocalModelStore.recordFileHashes(in: directory)
    // A pipe opens for reading only once someone writes to it, which holds the load for as long as the test needs.
    try FileManager.default.removeItem(at: gate)
    XCTAssertEqual(mkfifo(gate.path, 0o600), 0)
    let task = Task { try await reply(ref, maxTokens: 2) }
    try await Task.sleep(nanoseconds: 300_000_000)
    ForegroundGate.shared.set(.background)
    ForegroundGate.shared.endGrace()
    try FileHandle(forWritingTo: gate).close()
    let stats = try await task.value
    XCTAssertGreaterThan(stats.loadSeconds, 0)
    XCTAssertEqual(stats.stopReason, "inactive")
    XCTAssertEqual(stats.promptTokens, 0)
  }

  func testAHalfReplyIsLeftOpenForTheModelToGoOn() async throws {
    let ref = try install("resume")
    let question = LocalTurn(role: "user", content: "hello there")
    let asked = try await reply(ref, [question], maxTokens: 2)
    let half = LocalTurn(role: "assistant", content: "well")
    let resumed = try await reply(ref, [question, half], maxTokens: 2)
    // The opening of the reply and its own four letters: no end of turn, and nothing asked after it.
    XCTAssertEqual(resumed.promptTokens, asked.promptTokens + 4)
    // The chat before the reply is not read a second time, though the first part ended at its token cap.
    XCTAssertEqual(asked.stopReason, "length")
    XCTAssertGreaterThan(resumed.reusedTokens, 0)
  }

  func testACutCharacterIsNotKept() {
    XCTAssertEqual(LocalEngine.withoutCutCharacter("a boat \u{FFFD}\u{FFFD}"), "a boat ")
    XCTAssertEqual(LocalEngine.withoutCutCharacter("a boat ⛵️"), "a boat ⛵️")
  }

  func testAMemoryWarningEndsAHeldReply() async throws {
    let ref = try install("warned")
    let events = Recorder()
    let task = Task {
      try await reply(ref, maxTokens: 4000) { _ in if events.add("") == 1 { ForegroundGate.shared.set(.inactive) } }
    }
    try await Task.sleep(nanoseconds: 300_000_000)
    ForegroundGate.shared.set(.background)
    ForegroundGate.shared.endGrace()
    let stats = try await task.value
    XCTAssertEqual(stats.stopReason, "inactive")
  }

  func testTheBackgroundEndsAHeldReply() async throws {
    ForegroundGate.shared.grace = 0.2
    defer { ForegroundGate.shared.grace = ForegroundGate.defaultGrace }
    let ref = try install("background")
    let events = Recorder()
    let task = Task {
      try await reply(ref, maxTokens: 4000) { _ in if events.add("") == 1 { ForegroundGate.shared.set(.inactive) } }
    }
    try await Task.sleep(nanoseconds: 300_000_000)
    ForegroundGate.shared.set(.background)
    let stats = try await task.value
    XCTAssertEqual(stats.stopReason, "inactive")
    XCTAssertLessThan(stats.generatedTokens, 4000)
  }

  func testACancelledReplyIsNotComplete() async throws {
    let ref = try install("cancel")
    let task = Task {
      try await reply(ref, maxTokens: 4000) { _ in withUnsafeCurrentTask { $0?.cancel() } }
    }
    let stats = try await task.value
    XCTAssertEqual(stats.stopReason, "cancelled")
  }

  func testALongPromptStopsBetweenChunks() async throws {
    let model = Gemma4Model(
      try JSONDecoder().decode(
        Gemma4Configuration.self, from: JSONSerialization.data(withJSONObject: FlashEmbeddingTests.gemmaConfig)))
    let cache = try model.newCache(parameters: nil)
    var asked = 0
    let reason = try await LocalEngine.prefill(
      Array(repeating: 5, count: 3000), from: 0, to: 3000, into: cache, model: model
    ) {
      asked += 1
      return asked == 3 ? "cancelled" : nil
    }
    XCTAssertEqual(reason, "cancelled")
    XCTAssertEqual(cache.map(\.offset).max(), 1024)
  }

  func testALongChatDropsItsOldestTurnsAndAMessageTooLongIsRefused() async throws {
    let ref = try install("long")
    let chat = turns(9, words: 600, system: "notes")
    let stats = try await reply(ref, chat, maxTokens: 8)
    XCTAssertGreaterThan(stats.droppedTurns, 0)
    XCTAssertLessThanOrEqual(stats.promptTokens, 8192)
    let events = Recorder()
    let refused = try await reply(ref, turns(1, words: 5000)) { _ in events.add("") }
    XCTAssertEqual(refused.stopReason, "contextFull")
    XCTAssertTrue(events.values.isEmpty)
  }

  // The tiny Gemma's sliding layer holds 512 tokens, so it has dropped some of either prompt by its end.
  func testAChatPastTheSlidingWindowIsNotReadAgain() async throws {
    let ref = try install("window")
    let answer = Recorder()
    let question = turns(1, words: 600)
    let first = try await reply(ref, question) { if case .content(let text) = $0 { answer.add(text) } }
    XCTAssertGreaterThan(first.promptTokens, 1024)
    let chat = question + [
      LocalTurn(role: "assistant", content: answer.values.joined()), LocalTurn(role: "user", content: "and then"),
    ]
    // The title asked for after the first reply does not cost the chat its place.
    _ = try await reply(ref, [LocalTurn(role: "user", content: "name this")], isAside: true)
    let resumed = try await reply(ref, chat)
    XCTAssertGreaterThanOrEqual(resumed.reusedTokens, first.promptTokens - 1)
  }

  // Damage the loader trips over, in a file whose size and date still look right.
  func testAModelThatDoesNotLoadIsCheckedAgain() async throws {
    let ref = try install("damaged")
    let config = LocalModelStore.directory(for: ref).appending(path: "config.json")
    let date = Date(timeIntervalSince1970: 1_000_000)
    try FileManager.default.setAttributes([.modificationDate: date], ofItemAtPath: config.path)
    try LocalModelStore.verifyFiles(of: ref)
    try Data(repeating: 0, count: try Data(contentsOf: config).count).write(to: config)
    try FileManager.default.setAttributes([.modificationDate: date], ofItemAtPath: config.path)
    do {
      _ = try await reply(ref)
      XCTFail("loaded")
    } catch LocalModelStoreError.corrupted {}
  }

  // As if installed more than a week ago.
  private func makeFullReadDue(_ ref: ModelReference) throws {
    try LocalModelStore.recordFileHashes(
      in: LocalModelStore.directory(for: ref), now: Date() - LocalModelStore.fullCheckSeconds - 1)
  }

  // A damaged weight loads and answers; only the weekly read sees it.
  func testDamagedWeightsAreFoundByTheWeeklyRead() async throws {
    let ref = try install("silent")
    let weights = LocalModelStore.directory(for: ref).appending(path: "model-00001.safetensors")
    let date = Date(timeIntervalSince1970: 1_000_000)
    try FileManager.default.setAttributes([.modificationDate: date], ofItemAtPath: weights.path)
    try makeFullReadDue(ref)
    var bytes = try Data(contentsOf: weights)
    bytes[bytes.count - 1] ^= 1
    try bytes.write(to: weights)
    try FileManager.default.setAttributes([.modificationDate: date], ofItemAtPath: weights.path)
    let stats = try await reply(ref)
    XCTAssertEqual(stats.stopReason, "length")
    do {
      for _ in 0 ..< 50 {
        _ = try await reply(ref, maxTokens: 2)
        try await Task.sleep(nanoseconds: 50_000_000)
      }
      XCTFail("still trusted")
    } catch LocalModelStoreError.corrupted {}
  }

  func testAFailedWeeklyReadKeepsTheModel() async throws {
    let ref = try install("unreadable")
    let weights = LocalModelStore.directory(for: ref).appending(path: "model-00001.safetensors").path
    try makeFullReadDue(ref)
    // Loaded by now, so only the read after the reply meets it.
    _ = try await reply(ref) { _ in
      try? FileManager.default.setAttributes([.posixPermissions: 0], ofItemAtPath: weights)
    }
    try await Task.sleep(nanoseconds: 500_000_000)
    try FileManager.default.setAttributes([.posixPermissions: 0o644], ofItemAtPath: weights)
    let next = try await reply(ref)
    XCTAssertEqual(next.loadSeconds, 0)
  }

  // Large enough that its weekly read, due now, is still going when the next model loads; it takes no room on disk.
  private func installWithALongReadDue(_ name: String) throws -> (ref: ModelReference, filler: URL, record: URL) {
    let ref = try install(name)
    let dir = LocalModelStore.directory(for: ref)
    let filler = dir.appending(path: "filler.bin")
    XCTAssertTrue(FileManager.default.createFile(atPath: filler.path, contents: nil))
    let handle = try FileHandle(forWritingTo: filler)
    try handle.truncate(atOffset: 2 << 30)
    try handle.close()
    try makeFullReadDue(ref)
    return (ref, filler, dir.appending(path: LocalModelStore.verifiedName))
  }

  func testAReadDueDuringAnothersStartsByItself() async throws {
    let (first, filler, firstRecord) = try installWithALongReadDue("first")
    defer { try? FileManager.default.removeItem(at: filler) }
    let second = try install("second")
    try makeFullReadDue(second)
    let record = LocalModelStore.directory(for: second).appending(path: LocalModelStore.verifiedName)
    let (firstBefore, before) = (try Data(contentsOf: firstRecord), try Data(contentsOf: record))
    _ = try await reply(first, maxTokens: 2)
    _ = try await reply(second, maxTokens: 2)
    XCTAssertEqual(try Data(contentsOf: firstRecord), firstBefore, "the first read is still going")
    for _ in 0 ..< 200 where try Data(contentsOf: record) == before { try await Task.sleep(nanoseconds: 50_000_000) }
    XCTAssertNotEqual(try Data(contentsOf: record), before)
  }

  func testAReloadDuringTheWeeklyReadDoesNotAskForAnother() async throws {
    let (ref, filler, record) = try installWithALongReadDue("reloaded")
    defer { try? FileManager.default.removeItem(at: filler) }
    let before = try Data(contentsOf: record)

    _ = try await reply(ref, maxTokens: 2)
    await engine.unload(ref)
    _ = try await reply(ref, maxTokens: 2)
    for _ in 0 ..< 200 where try Data(contentsOf: record) == before { try await Task.sleep(nanoseconds: 50_000_000) }
    let after = try Data(contentsOf: record)
    XCTAssertNotEqual(after, before)
    try await Task.sleep(nanoseconds: 100_000_000)
    _ = try await reply(ref, maxTokens: 2)
    try await Task.sleep(nanoseconds: 2_000_000_000)
    XCTAssertEqual(try Data(contentsOf: record), after, "read twice")
  }

  func testAnotherModelWaitsForTheReplyToEnd() async throws {
    let first = try install("first")
    let second = try install("second")
    let order = Recorder()
    let running = Task {
      try await reply(first) { _ in if order.add("first") == 1 { Thread.sleep(forTimeInterval: 0.5) } }
    }
    while order.values.isEmpty { try await Task.sleep(nanoseconds: 10_000_000) }
    let isPrepared = try await engine.prepare(second)
    XCTAssertFalse(isPrepared)
    _ = try await reply(second) { _ in order.add("second") }
    _ = try await running.value
    XCTAssertEqual(order.values, order.values.sorted())
    XCTAssertEqual(Set(order.values), ["first", "second"])
  }

  func testStopEndsTheWaitForAnotherReply() async throws {
    let ref = try install("queue")
    let events = Recorder()
    let running = Task {
      try await reply(ref) { _ in if events.add("") == 1 { ForegroundGate.shared.set(.inactive) } }
    }
    while events.values.isEmpty { try await Task.sleep(nanoseconds: 10_000_000) }
    let waiting = Task { try await reply(ref) }
    try await Task.sleep(nanoseconds: 100_000_000)
    waiting.cancel()
    let stats = try await waiting.value
    XCTAssertEqual(stats.stopReason, "cancelled")
    ForegroundGate.shared.set(.active)
    let finished = try await running.value
    XCTAssertEqual(finished.stopReason, "length")
  }

  func testAnUnloadDoesNotWaitForTheRepliesQueued() async throws {
    let ref = try install("deleted")
    let other = try install("queued")
    let events = Recorder()
    let running = Task {
      try await reply(ref) { _ in if events.add("") == 1 { ForegroundGate.shared.set(.inactive) } }
    }
    while events.values.isEmpty { try await Task.sleep(nanoseconds: 10_000_000) }
    let queued = Task { try await reply(other) }
    try await Task.sleep(nanoseconds: 100_000_000)
    let done = Recorder()
    let unload = Task {
      await engine.unload(ref)
      done.add("unloaded")
    }
    try await Task.sleep(nanoseconds: 100_000_000)
    running.cancel()
    try await Task.sleep(nanoseconds: 1_000_000_000)
    // The queued reply is held until the line after.
    XCTAssertEqual(done.values, ["unloaded"])
    ForegroundGate.shared.set(.active)
    let stats = try await queued.value
    XCTAssertEqual(stats.stopReason, "length")
    await unload.value
  }

  func testAnIdleModelIsLetGoAndComesBackByItself() async throws {
    let ref = try install("idle")
    let events = Recorder()
    let running = Task {
      try await reply(ref) { _ in if events.add("") == 1 { ForegroundGate.shared.set(.inactive) } }
    }
    while events.values.isEmpty { try await Task.sleep(nanoseconds: 10_000_000) }
    await engine.unloadIfIdle()
    ForegroundGate.shared.set(.active)
    let stats = try await running.value
    XCTAssertEqual(stats.stopReason, "length")
    let warm = try await reply(ref)
    XCTAssertEqual(warm.loadSeconds, 0)
    await engine.unloadIfIdle()
    let isReady = try await engine.prepare(ref)
    XCTAssertTrue(isReady)
    await engine.unloadIfIdle()
    let reloaded = try await reply(ref)
    XCTAssertGreaterThan(reloaded.loadSeconds, 0)
  }

  private func opened(_ turns: Int, words: Int) -> [LocalTurn] {
    // An even count, so it ends on a reply and the next message follows it.
    OnDeviceLLMTests.turns(turns, words: words, system: "notes")
  }
  private let message = LocalTurn(role: "user", content: "hello there")

  // A title is no turn of the chat, so it lets the prefill end: once it is back, everything asked for was read.
  private func waitForTheRead(_ ref: ModelReference) async throws {
    _ = try await reply(ref, [LocalTurn(role: "user", content: "name this")], maxTokens: 1, isAside: true)
  }

  func testAnOpenedChatIsReadBeforeItsFirstMessage() async throws {
    let ref = try install("opened")
    let chat = opened(4, words: 100)
    let alone = try await reply(ref, [message], maxTokens: 1)
    await engine.unload()
    // Asked for twice, as when the field is left and entered again, it is still read once.
    for _ in 0 ..< 2 {
      let isReady = try await engine.prepare(ref, reading: chat, think: false)
      XCTAssertTrue(isReady)
    }
    try await waitForTheRead(ref)
    let stats = try await reply(ref, chat + [message], maxTokens: 1)
    XCTAssertGreaterThan(stats.reusedTokens, 800)
    XCTAssertLessThanOrEqual(stats.prefilledTokens, alone.promptTokens)
  }

  func testAMessageTakesOverWhatWasReadSoFar() async throws {
    let ref = try install("overtaken")
    let chat = opened(4, words: 700)
    var partial: LocalStats?
    // How far the read gets before the message depends on the machine, so it is given a little longer each time.
    for delay in 0 ..< 60 where partial == nil {
      await engine.unload()
      _ = try await engine.prepare(ref)
      _ = try await engine.prepare(ref, reading: chat, think: false)
      try await Task.sleep(nanoseconds: UInt64(delay) * 5_000_000)
      let stats = try await reply(ref, chat + [message], maxTokens: 2)
      XCTAssertEqual(stats.prefilledTokens + stats.reusedTokens, stats.promptTokens)
      XCTAssertEqual(stats.stopReason, "length")
      if stats.reusedTokens > 0, stats.prefilledTokens > 200 { partial = stats }
    }
    // Whole chunks, and the message read the rest itself.
    XCTAssertEqual(try XCTUnwrap(partial).reusedTokens % 128, 0)
  }

  func testAMessageToAnotherChatIgnoresWhatWasRead() async throws {
    let ref = try install("mismatch")
    let other = [LocalTurn(role: "system", content: "other"), message]
    for isReadWhole in [false, true] {
      _ = try await engine.prepare(ref, reading: opened(4, words: 700), think: false)
      if isReadWhole { try await waitForTheRead(ref) }
      let stats = try await reply(ref, other, maxTokens: 2)
      XCTAssertEqual(stats.reusedTokens, 0)
      XCTAssertEqual(stats.stopReason, "length")
    }
  }

  func testTheBackgroundAndAnUnloadEndTheRead() async throws {
    let ref = try install("left")
    let chat = opened(4, words: 700)
    _ = try await engine.prepare(ref)
    _ = try await engine.prepare(ref, reading: chat, think: false)
    ForegroundGate.shared.set(.background)
    try await waitForTheRead(ref)
    let isReady = try await engine.prepare(ref, reading: chat, think: false)
    XCTAssertFalse(isReady)
    ForegroundGate.shared.set(.active)
    let stats = try await reply(ref, chat + [message], maxTokens: 1)
    XCTAssertGreaterThan(stats.prefilledTokens, 200)

    _ = try await engine.prepare(ref, reading: opened(4, words: 600), think: false)
    await engine.unloadIfIdle()
    let reloaded = try await reply(ref, opened(4, words: 600) + [message], maxTokens: 1)
    XCTAssertGreaterThan(reloaded.loadSeconds, 0)
    XCTAssertEqual(reloaded.reusedTokens, 0)
  }

  func testALongOpenedChatIsCutWhereItsMessageCutsIt() async throws {
    let ref = try install("reopened")
    let chat = opened(10, words: 500)
    _ = try await engine.prepare(ref, reading: chat, think: false)
    try await waitForTheRead(ref)
    let stats = try await reply(ref, chat + [LocalTurn(role: "user", content: message.content + " again")], maxTokens: 1)
    XCTAssertGreaterThan(stats.droppedTurns, 0)
    XCTAssertGreaterThan(stats.reusedTokens, 1000)
    XCTAssertLessThan(stats.prefilledTokens, 100)
  }

  func testUnloadingAnotherModelLeavesTheReplyAlone() async throws {
    let ref = try install("kept")
    let other = try install("other")
    let events = Recorder()
    let running = Task {
      try await reply(ref) { _ in if events.add("") == 1 { ForegroundGate.shared.set(.inactive) } }
    }
    while events.values.isEmpty { try await Task.sleep(nanoseconds: 10_000_000) }
    // Would wait for ever if it cared about the reply: that one is held until the line after.
    await engine.unload(other)
    ForegroundGate.shared.set(.active)
    let stats = try await running.value
    XCTAssertEqual(stats.stopReason, "length")
    let again = try await reply(ref)
    XCTAssertEqual(again.loadSeconds, 0)
    await engine.unload(ref)
    let reloaded = try await reply(ref)
    XCTAssertGreaterThan(reloaded.loadSeconds, 0)
  }
}
