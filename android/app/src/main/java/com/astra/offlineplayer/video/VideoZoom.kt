@file:androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)

package com.astra.offlineplayer.video

import androidx.media3.common.VideoSize
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import kotlin.math.abs
import kotlin.math.roundToInt

internal enum class Framing { FIT, COVER, STRETCH, CUSTOM }

internal class VideoZoom(private val picture: PlayerView, initial: Framing, factor: Float) {
  private var aspect = 0f
  private var pip = false
  private var fit = 1f
  private var zoom = factor
  val factor get() = zoom
  private var offsetX = 0f
  private var offsetY = 0f
  private var previousX = 0f
  private var previousY = 0f
  private var startSpan = 0f
  private var startZoom = 1f
  var framing = initial
    private set
  val percent get() = (zoom * 100).roundToInt()
  val ready get() = aspect > 0 && picture.width > 0 && picture.height > 0

  init {
    picture.addOnLayoutChangeListener { _, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom ->
      if (right - left != oldRight - oldLeft || bottom - top != oldBottom - oldTop) resize()
    }
  }

  fun update(size: VideoSize, inPip: Boolean) {
    val ratio = if (size.height > 0) size.width * size.pixelWidthHeightRatio / size.height else 0f
    if ((ratio <= 0f || ratio == aspect) && pip == inPip) return
    if (ratio > 0f) aspect = ratio
    pip = inPip
    resize()
  }

  private fun resize() {
    if (!ready || pip) {
      picture.resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FIT
      picture.scaleX = 1f
      picture.scaleY = 1f
      picture.translationX = 0f
      picture.translationY = 0f
      return
    }
    val viewport = picture.width.toFloat() / picture.height
    fit = minOf(aspect / viewport, viewport / aspect)
    if (framing == Framing.CUSTOM) {
      zoom = zoom.coerceAtLeast(fit)
      render()
    } else select(framing)
  }

  fun select(mode: Framing) {
    framing = mode
    zoom = if (mode == Framing.FIT) fit else 1f
    offsetX = 0f
    offsetY = 0f
    picture.resizeMode = if (mode == Framing.STRETCH) AspectRatioFrameLayout.RESIZE_MODE_FILL
      else AspectRatioFrameLayout.RESIZE_MODE_FIT
    render()
  }

  fun begin(focusX: Float, focusY: Float, span: Float) {
    if (framing == Framing.STRETCH) select(Framing.COVER)
    startSpan = span.coerceAtLeast(1f)
    startZoom = zoom
    previousX = focusX
    previousY = focusY
  }

  fun transform(focusX: Float, focusY: Float, span: Float) {
    val raw = (startZoom * span / startSpan).coerceIn(fit, 3f)
    val next = when {
      abs(raw - 1f) <= .025f && raw > fit -> 1f
      raw <= fit * 1.02f -> fit
      else -> raw
    }
    val ratio = next / zoom
    val centerX = picture.width / 2f
    val centerY = picture.height / 2f
    offsetX = focusX - centerX - (previousX - centerX - offsetX) * ratio
    offsetY = focusY - centerY - (previousY - centerY - offsetY) * ratio
    previousX = focusX
    previousY = focusY
    zoom = next
    framing = when {
      zoom == fit -> Framing.FIT
      zoom == 1f -> Framing.COVER
      else -> Framing.CUSTOM
    }
    render()
  }

  private fun render() {
    if (!ready || pip) return
    val stretch = framing == Framing.STRETCH
    val scale = if (stretch) 1f else zoom / fit
    val maxX = (minOf(picture.width.toFloat(), picture.height * aspect) * scale - picture.width).coerceAtLeast(0f) / 2
    val maxY = (minOf(picture.height.toFloat(), picture.width / aspect) * scale - picture.height).coerceAtLeast(0f) / 2
    offsetX = offsetX.coerceIn(-maxX, maxX)
    offsetY = offsetY.coerceIn(-maxY, maxY)
    picture.scaleX = scale
    picture.scaleY = scale
    picture.translationX = offsetX
    picture.translationY = offsetY
  }
}
