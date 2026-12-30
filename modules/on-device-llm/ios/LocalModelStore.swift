import Foundation

struct InstalledModel: Codable, Sendable {
  let reference: String
  let bytes: Int64
  let installedAt: Date
  let capabilities: [String]?
  // Which manifest the files came from, and in which format: the registry digest tells a republished tag apart, and
  // the format is what a second engine would route on instead of the tag name.
  let manifestDigest: String?
  let format: String?
  // What has to fit in memory: the files on disk minus tables streamed from flash per token.
  let residentBytes: Int64?
}

struct UnfinishedPull: Sendable, Equatable {
  let reference: String
  let completed: Int64
  // 0 when the version that began it did not record it.
  let total: Int64
  // Goes on without being asked: not paused, and either still transferring, or with nothing but small files missing and
  // the install not yet begun.
  let isActive: Bool
}

enum LocalModelStore {
  private static let markerName = "quock-installed.json"
  // sha256 of every file as written to disk, checked before the weights are loaded.
  static let fileHashesName = "quock-files.json"
  // Size and date of every file when it last matched its digest: hashing Gemma's 6 GB again at each launch takes seconds.
  static let verifiedName = "quock-verified.json"
  // Damage that keeps a file's size and date shows only in a full read, and the loader checks no weight's value: this is
  // the longest such a model gives bad replies. A week keeps the seconds that read takes rare.
  static let fullCheckSeconds: TimeInterval = 7 * 24 * 3600
  // The digests a pull queued, with their sizes, so removing the model can stop its transfers and a launch can list it.
  static let pullRecordName = "quock-pull.json"
  // There from a pause to the next pull: a launch in between must not take the download up by itself.
  static let pausedName = "quock-paused"
  // There from the start of unpacking until the install state takes over.
  static let unpackingName = "quock-unpacking"
  static let mlxFormat = "mlx"
  private static let concurrentDownloads = 4
  private static let concurrentSmallDownloads = 16
  // A phone drops connections all the time (Wi-Fi handoff, sleep, a flaky CDN edge); one lost file must not end a pull.
  private static let downloadAttempts = 4
  nonisolated(unsafe) static var retryBaseDelay: TimeInterval = 1
  // The registry may ask for more than the delay above, but not leave a download standing for an hour.
  private static let longestRetryDelay: TimeInterval = 60
  // Room the install needs beyond the download: the optimizer writes each rewritten file next to the original, and
  // the largest (a BF16 embedding table) is under 1 GB.
  static let installScratchBytes: Int64 = 1 << 30

  static var root: URL {
    // The macOS benchmark points this at its own cache so it never touches a real install.
    if let override = ProcessInfo.processInfo.environment["QUOCK_LLM_MODELS_DIR"] {
      return URL(fileURLWithPath: override, isDirectory: true)
    }
    let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    return base.appending(path: "OnDeviceLLM/models", directoryHint: .isDirectory)
  }

  static func directory(for ref: ModelReference) -> URL {
    root.appending(path: "\(ref.namespace)/\(ref.name)/\(ref.tag)", directoryHint: .isDirectory)
  }

  static func installed(_ ref: ModelReference) -> InstalledModel? { installed(in: directory(for: ref)) }

  private static func installed(in directory: URL) -> InstalledModel? {
    guard let data = try? Data(contentsOf: directory.appending(path: markerName)) else { return nil }
    return try? JSONDecoder().decode(InstalledModel.self, from: data)
  }

  static func list() -> [InstalledModel] { ((try? modelDirectories()) ?? []).compactMap(installed(in:)) }

  // Every namespace/name/tag. JS waits for this list, so it never looks at a model's own files: Gemma has 1,500.
  private static func modelDirectories() throws -> [URL] {
    try (0 ..< 3).reduce([root]) { folders, _ in
      try folders.flatMap {
        try FileManager.default.contentsOfDirectory(at: $0, includingPropertiesForKeys: nil, options: .skipsHiddenFiles)
          .filter(\.hasDirectoryPath)
      }
    }
  }

  // Also stops the model's downloads in the system's transfer daemon, which would otherwise keep fetching gigabytes
  // for a model that no longer exists, and drops what they staged.
  static func remove(_ ref: ModelReference) async throws {
    let directory = directory(for: ref)
    let digests = recordedDigests(of: ref)
    // Before the wait for the transfers to stop, the record above all: an app closed in it would list the download again.
    try? FileManager.default.removeItem(at: directory.appending(path: pullRecordName))
    try? FileManager.default.removeItem(at: directory)
    await BackgroundDownloads.shared.cancel(
      ref.display, keys: digests, sparing: digestsOfUnfinishedPulls(otherThan: ref))
    // A pull being stopped can still have been putting files there.
    if FileManager.default.fileExists(atPath: directory.path) {
      try FileManager.default.removeItem(at: directory)
    }
  }

