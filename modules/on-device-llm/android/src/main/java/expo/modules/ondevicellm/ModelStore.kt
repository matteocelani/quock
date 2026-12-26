package expo.modules.ondevicellm

import android.app.DownloadManager
import android.content.Context
import android.database.Cursor
import android.net.Uri
import android.os.StatFs
import java.io.File
import java.security.MessageDigest
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import kotlinx.coroutines.Dispatchers
import org.json.JSONArray
import org.json.JSONObject

internal data class InstalledModel(
  val reference: String,
  val bytes: Long,
  val installedAt: Long,
  val capabilities: List<String>,
  val manifestDigest: String?,
)

internal data class UnfinishedPull(val reference: String, val completed: Long, val total: Long)

internal class InsufficientSpaceException(val needed: Long, val free: Long) :
  Exception("Not enough storage: ${needed shr 20} MB needed, ${free shr 20} MB free.")

// Models live in app-private storage, and the system DownloadManager carries the download on while the app is
// closed and resumes it after a dropped connection.
internal class ModelStore(private val context: Context) {
  private val downloads get() = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
  // Held while a download is started and recorded, so that `remove` finds it or it is never started.
  private val lock = Any()

  val root: File get() = File(context.getExternalFilesDir(null) ?: context.filesDir, "OnDeviceLLM/models")

  fun directory(ref: ModelRef) = File(root, "${ref.namespace}/${ref.name}/${ref.tag}")

  fun weights(ref: ModelRef) = File(directory(ref), WEIGHTS_NAME)

  fun installed(ref: ModelRef): InstalledModel? = readMarker(File(directory(ref), MARKER_NAME))

  fun list(): List<InstalledModel> =
    root.walkTopDown().filter { it.name == MARKER_NAME }.mapNotNull { readMarker(it) }.toList()

  // Downloads the system still holds for a pull that ended with the app: it has them running, finished or failed, and
  // `pull` takes up each. One the user cancelled in the notification left nothing.
  suspend fun unfinished(): List<UnfinishedPull> = withContext(Dispatchers.IO) {
    root.walkTopDown().filter { it.name == PULL_NAME }.mapNotNull { record ->
      val directory = record.parentFile ?: return@mapNotNull null
      if (readMarker(File(directory, MARKER_NAME)) != null) return@mapNotNull null
      val (namespace, name, tag) = directory.relativeTo(root).path.split(File.separator).takeIf { it.size == 3 }
        ?: return@mapNotNull null
      val state = readPullRecord(directory)?.let { query(it) } ?: return@mapNotNull null
      // Under its final name already, if the app closed just before the marker was written.
      val held = listOf("$WEIGHTS_NAME.part", WEIGHTS_NAME).sumOf { File(directory, it).length() }
      val (completed, total) = when (state) {
        is Download.Running -> state.written to state.total
        is Download.Done -> held to held
        is Download.Failed -> held to 0L
      }
      UnfinishedPull(ModelRef(namespace, name, tag).display, completed, total)
    }.toList()
  }

  suspend fun remove(ref: ModelRef) = withContext(Dispatchers.IO) {
    val directory = directory(ref)
    synchronized(lock) {
      readPullRecord(directory)?.let { downloads.remove(it) }
      directory.deleteRecursively()
    }
    Unit
  }

  fun freeBytes(): Long = StatFs(root.apply { mkdirs() }.path).availableBytes

  // Fetches the GGUF into place and verifies it against the registry's digest. An interrupted pull is picked up by
  // the system download that is still running or finished; only a model never started begins again.
  suspend fun pull(ref: ModelRef, onProgress: (completed: Long, total: Long) -> Unit): InstalledModel {
    installed(ref)?.let { return it }
    val manifest = withContext(Dispatchers.IO) { OllamaRegistry.manifest(ref) }
    val layer = manifest.modelLayer ?: throw RegistryException("${ref.display} has no model file.")
    val directory = directory(ref)
    val partial = File(directory, "$WEIGHTS_NAME.part")
    val coroutine = kotlin.coroutines.coroutineContext
    val id = synchronized(lock) {
      coroutine.ensureActive()
      directory.mkdirs()
      readPullRecord(directory)?.takeIf { isTracked(it) } ?: startDownload(ref, layer, directory, partial)
    }

    onProgress(0, layer.size)
    while (true) {
      kotlin.coroutines.coroutineContext.ensureActive()
      when (val state = query(id)) {
        null -> throw RegistryException("The download was cancelled.")
        is Download.Running -> onProgress(state.written.coerceAtMost(layer.size), layer.size)
        is Download.Failed -> {
          downloads.remove(id)
          File(directory, PULL_NAME).delete()
          partial.delete()
          throw RegistryException("The download failed (${state.reason}). Try again.")
        }
        is Download.Done -> {
          // All in: checking gigabytes takes a while, and the row says so from here.
          onProgress(layer.size, layer.size)
          break
        }
      }
      delay(PROGRESS_POLL_MS)
    }

    // Asked before the file is put in place: nothing slow may stand between that and the marker.
    val capabilities = capabilities(ref, manifest)
    val model = InstalledModel(ref.display, layer.size, System.currentTimeMillis(), capabilities, manifest.digest)
    withContext(Dispatchers.IO) {
      val weights = File(directory, WEIGHTS_NAME)
      // An app closed between the rename and the marker left the file under its final name.
      val file = if (partial.exists()) partial else weights
      val actual = sha256(file)
      // Cancelled meanwhile: what lies there now can be a new pull's.
      ensureActive()
      if ("sha256:$actual" != layer.digest) {
        downloads.remove(id)
        file.delete()
        File(directory, PULL_NAME).delete()
        throw RegistryException("A downloaded file did not match its checksum.")
      }
      if (file == partial && !partial.renameTo(weights)) {
        throw RegistryException("The model file could not be put in place.")
      }
      File(directory, MARKER_NAME).writeText(
        JSONObject()
          .put("reference", model.reference).put("bytes", model.bytes).put("installedAt", model.installedAt)
          .put("capabilities", JSONArray(model.capabilities)).put("manifestDigest", model.manifestDigest)
          .put("format", FORMAT).toString(),
      )
      // Last: until the marker is written, this record is all that lets the next launch find the pull.
      downloads.remove(id)
      File(directory, PULL_NAME).delete()
    }
    onProgress(layer.size, layer.size)
    return model
  }

