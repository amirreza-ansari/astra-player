package com.astra.offlineplayer.library

import com.astra.offlineplayer.audio.AudioOutput
import com.astra.offlineplayer.video.Videos
import com.astra.offlineplayer.dsp.DspModule
import com.astra.offlineplayer.dsp.VisualizerModule
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

class MediaStorePackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? = when (name) {
    NativeMediaStoreSpec.NAME -> MediaStoreScanner(reactContext)
    NativeVideosSpec.NAME -> Videos(reactContext)
    NativeAudioOutputSpec.NAME -> AudioOutput(reactContext)
    NativePlaybackSpec.NAME -> com.astra.offlineplayer.audio.PlaybackModule(reactContext)
    NativeDspSpec.NAME -> DspModule(reactContext)
    NativeVisualizerSpec.NAME -> VisualizerModule(reactContext)
    else -> null
  }

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(
      NativeMediaStoreSpec.NAME to MediaStoreScanner::class.java.name,
      NativeVideosSpec.NAME to Videos::class.java.name,
      NativeAudioOutputSpec.NAME to AudioOutput::class.java.name,
      NativePlaybackSpec.NAME to com.astra.offlineplayer.audio.PlaybackModule::class.java.name,
      NativeDspSpec.NAME to DspModule::class.java.name,
      NativeVisualizerSpec.NAME to VisualizerModule::class.java.name,
    ).mapValues { (name, className) ->
      ReactModuleInfo(
        name, className,
        canOverrideExistingModule = false,
        needsEagerInit = false,
        isCxxModule = false,
        isTurboModule = true,
      )
    }
  }
}