  private static func recordedDigests(of ref: ModelReference) -> Set<String> { recordedDigests(in: directory(for: ref)) }

  private static func recordedDigests(in directory: URL) -> Set<String> { Set(recordedSizes(in: directory).keys) }

  // Versions before this one recorded the digests alone.
  private static func recordedSizes(in directory: URL) -> [String: Int64?] {
    guard let record = try? Data(contentsOf: directory.appending(path: pullRecordName)) else { return [:] }
    if let sizes = try? JSONDecoder().decode([String: Int64].self, from: record) { return sizes }
    let digests = (try? JSONDecoder().decode([String].self, from: record)) ?? []
    return Dictionary(digests.map { ($0, nil) }, uniquingKeysWith: { first, _ in first })
  }

  private static func unfinishedDirectories() -> [URL] {
    ((try? modelDirectories()) ?? []).filter {
      FileManager.default.fileExists(atPath: $0.appending(path: pullRecordName).path)
        && !FileManager.default.fileExists(atPath: $0.appending(path: markerName).path)
    }
  }

  // An empty file beside each one in place, named for it and for the end of its digest.
  static func doneMarker(for filename: String, digest: String) -> String { ".\(filename).\(markerKey(digest))" }

  private static let markerKeyLength = 12
  static func markerKey(_ digest: String) -> Substring { digest.suffix(markerKeyLength) }

  // The files already in place, by the key their done markers end in.
  static func doneFiles(in directory: URL) -> [Substring: URL] {
    let names = (try? FileManager.default.contentsOfDirectory(atPath: directory.path)) ?? []
    return Dictionary(
      names.filter { $0.hasPrefix(".") }.map {
        (markerKey($0), directory.appending(path: $0.dropFirst().dropLast(markerKeyLength + 1)))
      },
      uniquingKeysWith: { first, _ in first })
  }

  // Downloads that were begun and did not finish: a closed app forgets them, while their files and transfers stay.
  static func unfinished() async -> [UnfinishedPull] {
    await sweepStaged()
    var pulls: [UnfinishedPull] = []
    for directory in unfinishedDirectories() {
      let path = Array(directory.standardizedFileURL.pathComponents.suffix(3))
      guard path.count == 3, let ref = try? ModelReference("\(path[0])/\(path[1]):\(path[2])") else { continue }
      let sizes = recordedSizes(in: directory)
      let done = doneFiles(in: directory)
      let (received, isTransferring) = await BackgroundDownloads.shared.held(
        Set(sizes.keys.filter { done[markerKey($0)] == nil }))
      // Small files stop with the app, so their being missing does not say that the download had.
      let isNearlyIn = !sizes.isEmpty && sizes.allSatisfy { digest, size in
        guard done[markerKey(digest)] == nil else { return true }
        guard let size else { return false }
        return size < BackgroundDownloads.smallFileBytes || received[digest] ?? 0 >= size
      }
      let completed = sizes.reduce(Int64(0)) { sum, entry in
        guard let file = done[markerKey(entry.key)] else {
          return sum + min(received[entry.key] ?? 0, entry.value ?? .max)
        }
        let onDisk = try? file.resourceValues(forKeys: [.fileSizeKey]).fileSize
        return sum + (entry.value ?? Int64(onDisk ?? 0))
      }
      let known = sizes.values.compactMap { $0 }
      let total = known.count == sizes.count ? known.reduce(0, +) : 0
      let isPaused = FileManager.default.fileExists(atPath: directory.appending(path: pausedName).path)
      // An install that ended with the app may have ended the app, and would again at every launch.
      let hasBegun = FileManager.default.fileExists(atPath: directory.appending(path: unpackingName).path)
      let isReady = isNearlyIn && !hasBegun && InstallOptimizer.State.load(in: directory) == nil
      pulls.append(
        UnfinishedPull(
          reference: ref.display, completed: completed, total: total,
          isActive: !isPaused && (isTransferring || isReady)))
    }
    return pulls
  }

