import Foundation
import MLX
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

  func testFileTypeDecidesFullPrecision() {
    XCTAssertTrue(InstallOptimizer.isFullPrecision(fileType: ""))
    XCTAssertTrue(InstallOptimizer.isFullPrecision(fileType: nil))
    XCTAssertTrue(InstallOptimizer.isFullPrecision(fileType: "BF16"))
    XCTAssertFalse(InstallOptimizer.isFullPrecision(fileType: "mxfp8"))
    XCTAssertFalse(InstallOptimizer.isFullPrecision(fileType: "Q4_K_M"))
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
