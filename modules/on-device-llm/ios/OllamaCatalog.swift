import Foundation
import MLXLLM
#if os(iOS)
  import UIKit
#endif

struct CatalogEntry: Sendable {
  let model: String
  let bytes: Int64
  let capabilities: [String]

  var dictionary: [String: Any] { ["model": model, "bytes": bytes, "capabilities": capabilities] }
}

// The models offered for download: a curated list of Ollama tags (owned by the JS side), each checked live against
// the registry for existence, size and an architecture this engine loads, then kept only if this phone can hold it.
enum OllamaCatalog {
  // A model needs weights plus KV cache and runtime; past this RAM share iOS kills the app (measured on an iPhone).
  // Loading re-checks `AppMemory.available`, so the share only decides what is worth offering on iPad and Mac.
  private static var memoryShare: Double {
    #if os(iOS)
      if ProcessInfo.processInfo.isiOSAppOnMac || UIDevice.current.userInterfaceIdiom == .pad { return 0.5 }
      return 0.35
    #else
      return 0.5
    #endif
  }
  private static let kvAllowanceBytes: Int64 = 256 << 20
  private static let concurrentRequests = 4

  // The most bytes a model may hold once loaded: this device's share of RAM less the KV cache, and never more than
  // loading could accept with nothing else resident. A fixed share alone once offered a 2B build that iOS then refused.
  static var memoryBudget: Int64 {
    memoryBudget(
      physicalMemory: ProcessInfo.processInfo.physicalMemory, share: memoryShare, freeOnceUnloaded: AppMemory.freeOnceUnloaded)
  }

  static func memoryBudget(physicalMemory: UInt64, share: Double, freeOnceUnloaded: UInt64?) -> Int64 {
    let shared = Int64(Double(physicalMemory) * share) - kvAllowanceBytes
    return max(0, min(shared, freeOnceUnloaded.map(AppMemory.largestLoad(within:)) ?? shared))
  }

  static func fetch(models: [String]) async throws -> [CatalogEntry] {
    let refs = models.compactMap { try? ModelReference($0) }
    var entries: [CatalogEntry] = []
    try await withThrowingTaskGroup(of: CatalogEntry?.self) { group in
      var iterator = refs.makeIterator()
      func enqueue() {
        guard let ref = iterator.next() else { return }
        group.addTask { try? await entry(for: ref) }
      }
      for _ in 0 ..< concurrentRequests { enqueue() }
      while let result = try await group.next() {
        if let result { entries.append(result) }
        enqueue()
      }
    }
    return entries.sorted { $0.bytes < $1.bytes }
  }

  private struct ConfigBlob: Decodable {
    let capabilities: [String]?
    let file_type: String?
  }
  private struct ModelConfig: Decodable { let model_type: String? }

  private static func entry(for ref: ModelReference) async throws -> CatalogEntry? {
    let manifest = try await OllamaRegistry.manifest(for: ref)
    let layers = OllamaRegistry.neededLayers(of: manifest)
    let bytes = layers.reduce(Int64(0)) { $0 + $1.size }
    var blob: ConfigBlob?
    if let digest = manifest.configDigest {
      blob = try? JSONDecoder().decode(ConfigBlob.self, from: try await OllamaRegistry.blob(digest, of: ref))
    }
    // Sized as it will be after the install-time optimization.
    let loadedBytes = InstallOptimizer.estimatedBytes(
      of: layers, isFullPrecision: InstallOptimizer.isFullPrecision(fileType: blob?.file_type))
    guard bytes > 0, loadedBytes <= memoryBudget,
      let configLayer = layers.first(where: { $0.name == "config.json" })
    else { return nil }
    let configData = try await OllamaRegistry.blob(configLayer.digest, of: ref)
    guard let modelType = try JSONDecoder().decode(ModelConfig.self, from: configData).model_type,
      await LLMTypeRegistry.shared.contains(modelType, configuration: configData)
    else { return nil }
    var capabilities = ["completion"]
    if blob?.capabilities?.contains("thinking") == true { capabilities.append("thinking") }
    return CatalogEntry(model: ref.display, bytes: bytes, capabilities: capabilities)
  }
}
