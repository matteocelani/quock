import Foundation

// A background URLSession carries Gemma 4's 8.9 GB while the phone is locked or the app closed, for a later `collect`.
// Small files take a plain session, which ends with the app: the daemon needs seconds for each, and Gemma has 1,500.
final class BackgroundDownloads: NSObject, URLSessionDownloadDelegate, @unchecked Sendable {
  static let shared = BackgroundDownloads()
  static var identifier: String { (Bundle.main.bundleIdentifier ?? "quock") + ".model-downloads" }

  struct Request: Sendable {
    let key: String
    let url: URL
    var isSmall = false
  }

  // A task's number is its own only within its session.
  private struct TransferID: Hashable {
    let isQuick: Bool
    let number: Int
  }

  private struct Transfer {
    let id: TransferID
    let task: URLSessionDownloadTask
  }

  // What a stopped transfer had, kept beside the staged files: Gemma 4's per-layer table alone is 4.5 GB.
  private struct Partial: Codable {
    let bytes: Int64
    let resumeData: Data
  }

  private struct Pull {
    var keys: Set<String>
    let onBytes: @Sendable (_ key: String, _ received: Int64) -> Void
  }

  private struct Stop {
    var unreported: [TransferID: String]
    let continuation: CheckedContinuation<Void, Never>
  }

  private struct Waiter {
    let continuation: CheckedContinuation<URL, Error>
    let onWritten: @Sendable (Int64) -> Void
  }

  private let lock = NSLock()
  private var waiters: [String: Waiter] = [:]
  private var failures: [String: Error] = [:]
  private var claimed: Set<String> = []
  private static let claimPollInterval: UInt64 = 100_000_000
  private var progress: [String: Int64] = [:]
  // Files being transferred; the daemon's are read from it once per launch, then kept up to date here.
  private var active: [String: Transfer] = [:]
  private var hasAdoptedEarlierTasks = false
  // Reported before the adoption above: the daemon's list may still name them, and nothing would report them again.
  private var endedBeforeAdoption: Set<TransferID> = []
  // By model. Two models can share a file, and stopping one must not stop the other's.
  private var pulls: [String: Pull] = [:]
  private var stops: [UUID: Stop] = [:]
  // Reports come within a second; past this the transfers are taken for gone, or a resume would wait for ever.
  var stopTimeout: TimeInterval = 10
  // Handed over by the app delegate when iOS relaunches the app for this session's events; called once they are in.
  private var systemCompletion: (() -> Void)?

  // iOS hands over a session's events on the main thread while a pull may be asking for it on another: a `lazy var`
  // could make two with one identifier. Recursive, since the quick session is built from the other.
  private let sessionLock = NSRecursiveLock()
  private var openSession: URLSession?
  var session: URLSession {
    sessionLock.withLock {
      let session = openSession ?? makeSession()
      openSession = session
      return session
    }
  }

  private func makeSession() -> URLSession {
    #if os(iOS)
      let configuration = URLSessionConfiguration.background(withIdentifier: Self.identifier)
      configuration.sessionSendsLaunchEvents = true
      configuration.isDiscretionary = false
    #else
      // The macOS benchmark is a command-line tool, which background sessions do not serve; the delegate path is the same.
      let configuration = URLSessionConfiguration.default
    #endif
    configuration.timeoutIntervalForResource = 7 * 24 * 3600
    return URLSession(configuration: configuration, delegate: self, delegateQueue: nil)
  }

  static let smallFileBytes: Int64 = 1 << 20
  private static let quickName = "quick"
  let quickConfiguration: URLSessionConfiguration = {
    let configuration = URLSessionConfiguration.default
    // Measured on an iPhone: 300 files in 11 s, where the daemon brought 142 a minute at best.
    configuration.httpMaximumConnectionsPerHost = 8
    // Without a network it waits for one, as the daemon does.
    configuration.waitsForConnectivity = true
    configuration.urlCache = nil
    return configuration
  }()

