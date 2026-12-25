# How AstraPlayer works

[Development guide](development.md) · [Privacy](privacy.md) · [Project conventions](../AGENTS.md)

## From the library to the speakers

1. **Scan.** The [MediaStore scanner](../android/app/src/main/java/com/astra/offlineplayer/library/MediaStoreScanner.kt) reads device audio on a worker and returns local content URIs and metadata. Tracks shorter than 15 seconds are excluded.
2. **Index.** The [database layer](../src/db) commits the scan in one OP-SQLite transaction. The saved index opens before a fresh scan, so a denied permission request does not empty the library.
3. **Browse.** [Screens](../src/screens) select state from the [Zustand stores](../src/store). FlashList renders library rows. Daily picks are saved for the local day and preview artwork is cached separately, up to 16 images.
4. **Play.** The [audio layer](../src/audio) connects a queue to TrackPlayer and the [native playback session](../android/app/src/main/java/com/astra/offlineplayer/audio/PlaybackSession.kt). The foreground service owns playback beyond the lifetime of the React UI.
5. **Render.** Native session events drive controls and lyric timing. Reanimated worklets and Skia draw transitions and visualization without doing signal processing in JavaScript.

## Storage and units

The first open adds columns and indexes in place. Search backfills 250 rows
per transaction and resumes after interruption. A substring index covers
titles, artists and albums, including short queries. Search ignores spaces,
Persian half-spaces and Arabic vowel marks and folds Arabic Yeh and Kaf to
their Persian forms. Display tags are unchanged.

The Android MediaStore worker returns content URIs, duration in milliseconds,
date added in Unix seconds, and bitrate in bits per second when available.
OP-SQLite applies each scan in a single transaction in `library.sqlite`.
The library uses FlashList v2, which measures the fixed 72 dp rows directly
and no longer accepts an `estimatedItemSize` prop.

Library backups merge playlist references in SQLite, using normalized metadata and a duration tolerance rather than device-specific IDs. Applying the restored EQ to MMKV can resume after an interruption. See the [backup format and limits](user-guide.md#back-up-and-restore).

## Playback and effects

TrackPlayer runs Media3 in a foreground service. Its Android media session
supplies the title, artist, available local artwork, transport controls and
seek bar to the lock screen. ExoPlayer handles audio focus, ducking, and
pausing when headphones or Bluetooth disconnect. Playback positions and
seeks use seconds; the library stores durations in milliseconds.

The service checkpoints a playing queue every 15 seconds and on edits, pauses, and seeks. Reattaching to a live session keeps it playing; cold restoration skips unavailable files and starts paused.

[AudioFx](../android/app/src/main/java/com/astra/offlineplayer/dsp) binds to the active audio session. Hardware determines the available EQ bands and effect support. Saved EQ settings live in MMKV. Pitch and tempo use ExoPlayer playback parameters and last for the service lifetime.

The visualizer uses Android waveform and FFT callbacks. A native worker processes the samples; [JNI and JSI](../android/app/src/main/jni/dsp/Visualizer.cpp) expose frames for [Skia components](../src/components/visualizer). Capture stops in the background or when the visualization is hidden.

## Native integration notes

The TurboModule specs live under [src/audio](../src/audio). The `codegenConfig` in [package.json](../package.json) supplies the module name, source directory, and Android package. Rebuild Android after changing native code or specs.

The pinned TrackPlayer nightly includes both the TurboModule and Media3.
`npm ci` applies the Android patch in `patches/`: it reads React Native's
numeric wake mode correctly, lets Media3 leave the foreground when idle,
exposes ExoPlayer's audio session changes to DSP and visualization, applies
speed and pitch together on the player thread, and excludes a test
dependency from the app.

On Android 11, some media buttons arrive with an empty controller package.
Media3 1.8 throws before dispatching them (AndroidX Media issue #3214).
The app's Gradle transform normalizes just that legacy controller lookup,
preserving the caller's UID and PID. Recheck this workaround when changing
Media3 by dispatching `adb shell cmd media_session dispatch pause` during playback.

Use the versions in the lockfile: Expo SDK 58 pairs Reanimated 4 with
Worklets. NativeWind 4's Babel preset already loads the worklet transform,
so the Expo preset's automatic copy is disabled.

When changing the native stack, check both the [Gradle configuration](../android/app/build.gradle) and the [TrackPlayer patch](../patches). Keep the default release manifest free of internet permission.
