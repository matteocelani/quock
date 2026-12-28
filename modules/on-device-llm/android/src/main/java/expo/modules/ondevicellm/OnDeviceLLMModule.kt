package expo.modules.ondevicellm

import android.content.ComponentCallbacks2
import android.content.res.Configuration
import android.os.Build
import android.view.WindowManager
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class OnDeviceLLMModule : Module() {
  private val context get() = appContext.reactContext ?: throw CodedException("No application context.")
  private val store by lazy { ModelStore(context) }
  private val engine by lazy { LocalEngine(context, store) }
  // By model: until a pull has its download, only its job can stop it.
  private val pulls = ConcurrentHashMap<String, Job>()
  private var screenHolds = 0
  // The system asks for memory back, or lists the app among those to close: a model kept warm goes first.
  private val memoryCallbacks = object : ComponentCallbacks2 {
    override fun onTrimMemory(level: Int) {
      if (level >= ComponentCallbacks2.TRIM_MEMORY_BACKGROUND) unloadIdle()
    }

    @Deprecated("Still what older versions of Android call")
    override fun onLowMemory() = unloadIdle()

    override fun onConfigurationChanged(newConfig: Configuration) = Unit

    private fun unloadIdle() {
      appContext.backgroundCoroutineScope.launch { engine.unloadIfIdle() }
    }
  }

  override fun definition() = ModuleDefinition {
    Name("OnDeviceLLM")

    Events("onPullProgress", "onGenerateEvent")

    OnCreate {
      context.registerComponentCallbacks(memoryCallbacks)
      SelfTest.runIfRequested(context, store, engine)
    }

    OnDestroy {
      appContext.reactContext?.unregisterComponentCallbacks(memoryCallbacks)
      engine.cancelAll()
    }

    // The CPU kernels are built for 64-bit ARM (x86_64 for the emulator), and a model needs room to run beside the
    // system; below 4 GB the cloud path serves the chat better.
    Function("isSupported") {
      val abis = Build.SUPPORTED_ABIS.toSet()
      (abis.contains("arm64-v8a") || abis.contains("x86_64")) && DeviceMemory.totalBytes(context) >= (3500L shl 20)
    }

    Function("listInstalled") {
      store.list().map {
        mapOf(
          "model" to it.reference, "bytes" to it.bytes, "installedAt" to it.installedAt,
          "capabilities" to it.capabilities,
        )
      }
    }

    AsyncFunction("catalog") Coroutine { models: List<String> ->
      coroutineScope {
        models.mapNotNull { runCatching { ModelRef.parse(it) }.getOrNull() }.map { ref ->
          async {
            runCatching {
              val manifest = OllamaRegistry.manifest(ref)
              val layer = manifest.modelLayer ?: return@runCatching null
              // Offered only when this phone could run it: weights plus the cache they need beside them.
              if (layer.size + DeviceMemory.KV_ALLOWANCE_BYTES > DeviceMemory.budgetBytes(context)) return@runCatching null
              mapOf("model" to ref.display, "bytes" to layer.size, "capabilities" to store.capabilities(ref, manifest))
            }.getOrNull()
          }
        }.awaitAll().filterNotNull().sortedBy { it["bytes"] as Long }
      }
    }

    AsyncFunction("pull") Coroutine { model: String ->
      val ref = ModelRef.parse(model)
      coroutineScope {
        val job = coroutineContext.job
        pulls[ref.display] = job
        try {
          val installed = store.pull(ref) { completed, total ->
            sendEvent("onPullProgress", mapOf("model" to ref.display, "completed" to completed, "total" to total))
          }
          mapOf("model" to installed.reference, "bytes" to installed.bytes)
        } finally {
          pulls.remove(ref.display, job)
        }
      }
    }

    // The system DownloadManager has no public pause, so Android offers Cancel only; the JS side hides Pause.
    Function("supportsPause") { false }

    // Always active: the system carries a download on by itself, and there is no pause to respect.
    AsyncFunction("unfinishedPulls") Coroutine { ->
      store.unfinished().map {
        mapOf("model" to it.reference, "completed" to it.completed, "total" to it.total, "isActive" to true)
      }
    }

    // The pull first: one still asking for the manifest has no download to remove, and would go on to start it.
    AsyncFunction("cancelPull") Coroutine { model: String ->
      val ref = ModelRef.parse(model)
      pulls[ref.display]?.cancel()
      store.remove(ref)
    }

    AsyncFunction("remove") Coroutine { model: String ->
      val ref = ModelRef.parse(model)
      // A reply in flight on this model holds its files open; stop it before they go. Another model's goes on.
      engine.unload(ref)
      store.remove(ref)
    }

    AsyncFunction("prepare") Coroutine { model: String -> engine.prepare(ModelRef.parse(model)) }

    AsyncFunction("unload") Coroutine { -> engine.unload() }

    AsyncFunction("generate") Coroutine { requestId: String, model: String, messages: List<Map<String, String>>, think: Boolean?, maxTokens: Int ->
      val ref = ModelRef.parse(model)
      val turns = messages.map { LocalTurn(it["role"] ?: "user", it["content"] ?: "") }
      // Marked by JS on the turns a long chat must not lose; without the mark only the last one is held.
      val keptTurns = messages.count { it["kept"] == "true" }
      val isAside = messages.any { it["aside"] == "true" }
      val events = AtomicInteger(0)
      val stats = keepingScreenOn {
        engine.generate(requestId, ref, turns, think, maxTokens, keptTurns, isAside) { event ->
          events.incrementAndGet()
          val (kind, text) = when (event) {
            is LocalEvent.Content -> "content" to event.text
            is LocalEvent.Thinking -> "thinking" to event.text
          }
          sendEvent("onGenerateEvent", mapOf("requestId" to requestId, "kind" to kind, "text" to text))
        }
      }
      // Events and this promise reach JS on different paths; the count lets the caller wait for the stragglers.
      stats.dictionary(events.get())
    }

    AsyncFunction("cancel") { requestId: String -> engine.cancel(requestId) }
  }

  // The screen stays on while a reply is written, as on iOS. Counted on the main thread, because replies can overlap.
  private suspend fun <T> keepingScreenOn(block: suspend () -> T): T {
    setScreenHolds(1)
    try {
      return block()
    } finally {
      withContext(NonCancellable) { setScreenHolds(-1) }
    }
  }

  private suspend fun setScreenHolds(change: Int) = withContext(Dispatchers.Main) {
    screenHolds += change
    val window = appContext.currentActivity?.window ?: return@withContext
    val flag = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
    if (screenHolds > 0) window.addFlags(flag) else window.clearFlags(flag)
  }
}