  // The same delegate on the same queue: what comes in is staged, counted and reported in one place.
  private var openQuickSession: URLSession?
  var quickSession: URLSession {
    sessionLock.withLock {
      if let openQuickSession { return openQuickSession }
      let quick = URLSession(configuration: quickConfiguration, delegate: self, delegateQueue: session.delegateQueue)
      quick.sessionDescription = Self.quickName
      openQuickSession = quick
      return quick
    }
  }

  private static func id(of task: URLSessionTask, in session: URLSession) -> TransferID {
    TransferID(isQuick: session.sessionDescription == quickName, number: task.taskIdentifier)
  }

  static var stagingDirectory: URL { LocalModelStore.root.appending(path: ".staging", directoryHint: .isDirectory) }

  static func stagedFile(for key: String) -> URL {
    stagingDirectory.appending(path: key.replacingOccurrences(of: ":", with: "-"))
  }

  static func partialFile(for key: String) -> URL { stagedFile(for: key).appendingPathExtension("resume") }

  private static func partial(for key: String) -> Partial? {
    guard let data = try? Data(contentsOf: partialFile(for: key)) else { return nil }
    // Earlier versions kept the bare resume data, beside the model.
    return (try? PropertyListDecoder().decode(Partial.self, from: data)) ?? Partial(bytes: 0, resumeData: data)
  }

  private func adoptEarlierTasks() async {
    try? FileManager.default.createDirectory(at: Self.stagingDirectory, withIntermediateDirectories: true)
    guard !lock.withLock({ hasAdoptedEarlierTasks }) else { return }
    adopt(await session.allTasks)
  }

  // One being cancelled still has its end, and what it had, to report.
  func adopt(_ tasks: [URLSessionTask]) {
    lock.withLock {
      guard !hasAdoptedEarlierTasks else { return }
      hasAdoptedEarlierTasks = true
      for case let task as URLSessionDownloadTask in tasks where task.state != .completed {
        let id = Self.id(of: task, in: session)
        guard let key = task.taskDescription, !endedBeforeAdoption.contains(id) else { continue }
        active[key] = Transfer(id: id, task: task)
        progress[key] = max(progress[key] ?? 0, task.countOfBytesReceived)
      }
      endedBeforeAdoption = []
    }
  }

  // Hands `onBytes` every byte of the model's files from here on, whoever waits for them, and returns what is already
  // in hand: staged, transferring, or kept from a transfer that stopped.
  func begin(
    _ model: String, keys: Set<String>, onBytes: @escaping @Sendable (_ key: String, _ received: Int64) -> Void
  ) async -> [String: Int64] {
    await adoptEarlierTasks()
    let running = lock.withLock { () -> [String: Int64] in
      pulls[model] = Pull(keys: keys, onBytes: onBytes)
      return progress
    }
    return Self.received(keys, running: running)
  }

  private static func received(_ keys: Set<String>, running: [String: Int64]) -> [String: Int64] {
    var received: [String: Int64] = [:]
    for key in keys { received[key] = stagedBytes(for: key) ?? running[key] ?? partial(for: key)?.bytes }
    return received
  }

  // What `begin` would return, for a pull nobody has begun yet, and whether the system is still fetching any of it.
  func held(_ keys: Set<String>) async -> (received: [String: Int64], isTransferring: Bool) {
    await adoptEarlierTasks()
    let (running, isTransferring) = lock.withLock { (progress, !keys.isDisjoint(with: active.keys)) }
    return (Self.received(keys, running: running), isTransferring)
  }

  // The file is in the model's folder: from here on the pull has no say in what happens to another transfer of it.
  func done(_ key: String, of model: String) { lock.withLock { _ = pulls[model]?.keys.remove(key) } }

  func end(_ model: String) { lock.withLock { pulls[model] = nil } }

