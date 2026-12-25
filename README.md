<p align="center">
  <img src="assets/icon.png" alt="AstraPlayer orbit logo" width="112" height="112">
</p>

<h1 align="center">AstraPlayer</h1>

<p align="center">
  An offline Android music player for exploring your collection, tuning your sound, and practicing a favorite passage.
</p>

<p align="center">
  <a href="https://github.com/amirreza-ansari/astra-player/actions/workflows/ci.yml"><img alt="Android CI" src="https://github.com/amirreza-ansari/astra-player/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="docs/development.md"><img alt="Android API 24 and higher" src="https://img.shields.io/badge/Android-API%2024%2B-3DDC84"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-blue"></a>
</p>

**[User guide](docs/user-guide.md) · [Build from source](docs/development.md) · [Architecture](docs/architecture.md) · [Privacy](docs/privacy.md) · [Contribute](CONTRIBUTING.md)**

## What you can do

- **Rediscover your music.** Start a daily mix from your own library, browse by folder, or search across tracks, albums, artists, and playlists. Search understands Persian and Arabic spelling variants.
- **Shape the sound.** Adjust the equalizer, bass boost, and virtualizer. Use ReplayGain to even out track levels or crossfade between songs.
- **Practice a passage.** Loop a section, slow it down without changing the key, or link pitch to speed like a turntable.
- **Follow the words.** Read embedded lyrics, import a local `.lrc`, or tap along to create and export your own timing.
- **Watch the music.** Switch between a spectrum, an oscilloscope, and an artwork halo. The player adapts its colors to each cover.
- **[Play local videos](docs/user-guide.md#local-video).** Browse folders, resume a video, load subtitles, or switch to picture-in-picture.

The default standalone build has no internet permission. It needs no account or streaming service. See [privacy and permissions](docs/privacy.md) for local storage, visualization, and build differences.

## Run on Android

Build from source with Node.js 24, JDK 17, the [Android SDK packages](docs/development.md#prerequisites), and a USB-connected ARM64 device. From the repository root:

```sh
npm ci
NODE_ENV=development ./android/gradlew -p android :app:assembleDebug -PreactNativeArchitectures=arm64-v8a
adb reverse tcp:8081 tcp:8081
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
EXPO_OFFLINE=1 npx expo start --localhost
```

Keep Metro running. Open **AstraPlayer → Discover → Find my music**, grant audio access, and select a song. The scanner includes tracks at least 15 seconds long.

For Xiaomi devices with USB installation disabled, other CPU architectures, or a standalone build without Metro, see the [development guide](docs/development.md).

## Contribute

Read the [contribution guide](CONTRIBUTING.md), browse the [changelog](CHANGELOG.md), or [report a bug or request a feature](https://github.com/amirreza-ansari/astra-player/issues/new/choose). Please [report security issues privately](SECURITY.md).

Licensed under the [MIT License](LICENSE).
