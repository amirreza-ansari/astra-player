package com.astra.offlineplayer.audio

internal class PlayClock {
  private var key: String? = null
  private var started: Long? = null
  private var remaining = 0L

  fun update(entry: String?, duration: Long, listening: Boolean, now: Long, counted: () -> Unit): Long? {
    if (entry != key) {
      key = entry
      remaining = minOf(30_000L, duration / 2)
    } else if (remaining > 0) {
      started?.let { remaining -= (now - it).coerceAtLeast(0) }
      if (remaining <= 0) counted()
    }
    started = if (entry != null && listening && remaining > 0) now else null
    return started?.let { remaining }
  }
}
