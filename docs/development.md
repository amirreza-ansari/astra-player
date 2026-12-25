# Build and test on Android

[Project home](../README.md) · [Architecture](architecture.md) · [Contributing](../CONTRIBUTING.md)

AstraPlayer uses a checked-in Android project with Kotlin, C++, and React Native TurboModules. Use the Gradle wrapper, not Expo Go. **Do not regenerate `android/` with Expo prebuild**: that can overwrite the native integrations and the release manifest that removes internet access.

## Prerequisites

- Node.js 24 and npm, JDK 17, and Git.
- Android SDK command-line tools with `ANDROID_HOME` set to the SDK directory. Put `sdkmanager` and `adb` on your path.
- A device running Android 7.0 (API 24) or newer. For USB development, enable USB debugging and accept the computer's authorization prompt.

Install the SDK components and accept the SDK licenses when prompted:

```sh
sdkmanager 'platform-tools' 'platforms;android-37.0' 'build-tools;37.0.0' 'ndk;27.1.12297006' 'cmake;3.22.1'
```

Run the following commands in a POSIX shell. Installing dependencies and populating the Gradle cache for the first time requires internet access on the build machine. No Expo account is needed.

```sh
git clone https://github.com/amirreza-ansari/astra-player.git
cd astra-player
npm ci
npm run typecheck
```

The install must apply the pinned TrackPlayer patch successfully. Don't skip lifecycle scripts. If a native dependency changes, restart with `npm ci` and rebuild the APK.

## Debug on a phone

Run these commands from the repository root. Check the device ABI first. The example targets ARM64, including the Redmi Note 8. For an x86_64 emulator use `-PreactNativeArchitectures=x86_64`; omit the property to build every configured ABI.

```sh
adb devices
adb shell getprop ro.product.cpu.abi
NODE_ENV=development ./android/gradlew -p android :app:assembleDebug -PreactNativeArchitectures=arm64-v8a
adb reverse tcp:8081 tcp:8081
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
EXPO_OFFLINE=1 npx expo start --localhost
```

Keep Metro running in that terminal, then open AstraPlayer. Repeat `adb reverse tcp:8081 tcp:8081` after reconnecting USB if the app cannot reach Metro. With multiple devices, select one using `adb -s SERIAL` for each device command.

### Xiaomi and other devices with USB installation disabled

If the phone blocks `adb install`, copy the APK instead:

```sh
adb push android/app/build/outputs/apk/debug/app-debug.apk /sdcard/Download/AstraPlayer-debug.apk
```

Open **File Manager → Downloads → AstraPlayer-debug.apk** and install it on the device. Keep the USB reverse and Metro steps for debug builds.

## Standalone local testing

To bundle JavaScript into the APK and run without Metro:

```sh
NODE_ENV=production ./android/gradlew -p android :app:assembleRelease -PreactNativeArchitectures=arm64-v8a
adb push android/app/build/outputs/apk/release/app-release.apk /sdcard/Download/AstraPlayer.apk
```

Install from Downloads, or use `adb install -r android/app/build/outputs/apk/release/app-release.apk` on a device that allows USB installation. The current release configuration signs with the template debug key. **This is a test build, not a production signing setup.** Leave the default [offline configuration](privacy.md) in place.

## Verify a change

[Android CI](../.github/workflows/ci.yml) runs `npm ci`, `npm run typecheck`, and the ARM64 debug build for pull requests targeting `main` and pushes to `main`. It does not exercise device behavior. For a playback change, scan a local track and test play, seek, and pause before checking the affected feature.

To check background playback, start a song, turn off the screen, wait at
least 30 seconds, then pause from the lock screen. Check that the position
advanced and that scrubbing and resuming work. To inspect the session
while the screen is off:

```sh
adb shell dumpsys activity services com.astra.offlineplayer
adb shell dumpsys media_session
```

Check headphone or Bluetooth disconnection, audio focus, and queue restoration when changing the playback service. For audio effects, change the output route and verify that the settings are reapplied.

Android delivers waveform and FFT callbacks at a device-specific rate.
A native worker processes them, and a UI worklet reads the latest frame
through JSI for Skia to interpolate at the display refresh rate. To check
performance, use a release build and compare frame timing in a system
trace at 60 Hz and 120 Hz where available. Check for audio underruns
in logcat during rapid slider changes, track skips and output changes.
With a local 440 Hz tone, 0.5× tempo should retain 440 Hz, +12 semitones
should give 880 Hz, and 0.5× Vinyl should give 220 Hz.

### Video device verification

Use an actual phone and record its OS, codec names and results. Building an APK
does not verify playback. Check a three-second idle fade and repeated single taps
with captions on, both with and without an unrelated accessibility service.
Check that a paused video, an active drag, an open menu and TalkBack exploration
keep controls available. Verify sorting, clearing history, Start over and Play next
inside a filtered folder. Test offline with H.264/AAC MP4, multitrack MKV, VP9/Opus
WebM, device-supported HEVC, a silent video and a malformed file. Check partial
library access, revoked grants, Open with, the picker, completion and cold resume.
Check portrait and ultrawide frames, 2× seeks, rotation, large text, TalkBack and
lock/unlock. Check a pinch across 100%, pan limits, Fit after rotation, brightness
restoration, volume with hardware keys and Bluetooth, canceled seeks, and release
after holding at a custom speed. Verify Home pauses playback, manual PiP keeps
playing, expanding restores controls and closing PiP stops playback.
Compare English, Persian and mixed multiline SRT/VTT cues at 1× and
2×, before and after seeks with both delay signs; check style persistence and reset.

With music playing, note queue order, position, crossfade and EQ. Open a video,
select another audio track, set 1.5× and switch to Listen Only. Inspect
`adb logcat -s AstraVideo` for renderer disable and decoder release, then lock the
screen and check that the decoder stays released. Test notification, lock-screen
and headset transport, disconnect, calls, reopening, Watch Video, explicit Stop,
and starting music. Check the reverse transition for decoder initialization,
position, speed, track selection and caption sync. Lock in Watch Video and verify
silence. Check the original music queue and notification controls again.