  // Folders that cannot be listed, or a file in one that cannot be read, may hide a download: then all stay.
  private static func sweepStaged() async {
    guard let directories = try? modelDirectories() else { return }
    var needed: Set<String> = []
    for directory in directories {
      let digests = recordedDigests(in: directory)
      needed.formUnion(digests)
      if !digests.isEmpty || installed(in: directory) != nil { continue }
      // Neither file: half removed, or a pull that is only starting, which counts what is staged after the sweep.
      let isBlank = [pullRecordName, markerName].allSatisfy {
        !FileManager.default.fileExists(atPath: directory.appending(path: $0).path)
      }
      guard isBlank else { return }
    }
    await BackgroundDownloads.shared.sweep(sparing: needed)
  }

  // Paused, or stopped by a closed app: they will want what is staged for them, but not the files they have.
  private static func digestsOfUnfinishedPulls(otherThan ref: ModelReference) -> Set<String> {
    let own = directory(for: ref).standardizedFileURL.path
    return unfinishedDirectories().filter { $0.standardizedFileURL.path != own }
      .reduce(into: []) { needed, directory in
        let done = doneFiles(in: directory)
        needed.formUnion(recordedDigests(in: directory).filter { done[markerKey($0)] == nil })
      }
  }

  // Also for a pull still busy hashing, which ends only after that: its other transfers stop at once.
  static func pause(_ ref: ModelReference) async {
    // First: the app can be closed before the transfers have stopped. No file is made where there is no download.
    FileManager.default.createFile(atPath: directory(for: ref).appending(path: pausedName).path, contents: nil)
    await stopTransfers(of: ref)
  }

  private static func stopTransfers(of ref: ModelReference) async {
    await BackgroundDownloads.shared.pause(ref.display, keys: recordedDigests(of: ref))
  }

  // Pulls an MLX build from the Ollama registry into a directory mlx-swift-lm can load as is. Files already on disk
  // from an interrupted pull are kept, and so is what each unfinished one had, so a retry carries on from there.
  static func pull(
    _ ref: ModelReference,
    progress: @escaping @Sendable (_ completed: Int64, _ total: Int64) -> Void
  ) async throws -> InstalledModel {
    defer { BackgroundDownloads.shared.end(ref.display) }
    try? FileManager.default.removeItem(at: directory(for: ref).appending(path: pausedName))
    do {
      return try await install(ref, progress: progress)
    } catch {
      // The system goes on with every file it was handed; one paused at any point, even before this run asked for any,
      // must stop. A pull that failed keeps going: the next one finds the files in.
      if Task.isCancelled {
        if FileManager.default.fileExists(atPath: directory(for: ref).appending(path: pullRecordName).path) {
          await stopTransfers(of: ref)
        } else {
          // Removed meanwhile: what this run queued after that is in no record, so nothing else would ever delete it.
          await BackgroundDownloads.shared.cancel(
            ref.display, keys: [], sparing: digestsOfUnfinishedPulls(otherThan: ref))
        }
      }
      throw isDiskFull(error) ? LocalModelStoreError.diskFull : error
    }
  }

  // The system wraps the reason a write failed in errors of its own.
  static func isDiskFull(_ error: Error) -> Bool {
    let error = error as NSError
    return (error.domain == NSPOSIXErrorDomain && error.code == Int(ENOSPC))
      || (error.domain == NSCocoaErrorDomain && error.code == NSFileWriteOutOfSpaceError)
      || error.underlyingErrors.contains(where: isDiskFull)
  }

  // What a pull will fetch: this file is how a later launch knows of it.
  private static func record(_ layers: [OllamaLayer], of ref: ModelReference) throws {
    let directory = directory(for: ref)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    var excluded = root
    try? excluded.setResourceValues(values)
    let sizes = Dictionary(layers.map { ($0.digest, $0.size) }, uniquingKeysWith: { first, _ in first })
    guard recordedSizes(in: directory) != sizes.mapValues(Optional.init) else { return }
    // A download that no record names would be swept at the next launch.
    try JSONEncoder().encode(sizes).write(to: directory.appending(path: pullRecordName), options: .atomic)
  }

