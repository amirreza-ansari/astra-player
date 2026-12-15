package com.astra.offlineplayer.audio

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import android.net.Uri
import android.os.Bundle
import android.util.Log
import com.doublesymmetry.trackplayer.model.Track
import com.facebook.react.bridge.Arguments
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.Executors

internal class Entry(val data: JSONObject) {
  val key = data.getString("entryId")
  val uri = Uri.parse(data.getString("uri"))
  val duration = data.getLong("duration")

  init {
    require(uri.scheme == "content" && uri.authority == "media" && duration > 0)
  }

  fun item(context: Context) = Track(context, Bundle().apply {
    putString("mediaId", key)
    putString("url", uri.toString())
    for (field in listOf("artist", "album", "title")) putString(field, data.getString(field))
    putDouble("duration", duration / 1000.0)
    if (!data.isNull("albumArtUri")) {
      val artwork = data.getString("albumArtUri")
      if (artwork.startsWith("content://media/")) putString("artwork", artwork)
    }
  }, 0).toAudioItem()

  fun toMap() = Arguments.createMap().apply {
    for (field in listOf("entryId", "id", "title", "artist", "album", "uri", "albumId", "albumArtUri", "fingerprint")) {
      putString(field, if (data.isNull(field)) null else data.getString(field))
    }
    putDouble("duration", duration.toDouble())
    if (data.isNull("trackNumber")) putNull("trackNumber") else putInt("trackNumber", data.getInt("trackNumber"))
  }

  companion object {
    fun new(fields: Map<String, *>) = Entry(JSONObject(fields).put("entryId", UUID.randomUUID().toString()))
  }
}

internal data class Checkpoint(
  val active: String?, val position: Long, val shuffle: Boolean, val repeat: Int,
  val crossfade: Int, val replayGain: Boolean,
)

internal data class SavedQueue(val entries: List<Entry>, val original: List<String>, val state: Checkpoint)

internal class SessionStore(private val context: Context) : SQLiteOpenHelper(context, "playback.db", null, 1) {
  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL("CREATE TABLE queue (ordinal INTEGER PRIMARY KEY, original INTEGER, item TEXT)")
    db.execSQL("CREATE TABLE session (id INTEGER PRIMARY KEY, active TEXT, position INTEGER, shuffle INTEGER, repeatMode INTEGER, crossfade INTEGER, gain INTEGER)")
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit

  fun save(state: Checkpoint, entries: List<Entry>?, original: List<String>) {
    io.execute {
      runCatching {
        val db = writableDatabase
        db.beginTransaction()
        try {
          if (entries != null) {
            val order = original.withIndex().associate { it.value to it.index }
            db.execSQL("DELETE FROM queue")
            db.compileStatement("INSERT INTO queue VALUES (?, ?, ?)").use { sql ->
              entries.forEachIndexed { index, entry ->
                sql.bindLong(1, index.toLong())
                sql.bindLong(2, (order[entry.key] ?: index).toLong())
                sql.bindString(3, entry.data.toString())
                sql.executeInsert()
              }
            }
          }
          db.execSQL("INSERT OR REPLACE INTO session VALUES (1,?,?,?,?,?,?)",
            arrayOf(state.active, state.position, state.shuffle, state.repeat, state.crossfade, state.replayGain))
          db.setTransactionSuccessful()
        } finally {
          db.endTransaction()
        }
      }.onFailure { Log.e("AstraSession", "Checkpoint failed", it) }
    }
  }

  suspend fun load(): SavedQueue? = withContext(dispatcher) {
    val db = readableDatabase
    val state = db.rawQuery("SELECT * FROM session WHERE id=1", null).use { cursor ->
      if (!cursor.moveToFirst()) return@withContext null
      Checkpoint(cursor.getString(1), cursor.getLong(2), cursor.getInt(3) != 0,
        cursor.getInt(4), cursor.getInt(5), cursor.getInt(6) != 0)
    }
    val entries = mutableListOf<Pair<Int, Entry>>()
    val access = mutableMapOf<Uri, Boolean>()
    var successor: String? = null
    var foundActive = false
    db.rawQuery("SELECT original,item FROM queue ORDER BY ordinal", null).use { cursor ->
      while (cursor.moveToNext()) {
        val entry = runCatching { Entry(JSONObject(cursor.getString(1))) }.getOrNull() ?: continue
        if (entry.key == state.active) foundActive = true
        if (!access.getOrPut(entry.uri) {
            runCatching { context.contentResolver.openAssetFileDescriptor(entry.uri, "r")?.use { true } == true }.getOrDefault(false)
          }) continue
        if (foundActive && successor == null) successor = entry.key
        entries.add(cursor.getInt(0) to entry)
      }
    }
    val selected = successor ?: entries.lastOrNull()?.second?.key
    SavedQueue(entries.map { it.second }, entries.sortedBy { it.first }.map { it.second.key },
      state.copy(active = selected, position = if (selected == state.active) state.position else 0))
  }

  fun shutdown() = io.execute { close() }

  companion object {
    private val io = Executors.newSingleThreadExecutor()
    private val dispatcher = io.asCoroutineDispatcher()
  }
}
