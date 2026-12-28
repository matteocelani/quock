import Foundation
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
  // What the phone can spare, not what iOS allows the app: with 6 GB allowed, a 3.6 GB model on an 8 GB iPhone wrote at
  // 0.3 tok/s after Control Center, or got Quock killed (bench/EXPERIMENTS.md). Not measured on an iPad.
  private static var memoryShare: Double {
    #if os(iOS)
      if ProcessInfo.processInfo.isiOSAppOnMac || UIDevice.current.userInterfaceIdiom == .pad { return 0.5 }
      return phoneShare(physicalMemory: ProcessInfo.processInfo.physicalMemory)
    #else
      return 0.5
    #endif
  }
  // A 12 GB iPhone reports 11.2 to 11.3: at 0.35, gemma4:e4b (4 GB) got in or not by a few MB. At 0.4 the phone still
  // keeps more for itself than an 8 GB one does at 0.35, where the limit was measured. Not measured on a 12 GB phone.
  static func phoneShare(physicalMemory: UInt64) -> Double { physicalMemory >= largePhoneBytes ? 0.4 : 0.35 }
  private static let largePhoneBytes: UInt64 = 10 << 30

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
    try await fetch(models: models, entry: entry(for:))
  }

  // Leaves out what is gone or cannot run here. A lookup that got no answer is an error once it leaves the list empty:
  // offline would otherwise read as "no models"; with other answers in hand those are still worth showing.
  static func fetch(
    models: [String], entry: @escaping @Sendable (ModelReference) async throws -> CatalogEntry?
  ) async throws -> [CatalogEntry] {
    let refs = models.compactMap { try? ModelReference($0) }
    var entries: [CatalogEntry] = []
    var failure: Error?
    await withTaskGroup(of: Result<CatalogEntry?, Error>.self) { group in
      var iterator = refs.makeIterator()
      func enqueue() {
        guard let ref = iterator.next() else { return }
        group.addTask {
          do {
            return .success(try await entry(ref))
          } catch let error as OllamaRegistryError where error.isDefinitive {
            return .success(nil)
          } catch {
            return .failure(error)
          }
        }
      }
      for _ in 0 ..< concurrentRequests { enqueue() }
      while let result = await group.next() {
        switch result {
        case .success(let found): if let found { entries.append(found) }
        case .failure(let error): failure = failure ?? error
        }
        enqueue()
      }
    }
    if entries.isEmpty, let failure { throw failure }
    return entries.sorted { $0.bytes < $1.bytes }
  }

  private struct ConfigBlob: Decodable { let capabilities: [String]? }

  private static func entry(for ref: ModelReference) async throws -> CatalogEntry? {
    let manifest = try await OllamaRegistry.manifest(for: ref)
    let layers = OllamaRegistry.neededLayers(of: manifest)
    let bytes = layers.reduce(Int64(0)) { $0 + $1.size }
    // A build is smallest when all of it is still to be quantized: past the budget even then, no need to look inside.
    guard bytes > 0, InstallOptimizer.estimatedBytes(of: layers, isFullPrecision: true) <= memoryBudget else { return nil }
    let build = try await BuildInspector.inspect(manifest, of: ref, trustingSizes: true)
    // Sized as it will be after the install-time optimization, which depends on what the tensors are.
    let loadedBytes = InstallOptimizer.estimatedBytes(
      of: layers, isFullPrecision: build.isFullPrecision, isHeadQuantized: build.isHeadQuantized)
    guard loadedBytes <= memoryBudget else { return nil }
    var capabilities = ["completion"]
    if let digest = manifest.configDigest {
      let blob = try? JSONDecoder().decode(ConfigBlob.self, from: try await OllamaRegistry.blob(digest, of: ref))
      if blob?.capabilities?.contains("thinking") == true { capabilities.append("thinking") }
    }
    return CatalogEntry(model: ref.display, bytes: bytes, capabilities: capabilities)
  }
}