  private static func install(
    _ ref: ModelReference,
    progress: @escaping @Sendable (_ completed: Int64, _ total: Int64) -> Void
  ) async throws -> InstalledModel {
    if let installed = installed(ref) { return installed }
    let manifest = try await removingRefused(ref) {
      let manifest = try await OllamaRegistry.manifest(for: ref)
      // Before the many small requests of the inspection: an app closed amid them would forget the download was asked for.
      if recordedDigests(of: ref).isEmpty {
        try Task.checkCancellation()
        try record(OllamaRegistry.neededLayers(of: manifest), of: ref)
      }
      _ = try await BuildInspector.inspect(manifest, of: ref, trustingSizes: false)
      return manifest
    }
    let layers = OllamaRegistry.neededLayers(of: manifest)
    let capabilities = await capabilities(of: manifest, ref: ref)
    // A cancel during that request goes unnoticed there, and the folder it removed must not be made again.
    try Task.checkCancellation()
    let directory = directory(for: ref)
    // Published again since the last run: what only the old build needed is in no list from here on, so it goes now.
    let replaced = recordedDigests(of: ref).subtracting(layers.map(\.digest))
    if !replaced.isEmpty {
      await BackgroundDownloads.shared.cancel(
        ref.display, keys: replaced, sparing: digestsOfUnfinishedPulls(otherThan: ref))
    }
    // Cancelled while the old transfers were stopping: the folder just removed must not come back.
    try Task.checkCancellation()
    try record(layers, of: ref)
    let total = layers.reduce(Int64(0)) { $0 + $1.size }
    let counter = PullProgress(total: total, report: progress)
    let byDigest = Dictionary(layers.map { ($0.digest, $0) }, uniquingKeysWith: { first, _ in first })
    let held = await BackgroundDownloads.shared.begin(ref.display, keys: Set(byDigest.keys)) { digest, bytes in
      if let layer = byDigest[digest] { counter.received(bytes, of: layer) }
    }
    for (digest, bytes) in held { byDigest[digest].map { counter.received(bytes, of: $0) } }

    var jobs: [(OllamaLayer, URL)] = []
    var expected: Set<String> = []
    var tensorIndex = 0
    var licenseIndex = 0
    for layer in layers {
      let filename: String
      if layer.mediaType.hasSuffix(".tensor") {
        tensorIndex += 1
        filename = String(format: "model-%05d.safetensors", tensorIndex)
      } else if layer.mediaType.hasSuffix(".license") {
        licenseIndex += 1
        filename = "LICENSE-\(licenseIndex).txt"
      } else if layer.mediaType == GGUFHeader.mediaType {
        filename = TernaryBuild.sourceName
      } else {
        filename = layer.name ?? layer.digest
      }
      expected.insert(filename)
      let destination = directory.appending(path: filename)
      let done = directory.appending(path: doneMarker(for: filename, digest: layer.digest))
      if FileManager.default.fileExists(atPath: done.path) {
        counter.finished(layer)
        BackgroundDownloads.shared.done(layer.digest, of: ref.display)
      } else {
        jobs.append((layer, destination))
        // Where versions before this one kept what a stopped transfer had.
        try? FileManager.default.moveItem(
          at: URL(fileURLWithPath: done.path + ".resume"), to: BackgroundDownloads.partialFile(for: layer.digest))
      }
    }
    counter.start()

    let isOptimizing = InstallOptimizer.State.load(in: directory) != nil
    // Another pull may have finished meanwhile. It writes the marker before it drops the records read above, so looking
    // for the marker after them is what keeps a finished install from being taken for a stale one.
    if let installed = installed(ref) { return installed }
    if !isOptimizing {
      // Files only an earlier build of this tag had would be loaded along with this one's.
      for file in try modelFiles(in: directory) where !expected.contains(file.lastPathComponent) {
        try FileManager.default.removeItem(at: file)
      }
      TernaryBuild.removeHalfWritten(in: directory)
      // Unpacking starts only once every file is in too, so it was the old file that failed: this one may go on by itself.
      if !jobs.isEmpty { try? FileManager.default.removeItem(at: directory.appending(path: unpackingName)) }
    } else if !jobs.isEmpty {
      // Optimizing starts only once every file is in, so the tag was published again since, and that record is about
      // the old files: going on would leave the new ones as downloaded.
      try await remove(ref)
      return try await install(ref, progress: progress)
    }

    // Half a copy left by an app killed while writing it: the retry replaces it, so its room is there to use.
    for (_, destination) in jobs { try? FileManager.default.removeItem(at: destination) }

    // Checked before the first byte: a full disk would otherwise end the pull halfway with a generic write error.
    // What is staged or came in part already has its room, but each file is copied into place before its staged one goes.
    let needed = roomNeeded(for: jobs.map(\.0), held: held, unpacking: isOptimizing ? nil : manifest.gguf)
    if let free = availableDiskBytes(at: directory), free < needed {
      throw LocalModelStoreError.insufficientSpace(needed: needed, free: free)
    }

    // Large files all go to the system at once, to move while the app is suspended; the group only waits and hashes.
    // The largest go first: each needs its size again for its copy, and there is most room at the start.
    let large = jobs.filter { $0.0.size >= BackgroundDownloads.smallFileBytes }.sorted { $0.0.size > $1.0.size }
    await BackgroundDownloads.shared.start(large.map { OllamaRegistry.blobRequest($0.0, of: ref) })
    // The small ones are asked for as their turn comes, beside the large ones and many at a time.
    let small = jobs.filter { $0.0.size < BackgroundDownloads.smallFileBytes }

    try await withThrowingTaskGroup(of: Int.self) { group in
      var queues = [large.makeIterator(), small.makeIterator()]
      func enqueue(_ queue: Int) {
        guard let (layer, destination) = queues[queue].next() else { return }
        group.addTask {
          try await downloadWithRetry(layer, of: ref, to: destination)
          let done = destination.deletingLastPathComponent()
            .appending(path: doneMarker(for: destination.lastPathComponent, digest: layer.digest))
          FileManager.default.createFile(atPath: done.path, contents: nil)
          counter.finished(layer)
          BackgroundDownloads.shared.done(layer.digest, of: ref.display)
          return queue
        }
      }
      for _ in 0 ..< concurrentDownloads { enqueue(0) }
      for _ in 0 ..< concurrentSmallDownloads { enqueue(1) }
      while let queue = try await group.next() { enqueue(queue) }
    }

    // An install state file means patching already ran, so the config and template are done and each step resumes;
    // the macOS benchmark skips optimization to keep its full-precision reference.
    let optimizes = ProcessInfo.processInfo.environment["QUOCK_LLM_KEEP_HEAD"] == nil
    var state = optimizes ? InstallOptimizer.State.load(in: directory) : nil
    let unpacking = directory.appending(path: unpackingName)
    if state == nil {
      if manifest.gguf != nil {
        // Like the state below: unpacking may be what ends the app, or what fills the disk, at every launch.
        FileManager.default.createFile(atPath: unpacking.path, contents: nil)
        try await removingRefused(ref) { try BuildInspector.unpack(in: directory, manifest: manifest, of: ref) }
      }
      // Before the download one header spoke for each kind of tensor; now every file answers for itself.
      try await removingRefused(ref) { try await BuildInspector.check(downloadIn: directory, manifest: manifest, of: ref) }
      // Read before patching: an unquantized build has no quantization to derive.
      let isFullPrecision = try OllamaRegistry.quantization(ofTensorsIn: directory) == nil
      try patchConfiguration(in: directory)
      try ChatTemplates.installIfMissing(in: directory)
      if optimizes {
        let begun = InstallOptimizer.State(isFullPrecision: isFullPrecision)
        try begun.write(in: directory)
        state = begun
      }
    }
    // Only now: until the state above is on disk, a retry unpacks the source again.
    for file in [directory.appending(path: TernaryBuild.sourceName), unpacking] { try? FileManager.default.removeItem(at: file) }
    var flashBytes: Int64 = 0
    if var running = state {
      // Packing the largest table takes over 1 GB, which a model that is only kept warm must not hold meanwhile.
      await LocalEngine.shared.unloadIfIdle()
      flashBytes = try InstallOptimizer.optimize(
        directory: directory, isFullPrecision: running.isFullPrecision, state: &running)
    }
    try recordFileHashes(in: directory)
    // What is on disk now, not what was downloaded: the memory checks need the size of the weights that load.
    let installedBytes = try modelFiles(in: directory).reduce(Int64(0)) { total, file in
      total + Int64((try? file.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0)
    }
    let model = InstalledModel(
      reference: ref.display, bytes: installedBytes, installedAt: Date(), capabilities: capabilities,
      manifestDigest: manifest.digest, format: mlxFormat, residentBytes: installedBytes - flashBytes)
    try JSONEncoder().encode(model).write(to: directory.appending(path: markerName), options: .atomic)
    // Last: until the marker is written they are all that keeps a killed install from downloading everything again.
    try? removeResumeMarkers(in: directory)
    InstallOptimizer.State.clear(in: directory)
    return model
  }

  // A GGUF stays until it is written again as an MLX build of its size, its vocabulary as a tokenizer beside it.
  static func roomNeeded(for missing: [OllamaLayer], held: [String: Int64], unpacking source: OllamaLayer?) -> Int64 {
    let remaining = missing.reduce(Int64(0)) { $0 + max(0, $1.size - (held[$1.digest] ?? 0)) }
    let unpacked = source.map { $0.size + Int64(GGUFHeader.maxBytes) } ?? 0
    return remaining + max(installScratchBytes, missing.map(\.size).max() ?? 0, unpacked)
  }

  // A refused build can never finish installing, and nothing in the app lists its gigabytes for removal.
  private static func removingRefused<T>(_ ref: ModelReference, _ check: () async throws -> T) async throws -> T {
    do {
      return try await check()
    } catch let error as OllamaRegistryError {
      switch error {
      case .unsupportedBuild, .noMLXBuild: try? await remove(ref)
      default: break
      }
      throw error
    }
  }

  private static func downloadWithRetry(
    _ layer: OllamaLayer, of ref: ModelReference, to destination: URL
  ) async throws {
    // What a dropped transfer had is there for the next attempt, or for a pull retried after the app was closed.
    let partial = BackgroundDownloads.partialFile(for: layer.digest)
    var stalledAttempts = 0
    while true {
      try Task.checkCancellation()
      let received = AttemptProgress()
      let usedResume = FileManager.default.fileExists(atPath: partial.path)
      do {
        try await OllamaRegistry.download(layer, of: ref, to: destination) { _ in received.mark() }
        return
      } catch {
        let isKept = FileManager.default.fileExists(atPath: partial.path)
        // A resume record whose partial file iOS has since purged fails at once: start the file over, at no cost. With
        // bytes received it was sound, and the failure (no room for the copy, say) would only cost the whole file again.
        if usedResume, !isKept, !received.happened, !isTransient(error), !(error is CancellationError) { continue }
        // A large file on a slow link stalls many times in an hour; only attempts that received nothing count,
        // or received a damaged file, which could go on for ever.
        stalledAttempts = received.happened && !isDamaged(error) ? 1 : stalledAttempts + 1
        guard stalledAttempts < downloadAttempts, isTransient(error) else { throw error }
        let backoff = retryBaseDelay * pow(2, Double(stalledAttempts - 1))
        try await Task.sleep(for: .seconds(max(backoff, min(retryAfter(error), longestRetryDelay))))
      }
    }
  }


  private static func modelFiles(in directory: URL) throws -> [URL] {
    try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)
      .filter { !$0.lastPathComponent.hasPrefix(".") && !$0.lastPathComponent.hasPrefix("quock-") }
      .sorted { $0.lastPathComponent < $1.lastPathComponent }
  }

