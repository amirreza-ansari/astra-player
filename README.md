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
stays above the system navigation bar while browsing. Tap it or swipe up
to see the full player with skip, shuffle, repeat (off, queue, one), and
the Orbital Pulse visualizer. The pulse icon toggles the animation, which
starts paused when reduced motion is enabled.

TrackPlayer runs Media3 in a foreground service. Its Android media session
supplies the title, artist, available local artwork, transport controls and
seek bar to the lock screen. ExoPlayer handles audio focus, ducking, and
pausing when headphones or Bluetooth disconnect. Playback positions and
seeks use seconds; the library stores durations in milliseconds.

The pinned TrackPlayer nightly includes both the TurboModule and Media3.
`npm ci` applies the Android patch in `patches/`: it reads React Native's
numeric wake mode correctly, lets Media3 leave the foreground when idle,
and excludes a test dependency from the app.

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
