# AstraPlayer

Tap **Scan device** and grant audio access to index local audio at least
15 seconds long. Browse **Tracks**, **Albums**, **Artists**, or **Playlists**.
The app reads the saved index on startup without requesting permission.
Scan again after adding, editing, or removing audio. A denied or failed scan
leaves the previous index intact.

Search matches part of a track title, artist, or album as you type. It also
matches playlist names in **Playlists**. Open a collection to browse its
tracks, or search within it. Tap **⋮** on a track to add it to a new or
existing playlist, or to remove it from the playlist you're viewing.

The Android MediaStore worker returns content URIs, duration in milliseconds,
date added in Unix seconds, and bitrate in bits per second when available.
OP-SQLite applies each scan in a single transaction in `library.sqlite`.
The library uses FlashList v2, which measures the fixed 72 dp rows directly
and no longer accepts an `estimatedItemSize` prop.

Tap a song to queue the current list in its displayed order. The mini player
stays above the system navigation bar while browsing. Tap or drag it up
to expand Now Playing. Drag down, tap the chevron, or use Android Back
to return to the same library view. Tap or drag the seek bar to preview
elapsed and remaining time. Dragging commits a single seek on release.
The bottom row shows Android's selected audio route and media volume.

In **Now Playing**, open **Queue** to select, drag or remove individual
entries. The track menu also has **Play Next** and **Add to Queue**.
Shuffle shows the actual upcoming order. Turning it off restores the
original sequence. Removing the current item continues with its successor
unless paused. Removing the last playing item selects the previous one
paused, or stops if empty. Cold starts restore a paused queue, skipping
unreadable files. The service checkpoints every 15 seconds while playing
and on edits, pauses and seeks. Reopening a live session keeps it playing.

**Lyrics** reads embedded SYLT, then USLT, then a neighboring file with
the same base name and a `.lrc` extension. If Android blocks access,
choose the containing folder once. Tap a timed line to seek; after
browsing, tap **Follow lyrics** to resume centering. Plain lyrics have
no invented timing.

Use **A–B** to set markers at least half a second apart. A manual seek
outside the loop or a change of track clears it. **Sleep timer** accepts
minutes of elapsed time, including pauses, or the end of the current
song. The latter exits a loop at B and prevents crossfade and advance.
Changing tracks cancels this mode. The optional final 10-second fade
affects only the player.

**Playback settings** offers a 0–10 second crossfade and track ReplayGain.
Both default to off. Consecutive album tracks bypass silence trimming
and mixing. The native mixer decodes the upcoming introduction locally;
unsupported transitions use normal Media3 playback. ReplayGain reads
track gain and peak metadata, leaving untagged tracks at unity. BPM is
estimated for played and upcoming tracks and cached in the library.

Tap **EQ** in Now Playing and turn on **Enable audio effects**. Pick Flat,
Heavy Bass, Rock, Electronic, Vocal, Acoustic, or Club. Move a band to make
a Custom curve. Bass Boost and 3D Virtualizer are independent of the curve.
The switch bypasses all three effects without resetting them. Settings
are saved locally in MMKV and reapplied when playback starts or Android
changes the audio session.

The equalizer uses Android AudioFx's fixed center frequencies (typically
ten or five bands), with up to ±15 dB of gain. The panel shows the
available range and marks unsupported effects as unavailable. To check
restoration, choose a preset, adjust both strengths, restart the app, and
play a song before opening EQ again.

Tap the speedometer beside **EQ** to open **Pitch & Tempo**. Drag the
sliders or use the ± buttons for 0.01× speed and 0.01 semitone steps.
Tempo (0.50×–2.50×) and key (−12 to +12 semitones) are independent of
each other and the EQ switch. **Vinyl Turntable** makes pitch follow
speed, from −12 semitones at 0.50× to +15.86 at 2.50×. Turn it off to
restore the previous key. **Reset** restores 1×, zero semitones and
unlinked controls. Tuning lasts across tracks and background playback
until the playback service is destroyed.

Now Playing uses the original embedded cover when available, then tries
MediaStore album art. Android samples a small copy on a worker thread.
Skia blends the previous background into the new radial gradient over
500 ms. Missing artwork falls back to Orbital Pulse. Reduced motion
stops the orb and title scrolling and softens live visualization.

Tap the pulse button to enable live visualization. Android requires
microphone permission for its Visualizer API. AstraPlayer uses only
its own playback session and never records or saves audio. Denying
permission leaves the cover or orb available. Tap the visualization to
cycle through neon bars, oscilloscope and artwork halo; tap the header
button again to exit. Capture stops while paused, minimized, behind an
effects panel or in the background.

Android delivers waveform and FFT callbacks at a device-specific rate.
A native worker processes them, and a UI worklet reads the latest frame
through JSI for Skia to interpolate at the display refresh rate. To check
performance, use a release build and compare frame timing in a system
trace at 60 Hz and 120 Hz where available. Check for audio underruns
in logcat during rapid slider changes, track skips and output changes.
With a local 440 Hz tone, 0.5× tempo should retain 440 Hz, +12 semitones
should give 880 Hz, and 0.5× Vinyl should give 220 Hz.

TrackPlayer runs Media3 in a foreground service. Its Android media session
supplies the title, artist, available local artwork, transport controls and
seek bar to the lock screen. ExoPlayer handles audio focus, ducking, and
pausing when headphones or Bluetooth disconnect. Playback positions and
seeks use seconds; the library stores durations in milliseconds.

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

To build a standalone APK for the Redmi Note 8, run these commands from
the project root with USB debugging enabled:

```sh
npm ci
adb devices
NODE_ENV=production ./android/gradlew -p android :app:assembleRelease -PreactNativeArchitectures=arm64-v8a
adb push android/app/build/outputs/apk/release/app-release.apk /sdcard/Download/AstraPlayer.apk
```

For a standalone APK containing all configured ABIs, use
`NODE_ENV=production ./android/gradlew -p android assembleRelease`.
Install over a compatible existing build with
`adb install -r android/app/build/outputs/apk/release/app-release.apk`.

On the phone, open **File Manager → Downloads → AstraPlayer.apk**, tap
**Install**, then **Open**. This local test build uses the template's
debug signing key and includes the JavaScript bundle. It runs without Metro.

For development on a phone that allows USB installation:

```sh
adb reverse tcp:8081 tcp:8081
EXPO_OFFLINE=1 npx expo run:android
```

The debug app loads JavaScript from Metro over USB. To restart just Metro,
run `EXPO_OFFLINE=1 npx expo start --localhost`.

To build and install the debug APK separately for the Redmi Note 8:

```sh
NODE_ENV=development ./android/gradlew -p android :app:assembleDebug -PreactNativeArchitectures=arm64-v8a
adb reverse tcp:8081 tcp:8081
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
EXPO_OFFLINE=1 npx expo start --localhost
```

If USB installation is disabled, replace the install command with
`adb push android/app/build/outputs/apk/debug/app-debug.apk /sdcard/Download/AstraPlayer-debug.apk`
and install the debug APK from Downloads. Keep Metro running while testing.

To check background playback, start a song, turn off the screen, wait at
least 30 seconds, then pause from the lock screen. Check that the position
advanced and that scrubbing and resuming work. To inspect the session
while the screen is off:

```sh
adb shell dumpsys activity services com.astra.offlineplayer
adb shell dumpsys media_session
```

The native Android project is part of the source tree. Expo prebuild can
replace it, including the release manifest that removes internet access.