  private static func stagedBytes(for key: String) -> Int64? {
    (try? stagedFile(for: key).resourceValues(forKeys: [.fileSizeKey]).fileSize).map(Int64.init)
  }

  // Queues every request that is neither staged already nor transferring in the daemon (from this launch or one
  // before it). Cheap to call again for a single file.
  func start(_ requests: [Request]) async {
    await adoptEarlierTasks()
    // A cancel stops what runs at that moment, so nothing may be queued behind it.
    for request in requests where !Task.isCancelled {
      lock.withLock {
        guard active[request.key] == nil,
          !FileManager.default.fileExists(atPath: Self.stagedFile(for: request.key).path)
        else { return }
        let partial = Self.partial(for: request.key)
        // What the daemon kept of a file is for the daemon to go on from.
        let owner = request.isSmall && partial == nil ? quickSession : session
        let task = partial.map { owner.downloadTask(withResumeData: $0.resumeData) } ?? owner.downloadTask(with: request.url)
        task.taskDescription = request.key
        active[request.key] = Transfer(id: Self.id(of: task, in: owner), task: task)
        progress[request.key] = partial?.bytes
        // An earlier transfer's failure, a pause above all, is not this one's.
        failures[request.key] = nil
        task.resume()
      }
    }
  }

  // One caller at a time has a file, from asking for it to being done with its staged copy: there is one copy and one
  // place to wait for it, and models do share files.
  func claim(_ key: String) async throws {
    while !lock.withLock({ claimed.insert(key).inserted }) { try await Task.sleep(nanoseconds: Self.claimPollInterval) }
  }

  func release(_ key: String) { lock.withLock { _ = claimed.remove(key) } }

  // Waits for one queued file and hands back its staged copy; the caller, who has claimed it, moves or deletes that.
  // Cancelling ends the wait alone: one failed file cancels its siblings' waits, and only `pause` stops a transfer.
  func collect(_ request: Request, onWritten: @escaping @Sendable (Int64) -> Void) async throws -> URL {
    let staged = Self.stagedFile(for: request.key)
    return try await withTaskCancellationHandler {
      try await withCheckedThrowingContinuation { continuation in
        lock.lock()
        if Task.isCancelled {
          // Then `onCancel` ran before there was a waiter to wake.
          lock.unlock()
          continuation.resume(throwing: CancellationError())
        } else if FileManager.default.fileExists(atPath: staged.path) {
          lock.unlock()
          continuation.resume(returning: staged)
        } else if let failure = failures.removeValue(forKey: request.key) {
          lock.unlock()
          continuation.resume(throwing: failure)
        } else if active[request.key] == nil {
          // Its staged copy went after it was asked for, with a model removed: nothing would ever wake this up.
          lock.unlock()
          continuation.resume(throwing: URLError(.networkConnectionLost))
        } else {
          waiters[request.key] = Waiter(continuation: continuation, onWritten: onWritten)
          lock.unlock()
        }
      }
    } onCancel: {
      lock.withLock { waiters.removeValue(forKey: request.key) }?.continuation.resume(throwing: CancellationError())
    }
  }

  // Stops every transfer of the model, waited for or not, and keeps what each had. Returns once all have reported their
  // end, or `stopTimeout` later: before that, `start` would take them for running. Its files are its own and `keys`.
  @discardableResult
  func pause(_ model: String, keys: Set<String>) async -> Set<String> {
    await adoptEarlierTasks()
    let stopped = lock.withLock { keys.union(pulls[model]?.keys ?? []) }.subtracting(keysOfPulls(otherThan: model))
    await withCheckedContinuation { continuation in
      let id = UUID()
      let tasks = lock.withLock { () -> [URLSessionDownloadTask] in
        let running = active.filter { stopped.contains($0.key) }
        guard !running.isEmpty else { return [] }
        stops[id] = Stop(
          unreported: Dictionary(uniqueKeysWithValues: running.map { ($0.value.id, $0.key) }),
          continuation: continuation)
        return running.values.map(\.task)
      }
      guard !tasks.isEmpty else { return continuation.resume() }
      // The resume data comes with the error each task ends with.
      tasks.forEach { $0.cancel { _ in } }
      DispatchQueue.global().asyncAfter(deadline: .now() + stopTimeout) { self.giveUp(id) }
    }
    return stopped
  }