  // What the system will free up for a user-initiated download (purgeable caches included), not just empty blocks.
  static func availableDiskBytes(at url: URL) -> Int64? {
    let values = try? url.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey])
    return values?.volumeAvailableCapacityForImportantUsage
  }

  // Markers are the empty ".<file>.<digest prefix>" files written as each layer finishes downloading.
  static func removeResumeMarkers(in directory: URL) throws {
    let markers = try FileManager.default.contentsOfDirectory(
      at: directory, includingPropertiesForKeys: [.fileSizeKey]
    ).filter { url in
      let name = url.lastPathComponent
      return name.hasPrefix(".")
        && (name.hasSuffix(".resume") || (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) == 0)
    }
    for marker in markers { try FileManager.default.removeItem(at: marker) }
  }

  private struct Verified: Codable {
    // When every file was last read in full, not only looked at.
    let checked: Date
    let files: [String: VerifiedFile]
  }

  private struct VerifiedFile: Codable, Equatable {
    let bytes: Int
    let modified: Date
    let digest: String
  }

  // Nil for a file whose size or date cannot be read, which then counts as changed.
  private static func stamp(_ file: URL, digest: String) -> VerifiedFile? {
    guard let attributes = try? FileManager.default.attributesOfItem(atPath: file.path(percentEncoded: false)),
      let bytes = attributes[.size] as? Int, let modified = attributes[.modificationDate] as? Date
    else { return nil }
    return VerifiedFile(bytes: bytes, modified: modified, digest: digest)
  }

  // Hashing reads every file in full, so the first load has no need to do it again.
  static func recordFileHashes(in directory: URL, now: Date = Date()) throws {
    let files = try modelFiles(in: directory)
    // Read before hashing, as in `verifyFiles`.
    let stamps = files.map { stamp($0, digest: "") }
    let hashes = Dictionary(uniqueKeysWithValues: zip(files.map(\.lastPathComponent), try FileDigest.digests(of: files)))
    try JSONEncoder().encode(hashes).write(to: directory.appending(path: fileHashesName), options: .atomic)
    var verified: [String: VerifiedFile] = [:]
    for (file, stamp) in zip(files.map(\.lastPathComponent), stamps) {
      guard let stamp, let digest = hashes[file] else { continue }
      verified[file] = VerifiedFile(bytes: stamp.bytes, modified: stamp.modified, digest: digest)
    }
    record(Verified(checked: now, files: verified), in: directory)
  }

  // Best effort: without it the next load only hashes again.
  private static func record(_ verified: Verified, in directory: URL) {
    try? JSONEncoder().encode(verified).write(to: directory.appending(path: verifiedName), options: .atomic)
  }

  // Weights sit on disk for months; a file whose size or date changed since it was verified never reaches the loader
  // unread, and `inFull` reads the others too. True when that full read is due.
  @discardableResult
  static func verifyFiles(of ref: ModelReference, inFull: Bool = false, now: Date = Date()) throws -> Bool {
    let directory = directory(for: ref)
    let present = try modelFiles(in: directory)
    // Without a readable record nothing says the files are whole, and downloading again is the cure for that too.
    guard let data = try? Data(contentsOf: directory.appending(path: fileHashesName)),
      let expected = try? JSONDecoder().decode([String: String].self, from: data),
      Set(present.map(\.lastPathComponent)) == Set(expected.keys)
    else { throw LocalModelStoreError.corrupted(ref.display) }
    let record = directory.appending(path: verifiedName)
    let verified =
      inFull ? nil : (try? Data(contentsOf: record)).flatMap { try? JSONDecoder().decode(Verified.self, from: $0) }
    // Read before hashing, so a file changed meanwhile is hashed again next time.
    let stamps = Dictionary(uniqueKeysWithValues: present.map { file in
      (file.lastPathComponent, stamp(file, digest: expected[file.lastPathComponent] ?? ""))
    })
    let changed = present.filter { file in
      let name = file.lastPathComponent
      return stamps[name].flatMap { $0 }.map { $0 != verified?.files[name] } ?? true
    }
    let checked = verified?.checked ?? now
    // Either way round, so a clock set back does not put the read off for years.
    let isFullCheckDue = abs(now.timeIntervalSince(checked)) > fullCheckSeconds
    guard !changed.isEmpty else { return isFullCheckDue }
    // Nothing recorded about these files can be trusted any more.
    func damaged() -> LocalModelStoreError {
      try? FileManager.default.removeItem(at: record)
      return .corrupted(ref.display)
    }
    // Installs recorded before FileDigest carry one plain SHA-256 per file.
    let chunked = changed.filter { expected[$0.lastPathComponent]?.hasPrefix(FileDigest.prefix) == true }
    for (file, digest) in zip(chunked, try FileDigest.digests(of: chunked))
    where digest != expected[file.lastPathComponent] {
      throw damaged()
    }
    for file in changed where !chunked.contains(file) {
      guard try OllamaRegistry.sha256(of: file) == expected[file.lastPathComponent] else {
        throw damaged()
      }
    }
    self.record(Verified(checked: checked, files: stamps.compactMapValues { $0 }), in: directory)
    return isFullCheckDue
  }

  private static func isDamaged(_ error: Error) -> Bool {
    if case OllamaRegistryError.digestMismatch = error { return true }
    return false
  }

  private static func retryAfter(_ error: Error) -> TimeInterval {
    if case OllamaRegistryError.http(_, _, let seconds?) = error { return seconds }
    return 0
  }

  private static func isTransient(_ error: Error) -> Bool {
    if let urlError = error as? URLError {
      // Cancelled by the system or for another pull; when this one is, the wait before the next attempt ends it.
      return [
        .networkConnectionLost, .timedOut, .notConnectedToInternet, .cannotConnectToHost, .dnsLookupFailed, .cancelled,
        // The system's service sat these out by itself; the session for small files reports them, on a change of Wi-Fi.
        .cannotFindHost, .secureConnectionFailed,
      ].contains(urlError.code)
    }
    if case OllamaRegistryError.http(let status, _, _) = error { return status >= 500 || status == 429 }
    // A corrupted transfer fails its checksum; fetching it again is the fix.
    return isDamaged(error)
  }

  private static func capabilities(of manifest: OllamaManifest, ref: ModelReference) async -> [String] {
    var result = ["completion"]
    if let digest = manifest.configDigest,
      let data = try? await OllamaRegistry.blob(digest, of: ref),
      let blob = try? JSONDecoder().decode(OllamaConfigBlob.self, from: data), blob.isThinking
    {
      result.append("thinking")
    }
    return result
  }

  static func patchConfiguration(in directory: URL) throws {
    let url = directory.appending(path: "config.json")
    let data = try Data(contentsOf: url)
    guard var config = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
      throw OllamaRegistryError.malformedTensor("config.json")
    }
    // Both entries are the installer's to write: one names the weights' format, the other a file to read rows from.
    config["quantization"] = try OllamaRegistry.quantization(ofTensorsIn: directory)
    config[FlashEmbeddings.configKey] = nil
    try JSONSerialization.data(withJSONObject: config, options: [.prettyPrinted, .sortedKeys])
      .write(to: url, options: .atomic)
  }
}

