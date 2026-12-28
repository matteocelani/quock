package expo.modules.ondevicellm

import android.content.Context
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.job
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

internal data class LocalTurn(val role: String, val content: String)

internal sealed interface LocalEvent {
  data class Content(val text: String) : LocalEvent
  data class Thinking(val text: String) : LocalEvent
}

internal class LocalStats(
  val result: NativeEngine.Result,
  val stopReason: String,
  val peakMemoryBytes: Long,
) {
  fun dictionary(events: Int): Map<String, Any> = mapOf(
    "promptTokens" to result.promptTokens,
    "generatedTokens" to result.generatedTokens,
    "promptSeconds" to result.promptSeconds,
    "generateSeconds" to result.generateSeconds,
    "tokensPerSecond" to if (result.generateSeconds > 0) result.generatedTokens / result.generateSeconds else 0.0,
    "loadSeconds" to result.loadSeconds,
    "peakMemoryBytes" to peakMemoryBytes,
    "stopReason" to stopReason,
    "events" to events,
    "prefilledTokens" to result.prefilledTokens,
    "reusedTokens" to result.reusedTokens,
    "firstTokenSeconds" to result.firstTokenSeconds,
  )
}

// A reply from the moment it is asked for until it ends, so Stop also reaches one that waits its turn or loads its model.
private class ReplyRequest {
  @Volatile var model: ModelRef? = null
  private var waiting: Job? = null
  private var engine: NativeEngine? = null
  private var isStopped = false

  // Whoever is still waiting for the engine need not get it just to give it back.
  @Synchronized fun stop() {
    isStopped = true
    engine?.cancel()
    waiting?.cancel()
  }

  @Synchronized fun waitIn(job: Job) {
    waiting = job
    if (isStopped) job.cancel()
  }

  // False when it was stopped before its model was ready.
  @Synchronized fun start(on: NativeEngine): Boolean {
    waiting = null
    if (isStopped) return false
    on.clearCancel()
    engine = on
    return true
  }

  // From here a late Stop must not reach the engine, which may already run the next reply.
  @Synchronized fun end() {
    engine = null
  }

  val wasStopped: Boolean @Synchronized get() = isStopped
}

internal class InsufficientMemoryException(val needed: Long, val available: Long) :
  Exception("Not enough free memory to run this model (${needed shr 20} MB needed, ${available shr 20} MB free).")

// Holds the one model that is loaded and runs replies on it, one at a time. A different model replaces it.
internal class LocalEngine(private val context: Context, private val store: ModelStore) {
  private val lock = Mutex()
  private var loaded: Pair<ModelRef, NativeEngine>? = null
  // The model loaded or being loaded, readable without the lock a running reply holds.
  @Volatile private var inUse: ModelRef? = null
  private val requests = ConcurrentHashMap<String, ReplyRequest>()

  suspend fun prepare(ref: ModelRef): Boolean = lock.withLock {
    if (store.installed(ref) == null) return false
    withContext(Dispatchers.Default) { engine(ref) }
    true
  }

  suspend fun unload() = lock.withLock { release() }

  // For a model that is only kept warm: a reply or a load in flight goes on, and this does nothing.
  fun unloadIfIdle() {
    if (!lock.tryLock()) return
    try {
      release()
    } finally {
      lock.unlock()
    }
  }

  // Stops the replies of `ref` and lets it go; another model's are left alone. It does not queue for the lock: a reply
  // waiting there on another model would run whole first, and by loading that model it does this job itself.
  suspend fun unload(ref: ModelRef) {
    requests.values.filter { it.model == ref }.forEach { it.stop() }
    while (inUse == ref) {
      if (lock.tryLock()) {
        try {
          if (inUse == ref) release()
        } finally {
          lock.unlock()
        }
      } else {
        delay(UNLOAD_POLL_MS)
      }
    }
  }

  // Can arrive before the reply it is for: the two calls reach this class on different threads.
  fun cancel(requestId: String) = requests.getOrPut(requestId) { ReplyRequest() }.stop()

  fun cancelAll() = requests.values.forEach { it.stop() }

  suspend fun generate(
    requestId: String,
    ref: ModelRef,
    turns: List<LocalTurn>,
    think: Boolean?,
    maxTokens: Int,
    keptTurns: Int = 1,
    // A request beside the chat (its title): the chat's cached prompt stays ready for its next message.
    isAside: Boolean = false,
    onEvent: (LocalEvent) -> Unit,
  ): LocalStats {
    val request = requests.getOrPut(requestId) { ReplyRequest() }
    request.model = ref
    return try {
      coroutineScope {
        request.waitIn(coroutineContext.job)
        lock.withLock { reply(request, ref, turns, think, maxTokens, keptTurns, isAside, onEvent) }
      }
    } catch (error: CancellationException) {
      if (request.wasStopped) stopped() else throw error
    } finally {
      requests.remove(requestId)
    }
  }

  private fun stopped() = LocalStats(NativeEngine.Result(0, 0, 0, 0, "cancelled", 0.0, 0.0, 0.0, 0.0), "cancelled", 0)

  private suspend fun reply(
    request: ReplyRequest,
    ref: ModelRef,
    turns: List<LocalTurn>,
    think: Boolean?,
    maxTokens: Int,
    keptTurns: Int,
    isAside: Boolean,
    onEvent: (LocalEvent) -> Unit,
  ): LocalStats =
    withContext(Dispatchers.Default) {
      val engine = engine(ref)
      if (!request.start(engine)) return@withContext stopped()
      try {
        var lowMemory = false
        val result = engine.generate(
          turns.map { it.role to it.content }, if (think == null) -1 else if (think) 1 else 0, keptTurns, maxTokens,
          isAside,
        ) { thinking, bytes ->
          if (DeviceMemory.isLow(context)) {
            lowMemory = true
            return@generate false
          }
          val text = String(bytes, Charsets.UTF_8)
          onEvent(if (thinking) LocalEvent.Thinking(text) else LocalEvent.Content(text))
          true
        }
        if (result.stopReason == "failed") throw IllegalStateException("The model could not read the prompt.")
        // The engine only knows it was told to stop; memory running out is known here.
        val stopReason = if (lowMemory) "lowMemory" else result.stopReason
        LocalStats(result, stopReason, engine.modelBytes + DeviceMemory.KV_ALLOWANCE_BYTES)
      } finally {
        request.end()
      }
    }

  private fun engine(ref: ModelRef): NativeEngine {
    loaded?.let { (current, engine) -> if (current == ref) return engine }
    release()
    inUse = ref
    val weights = store.weights(ref)
    val needed = (store.installed(ref)?.bytes ?: weights.length()) + DeviceMemory.KV_ALLOWANCE_BYTES
    val available = DeviceMemory.availableBytes(context)
    // Mapped weights count only as pages that can be dropped, so the check is against what a model may take of the
    // whole device, with what is free right now as the lower bound for the part that is not droppable.
    if (needed > DeviceMemory.budgetBytes(context) || DeviceMemory.KV_ALLOWANCE_BYTES * 2 > available) {
      throw InsufficientMemoryException(needed, available)
    }
    val engine = NativeEngine.load(context, weights.path, DeviceMemory.contextTokens(context), DeviceMemory.inferenceThreads())
    loaded = ref to engine
    return engine
  }

  private fun release() {
    loaded?.second?.close()
    loaded = null
    inUse = null
  }

  private companion object {
    // How often a removal looks whether the reply it stopped has ended.
    const val UNLOAD_POLL_MS = 50L
  }
}
