@file:androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)

package com.astra.offlineplayer.video

import android.graphics.Color
import android.util.TypedValue
import android.widget.*
import androidx.media3.common.text.Cue
import androidx.media3.ui.CaptionStyleCompat
import androidx.media3.ui.SubtitleView

internal class CaptionSettings(private val activity: VideoActivity, private val output: SubtitleView) {
  private val prefs = activity.getSharedPreferences("video_captions", 0)
  private fun tr(en: String, fa: String) = activity.words(en, fa)
  private fun get(key: String, fallback: Int) = prefs.getInt(key, fallback)

  fun apply(view: SubtitleView = output) {
    if (!prefs.contains("custom")) {
      view.setApplyEmbeddedStyles(true)
      view.setUserDefaultStyle()
      view.setUserDefaultTextSize()
      view.setBottomPaddingFraction(SubtitleView.DEFAULT_BOTTOM_PADDING_FRACTION)
      return
    }
    view.setApplyEmbeddedStyles(false)
    view.setFixedTextSize(TypedValue.COMPLEX_UNIT_SP, get("size", 20).toFloat())
    view.setBottomPaddingFraction(get("margin", 8) / 100f)
    val background = get("background", Color.BLACK) and 0xffffff or (get("opacity", 128) shl 24)
    view.setStyle(CaptionStyleCompat(get("color", Color.WHITE), background, Color.TRANSPARENT,
      get("edge", CaptionStyleCompat.EDGE_TYPE_OUTLINE), Color.BLACK, null))
  }

  fun show() {
    val sheets = activity.sheets
    sheets.show(tr("Caption appearance", "ظاهر زیرنویس")) {
      val preview = SubtitleView(activity).apply {
        background = activity.pill(androidx.core.graphics.ColorUtils.blendARGB(Color.BLACK, sheets.accent, .23f), 16)
        setCues(listOf(Cue.Builder().setText("سلام، Astra!\nVideo ۱۲۳ — Hello.").build()))
      }
      body.addView(preview, -1, activity.dp(110))
      this@CaptionSettings.apply(preview)
      note(tr("Custom settings replace embedded styles.", "تنظیمات سفارشی جایگزین سبک داخلی می‌شود."))
      fun option(label: String, key: String, choices: List<Pair<String, Int>>) {
        val current = choices.indexOfFirst { it.second == get(key, -2) && prefs.contains(key) }
        val suffix = choices.getOrNull(current)?.let { "  ·  " + it.first }.orEmpty()
        action(label + suffix) {
          sheets.choose(label, choices.map { it.first }, current) { index ->
            prefs.edit().putBoolean("custom", true).putInt(key, choices[index].second).apply()
            this@CaptionSettings.apply()
            this@CaptionSettings.show()
          }
        }
      }
      val colors = listOf(tr("White", "سفید") to Color.WHITE, tr("Yellow", "زرد") to Color.YELLOW,
        tr("Cyan", "فیروزه‌ای") to Color.CYAN, tr("Black", "سیاه") to Color.BLACK)
      option(tr("Font size", "اندازه قلم"), "size", listOf(14, 16, 18, 20, 24, 28, 32, 36).map { "$it sp" to it })
      option(tr("Text color", "رنگ متن"), "color", colors)
      option(tr("Background color", "رنگ زمینه"), "background", colors)
      option(tr("Background opacity", "شفافیت زمینه"), "opacity", listOf(0, 25, 50, 75, 100).map { "$it%" to it * 255 / 100 })
      option(tr("Edge", "حاشیه قلم"), "edge", listOf(tr("None", "هیچ‌کدام") to CaptionStyleCompat.EDGE_TYPE_NONE,
        tr("Outline", "دورخط") to CaptionStyleCompat.EDGE_TYPE_OUTLINE,
        tr("Shadow", "سایه") to CaptionStyleCompat.EDGE_TYPE_DROP_SHADOW))
      option(tr("Bottom margin", "فاصله از پایین"), "margin", listOf(4, 8, 12, 18, 25, 35).map { "$it%" to it })
      action(tr("Reset to defaults", "بازنشانی به پیش‌فرض"), Glyph.REPLAY) {
        prefs.edit().clear().apply()
        this@CaptionSettings.apply()
      }
    }
  }
}
