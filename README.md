# AstraPlayer

The entry screen runs a Skia visualizer on the UI thread. **Pause** and
**Resume** control the animation. With reduced motion enabled it starts paused.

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

The native Android project is part of the source tree. Expo prebuild can
replace it, including the release manifest that removes internet access.
