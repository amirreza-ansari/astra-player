package com.astra.offlineplayer.library

import android.app.Activity
import android.content.Intent
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executor

internal class BackupDocuments(private val context: ReactApplicationContext, private val worker: Executor) :
  BaseActivityEventListener() {
  private data class Request(val promise: Promise, val content: String?, val lyrics: Boolean)
  private var pending: Request? = null
  private val code = 48362

  fun pick(content: String?, promise: Promise, lyrics: Boolean = false) = context.runOnUiQueueThread {
    runCatching {
      check(pending == null)
      val intent = Intent(if (content == null) Intent.ACTION_OPEN_DOCUMENT else Intent.ACTION_CREATE_DOCUMENT)
        .addCategory(Intent.CATEGORY_OPENABLE)
        .putExtra(Intent.EXTRA_LOCAL_ONLY, true)
        .setType(when {
          !lyrics -> "application/json"
          content == null -> "*/*"
          else -> "application/octet-stream"
        })
      if (content != null) {
        intent.putExtra(Intent.EXTRA_TITLE, if (lyrics) "Astra-lyrics.lrc" else "Astra-library.json")
      }
      checkNotNull(context.currentActivity).startActivityForResult(intent, code)
      pending = Request(promise, content, lyrics)
    }.onFailure { promise.reject("E_DOCUMENT", it) }
  }

  override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
    if (requestCode != code) return
    val (promise, content, lyrics) = pending ?: return
    val limit = if (lyrics) 1024 * 1024 else 16 * 1024 * 1024
    pending = null
    if (resultCode != Activity.RESULT_OK) {
      promise.resolve(if (content == null) null else false)
      return
    }
    worker.execute {
      runCatching {
        val uri = requireNotNull(data?.data)
        require(uri.scheme == "content")
        val resolver = context.contentResolver
        if (content != null) {
          val bytes = content.toByteArray()
          require(bytes.size <= limit)
          if (!lyrics) {
            checkNotNull(resolver.openOutputStream(uri, "wt")).use { it.write(bytes) }
          } else {
            val descriptor = checkNotNull(resolver.openFileDescriptor(uri, "rw"))
            android.os.ParcelFileDescriptor.AutoCloseOutputStream(descriptor).use {
              require(descriptor.statSize == 0L) { "Choose a new, empty document" }
              it.write(bytes)
            }
          }
          promise.resolve(true)
        } else {
          val bytes = ByteArrayOutputStream()
          checkNotNull(resolver.openInputStream(uri)).use { input ->
            val buffer = ByteArray(8192)
            while (true) {
              val count = input.read(buffer)
              if (count < 0) break
              require(bytes.size() + count <= limit)
              bytes.write(buffer, 0, count)
            }
          }
          promise.resolve(bytes.toByteArray().decodeToString(throwOnInvalidSequence = true))
        }
      }.onFailure { promise.reject("E_DOCUMENT", it) }
    }
  }

  fun close() {
    pending?.promise?.reject("E_DOCUMENT", "Picker closed")
    pending = null
  }
}
