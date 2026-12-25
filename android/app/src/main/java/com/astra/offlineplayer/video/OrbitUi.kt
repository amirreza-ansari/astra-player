package com.astra.offlineplayer.video

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.*
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.view.Gravity
import android.view.View
import android.widget.ImageButton
import android.widget.TextView
import androidx.core.graphics.ColorUtils
import androidx.core.graphics.PathParser
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

internal fun Context.dp(value: Int) = (value * resources.displayMetrics.density).roundToInt()
internal fun Int.opacity(alpha: Int) = ColorUtils.setAlphaComponent(this, alpha)

internal fun Context.pill(color: Int, radius: Int = 32) = GradientDrawable().apply {
  setColor(color)
  cornerRadius = dp(radius).toFloat()
}

internal fun Context.touchSurface(color: Int = Color.TRANSPARENT, radius: Int = 32) =
  RippleDrawable(ColorStateList.valueOf(Color.WHITE.opacity(52)), pill(color, radius), pill(Color.WHITE, radius))

internal fun Context.label(size: Int, strong: Boolean = false) = TextView(this).apply {
  setTextColor(Color.WHITE)
  textSize = size.toFloat()
  if (strong) typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
  gravity = Gravity.CENTER_VERTICAL
  includeFontPadding = false
}

internal class ListeningOrbit(context: Context) : View(context) {
  var accent = Color.WHITE
    set(value) { field = value; invalidate() }
  private val brush = Paint(Paint.ANTI_ALIAS_FLAG)

  override fun onDraw(canvas: Canvas) {
    val radius = minOf(width, height) * .42f
    canvas.translate(width / 2f, height / 2f)
    for (ring in 0..4) {
      val orbit = radius * (.67f + ring * .13f)
      brush.style = Paint.Style.STROKE
      brush.strokeWidth = resources.displayMetrics.density
      brush.color = accent.opacity(46 - ring * 7)
      canvas.drawCircle(0f, 0f, orbit, brush)
      val angle = ring * 2.4 + .6
      brush.style = Paint.Style.FILL
      brush.color = accent.opacity(165 - ring * 23)
      canvas.drawCircle(orbit * cos(angle).toFloat(), orbit * sin(angle).toFloat(),
        resources.displayMetrics.density * (4f - ring * .5f), brush)
    }
  }
}

internal enum class Glyph(data: String, val solid: Boolean = false) {
  BACK("M20 12H4M11 5L4 12L11 19"),
  LOCK("M6 10H18Q20 10 20 12V19Q20 21 18 21H6Q4 21 4 19V12Q4 10 6 10ZM7 10V7A5 5 0 0 1 17 7V10M12 14V17"),
  UNLOCK("M6 10H18Q20 10 20 12V19Q20 21 18 21H6Q4 21 4 19V12Q4 10 6 10ZM7 10V7A5 5 0 0 1 17 7M12 14V17"),
  MORE("M5 12h.25M12 12h.25M19 12h.25"),
  PLAY("M7 4Q7 2 9 3L21 11Q22.5 12 21 13L9 21Q7 22 7 20Z", true),
  PAUSE("M6 4H10V20H6ZM14 4H18V20H14Z", true),
  REPLAY("M4 9A9 9 0 1 1 4 16M4 3V9H10"),
  REWIND("M8 5A9 9 0 1 1 3 12M8 1L4.5 5L8 8"),
  FORWARD("M16 5A9 9 0 1 0 21 12M16 1L19.5 5L16 8"),
  CAPTIONS("M5 4H19Q22 4 22 7V17Q22 20 19 20H5Q2 20 2 17V7Q2 4 5 4ZM6 11H8M12 11H18M6 15H13M17 15H18"),
  FIT("M8 3H3V8M16 3H21V8M3 16V21H8M16 21H21V16M6 9H18V15H6Z"),
  PIP("M21 9V5H3V19H9M12 12H22V20H12ZM6 8L10 12M7 12H10V9"),
  SOUND("M3 9H7L12 5V19L7 15H3ZM16 9Q19 12 16 15M19 5Q25 12 19 19"),
  MUTE("M3 9H7L12 5V19L7 15H3ZM16 9L22 15M22 9L16 15"),
  SUN("M17 12A5 5 0 1 1 7 12A5 5 0 1 1 17 12ZM12 1V3M12 21V23M1 12H3M21 12H23M4 4L5.5 5.5M18.5 18.5L20 20M4 20L5.5 18.5M18.5 5.5L20 4"),
  HEADPHONES("M3 16V11A9 9 0 0 1 21 11V16M3 13H7V21H5Q3 21 3 19ZM21 13H17V21H19Q21 21 21 19Z"),
  CLOSE("M6 6L18 18M18 6L6 18"),
  CHECK("M4 12L10 18L20 6"),
  SPEED("M4 18A10 10 0 1 1 20 18M12 14L17 8M13 14A1 1 0 1 1 11 14A1 1 0 1 1 13 14"),
  DISPLAY("M4 4H20Q22 4 22 6V16Q22 18 20 18H4Q2 18 2 16V6Q2 4 4 4ZM8 21H16"),
  GESTURE("M9 13V5A1.5 1.5 0 0 1 12 5V11V9A1.5 1.5 0 0 1 15 9V12V10A1.5 1.5 0 0 1 18 10V13V12A1.5 1.5 0 0 1 21 12V16Q21 22 16 22H12Q10 22 8 20L3 14Q3 11 6 12L9 15M5 7A5.5 5.5 0 0 1 16 7"),
  STOP("M5 5H19V19H5Z", true);

