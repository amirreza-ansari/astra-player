# Contributing to AstraPlayer

Start with the [development guide](docs/development.md) for setup and the [architecture overview](docs/architecture.md) for the path from MediaStore to playback.

## Before you start

Search existing issues. For a major change, open a feature request describing the listening problem and how to solve it offline. For a bug, include the Android version, device model, build type, and steps to reproduce with local media. Redact personal data. [Report security issues privately](SECURITY.md).

## Make a focused change

1. Fork the repository if needed and create a short-lived branch from `main`.
2. Run `npm ci` so the lockfile and TrackPlayer patch match the checkout.
3. Keep unrelated formatting, generated files, and local SDK settings out of your diff. If you change behavior, update the relevant guide and the [unreleased changelog](CHANGELOG.md).
4. Open a pull request against `main`. Describe the problem, the change, and what you verified. Include a redacted screenshot for visible changes when practical.

## Engineering conventions

- Keep playback, metadata, artwork, lyrics, and DSP on-device. Do not add network dependencies, analytics, or online fallbacks.
- Use strict TypeScript without `any`, select narrow Zustand state, and use NativeWind for layout. Use FlashList for library lists.
- Keep file reads and audio processing off the JavaScript thread. Use native playback events or TrackPlayer progress, not polling. Use Reanimated or Skia for heavy animation.
- Keep the checked-in Android project intact. Verify New Architecture compatibility before introducing native dependencies and preserve scoped storage and foreground service behavior.
- See [AGENTS.md](AGENTS.md) for the directory conventions and native integration requirements.

## Verify before opening a PR

```sh
npm run typecheck
NODE_ENV=development ./android/gradlew -p android :app:assembleDebug -PreactNativeArchitectures=arm64-v8a
git diff --check
```

For documentation-only changes, check links and the rendered Markdown. For app changes, follow the [device checks](docs/development.md#verify-a-change) relevant to your work. State which checks you could not run. CI verifies the types and debug build; it cannot confirm how an OEM handles background playback or audio effects.
