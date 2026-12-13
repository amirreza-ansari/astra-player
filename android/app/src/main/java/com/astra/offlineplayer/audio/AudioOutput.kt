package com.astra.offlineplayer.audio

import android.media.MediaRouter
import android.media.MediaRouter.RouteInfo
import com.astra.offlineplayer.library.NativeAudioOutputSpec
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext

class AudioOutput(context: ReactApplicationContext) : NativeAudioOutputSpec(context) {
  private val router by lazy { context.getSystemService(MediaRouter::class.java) }
  private var observing = false
  private val callback = object : MediaRouter.SimpleCallback() {
    override fun onRouteSelected(router: MediaRouter, type: Int, route: RouteInfo) = publish()
    override fun onRouteChanged(router: MediaRouter, route: RouteInfo) = publish()
    override fun onRouteVolumeChanged(router: MediaRouter, route: RouteInfo) = publish()
  }

  private fun publish() {
    if (!observing) return
    val route = router?.getSelectedRoute(MediaRouter.ROUTE_TYPE_LIVE_AUDIO) ?: return
    emitOnOutputChanged(Arguments.createMap().apply {
      putString("name", route.name.toString())
      putDouble("volume", route.volume.toDouble() / route.volumeMax.coerceAtLeast(1))
      putBoolean("bluetooth", route.deviceType == RouteInfo.DEVICE_TYPE_BLUETOOTH)
    })
  }

  override fun observe(enabled: Boolean) {
    reactApplicationContext.runOnUiQueueThread {
      if (observing != enabled) {
        observing = enabled
        if (enabled) {
          router?.addCallback(MediaRouter.ROUTE_TYPE_LIVE_AUDIO, callback)
        } else {
          router?.removeCallback(callback)
        }
      }
      if (enabled) publish()
    }
  }

  override fun invalidate() {
    observe(false)
    super.invalidate()
  }
}