  val shape: Path = requireNotNull(PathParser.createPathFromPathData(data))
}

internal class OrbitButton(context: Context, glyph: Glyph, private val orbit: Boolean = false) : ImageButton(context) {
  var glyph = glyph
    set(value) { if (field != value) { field = value; invalidate() } }
  var tint = Color.WHITE
    set(value) { field = value; invalidate() }
  var progress = 0f
    set(value) { field = value; invalidate() }
  var seconds = ""
    set(value) { field = value; invalidate() }
  private val brush = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    strokeJoin = Paint.Join.ROUND
    strokeCap = Paint.Cap.ROUND
    typeface = Typeface.DEFAULT_BOLD
    textAlign = Paint.Align.CENTER
  }

  init {
    background = context.touchSurface()
    setPadding(0, 0, 0, 0)
    minimumWidth = context.dp(48)
    minimumHeight = context.dp(48)
    isFocusable = true
  }

  override fun onDraw(canvas: Canvas) {
    val side = minOf(width, height).toFloat()
    canvas.save()
    canvas.translate(width / 2f, height / 2f)
    if (orbit) {
      val radius = side * .45f
      brush.style = Paint.Style.FILL
      brush.color = tint
      canvas.drawCircle(0f, 0f, side * .365f, brush)
      brush.style = Paint.Style.STROKE
      brush.strokeWidth = side * .026f
      brush.color = tint.opacity(75)
      canvas.drawCircle(0f, 0f, radius, brush)
      brush.color = tint
      canvas.drawArc(-radius, -radius, radius, radius, -90f, progress * 360f, false, brush)
      val angle = (progress * 2f - .5f) * Math.PI
      brush.style = Paint.Style.FILL
      canvas.drawCircle(radius * cos(angle).toFloat(), radius * sin(angle).toFloat(), side * .043f, brush)
    }
    val scale = (if (orbit) side * .39f else context.dp(if (seconds.isEmpty()) 24 else 32).toFloat()) / 24f
    canvas.scale(if (glyph == Glyph.BACK && layoutDirection == View.LAYOUT_DIRECTION_RTL) -scale else scale, scale)
    canvas.translate(-12f, -12f)
    brush.color = if (orbit) Color.BLACK else tint
    brush.style = if (glyph.solid) Paint.Style.FILL else Paint.Style.STROKE
    brush.strokeWidth = when {
      glyph == Glyph.MORE -> 3.5f
      seconds.isNotEmpty() -> 1.55f
      else -> 1.85f
    }
    canvas.drawPath(glyph.shape, brush)
    if (seconds.isNotEmpty()) {
      brush.style = Paint.Style.FILL
      brush.textSize = 8f
      canvas.drawText(seconds, 12f, 16f, brush)
    }
    canvas.restore()
  }
}