  // A report that comes after all is still used: what it kept is saved, unless a new transfer of the file is running.
  private func giveUp(_ id: UUID) {
    let (stop, left) = lock.withLock { () -> (Stop?, [Waiter]) in
      let stop = stops.removeValue(forKey: id)
      let gone = (stop?.unreported ?? [:]).filter { active[$1]?.id == $0 }.values
      gone.forEach { active[$0] = nil }
      return (stop, gone.compactMap { waiters.removeValue(forKey: $0) })
    }
    // A pull still waiting for one would never end, and the next one waits for that.
    left.forEach { $0.continuation.resume(throwing: URLError(.cancelled)) }
    stop?.continuation.resume()
  }

  private func keysOfPulls(otherThan model: String) -> Set<String> {
    lock.withLock { pulls.filter { $0.key != model }.values.reduce(into: []) { $0.formUnion($1.keys) } }
  }

  // For a pull abandoned or a model removed: stops its transfers and drops all they had, but for the files `sparing`
  // names and those a pull begun meanwhile needs.
  func cancel(_ model: String, keys: Set<String>, sparing: Set<String> = []) async {
    func drop(_ keys: Set<String>) {
      for key in keys.subtracting(sparing).subtracting(keysOfPulls(otherThan: model)) {
        try? FileManager.default.removeItem(at: Self.stagedFile(for: key))
        try? FileManager.default.removeItem(at: Self.partialFile(for: key))
      }
    }
    // Once before the wait: should the app be closed in it, nothing would ever ask for these again.
    drop(keys)
    drop(await pause(model, keys: keys))
  }

  // Deletes what came in once its model was gone, up to 4.5 GB that no record names. Spared: `needed`, what is being
  // transferred, and the files of every pull that has begun, which looks at what is staged only after it is listed here.
  func sweep(sparing needed: Set<String>) async {
    let staged = (try? FileManager.default.contentsOfDirectory(atPath: Self.stagingDirectory.path)) ?? []
    await adoptEarlierTasks()
    lock.withLock {
      let keys = pulls.values.reduce(into: needed.union(active.keys)) { $0.formUnion($1.keys) }
      let kept = Set(keys.flatMap { [Self.stagedFile(for: $0), Self.partialFile(for: $0)] }.map(\.lastPathComponent))
      // Any other name is a file still being written.
      for name in staged where name.hasPrefix("sha256-") && !kept.contains(name) {
        try? FileManager.default.removeItem(at: Self.stagingDirectory.appending(path: name))
      }
    }
  }

  func handleEvents(completion: @escaping () -> Void) {
    lock.withLock { systemCompletion = completion }
    _ = session
  }

  func urlSession(
    _ session: URLSession, downloadTask: URLSessionDownloadTask, didWriteData bytesWritten: Int64,
    totalBytesWritten: Int64, totalBytesExpectedToWrite: Int64
  ) {
    guard let key = downloadTask.taskDescription else { return }
    // The text of a refusal is not the file: taken for progress, it had the pull ask again every second for ever.
    if let status = (downloadTask.response as? HTTPURLResponse)?.statusCode, !(200 ..< 300).contains(status) { return }
    // A small file counts once it is in: stopped before that it starts over, and the count must not go back.
    let isCounted = !Self.id(of: downloadTask, in: session).isQuick
    let onWritten = lock.withLock { () -> ((Int64) -> Void)? in
      if isCounted { progress[key] = totalBytesWritten }
      return waiters[key]?.onWritten
    }
    onWritten?(totalBytesWritten)
    if isCounted { report(key, totalBytesWritten) }
  }

