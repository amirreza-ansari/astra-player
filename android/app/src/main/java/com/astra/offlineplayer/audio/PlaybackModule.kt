package com.astra.offlineplayer.audio

import android.app.Activity
import android.content.Intent
import android.net.Uri
import com.astra.offlineplayer.BuildConfig
import com.astra.offlineplayer.library.NativePlaybackSpec
import com.facebook.react.bridge.*
import kotlinx.coroutines.*

class PlaybackModule(private val context: ReactApplicationContext) : NativePlaybackSpec(context) {
  private val scope = MainScope()
  private var folderRequest: Promise? = null
  private var bpmJob: Job? = null
  private var lyricsJob: Job? = null
  private val observer: (WritableMap) -> Unit = { emitOnSession(it) }
  private val playObserver: (WritableMap) -> Unit = { emitOnCountedPlay(it) }
  private val listener = object : BaseActivityEventListener() {
    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
      if (requestCode != 48361) return
      val request = folderRequest ?: return
      folderRequest = null
      val uri = data?.data
      if (resultCode != Activity.RESULT_OK || uri?.authority != "com.android.externalstorage.documents") {
        request.resolve(false)
        return
      }
      runCatching {
        context.contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }.fold({ request.resolve(true) }, { request.reject("E_FOLDER", it) })
    }
  }

  override fun initialize() {
    super.initialize()
    context.addActivityEventListener(listener)
  }

  private fun run(promise: Promise, action: suspend () -> Any?) = scope.launch {
    try {
      promise.resolve(action())
    } catch (error: Exception) {
      promise.reject("E_PLAYBACK", error.message, error)
    }
  }

  private suspend fun session(): PlaybackSession {
    val live = checkNotNull(PlaybackSession.current) { "Playback service is unavailable" }
    live.ready.await()
    return live
  }

  override fun connect(promise: Promise) {
    run(promise) {
      val live = session()
      PlaybackSession.observer = observer
      PlaybackSession.playObserver = playObserver
      live.publish()
      null
    }
  }

  override fun removeUnavailable(entryIds: ReadableArray, promise: Promise) {
    run(promise) {
      val keys = withContext(Dispatchers.Default) {
        List(entryIds.size()) { checkNotNull(entryIds.getString(it)) }.toSet()
      }
      session().removeUnavailable(keys)
      null
    }
  }

  override fun enqueue(tracks: ReadableArray, action: String, index: Double, promise: Promise) {
    run(promise) {
      val live = session()
      val entries = withContext(Dispatchers.Default) {
        List(tracks.size()) { Entry.new(checkNotNull(tracks.getMap(it)).toHashMap()) }
      }
      live.enqueue(entries, action, index.toInt())
      null
    }
  }

  override fun command(action: String, entryId: String, value: Double, flag: Boolean, promise: Promise) {
    run(promise) {
      session().command(action, entryId, value.toLong(), flag)
      null
    }
  }

  private fun local(value: String) = Uri.parse(value).also {
    require(it.scheme == "content" && it.authority == "media")
  }

  override fun lyricsClient(): String? = if (BuildConfig.ONLINE_LYRICS)
    "AstraPlayer v${BuildConfig.VERSION_NAME} (https://github.com/amirreza-ansari/astra-player)" else null

  override fun lyricsPosition(entryId: String, promise: Promise) {
    run(promise) { session().lyricsPosition(entryId).toDouble() }
  }

  override fun lyrics(uri: String, promise: Promise) {
    lyricsJob?.cancel()
    lyricsJob = run(promise) { withContext(Dispatchers.IO) { LocalTags.lyrics(context, local(uri)) } }
  }

  override fun chooseFolder(promise: Promise) {
    runCatching {
      check(folderRequest == null)
      val activity = checkNotNull(context.currentActivity)
      val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
        .putExtra(Intent.EXTRA_LOCAL_ONLY, true)
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
      activity.startActivityForResult(intent, 48361)
      folderRequest = promise
    }.onFailure { promise.reject("E_FOLDER", it) }
  }

  override fun estimateBpm(uri: String, promise: Promise) {
    bpmJob?.cancel()
    bpmJob = run(promise) {
      withContext(Dispatchers.Default) { AudioAnalysis.bpm(context, local(uri)).toDouble() }
    }
  }

  override fun invalidate() {
    context.removeActivityEventListener(listener)
    folderRequest?.reject("E_FOLDER", "Folder picker closed")
    folderRequest = null
    scope.cancel()
    context.runOnUiQueueThread {
      if (PlaybackSession.observer === observer) PlaybackSession.observer = null
      if (PlaybackSession.playObserver === playObserver) PlaybackSession.playObserver = null
    }
    super.invalidate()
  }
}
