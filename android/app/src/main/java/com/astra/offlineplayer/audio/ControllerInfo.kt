package com.astra.offlineplayer.audio

import android.media.session.MediaController
import android.media.session.MediaSessionManager.RemoteUserInfo
import androidx.annotation.RequiresApi

@RequiresApi(28)
object ControllerInfo {
  @JvmStatic
  fun normalize(controller: RemoteUserInfo): RemoteUserInfo =
    if (controller.packageName.isNullOrEmpty()) {
      RemoteUserInfo(MediaController::class.java.name, controller.pid, controller.uid)
    } else {
      controller
    }
}
