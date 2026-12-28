import Foundation

// The replies in flight, each with the model it runs on, so removing one model leaves the replies of another alone.
actor JobRegistry {
  private var jobs: [String: (model: ModelReference, task: Task<LocalStats, Error>)] = [:]
  // Stopped before they were added: JS sends the two calls at once and nothing orders them here. A stop that comes
  // after its reply's end looks the same and is never claimed, so only the latest are kept.
  private var stoppedEarly: [String] = []
  static let stopsKept = 16

  func add(_ id: String, _ model: ModelReference, _ task: Task<LocalStats, Error>) {
    guard let stop = stoppedEarly.firstIndex(of: id) else { return jobs[id] = (model, task) }
    stoppedEarly.remove(at: stop)
    task.cancel()
  }

  func remove(_ id: String) { jobs[id] = nil }

  func cancel(_ id: String) {
    if let job = jobs[id] { job.task.cancel() } else { stoppedEarly = (stoppedEarly + [id]).suffix(Self.stopsKept) }
  }

  func cancel(model: ModelReference) {
    for (id, job) in jobs where job.model == model { cancel(id) }
  }
}
