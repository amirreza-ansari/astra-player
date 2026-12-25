# Privacy and permissions

[Project home](../README.md) · [User guide](user-guide.md) · [Report a security issue](../SECURITY.md)

The default standalone Android build removes the `INTERNET` permission. Scanning, playback, artwork extraction, audio effects, and local lyrics work on the device. No account is required.

## What stays on your device

- The app keeps its library index, search data, favorites, playlists, listening history, and lyric drafts in private storage. It also saves preferences, playback state, and cached artwork locally.
- Scanning and excluding folders do not change audio files. The lyrics editor writes a new document only when you export it.
- Android app backup is disabled. A [manual library backup](user-guide.md#back-up-and-restore) includes playlist names, track metadata hints, favorites, and EQ settings. It excludes audio, file paths, history, and lyrics. You control exported files through the document picker.

## Android permissions

| Access | Purpose |
| --- | --- |
| Music and audio (`READ_MEDIA_AUDIO` on Android 13+, `READ_EXTERNAL_STORAGE` on older versions) | Scan local tracks through MediaStore. Declining a scan keeps the saved index. |
| Microphone (`RECORD_AUDIO`) | Android requires this for the optional Visualizer effect. AstraPlayer visualizes its playback session and saves no recording. Playback works without it. |
| Foreground media playback and wake lock | Keep the session and media controls available while the screen is off. |
| Modify audio settings | Apply audio effects and control media volume. |
| Document access | Read a selected lyrics folder or import/export individual lyrics and backup files. |

## Local video

The Videos tab requests video library access separately on Android 13 and newer. Android may grant access to selected videos only. **Open file** works through the document picker even if library permission is denied. Video history, resume positions, and caption preferences stay in private storage and are excluded from music backups.

## Lyrics

Local lyrics use embedded tags, adjacent `.lrc` files, or a saved override. Debug builds disable remote lookup even though Metro needs network access for development.

The source tree also contains an optional lyrics integration gated by the `astraOnlineLyricsRelease` build property. The default release and the builds documented here leave it off. A custom build with the integration enabled has internet permission and behaves differently:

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

## Public reports

Issue reports are public. Remove personal paths, track names, artwork, and device identifiers from logs or screenshots. Use [private reporting](../SECURITY.md) for sensitive issues.
