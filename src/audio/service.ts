import { AppState } from 'react-native';
import TrackPlayer, { Event, RepeatMode } from 'react-native-track-player';

import { cachedBpm } from '../db/queries';
import { initializeDsp } from '../store/useDspStore';
import { usePlayerStore } from '../store/usePlayerStore';
import Playback from './NativePlayback';

let serviceListening = false;
let disposeUI: (() => void) | undefined;
let analysisKey = '';

async function analyze() {
  const { queue, currentTrack, isPlaying, session } = usePlayerStore.getState();
  const index = queue.findIndex((item) => item.entryId === currentTrack?.entryId);
  const next = queue[index + 1] ?? (session?.repeat === RepeatMode.Queue ? queue[0] : undefined);
  const key = isPlaying ? [currentTrack?.entryId, next?.entryId].join(':') : '';
  if (key === analysisKey) return;
  analysisKey = key;
  if (!isPlaying || !currentTrack) return;
  for (const entry of [currentTrack, next]) {
    if (!entry || key !== analysisKey) return;
    try {
      await cachedBpm(entry.uri, () => Playback.estimateBpm(entry.uri));
    } catch {
      if (key !== analysisKey) return;
    }
  }
}

export async function playbackService() {
  if (serviceListening) return;
  serviceListening = true;
  const { getState } = usePlayerStore;
  const { pause, resume, seekTo, skipToNext, skipToPrevious, accept } = getState();
  Playback.onSession((event) => { accept(event); void analyze(); });
  TrackPlayer.addEventListener(Event.RemotePlay, resume);
  TrackPlayer.addEventListener(Event.RemotePause, pause);
  TrackPlayer.addEventListener(Event.RemotePlayPause, () => getState().isPlaying ? pause() : resume());
  TrackPlayer.addEventListener(Event.RemoteNext, skipToNext);
  TrackPlayer.addEventListener(Event.RemotePrevious, skipToPrevious);
  TrackPlayer.addEventListener(Event.RemoteSeek, ({ position }) => seekTo(position));
  TrackPlayer.addEventListener(Event.RemoteDuck, ({ paused, permanent }) => {
    if (paused || permanent) void pause();
  });
}

export function attachPlayerUI() {
  if (disposeUI) return disposeUI;
  const cleanupDsp = initializeDsp();
  const { getState, setState } = usePlayerStore;
  const { connect } = getState();
  const listeners = [
    TrackPlayer.addEventListener(Event.PlaybackProgressUpdated, ({ position, track }) => {
      const state = getState();
      if (state.isPlaying && state.queue[track]?.entryId === state.currentTrack?.entryId) setState({ position });
    }),
    AppState.addEventListener('change', (state) => { if (state === 'active') void connect(); }),
  ];
  disposeUI = () => {
    listeners.forEach((listener) => listener.remove());
    cleanupDsp();
    disposeUI = undefined;
  };
  void connect();
  return disposeUI;
}