  private fun startDownload(ref: ModelRef, layer: Layer, directory: File, partial: File): Long {
    // Left by a pull whose download the system has forgotten; it would take the room this one needs.
    File(directory, WEIGHTS_NAME).delete()
    val free = freeBytes()
    // The file is verified in place, so only the download itself has to fit; a margin covers the filesystem.
    if (free < layer.size + SPACE_MARGIN) throw InsufficientSpaceException(layer.size + SPACE_MARGIN, free)
    partial.delete()
    val request = DownloadManager.Request(Uri.parse(OllamaRegistry.blobUrl(ref, layer.digest)))
      .setTitle(ref.display)
      .setDescription("Quock on-device model")
      .setDestinationUri(Uri.fromFile(partial))
      .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
      .setAllowedOverMetered(true)
      .setAllowedOverRoaming(true)
    val id = downloads.enqueue(request)
    File(directory, PULL_NAME).writeText(id.toString())
    return id
  }

  // Detected from the model's own config; "thinking" is what turns the reasoning toggle on in the UI.
  suspend fun capabilities(ref: ModelRef, manifest: Manifest): List<String> = withContext(Dispatchers.IO) {
    val result = mutableListOf("completion")
    val digest = manifest.configDigest ?: return@withContext result
    runCatching {
      val config = JSONObject(String(OllamaRegistry.blob(ref, digest)))
      val declared = config.optJSONArray("capabilities")
      if (declared != null && (0 until declared.length()).any { declared.getString(it) == "thinking" }) {
        result.add("thinking")
      }
    }
    result
  }

  private sealed interface Download {
    data class Running(val written: Long, val total: Long) : Download
    data class Failed(val reason: Int) : Download
    data object Done : Download
  }

  private fun isTracked(id: Long): Boolean = query(id) != null

  private fun query(id: Long): Download? {
    val cursor: Cursor = downloads.query(DownloadManager.Query().setFilterById(id)) ?: return null
    cursor.use {
      if (!it.moveToFirst()) return null
      val status = it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
      return when (status) {
        DownloadManager.STATUS_SUCCESSFUL -> Download.Done
        DownloadManager.STATUS_FAILED -> Download.Failed(it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON)))
        // The size is -1 until the server has said it.
        else -> Download.Running(
          written = it.getLong(it.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)),
          total = it.getLong(it.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES)).coerceAtLeast(0),
        )
      }
    }
  }

  private fun readPullRecord(directory: File): Long? =
    runCatching { File(directory, PULL_NAME).readText().trim().toLong() }.getOrNull()

  private fun readMarker(file: File): InstalledModel? = runCatching {
    val json = JSONObject(file.readText())
    val capabilities = json.optJSONArray("capabilities")
    InstalledModel(
      reference = json.getString("reference"),
      bytes = json.getLong("bytes"),
      installedAt = json.getLong("installedAt"),
      capabilities = if (capabilities == null) listOf("completion") else (0 until capabilities.length()).map { capabilities.getString(it) },
      manifestDigest = json.optString("manifestDigest").takeIf { it.isNotEmpty() },
    )
  }.getOrNull()

  companion object {
    const val FORMAT = "gguf"
    const val WEIGHTS_NAME = "model.gguf"
    private const val MARKER_NAME = "quock-installed.json"
    private const val PULL_NAME = "quock-pull.json"
    private const val SPACE_MARGIN = 256L shl 20
    private const val PROGRESS_POLL_MS = 400L

    fun sha256(file: File): String {
      val digest = MessageDigest.getInstance("SHA-256")
      file.inputStream().use { input ->
        val buffer = ByteArray(1 shl 20)
        while (true) {
          val read = input.read(buffer)
          if (read < 0) break
          digest.update(buffer, 0, read)
        }
      }
      return digest.digest().joinToString("") { "%02x".format(it) }
    }
  }
}
