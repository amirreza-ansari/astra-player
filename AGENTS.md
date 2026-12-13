# AGENTS.md — Offline Android Music Player (Audiophile Engine)

You are an expert mobile systems engineer specializing in React Native (New Architecture / Fabric / TurboModules), Android Native Media APIs (Media3, ExoPlayer, Oboe), and high-performance DSP systems.

Your objective is to build a 100% offline, native-performing, feature-rich Android music player.

---

## 1. Ground Rules & Strict Boundaries

1. Strictly 100% Offline: Never introduce external network calls, analytics, remote telemetry, or online fallback APIs. All metadata extraction, lyrics parsing, DSP, and artwork handling must happen on-device.
2. Performance Budget (120 FPS target):
   - No audio calculations, FFT decibel transforms, or file I/O on the JavaScript thread.
   - All list rendering must use `@shopify/flash-list`. Do not use standard `FlatList` or `ScrollView` for library lists.
   - Heavy animations must run on the UI thread via `react-native-reanimated` worklets or Skia shaders.
3. No Breaking Scaffolding: Do not install unverified third-party libraries without checking New Architecture compatibility. Favor lightweight native TurboModules/JNI bridges over bloated abandoned packages.
4. Android Native Integrity: Respect Android 13+ Scoped Storage (`READ_MEDIA_AUDIO`). Handle Foreground Services cleanly to avoid OS battery-killer termination.
5. Xiaomi / Non-Standard OEM Support: Always provide an assembleDebug build step and adb reverse commands so the developer can run or install builds without cloud login locks.

---

## 2. Tech Stack & Dependencies

- Framework: React Native (Expo bare / prebuild workflow, New Architecture enabled)
- Language: TypeScript (Strict mode enabled)
- Styling: NativeWind v4 (Tailwind CSS)
- Animation & Gestures: `react-native-reanimated` (v3+), `react-native-gesture-handler`
- Audio Core: `react-native-track-player` (Media3/ExoPlayer backend) + Android Native AudioFx
- Local Database: `op-sqlite` (or `react-native-quick-sqlite`) with indexed relational schemas
- Key-Value Store: `react-native-mmkv` (Synchronous state persistence)
- State Management: `zustand` (Split stores: player, library, equalizer, ui)
- Visualizer & GPU: `@shopify/react-native-skia`

---

## 3. Architecture & Directory Structure

Enforce this exact folder convention:

/
├── android/ # Native Android code (Services, AudioFx, JNI bridges)
│ └── app/src/main/java/.../dsp/ # Custom Equalizer & Visualizer bridge modules
├── src/
│ ├── audio/ # Playback service, TrackPlayer setups, audio events
│ │ ├── service.ts # Android Foreground MediaService callback
│ │ └── dsp/ # Native bridge hooks (EQ, Pitch, Visualizer)
│ ├── db/ # OP-SQLite queries, schema migrations, indexing
│ │ ├── schema.ts
│ │ └── queries.ts
│ ├── components/ # Atomic & shared UI components
│ │ ├── player/ # Vinyl disk, scrub bar, pitch slider, lyrics view
│ │ ├── visualizer/ # Skia FFT spectrum, neon oscilloscope, wave shaders
│ │ └── common/ # Custom buttons, bottom sheets, list items
│ ├── screens/ # Main navigation views
│ │ ├── LibraryScreen.tsx # FlashList with Tracks/Albums/Artists/Folders tabs
│ │ ├── PlayerScreen.tsx # Gesture-driven bottom sheet / full-screen player
│ │ └── EqualizerScreen.tsx# 10-band EQ + DSP controls
│ ├── store/ # Zustand stores
│ │ ├── usePlayerStore.ts # Track state, queue, position, repeat/shuffle
│ │ ├── useLibraryStore.ts # MediaStore scan state, library collections
│ │ └── useDspStore.ts # EQ bands, pitch, tempo, virtualizer states
│ ├── types/ # TypeScript interfaces (Track, Album, Lyrics, etc.)
│ └── utils/ # Tag parsing (ID3/LRC), time formatters, color extractors
└── AGENTS.md

---

## 4. Key Implementation Patterns

### A. Local Music Scanner & MediaStore

- Query `MediaStore.Audio.Media.EXTERNAL_CONTENT_URI` using projection for:
  `_ID`, `TITLE`, `ARTIST`, `ALBUM`, `DURATION`, `DATA` (path), `ALBUM_ID`, `BITRATE`, `MIME_TYPE`.
- Filter out files under 15 seconds to omit notifications and ringtones.
- Batch insert scanned tracks into `op-sqlite` inside a single SQL transaction for instant load times:
  BEGIN TRANSACTION;
  INSERT OR REPLACE INTO tracks (...) VALUES (...);
  COMMIT;

### B. Audio Playback & Foreground Lifecycle

- Configure `TrackPlayer.updateOptions` with:
  - `AndroidAudioContentType.Music`
  - Handling `Capability.Play`, `Capability.Pause`, `Capability.SkipToNext`, `Capability.SkipToPrevious`, `Capability.SeekTo`.
- Must handle:
  1. Audio Becoming Noisy: Auto-pause when headphones are unplugged or Bluetooth disconnects.
  2. Audio Focus: Duck on GPS/notification sound; pause on incoming voice call.

### C. DSP (Equalizer & Pitch Shifter)

- Android native module connects to `audioSessionId` from ExoPlayer.
- Initialize `android.media.audiofx.Equalizer(0, audioSessionId)`.
- Expose 10-band frequencies to UI and persist millibel levels to MMKV.
- For tempo/pitch shifts, bind directly to ExoPlayer's `PlaybackParameters(speed, pitch)`.

### D. Offline Synced Lyrics (.lrc & USLT)

- Sequence:
  1. Inspect local audio file tags for embedded `USLT` / `SYLT` frames.
  2. If missing, check directory of audio file for `<song_name>.lrc`.
  3. Parse timestamps `[mm:ss.xx]` to milliseconds array: `{ timeMs: number, text: string }[]`.
  4. Sync with player position via Reanimated `useDerivedValue` to avoid constant React re-renders.

---

## 5. Coding & Style Conventions

- TypeScript: No `any`. Declare strict interfaces for all models and payloads.
- State Management: Keep Zustand stores modular. Select atomic values (e.g., `usePlayerStore(state => state.isPlaying)`) to prevent unnecessary component renders.
- Styling: Use NativeWind classes for layout, typography, and spacing. Complex dynamic gradients and glowing visualizers belong in Skia canvases.
- Clean Code: Write concise, clean code. Do not hallucinate dummy mock data when implementing native bridges; provide the actual bridge interface with clear error-handling guards.

---

## 6. Prohibited Anti-Patterns

- NEVER use `setInterval` or standard polling to track playback position. Use TrackPlayer's `useProgress` or native UI thread event streams.
- NEVER block the JS thread with synchronous file tag reads. Run tag extractors in background native threads or batch worker tasks.
- NEVER hardcode color palettes. Use dynamic theme extraction from album artwork.
- NEVER prompt the user to manually upgrade or check external URLs; all assets and capabilities must remain self-contained within this app.
