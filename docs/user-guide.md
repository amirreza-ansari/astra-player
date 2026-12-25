# Using AstraPlayer

[Project home](../README.md) · [Privacy and permissions](privacy.md) · [Build and install](development.md)

## Discover your music

Astra opens on **Discover**. Tap **Find my music** and grant audio access
to index local audio at least 15 seconds long. Swipe through the record
stack or use its arrows. **Play mix** starts with the selected song and
queues the rest of the daily picks; **+** offers Play next and Add to queue
without replacing the current queue. The heart updates Favorites.

Up to 12 unique tracks are chosen locally from older listens, new arrivals,
favorites and other playable music. The order is saved for the local day.
Unavailable songs are replaced on refresh. **Recently played** uses counted
plays.

## Browse and search

Use the dock to switch between **Discover**, **Library**, **Videos** and **Search**.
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

Search ignores spaces, Persian half-spaces, and Arabic vowel marks. Arabic Yeh and Kaf match their Persian forms without changing your displayed tags.

### Choose folders

Open **Library settings** with the sliders on Discover or the gear in Library. All folders start included. Scan
once after upgrading to populate the folder list. Each rule uses the exact
volume and relative directory (the parent directory on older Android).
Subfolders are independent. Excluding a folder hides its tracks and removes
them from playback queues, without changing audio files or losing playlist
positions, favorites or play history. Missing and excluded entries stay
visible in saved lists. Rescan after reconnecting storage.

### Favorites and smart playlists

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

## Playback and queue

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

### Practice, timers, and transitions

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

## Equalizer and tuning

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

## Lyrics and timing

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

For details on where lyrics and drafts are stored, see [lyrics privacy](privacy.md#lyrics).

## Artwork and visualization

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

## Local video

**Videos → Open file** uses Android's local document picker even when video library
permission is denied. The library also shows recently opened files, grouped separately
from MediaStore folders. Android may grant access to only some videos. A file provider
may revoke a grant, require connectivity, or return a different URI for the same file.
Open the local file again if access expires. History is keyed by content URI; selecting
the same file through two different providers may produce separate entries.

**All** highlights the most recent unfinished video or the current session.
Use **Folders** to browse by location, or **Continue** for unfinished videos.
Sort by newest, name, duration or recent activity. The overflow button on a
watched item clears its history and resume position without deleting the file.
An opened file that isn't in MediaStore disappears from the list when cleared.

The native video player uses Media3 1.8.0. The existing music service switches its
MediaSession between the queue player and a single-item video player. Starting music
saves and closes the video. Video playback does not use the music mixer, EQ or queue.
Video history, skip lengths and caption preferences use private Android preferences
(`video_history`, `video_settings`, `video_captions`); they are separate from the music
database and its backup. Opening an unfinished video resumes it immediately.
Tap **Start over** in the header or in **More** to restart. At completion,
**Replay** restarts the video and **Play next** opens the next item in the
displayed order. The player remembers up to 100 following items in memory.
Files opened outside the list have no next item. There is no automatic advance.

The player opens in immersive **Fit** mode. Tap the video to show or hide controls.
During playback the controls fade out after three idle seconds. Pausing, opening
a menu or using TalkBack touch exploration keeps controls available. Captions
remain visible when the controls disappear.
The orbit around Play tracks progress. Use **More** for playback settings, audio
tracks, captions, orientation, brightness, system bars and the gesture guide.

- Swipe up/down on the **left** for phone media volume or the **right** for
  player-only brightness. The brightness override is suspended outside the player.
- Pinch to zoom from the full frame to 300%. **100%** covers the screen without
  stretching, cropping as needed. Pan with two fingers or use **Video size** to
  reset to Fit, Cover or Stretch.
- Drag sideways to preview a seek, slide up for fine control, then release to commit.
  A nearby frame appears when supported; the time and offset work without it.
  Double-tap left/right to skip by the lengths saved in **More → Playback**;
  extra taps on the same side accumulate. Hold to play at 2× until
  you lift your finger. Lock disables touch gestures and leaves Unlock available.
- Tap the picture-in-picture button on supported phones to keep watching in a
  floating window. Pressing Home during ordinary playback pauses the video.

**Listen Only** disables video selection and detaches the surface. It requires playable audio and persistent
read access or full MediaStore access. Back leaves listening active; **Stop** ends it.

Select **Subtitles** to choose a track, switch captions off or load a UTF-8 SRT or
WebVTT file (up to 4 MiB). The player caches only the small caption file during a
session. Nearby suggestions require an existing folder grant. Text captions use
Android caption preferences by default. Appearance overrides replace embedded text
styles; Reset restores the defaults. Explicit cue placement may override bottom
margin. Bitmap captions do not offer text styling or timing adjustments.
Positive delay displays captions later in media time. ASS/SSA rendering depends on
Media3 and may omit styling, positioning and effects.

## Back up and restore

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

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| A song is missing | Check audio permission, folder exclusions, and the 15-second minimum, then rescan after reconnecting storage. |
| Lyrics do not follow the track | Check the sidecar name and folder access. Plain lyrics need timestamps before they can follow playback. |
| Some EQ controls are unavailable | Start playback and check the current audio output. Supported effects and band counts depend on the device. |
| A restored playlist has unmatched songs | Scan the destination device first. Use **Link to local track** to resolve ambiguous matches. |
| A debug build cannot load JavaScript | Follow the [USB and Metro steps](development.md#debug-on-a-phone). |
