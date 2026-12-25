import Foundation

// A background URLSession keeps Gemma 4's 8.9 GB transfer alive while the phone is locked or the app is closed;
// `start` queues every file at once and `collect` hands finished ones to hashing, even from an earlier launch.
final class BackgroundDownloads: NSObject, URLSessionDownloadDelegate, @unchecked Sendable {
  static let shared = BackgroundDownloads()
  static var identifier: String { (Bundle.main.bundleIdentifier ?? "quock") + ".model-downloads" }

  struct Request: Sendable {
    let key: String
    let url: URL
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
    var unreported: [Int: String]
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
  // Files with a transfer in the daemon; read from it once per launch, then kept up to date here.
  private var active: [String: URLSessionDownloadTask] = [:]
  private var hasAdoptedEarlierTasks = false
  // Reported before the adoption above: the daemon's list may still name them, and nothing would report them again.
  private var endedBeforeAdoption: Set<Int> = []
  // By model. Two models can share a file, and stopping one must not stop the other's.
  private var pulls: [String: Pull] = [:]
  private var stops: [UUID: Stop] = [:]
  // Reports come within a second; past this the transfers are taken for gone, or a resume would wait for ever.
  var stopTimeout: TimeInterval = 10
  // Handed over by the app delegate when iOS relaunches the app for this session's events; called once they are in.
  private var systemCompletion: (() -> Void)?

  private(set) lazy var session: URLSession = {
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
  }()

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
        guard let key = task.taskDescription, !endedBeforeAdoption.contains(task.taskIdentifier) else { continue }
        active[key] = task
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
    for request in requests {
      lock.withLock {
        guard active[request.key] == nil,
          !FileManager.default.fileExists(atPath: Self.stagedFile(for: request.key).path)
        else { return }
        let partial = Self.partial(for: request.key)
        let task = partial.map { session.downloadTask(withResumeData: $0.resumeData) }
          ?? session.downloadTask(with: request.url)
        task.taskDescription = request.key
        active[request.key] = task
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
  func collect(_ request: Request, onWritten: @escaping @Sendable (Int64) -> Void) async throws -> URL {
    let staged = Self.stagedFile(for: request.key)
    return try await withTaskCancellationHandler {
      try await withCheckedThrowingContinuation { continuation in
        lock.lock()
        if FileManager.default.fileExists(atPath: staged.path) {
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
      lock.withLock { active[request.key] }?.cancel { _ in }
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
          unreported: Dictionary(uniqueKeysWithValues: running.map { ($0.value.taskIdentifier, $0.key) }),
          continuation: continuation)
        return Array(running.values)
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
      let gone = (stop?.unreported ?? [:]).filter { active[$1]?.taskIdentifier == $0 }.values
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

  func handleEvents(completion: @escaping () -> Void) {
    lock.withLock { systemCompletion = completion }
    _ = session
  }

  func urlSession(
    _ session: URLSession, downloadTask: URLSessionDownloadTask, didWriteData bytesWritten: Int64,
    totalBytesWritten: Int64, totalBytesExpectedToWrite: Int64
  ) {
    guard let key = downloadTask.taskDescription else { return }
    let onWritten = lock.withLock { () -> ((Int64) -> Void)? in
      progress[key] = totalBytesWritten
      return waiters[key]?.onWritten
    }
    onWritten?(totalBytesWritten)
    report(key, totalBytesWritten)
  }

  private func report(_ key: String, _ received: Int64) {
    let concerned = lock.withLock { pulls.values.filter { $0.keys.contains(key) } }
    for pull in concerned { pull.onBytes(key, received) }
  }

  // The file must leave the system's location before this returns, so it is staged here, under its digest.
  func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didFinishDownloadingTo location: URL) {
    guard let key = downloadTask.taskDescription else { return }
    try? FileManager.default.removeItem(at: Self.partialFile(for: key))
    let status = (downloadTask.response as? HTTPURLResponse)?.statusCode ?? 0
    guard status == 200 || status == 206 else {
      finish(key, downloadTask, with: .failure(OllamaRegistryError.http(status, key)))
      return
    }
    let staged = Self.stagedFile(for: key)
    do {
      try? FileManager.default.removeItem(at: staged)
      try FileManager.default.moveItem(at: location, to: staged)
      if let bytes = Self.stagedBytes(for: key) { report(key, bytes) }
      finish(key, downloadTask, with: .success(staged))
    } catch {
      finish(key, downloadTask, with: .failure(error))
    }
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    guard let error, let key = task.taskDescription else { return }
    let (isStale, bytes) = lock.withLock {
      (active[key].map { $0.taskIdentifier != task.taskIdentifier } ?? false, progress[key] ?? task.countOfBytesReceived)
    }
    guard !isStale else { return finish(key, task, with: .failure(error)) }
    let file = Self.partialFile(for: key)
    if let resumeData = (error as? URLError)?.downloadTaskResumeData {
      try? PropertyListEncoder().encode(Partial(bytes: bytes, resumeData: resumeData)).write(to: file, options: .atomic)
    } else if (error as? URLError)?.code != .cancelled {
      // A transfer stopped before it got going can end with nothing to resume, and what it was resuming still stands.
      try? FileManager.default.removeItem(at: file)
    }
    finish(key, task, with: .failure(error))
  }

  func urlSessionDidFinishEvents(forBackgroundURLSession session: URLSession) {
    let completion = lock.withLock { () -> (() -> Void)? in
      defer { systemCompletion = nil }
      return systemCompletion
    }
    DispatchQueue.main.async { completion?() }
  }

  private func finish(_ key: String, _ task: URLSessionTask, with result: Result<URL, Error>) {
    lock.lock()
    if !hasAdoptedEarlierTasks { endedBeforeAdoption.insert(task.taskIdentifier) }
    for id in stops.keys { stops[id]?.unreported[task.taskIdentifier] = nil }
    let over = stops.filter { $0.value.unreported.isEmpty }
    over.keys.forEach { stops[$0] = nil }
    // Reported late, with a new transfer of the file under way: a failure is no news, a file makes the new one useless.
    let newer = active[key].flatMap { $0.taskIdentifier == task.taskIdentifier ? nil : $0 }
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
    newer?.cancel()
    over.values.forEach { $0.continuation.resume() }
    switch result {
    case .success(let url): waiter?.continuation.resume(returning: url)
    case .failure(let error): waiter?.continuation.resume(throwing: error)
    }
  }
}