// One pull per model at a time. A cancelled one still finishes the step it is in (optimizing and hashing do not stop), so
// the next waits for it; each waits only for the one before, and a finished one stays listed at no cost.
actor PullRegistry {
  private var tasks: [String: Task<InstalledModel, Error>] = [:]

  func start(
    _ model: String, _ pull: @escaping @Sendable () async throws -> InstalledModel
  ) -> Task<InstalledModel, Error> {
    let previous = tasks[model]
    let task = Task {
      _ = await previous?.result
      try Task.checkCancellation()
      return try await pull()
    }
    tasks[model] = task
    return task
  }

  func cancel(_ model: String) { tasks[model]?.cancel() }
}

enum LocalModelStoreError: LocalizedError {
  case corrupted(String)
  case insufficientSpace(needed: Int64, free: Int64)
  case diskFull

  var errorDescription: String? {
    switch self {
    case .corrupted(let ref): "The files of \(ref) are damaged. Remove the model and download it again."
    case .insufficientSpace(let needed, let free):
      "This model needs \(Self.gigabytes(needed)) of free storage and \(Self.gigabytes(free)) is available."
    // The app knows the reason by these words.
    case .diskFull: "Not enough storage to finish the download."
    }
  }

  private static func gigabytes(_ bytes: Int64) -> String {
    ByteCountFormatter.string(fromByteCount: bytes, countStyle: .file)
  }
}

