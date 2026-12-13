import TrackPlayer, { RepeatMode, State } from 'react-native-track-player';
import { create } from 'zustand';

import { configurePlayback, setupPlayer, toPlayerTrack } from '../audio/player';
import type { Track } from '../types/library';
import { useLibraryStore } from './useLibraryStore';

interface PlayerState {
  currentTrack: Track | null;
  queue: Track[];
  isPlaying: boolean;
  position: number;
  shuffle: boolean;
  repeat: RepeatMode;
  error: string | null;
  playTrack: (track: Track) => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  seekTo: (position: number) => Promise<void>;
  skipToNext: () => Promise<void>;
  skipToPrevious: () => Promise<void>;
  toggleShuffle: () => Promise<void>;
  toggleRepeat: () => Promise<void>;
}

export const usePlayerStore = create<PlayerState>((set, get) => {
  let initialized = false;
  let queuedPreview: Track[] | undefined;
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

    playTrack: (track) => run(async () => {
      const { preview, getTracks } = useLibraryStore.getState();
      let queue = get().queue;
      let index = queue.findIndex((item) => item.id === track.id);
      if (preview !== queuedPreview || index < 0) {
        queue = await getTracks();
        index = queue.findIndex((item) => item.id === track.id);
        if (index < 0) {
          queue = [track];
          index = 0;
        }
        const items = queue.map(toPlayerTrack);
        await TrackPlayer.pause();
        await TrackPlayer.setQueue(items);
        set({ queue });
        queuedPreview = preview;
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
    seekTo: (position) => run(async () => {
      const { currentTrack } = get();
      if (!currentTrack || !Number.isFinite(position)) return;
      const seconds = Math.min(Math.max(0, position), currentTrack.duration / 1000);
      await TrackPlayer.seekTo(seconds);
      set({ position: seconds });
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
