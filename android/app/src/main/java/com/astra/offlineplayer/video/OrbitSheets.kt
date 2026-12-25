package com.astra.offlineplayer.video

import android.app.Dialog
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.Window
import android.widget.LinearLayout
import android.widget.ScrollView
import androidx.core.graphics.ColorUtils
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.setPadding

internal class OrbitSheets(private val activity: VideoActivity) {
  private var current: Dialog? = null
  var accent = activity.generatedAccent("AstraPlayer")
  var onVisibility: (Boolean) -> Unit = {}
  val showing get() = current != null

  inner class Content(val body: LinearLayout, private val dialog: Dialog) {
    fun note(message: String) {
      body.addView(activity.label(15).apply {
        text = message
        setTextColor(Color.WHITE.opacity(195))
        setPadding(activity.dp(16), activity.dp(8), activity.dp(16), activity.dp(16))
      }, MATCH_PARENT, WRAP_CONTENT)
    }

    fun action(title: String, icon: Glyph? = null, selected: Boolean = false,
      enabled: Boolean = true, close: Boolean = true, action: () -> Unit) {
      val row = LinearLayout(activity).apply {
        gravity = Gravity.CENTER_VERTICAL
        minimumHeight = activity.dp(54)
        val highlight = if (selected) accent.opacity(32) else Color.TRANSPARENT
        background = activity.touchSurface(highlight, 16)
        setPadding(activity.dp(6), activity.dp(3), activity.dp(8), activity.dp(3))
        isFocusable = true
        setOnClickListener {
          if (close) dialog.dismiss()
          action()
        }
        isSelected = selected
        isEnabled = enabled
        if (!enabled) alpha = .45f
      }
      fun symbol(glyph: Glyph) {
        row.addView(OrbitButton(activity, glyph).apply {
          background = null
          isClickable = false
          isFocusable = false
          importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
          tint = accent
        }, activity.dp(42), activity.dp(42))
      }
      if (icon != null) symbol(icon)
      row.addView(activity.label(16, true).apply {
        text = title
        textDirection = View.TEXT_DIRECTION_FIRST_STRONG
        setPadding(activity.dp(10), activity.dp(9), activity.dp(6), activity.dp(9))
        if (selected) setTextColor(accent)
      }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
      if (selected) symbol(Glyph.CHECK)
      body.addView(row, MATCH_PARENT, WRAP_CONTENT)
    }
  }

  fun choose(title: String, labels: List<String>, current: Int = -1, select: (Int) -> Unit) {
    show(title) {
      labels.forEachIndexed { index, label -> action(label, selected = current == index) { select(index) } }
    }
  }

  fun show(title: String, onCancel: () -> Unit = {}, content: Content.() -> Unit) {
    if (activity.isFinishing || activity.isDestroyed) return
    dismiss()
    val dialog = Dialog(activity)
    dialog.requestWindowFeature(Window.FEATURE_NO_TITLE)
    val outer = LinearLayout(activity).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(activity.dp(12))
      background = activity.pill(ColorUtils.blendARGB(Color.BLACK, accent, .115f), 26).apply {
        setStroke(activity.dp(1), Color.WHITE.opacity(25))
      }
    }
    val header = LinearLayout(activity).apply { gravity = Gravity.CENTER_VERTICAL }
    header.addView(activity.label(20, true).apply {
      text = title
      maxLines = 2
      ellipsize = android.text.TextUtils.TruncateAt.END
      setPadding(activity.dp(16), activity.dp(8), 0, activity.dp(10))
    }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
    header.addView(OrbitButton(activity, Glyph.CLOSE).apply {
      contentDescription = activity.words("Close", "بستن")
      setOnClickListener { dialog.cancel() }
    }, activity.dp(48), activity.dp(48))
    outer.addView(header, MATCH_PARENT, WRAP_CONTENT)
    val body = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }
    Content(body, dialog).content()
    outer.addView(ScrollView(activity).apply {
      addView(body, MATCH_PARENT, WRAP_CONTENT)
    }, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, 1f))
    dialog.setContentView(outer)
    dialog.setCanceledOnTouchOutside(true)
    dialog.setOnCancelListener { onCancel() }
    dialog.setOnDismissListener {
      if (current == dialog) {
        current = null
        onVisibility(false)
      }
    }
    val window = checkNotNull(dialog.window)
    window.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
    window.setGravity(Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL)
    window.setDimAmount(.45f)
    window.attributes = window.attributes.apply { y = activity.dp(12) }
    current = dialog
    onVisibility(true)
    dialog.show()
    window.setLayout(minOf(activity.dp(480), activity.resources.displayMetrics.widthPixels - activity.dp(24)), WRAP_CONTENT)
    if (activity.immersive) {
      WindowCompat.getInsetsController(window, window.decorView).hide(WindowInsetsCompat.Type.systemBars())
    }
  }

  fun dismiss() {
    current?.dismiss()
    current = null
  }
}

internal fun VideoActivity.generatedAccent(seed: String): Int =
  Color.HSVToColor(floatArrayOf(Math.floorMod(seed.hashCode(), 360).toFloat(), .38f, 1f))
