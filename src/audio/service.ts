import TrackPlayer, { Event, State } from 'react-native-track-player';

import { initializeDsp } from '../store/useDspStore';
import { usePlayerStore } from '../store/usePlayerStore';

let listening = false;

export async function playbackService() {
  if (listening) return;
  listening = true;
  initializeDsp();
  const { getState, setState } = usePlayerStore;
  const { pause, resume, seekTo, skipToNext, skipToPrevious } = getState();

  TrackPlayer.addEventListener(Event.RemotePlay, resume);
  TrackPlayer.addEventListener(Event.RemotePause, pause);
  TrackPlayer.addEventListener(Event.RemotePlayPause, () => getState().isPlaying ? pause() : resume());
  TrackPlayer.addEventListener(Event.RemoteNext, skipToNext);
  TrackPlayer.addEventListener(Event.RemotePrevious, skipToPrevious);
  TrackPlayer.addEventListener(Event.RemoteSeek, ({ position }) => seekTo(position));
  TrackPlayer.addEventListener(Event.RemoteDuck, ({ paused, permanent }) => {
    if (paused || permanent) void pause();
  });

  TrackPlayer.addEventListener(Event.PlaybackActiveTrackChanged, ({ index }) => {
    setState({ currentTrack: index == null ? null : getState().queue[index] ?? null, position: 0 });
  });
  TrackPlayer.addEventListener(Event.PlaybackState, ({ state }) => {
    setState({ isPlaying: state === State.Playing });
  });
  TrackPlayer.addEventListener(Event.PlaybackProgressUpdated, ({ position }) => setState({ position }));
  TrackPlayer.addEventListener(Event.PlaybackError, () => {
    setState({ isPlaying: false, error: 'Couldn’t play this song. Try another or scan again.' });
  });
}
