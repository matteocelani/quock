import CryptoKit
import Foundation

enum OllamaRegistryError: LocalizedError {
  case badReference(String)
  case http(Int, String, retryAfter: TimeInterval? = nil)
  case noMLXBuild(String)
  case digestMismatch(String)
  case malformedTensor(String)
  case unreadableWeights(String)
  case unsupportedBuild(String, reason: String)

  // The registry did answer, and the answer rules this build out: asking again changes nothing. Anything else (no
  // network, a server error, a page that is not a manifest) means there was no answer.
  var isDefinitive: Bool {
    switch self {
    case .badReference, .noMLXBuild, .malformedTensor, .unreadableWeights, .unsupportedBuild: true
    case .http(let status, _, _): status == 404 || status == 410
    case .digestMismatch: false
    }
  }

  var errorDescription: String? {
    switch self {
    case .badReference(let ref): "\(ref) is not a valid model name."
    case .http(let status, let what, _): "The model registry answered \(status) for \(what)."
    case .noMLXBuild(let ref): "\(ref) has no build that runs on this device. Pick a tag ending in -mlx."
    case .digestMismatch(let digest): "A downloaded file did not match its checksum (\(digest))."
    case .malformedTensor(let name): "The model file \(name) is not in the expected format."
    case .unreadableWeights(let name): "The weights of \(name) are stored in a format this app cannot read."
    case .unsupportedBuild(let ref, let reason): "\(ref) cannot run on this device: \(reason)."
    }
  }
}

struct ModelReference: Sendable, Hashable {
  let namespace: String
  let name: String
  let tag: String

  var display: String { namespace == "library" ? "\(name):\(tag)" : "\(namespace)/\(name):\(tag)" }

