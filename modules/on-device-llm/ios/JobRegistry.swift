import Foundation

// The replies in flight, each with the model it runs on, so removing one model leaves the replies of another alone.
actor JobRegistry {
  private var jobs: [String: (model: ModelReference, task: Task<LocalStats, Error>)] = [:]

  func add(_ id: String, _ model: ModelReference, _ task: Task<LocalStats, Error>) { jobs[id] = (model, task) }
  func remove(_ id: String) { jobs[id] = nil }
  func cancel(_ id: String) { jobs.removeValue(forKey: id)?.task.cancel() }

  func cancel(model: ModelReference) {
    for (id, job) in jobs where job.model == model { cancel(id) }
  }
}
