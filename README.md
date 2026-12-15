# AstraPlayer

Astra opens on **Discover**. Tap **Find my music** and grant audio access
to index local audio at least 15 seconds long. Swipe through the record
stack or use its arrows. **Play mix** starts with the selected song and
queues the rest of the daily picks; **+** offers Play next and Add to queue
without replacing the current queue. The heart updates Favorites.

Up to 12 unique tracks are chosen locally from older listens, new arrivals,
favorites and other playable music. The order is saved for the local day.
Unavailable songs are replaced on refresh. **Recently played** uses counted
plays. Preview artwork uses a separate cache of up to 16 embedded images.

Use the dock to switch between **Discover**, **Library** and **Search**.
Browse **Tracks**, **Albums**, **Artists**, **Playlists** or **Folders**.
Use **Sort** for artist, newest first or longest first; **Default** restores
the collection's original order. Search across categories or select one.
The app reads the saved index on startup without requesting permission.
Scan again after adding, editing, or removing audio. A denied or failed scan
leaves the previous index intact.

Search matches part of a track title, artist, or album as you type. It also
matches playlist names in **Playlists**. Open a collection to browse its
tracks, or search within it. Tap **⋮** on a track to add it to a new or
existing playlist, or to remove it from the playlist you're viewing.

Open **Library settings** with the sliders on Discover or the gear in Library. All folders start included. Scan
once after upgrading to populate the folder list. Each rule uses the exact
volume and relative directory (the parent directory on older Android).
Subfolders are independent. Excluding a folder hides its tracks and removes
them from playback queues, without changing audio files or losing playlist
positions, favorites or play history. Missing and excluded entries stay
visible in saved lists. Rescan after reconnecting storage.

The first open adds columns and indexes in place. Search backfills 250 rows
per transaction and resumes after interruption. A substring index covers
titles, artists and albums, including short queries. Search ignores spaces,
Persian half-spaces and Arabic vowel marks and folds Arabic Yeh and Kaf to
their Persian forms. Display tags are unchanged.

Use **⋮ → Add to favorites** and open **Playlists** for Favorites and the
smart lists. **Recently Added** sorts dated tracks newest first. **Most
Played** ranks counted plays, breaking ties by latest play. **Not Played
Recently** starts with never-played tracks, then those last played over
30 days ago. A play counts once per continuous queue entry after 30 seconds
or half the track duration, whichever comes first. The native clock counts
active listening time; pauses, buffering, A–B looping, position jumps and
UI reconnections add no time. Leaving and returning starts a new visit.
The BPM range control appears only when a visible track has a cached
estimate. Filtering excludes unknown values and never starts analysis.

**Library Settings → Export backup** writes version 1 JSON through Android's
local document picker (16 MiB maximum). It contains playlist names and
ordered references, favorite flags, metadata hints and the selected EQ
preset, ten levels, strengths and enable switch. Built-in presets ship with
the app. No audio, paths, MediaStore IDs, lyrics or history are exported.
On another device, scan first and use **Choose backup**. Check the preview
before **Merge and restore**. A match requires normalized title, artist
and album plus duration within one second. Multiple candidates remain
ambiguous. Use **⋮ → Link to local track** to resolve an entry across
playlists and favorites, or rescan and import again. Existing playlist
order is kept; new references append in file order. SQLite commits the
merge and saved EQ together. The app applies EQ to MMKV after commit,
retrying on startup if interrupted.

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

**Lyrics** works offline. A timed override takes priority over embedded
SYLT and a neighboring UTF-8 `.lrc` with the audio file's base name.
Use **Settings → Choose .lrc folder** if Android blocks sidecar access.
Plain text, including USLT, is a fallback; it never prevents a search for
timing. Tap a timed line to seek or **Follow lyrics** to resume centering.

**Edit Lyrics** starts with your draft or local text. Paste one line per
verse or **Import .lrc** (UTF-8, up to 1 MiB). Fix the indicated rows
if timestamps are malformed or outside the track. In **Time lines**, tap
the words during playback to mark ExoPlayer's media position. Adjust by
100 ms, clear a mark, or **Preview** in the same karaoke view. **Save
draft** keeps your work in private SQLite without changing the active
version. **Use lyrics** saves and selects it; **Settings → Stop using my
lyrics** removes the selection but keeps the draft. **Export .lrc** creates
a new document through Android's picker. The player does not modify audio
or existing sidecars. Drafts and overrides are outside library backups.

### Lyrics privacy and release configuration

No login or account is needed. Lookup defaults to off. In capable builds
the first Lyrics visit offers **Automatically find lyrics** or **Local
lyrics only**. Change this in **Lyrics → Settings**. Consent is stored in
private MMKV. Turning lookup off cancels pending work and clears temporary
results. Playback, tag reading, editing and file picking do not use LRCLIB.

With consent, only the open foreground Lyrics view requests a match for
the current song if no local timing is available. HTTPS requests disclose
title and artist, album and duration when available, the app identity and
the connection's IP address to LRCLIB. Manual search sends the edited
fields. No audio, paths, drafts, queue or listening history are sent. A
search result requires a tap and applies only to this visit. Provider
lyrics are never imported into the editor, exported, backed up or saved
to disk. **Clear lookup data** drops the current result and in-memory
misses (normally suppressed for 15 minutes); it preserves server cooldowns.

Debug builds disable lookup. Release builds disable it and strip
`INTERNET` by default. Only after verifying commercial display rights,
attribution and applicable distribution terms, build with
`-PastraOnlineLyricsRelease=true` to enable the capability independently
of user consent. Offline retention rights remain unverified; neither build
persists provider results. The shipped template signing key is for testing.

The [official LRCLIB API](https://lrclib.net/docs) supports anonymous
`GET /api/get` and `GET /api/search`. Keep the required User-Agent in
PlaybackModule current (app name, Android versionName and project URL).
The client honors Retry-After on 429/503 and does not retry in the
background. Public API access alone is not a license to distribute lyrics.

Use **More → A–B practice loop** to set markers at least half a second apart. A manual seek
outside the loop or a change of track clears it. **Sleep timer** accepts
minutes of elapsed time, including pauses, or the end of the current
song. The latter exits a loop at B and prevents crossfade and advance.
Changing tracks cancels this mode. The optional final 10-second fade
affects only the player.

**More → Playback settings** offers a 0–10 second crossfade and track ReplayGain.
Both default to off. Consecutive album tracks bypass silence trimming
and mixing. The native mixer decodes the upcoming introduction locally;
unsupported transitions use normal Media3 playback. ReplayGain reads
track gain and peak metadata, leaving untagged tracks at unity. BPM is
estimated for played and upcoming tracks and cached in the library.

Tap **Sound → Equalizer** in Now Playing and turn on **Enable audio effects**. Pick Flat,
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

Tap **Sound → Pitch & tempo** to adjust tuning. Drag the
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