  // Same grammar `ollama pull` accepts: [namespace/]name[:tag], tag defaulting to latest.
  init(_ raw: String) throws {
    let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    let parts = trimmed.split(separator: ":", maxSplits: 1).map(String.init)
    guard let path = parts.first, !path.isEmpty else { throw OllamaRegistryError.badReference(raw) }
    // Empty segments are kept so "a//b" is rejected instead of silently read as "a/b".
    let segments = path.split(separator: "/", omittingEmptySubsequences: false).map(String.init)
    let tag = parts.count == 2 && !parts[1].isEmpty ? parts[1] : "latest"
    // Each part names a folder that is written and deleted, so none may lead out of its own.
    guard segments.count <= 2,
      (segments + [tag]).allSatisfy({ $0.range(of: #"^[a-z0-9_][a-z0-9._-]*\z"#, options: .regularExpression) != nil })
    else { throw OllamaRegistryError.badReference(raw) }
    namespace = segments.count == 2 ? segments[0] : "library"
    name = segments.last!
    self.tag = tag
  }
}

struct OllamaLayer: Decodable, Sendable {
  let mediaType: String
  let digest: String
  let size: Int64
  let name: String?

  // A digest names the file a layer is staged in, before what it holds can be checked against it.
  var hasPlainDigest: Bool { digest.range(of: #"^sha256:[0-9a-f]{64}\z"#, options: .regularExpression) != nil }
}

struct OllamaManifest: Decodable, Sendable {
  let mediaType: String?
  let config: OllamaLayer?
  let layers: [OllamaLayer]?
  let manifests: [Child]?
  // sha256 of the manifest bytes: it changes whenever Ollama republishes the tag, so an installed copy can tell it is
  // stale, and it pins exactly which files a model on disk came from.
  var digest = ""

  var configDigest: String? { config?.digest }
  // The weights of a build that comes as one GGUF file and no tensors of its own.
  var gguf: OllamaLayer? {
    let files = (layers ?? []).filter { $0.mediaType == GGUFHeader.mediaType }
    let hasTensors = layers?.contains { $0.mediaType == OllamaRegistry.tensorMediaType } ?? false
    return files.count == 1 && !hasTensors ? files[0] : nil
  }

  private static let maxLayers = 100_000
  // Sizes are summed and scaled before anything is fetched, and Swift traps on overflow.
  var isPlausible: Bool {
    let layers = (layers ?? []) + (config.map { [$0] } ?? [])
    return layers.count <= Self.maxLayers
      && layers.allSatisfy { (0 ... TensorHeader.maxFileBytes).contains($0.size) && $0.hasPlainDigest }
  }

  private enum CodingKeys: String, CodingKey { case mediaType, config, layers, manifests }

  struct Child: Decodable, Sendable {
    let digest: String
    let runner: String?
    let format: String?
  }
}

// Ollama's own config blob says what the build can do; only what this engine runs is kept (no vision tower).
struct OllamaConfigBlob: Decodable {
  private let capabilities: [String]?
  // A GGUF build lists no capabilities and names the reader of its replies instead.
  private let parser: String?
  private static let thinkingParsers: Set<String> = ["qwen3.5"]

  var isThinking: Bool { capabilities?.contains("thinking") ?? parser.map(Self.thinkingParsers.contains) ?? false }
}

enum OllamaRegistry {
  static let host = URL(string: "https://registry.ollama.ai")!
  private static let manifestAccept =
    "application/vnd.ollama.manifest.list.v2+json, application/vnd.docker.distribution.manifest.v2+json"
  static let tensorMediaType = "application/vnd.ollama.image.tensor"
  private static let jsonMediaType = "application/vnd.ollama.image.json"
  // Kept beside the weights: the model's own terms differ by family and travel with the copy on the phone.
  private static let licenseMediaType = "application/vnd.ollama.image.license"
  // The text model only reads these; the vision tower and video preprocessor are skipped to save the download.
  private static let neededJSON: Set<String> = [
    "config.json", "tokenizer.json", "tokenizer_config.json", "generation_config.json",
  ]
  // Covers the header of any single-tensor blob, so one request is enough for each.
  private static let headerProbeBytes = 4096
  // Towers the text model never runs (vision, audio) and Gemma 4's bundled draft model: skipping them saves about 1 GB
  // of download on gemma4:e2b.
  private static let skippedTensorPrefixes = [
    "model.visual.", "visual.", "vision_tower.", "model.vision_tower.", "model.audio_tower.", "audio_tower.",
    "model.embed_vision.", "model.embed_audio.", "draft.",
  ]

  static func manifest(for ref: ModelReference) async throws -> OllamaManifest {
    let base = host.appending(path: "v2/\(ref.namespace)/\(ref.name)")
    var manifest = try await fetchManifest(base.appending(path: "manifests/\(ref.tag)"), what: ref.display)
    // A multi-format tag lists one child per runner; the MLX child is fetched as a blob, the way Ollama does.
    if let children = manifest.manifests {
      guard let child = children.first(where: { $0.runner == "mlx" || $0.format == "safetensors" }) else {
        throw OllamaRegistryError.noMLXBuild(ref.display)
      }
      manifest = try await fetchManifest(base.appending(path: "blobs/\(child.digest)"), what: ref.display)
    }
    // A GGUF is let through for the one kind of it that can be converted: `BuildInspector` looks inside.
    guard manifest.gguf != nil || manifest.layers?.contains(where: { $0.mediaType == tensorMediaType }) == true else {
      throw OllamaRegistryError.noMLXBuild(ref.display)
    }
    return manifest
  }

  static func neededLayers(of manifest: OllamaManifest) -> [OllamaLayer] {
    (manifest.layers ?? []).filter { layer in
      switch layer.mediaType {
      case tensorMediaType:
        let name = layer.name ?? ""
        return !skippedTensorPrefixes.contains(where: name.hasPrefix)
      case jsonMediaType:
        return neededJSON.contains(layer.name ?? "")
      case licenseMediaType, GGUFHeader.mediaType:
        return true
      default:
        return false
      }
    }
  }

  // Small JSON blobs only (configs); weights go through `download`, which verifies and streams to disk.
  static func blob(_ digest: String, of ref: ModelReference) async throws -> Data {
    let url = host.appending(path: "v2/\(ref.namespace)/\(ref.name)/blobs/\(digest)")
    let (data, response) = try await URLSession.shared.data(from: url)
    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
    guard status == 200 else { throw OllamaRegistryError.http(status, digest) }
    guard sha256(of: data) == digest else { throw OllamaRegistryError.digestMismatch(digest) }
    return data
  }

  private static func fetchManifest(_ url: URL, what: String) async throws -> OllamaManifest {
    var request = URLRequest(url: url)
    request.setValue(manifestAccept, forHTTPHeaderField: "Accept")
    let (data, response) = try await URLSession.shared.data(for: request)
    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
    guard status == 200 else { throw OllamaRegistryError.http(status, what) }
    var manifest = try JSONDecoder().decode(OllamaManifest.self, from: data)
    guard manifest.isPlausible else {
      throw OllamaRegistryError.unsupportedBuild(what, reason: "its manifest is not valid")
    }
    manifest.digest = sha256(of: data)
    return manifest
  }

  // One tensor's header, a few hundred bytes read off the front of its blob: what the tensor is, without fetching it.
  static func tensorHeader(_ layer: OllamaLayer, of ref: ModelReference) async throws -> TensorHeader {
    let name = layer.name ?? layer.digest
    var prefix = try await blobPrefix(headerProbeBytes, of: layer, ref: ref)
    guard let length = TensorHeader.jsonLength(prefix) else { throw OllamaRegistryError.malformedTensor(name) }
    if prefix.count < 8 + length { prefix = try await blobPrefix(8 + length, of: layer, ref: ref) }
    guard prefix.count >= 8 + length else { throw OllamaRegistryError.malformedTensor(name) }
    return try TensorHeader(json: Data(prefix.dropFirst(8).prefix(length)), name: name)
  }

  static func metadata(of gguf: OllamaLayer, ref: ModelReference) async throws -> Data {
    try await blobPrefix(TernaryBuild.metadataBytes, of: gguf, ref: ref)
  }

  // A server that ignored the range would stream gigabytes, so reading stops at `count` bytes. An honoured range ends
  // there on its own, and is read to its end: cancelling would close the connection the next request reuses.
  private static func blobPrefix(_ count: Int, of layer: OllamaLayer, ref: ModelReference) async throws -> Data {
    var request = URLRequest(
      url: host.appending(path: "v2/\(ref.namespace)/\(ref.name)/blobs/\(layer.digest)"))
    request.setValue("bytes=0-\(count - 1)", forHTTPHeaderField: "Range")
    let (bytes, response) = try await URLSession.shared.bytes(for: request)
    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
    defer { if status != 206 { bytes.task.cancel() } }
    guard status == 200 || status == 206 else { throw OllamaRegistryError.http(status, layer.digest) }
    var data = Data()
    data.reserveCapacity(count)
    for try await byte in bytes {
      data.append(byte)
      if data.count == count, status != 206 { break }
    }
    return data
  }

  // The blob as the background downloader keys it: by digest, so a transfer from an earlier launch is recognised.
  static func blobRequest(_ layer: OllamaLayer, of ref: ModelReference) -> BackgroundDownloads.Request {
    .init(
      key: layer.digest, url: host.appending(path: "v2/\(ref.namespace)/\(ref.name)/blobs/\(layer.digest)"),
      isSmall: layer.size < BackgroundDownloads.smallFileBytes)
  }

  // The registry redirects to a signed CDN URL that URLSession follows.
  static func download(
    _ layer: OllamaLayer, of ref: ModelReference, to destination: URL,
    onWritten: (@Sendable (Int64) -> Void)? = nil
  ) async throws {
    let request = blobRequest(layer, of: ref)
    try await BackgroundDownloads.shared.claim(request.key)
    defer { BackgroundDownloads.shared.release(request.key) }
    await BackgroundDownloads.shared.start([request])
    let temporary = try await BackgroundDownloads.shared.collect(request, onWritten: onWritten ?? { _ in })
    // Nothing is told of the bytes that came while the app was suspended, only of the finished file.
    onWritten?(layer.size)
    defer { try? FileManager.default.removeItem(at: temporary) }
    guard try sha256(of: temporary) == layer.digest else {
      throw OllamaRegistryError.digestMismatch(layer.digest)
    }
    if layer.mediaType == tensorMediaType {
      return try rewriteTensorHeader(from: temporary, to: destination)
    }
    try? FileManager.default.removeItem(at: destination)
    try FileManager.default.moveItem(at: temporary, to: destination)
  }

  static func sha256(of data: Data) -> String {
    "sha256:" + SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
  }

  static func sha256(of url: URL) throws -> String {
    let handle = try FileHandle(forReadingFrom: url)
    defer { try? handle.close() }
    var hasher = SHA256()
    // Each chunk is released before the next is read; without the pool a multi-GB file piles up in memory until the
    // whole loop returns, which is what left a 2B model too little room to load right after its download.
    var isDone = false
    while !isDone {
      try autoreleasepool {
        guard let chunk = try handle.read(upToCount: 4 << 20), !chunk.isEmpty else {
          isDone = true
          return
        }
        hasher.update(data: chunk)
      }
    }
    return "sha256:" + hasher.finalize().map { String(format: "%02x", $0) }.joined()
  }

  // Gives a quantized tensor's parts the names mlx-swift-lm looks for (see `TensorHeader.loaderKey`).
  // Only the JSON header changes, and data offsets are relative to its end, so the tensor bytes copy over untouched.
  static func rewriteTensorHeader(from source: URL, to destination: URL) throws {
    let input = try FileHandle(forReadingFrom: source)
    defer { try? input.close() }
    guard let lengthData = try input.read(upToCount: 8), lengthData.count == 8 else {
      throw OllamaRegistryError.malformedTensor(source.lastPathComponent)
    }
    let headerLength = lengthData.withUnsafeBytes { $0.loadUnaligned(as: UInt64.self) }.littleEndian
    guard headerLength > 0, headerLength < 64 << 20,
      let headerData = try input.read(upToCount: Int(headerLength)), headerData.count == Int(headerLength),
      var header = try JSONSerialization.jsonObject(with: headerData) as? [String: Any],
      // As in ModelFamily: a number read as infinite could not be written back below.
      JSONSerialization.isValidJSONObject(header)
    else {
      throw OllamaRegistryError.malformedTensor(source.lastPathComponent)
    }
    for key in Array(header.keys) where TensorHeader.loaderKey(for: key) != key {
      header[TensorHeader.loaderKey(for: key)] = header.removeValue(forKey: key)
    }
    var newHeader = try JSONSerialization.data(withJSONObject: header, options: [.sortedKeys])
    // safetensors keeps the data section 8-byte aligned; JSON allows trailing spaces as padding.
    let padding = (8 - newHeader.count % 8) % 8
    newHeader.append(contentsOf: [UInt8](repeating: 0x20, count: padding))

    try? FileManager.default.removeItem(at: destination)
    // Half a copy would keep the room a retry needs, on a disk that may just have filled up.
    var isWhole = false
    defer { if !isWhole { try? FileManager.default.removeItem(at: destination) } }
    FileManager.default.createFile(atPath: destination.path, contents: nil)
    let output = try FileHandle(forWritingTo: destination)
    defer { try? output.close() }
    var length = UInt64(newHeader.count).littleEndian
    try output.write(contentsOf: Data(bytes: &length, count: 8))
    try output.write(contentsOf: newHeader)
    var isDone = false
    while !isDone {
      try autoreleasepool {
        guard let chunk = try input.read(upToCount: 8 << 20), !chunk.isEmpty else {
          isDone = true
          return
        }
        try output.write(contentsOf: chunk)
      }
    }
    isWhole = true
  }

  // MLX-format Ollama builds ship the original config.json without a `quantization` entry, or with one that lacks the
  // group size, and the loader only swaps in quantized layers when it is complete. The tensors themselves say.
  static func quantization(ofTensorsIn directory: URL) throws -> [String: Any]? {
    let files = try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)
      .filter { $0.pathExtension == "safetensors" }
    var byModule: [String: WeightFormat] = [:]
    for file in files {
      for (base, format) in try TensorHeader(file: file).weightFormats() {
        byModule[HeadQuantizer.modulePath(forCheckpointKey: base)] = format
      }
    }
    return WeightFormat.quantizationConfig(byModule)
  }
}
