package com.astra.offlineplayer.dsp

import android.Manifest
import android.content.pm.PackageManager
import android.media.audiofx.Visualizer
import android.os.Handler
import android.os.HandlerThread
import android.util.Log
import com.astra.offlineplayer.library.NativeVisualizerSpec
import com.doublesymmetry.trackplayer.service.MusicService
import com.facebook.proguard.annotations.DoNotStrip
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.turbomodule.core.interfaces.BindingsInstallerHolder
import com.facebook.react.turbomodule.core.interfaces.TurboModuleWithJSIBindings
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.android.asCoroutineDispatcher
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.launch

@DoNotStrip
class VisualizerModule(context: ReactApplicationContext) :
  NativeVisualizerSpec(context), TurboModuleWithJSIBindings, LifecycleEventListener,
  Visualizer.OnDataCaptureListener {
  @DoNotStrip external override fun getBindingsInstaller(): BindingsInstallerHolder
  @DoNotStrip private external fun publish(frame: FloatArray)

  private val thread = HandlerThread("AstraVisualizer").apply { start() }
  private val handler = Handler(thread.looper)
  private val worker = CoroutineScope(handler.asCoroutineDispatcher())
  private val requested = MutableStateFlow(false)
  private val resumed = MutableStateFlow(false)
  private val signal = VisualizerSignal()
  private var capture: Visualizer? = null

  override fun initialize() {
    super.initialize()
    reactApplicationContext.addLifecycleEventListener(this)
    worker.launch {
      combine(requested, resumed, MusicService.audioSessionId) { enabled, visible, session ->
        if (enabled && visible && session > 0) session else 0
      }.distinctUntilChanged().collect { session ->
        release()
        if (session > 0) attach(session)
      }
    }
  }

  override fun setActive(active: Boolean) {
    requested.value = active
  }

  private fun attach(session: Int) {
    if (reactApplicationContext.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
      emitOnCaptureError("Audio permission is needed for visualization.")
      return
    }
    try {
      val effect = Visualizer(session)
      capture = effect
      val range = Visualizer.getCaptureSizeRange()
      val size = 1024.coerceIn(range.first(), range.last())
      check(effect.setEnabled(false) == Visualizer.SUCCESS)
      check(effect.setCaptureSize(size) == Visualizer.SUCCESS)
      check(effect.setDataCaptureListener(this, Visualizer.getMaxCaptureRate(), true, true) == Visualizer.SUCCESS)
      check(effect.setEnabled(true) == Visualizer.SUCCESS)
    } catch (error: RuntimeException) {
      Log.w("AstraVisualizer", "Session capture unavailable", error)
      release()
      emitOnCaptureError("Visualizer unavailable on this audio output.")
    }
  }

  override fun onFftDataCapture(source: Visualizer, fft: ByteArray, samplingRate: Int) {
    if (source !== capture) return
    signal.spectrum(fft, samplingRate)
    publish(signal.frame)
  }

  override fun onWaveFormDataCapture(source: Visualizer, waveform: ByteArray, samplingRate: Int) {
    if (source !== capture) return
    signal.waveform(waveform)
    publish(signal.frame)
  }

  private fun release() {
    val effect = capture
    capture = null
    if (effect != null) {
      runCatching { effect.enabled = false }
      runCatching { effect.setDataCaptureListener(null, 0, false, false) }
      runCatching { effect.release() }
    }
    signal.frame.fill(0f)
    publish(signal.frame)
  }

  override fun onHostResume() { resumed.value = true }
  override fun onHostPause() { resumed.value = false }
  override fun onHostDestroy() { resumed.value = false }

  override fun invalidate() {
    reactApplicationContext.removeLifecycleEventListener(this)
    worker.cancel()
    handler.post {
      release()
      thread.quitSafely()
    }
    super.invalidate()
  }
}
