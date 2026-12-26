import Foundation

// The replies in flight, each with the model it runs on, so removing one model leaves the replies of another alone.
actor JobRegistry {
  private var jobs: [String: (model: ModelReference, task: Task<LocalStats, Error>)] = [:]
  // Stopped before they were added: JS sends the two calls at once and nothing orders them here.
  private var stoppedEarly = Set<String>()

  func add(_ id: String, _ model: ModelReference, _ task: Task<LocalStats, Error>) {
    if stoppedEarly.remove(id) != nil { task.cancel() } else { jobs[id] = (model, task) }
  }

  func remove(_ id: String) { jobs[id] = nil }

  func cancel(_ id: String) {
    if let job = jobs[id] { job.task.cancel() } else { stoppedEarly.insert(id) }
  }

  func cancel(model: ModelReference) {
    for (id, job) in jobs where job.model == model { cancel(id) }
  }
}