// Bytes are reported as they arrive, not per file, because Gemma 4's 4.5 GB file would freeze the bar for minutes;
// a file restarted from zero counts nothing new until it passes its old offset, so the total never runs backwards.
private final class AttemptProgress: @unchecked Sendable {
  private let lock = NSLock()
  private var received = false

  func mark() { lock.withLock { received = true } }
  var happened: Bool { lock.withLock { received } }
}

final class PullProgress: @unchecked Sendable {
  private let lock = NSLock()
  private let total: Int64
  private let report: @Sendable (Int64, Int64) -> Void
  private var perLayer: [String: Int64] = [:]
  private var completed: Int64 = 0
  private var lastReport = Date.distantPast
  private var isStarted = false
  // The UI needs a few updates a second, not one per network buffer.
  private static let interval: TimeInterval = 0.2

  init(total: Int64, report: @escaping @Sendable (Int64, Int64) -> Void) {
    self.total = total
    self.report = report
  }

  // Until here it only counts, so that a resumed pull's first report has all it holds and does not climb from zero.
  func start() {
    let value = lock.withLock { () -> Int64 in
      isStarted = true
      return completed
    }
    report(value, total)
  }

  func received(_ written: Int64, of layer: OllamaLayer) {
    update(layer, to: min(written, layer.size), force: false)
  }

  func finished(_ layer: OllamaLayer) {
    update(layer, to: layer.size, force: true)
  }

  private func update(_ layer: OllamaLayer, to bytes: Int64, force: Bool) {
    lock.lock()
    let previous = perLayer[layer.digest] ?? 0
    if bytes > previous {
      perLayer[layer.digest] = bytes
      completed += bytes - previous
    }
    let now = Date()
    // The last bytes are always told: checking and installing the files takes long, and the row says so from there.
    let due = isStarted && (force || completed == total || now.timeIntervalSince(lastReport) >= Self.interval)
    if due { lastReport = now }
    let value = completed
    lock.unlock()
    if due { report(value, total) }
  }
}
