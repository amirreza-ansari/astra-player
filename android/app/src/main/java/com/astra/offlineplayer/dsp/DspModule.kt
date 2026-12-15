package com.astra.offlineplayer.dsp

import com.astra.offlineplayer.library.NativeDspSpec
import com.doublesymmetry.trackplayer.service.MusicService
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChangedBy
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.launch

internal data class DspSettings(
  val enabled: Boolean,
  val levels: List<Int>,
  val bassBoost: Int,
  val virtualizer: Int,
)

class DspModule(context: ReactApplicationContext) : NativeDspSpec(context) {
  private val worker = CoroutineScope(Dispatchers.IO)
  private val settings = MutableStateFlow<DspSettings?>(null)

  override fun initialize() {
    super.initialize()
    worker.launch {
      MusicService.audioSessionId.collectLatest { sessionId ->
        if (sessionId <= 0) {
          emitOnCapabilitiesChanged(Arguments.createMap().apply {
            putBoolean("connected", false)
            putArray("bands", Arguments.createArray())
            putInt("minLevel", 0)
            putInt("maxLevel", 0)
            putBoolean("bassBoost", false)
            putBoolean("virtualizer", false)
          })
          return@collectLatest
        }
        SessionEffects(sessionId).use { effects ->
          var published = false
          settings.filterNotNull().collect { config ->
            val changed = effects.configure(config)
            if (!published || changed) {
              emitOnCapabilitiesChanged(effects.capabilities())
              published = true
            }
          }
        }
      }
    }
  }

  private var tuningJob: kotlinx.coroutines.Job? = null

  override fun observeTuning(enabled: Boolean) {
    tuningJob?.cancel()
    if (!enabled) return
    tuningJob = worker.launch {
      MusicService.tuning.distinctUntilChangedBy { it != null }.collect { tuning ->
        emitOnTuningSession(Arguments.createMap().apply {
          putDouble("speed", tuning?.speed ?: 1.0)
          putDouble("semitones", tuning?.semitones ?: 0.0)
          putBoolean("vinyl", tuning?.vinyl ?: false)
        })
      }
    }
  }

  override fun setTuning(speed: Double, semitones: Double, vinyl: Boolean) {
    MusicService.setTuning(speed, semitones, vinyl)
  }

  override fun configure(enabled: Boolean, levels: ReadableArray, bassBoost: Double, virtualizer: Double) {
    if (levels.size() != 10) return
    settings.value = DspSettings(
      enabled,
      List(10) { levels.getDouble(it).toInt().coerceIn(-1500, 1500) },
      bassBoost.toInt().coerceIn(0, 1000),
      virtualizer.toInt().coerceIn(0, 1000),
    )
  }

  override fun invalidate() {
    worker.cancel()
    super.invalidate()
  }
}
