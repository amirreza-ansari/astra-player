import TrackPlayer, { RepeatMode, State } from 'react-native-track-player';
import { create } from 'zustand';

import { configurePlayback, setupPlayer, toPlayerTrack } from '../audio/player';
import type { Track } from '../types/library';

interface PlayerState {
  currentTrack: Track | null;
  queue: Track[];
  isPlaying: boolean;
  position: number;
  shuffle: boolean;
  repeat: RepeatMode;
  error: string | null;
  playTrack: (queue: Track[], index: number) => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  seekTo: (position: number, trackId?: string) => Promise<void>;
  skipToNext: () => Promise<void>;
  skipToPrevious: () => Promise<void>;
  toggleShuffle: () => Promise<void>;
  toggleRepeat: () => Promise<void>;
}

export const usePlayerStore = create<PlayerState>((set, get) => {
  let initialized = false;
  let pending = Promise.resolve();

  function run(command: () => Promise<void>) {
    pending = pending.then(async () => {
      set({ error: null });
      if (!initialized) {
        await setupPlayer();
        initialized = true;
      }
      await command();
    }).catch((error: unknown) => {
      if (__DEV__) console.warn('Playback command failed', error);
      set({ error: 'Playback failed. Check audio access and try again.' });
    });
    return pending;
  }

  return {
    currentTrack: null,
    queue: [],
    isPlaying: false,
    position: 0,
    shuffle: false,
    repeat: RepeatMode.Off,
    error: null,

    playTrack: (queue, index) => run(async () => {
      if (!queue[index]) return;
      if (get().queue !== queue) {
        const items = queue.map(toPlayerTrack);
        await TrackPlayer.pause();
        await TrackPlayer.setQueue(items);
        set({ queue });
      }
      await TrackPlayer.skip(index, 0);
      set({ currentTrack: queue[index], position: 0 });
      await TrackPlayer.play();
    }),
    pause: () => run(TrackPlayer.pause),
    resume: () => run(async () => {
      const { state } = await TrackPlayer.getPlaybackState();
      if (state === State.Ended) await TrackPlayer.seekTo(0);
      if (state === State.Error) await TrackPlayer.retry();
      await TrackPlayer.play();
    }),
    seekTo: (position, trackId) => run(async () => {
      const { currentTrack } = get();
      if (!currentTrack || (trackId && trackId !== currentTrack.id) || !Number.isFinite(position)) return;
      const seconds = Math.min(Math.max(0, position), currentTrack.duration / 1000);
      await TrackPlayer.seekTo(seconds);
      if (get().currentTrack?.id === currentTrack.id) set({ position: seconds });
    }),
    skipToNext: () => run(() => TrackPlayer.skipToNext()),
    skipToPrevious: () => run(() => TrackPlayer.skipToPrevious()),
    toggleShuffle: () => run(async () => {
      const shuffle = !get().shuffle;
      await configurePlayback(shuffle);
      set({ shuffle });
    }),
    toggleRepeat: () => run(async () => {
      const modes = [RepeatMode.Off, RepeatMode.Queue, RepeatMode.Track];
      const repeat = modes[(modes.indexOf(get().repeat) + 1) % modes.length];
      await TrackPlayer.setRepeatMode(repeat);
      set({ repeat });
    }),
  };
});