  private func report(_ key: String, _ received: Int64) {
    let concerned = lock.withLock { pulls.values.filter { $0.keys.contains(key) } }
    for pull in concerned { pull.onBytes(key, received) }
  }

  // The file must leave the system's location before this returns, so it is staged here, under its digest.
  func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didFinishDownloadingTo location: URL) {
    guard let key = downloadTask.taskDescription else { return }
    try? FileManager.default.removeItem(at: Self.partialFile(for: key))
    let response = downloadTask.response as? HTTPURLResponse
    let status = response?.statusCode ?? 0
    guard status == 200 || status == 206 else {
      let retryAfter = response?.value(forHTTPHeaderField: "Retry-After").flatMap { Int($0) }.map(TimeInterval.init)
      let refusal = OllamaRegistryError.http(status, key, retryAfter: retryAfter)
      finish(key, Self.id(of: downloadTask, in: session), with: .failure(refusal))
      return
    }
    let staged = Self.stagedFile(for: key)
    do {
      try? FileManager.default.removeItem(at: staged)
      try FileManager.default.moveItem(at: location, to: staged)
      if let bytes = Self.stagedBytes(for: key) { report(key, bytes) }
      finish(key, Self.id(of: downloadTask, in: session), with: .success(staged))
    } catch {
      finish(key, Self.id(of: downloadTask, in: session), with: .failure(error))
    }
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    guard let error, let key = task.taskDescription else { return }
    let id = Self.id(of: task, in: session)
    let (isStale, bytes) = lock.withLock {
      (active[key].map { $0.id != id } ?? false, progress[key] ?? task.countOfBytesReceived)
    }
    // A small file starts over: at its size nothing is lost.
    guard !isStale, !id.isQuick else { return finish(key, id, with: .failure(error)) }
    let file = Self.partialFile(for: key)
    if let resumeData = (error as? URLError)?.downloadTaskResumeData {
      try? PropertyListEncoder().encode(Partial(bytes: bytes, resumeData: resumeData)).write(to: file, options: .atomic)
    } else if (error as? URLError)?.code != .cancelled {
      // A transfer stopped before it got going can end with nothing to resume, and what it was resuming still stands.
      try? FileManager.default.removeItem(at: file)
    }
    finish(key, id, with: .failure(error))
  }

  func urlSessionDidFinishEvents(forBackgroundURLSession session: URLSession) {
    let completion = lock.withLock { () -> (() -> Void)? in
      defer { systemCompletion = nil }
      return systemCompletion
    }
    DispatchQueue.main.async { completion?() }
  }

  private func finish(_ key: String, _ transfer: TransferID, with result: Result<URL, Error>) {
    lock.lock()
    if !hasAdoptedEarlierTasks { endedBeforeAdoption.insert(transfer) }
    for id in stops.keys { stops[id]?.unreported[transfer] = nil }
    let over = stops.filter { $0.value.unreported.isEmpty }
    over.keys.forEach { stops[$0] = nil }
    // Reported late, with a new transfer of the file under way: a failure is no news, a file makes the new one useless.
    let newer = active[key].flatMap { $0.id == transfer ? nil : $0 }
    if newer == nil {
      progress[key] = nil
      active[key] = nil
    } else if case .failure = result {
      lock.unlock()
      over.values.forEach { $0.continuation.resume() }
      return
    }
    let waiter = waiters.removeValue(forKey: key)
    if waiter == nil, case .failure(let error) = result { failures[key] = error }
    lock.unlock()
    newer?.task.cancel()
    over.values.forEach { $0.continuation.resume() }
    switch result {
    case .success(let url): waiter?.continuation.resume(returning: url)
    case .failure(let error): waiter?.continuation.resume(throwing: error)
    }
  }
}
