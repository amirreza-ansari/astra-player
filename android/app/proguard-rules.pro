# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# react-native-reanimated
-keep class com.swmansion.reanimated.** { *; }
-keep class com.facebook.react.turbomodule.** { *; }

-keep,includedescriptorclasses class com.reactnative.skia.** { native <methods>; }
-keepclassmembers class com.reactnative.skia.** { @com.facebook.proguard.annotations.DoNotStrip *; }
-keep,includedescriptorclasses class com.astra.offlineplayer.dsp.VisualizerModule { native <methods>; }
-keepclasseswithmembernames,includedescriptorclasses class androidx.media3.** { native <methods>; }
-keep class androidx.media3.decoder.**.*AudioRenderer { public <init>(...); }
-keepnames class androidx.media3.session.legacy.MediaSessionCompat$MediaSessionImplApi28
