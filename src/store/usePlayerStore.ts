import { RepeatMode } from 'react-native-track-player';
import { create } from 'zustand';

import Playback, { type SessionEntry, type SessionState } from '../audio/NativePlayback';
import { setupPlayer } from '../audio/player';
import type { Track } from '../types/library';

type Action = 'playEntry' | 'remove' | 'move' | 'setA' | 'setB' | 'clear' | 'end' | 'duration' |
  'cancel' | 'crossfade' | 'gain' | 'resume' | 'pause' | 'seek' | 'next' | 'previous' | 'shuffle' | 'repeat';

interface PlayerState {
  currentTrack: SessionEntry | null;
  queue: SessionEntry[];
  isPlaying: boolean;
  position: number;
  shuffle: boolean;
  repeat: RepeatMode;
  error: string | null;
  session: SessionState | null;
  connect: () => Promise<void>;
  accept: (event: SessionState) => void;
  playTrack: (queue: Track[], index: number) => Promise<void>;
  enqueue: (track: Track, next: boolean) => Promise<void>;
  command: (action: Action, value?: number, flag?: boolean, key?: string) => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  seekTo: (position: number, entryId?: string) => Promise<void>;
  skipToNext: () => Promise<void>;
  skipToPrevious: () => Promise<void>;
  toggleShuffle: () => Promise<void>;
  toggleRepeat: () => Promise<void>;
}

export const usePlayerStore = create<PlayerState>((set, get) => {
  let initialized = false;
  let pending = Promise.resolve();

  function run(command?: () => Promise<void>) {
    pending = pending.then(async () => {
      set({ error: null });
      if (!initialized) {
        await setupPlayer();
        await Playback.connect();
        initialized = true;
      } else if (!command) {
        await Playback.connect();
      }
      await command?.();
    }).catch((error: unknown) => {
      if (__DEV__) console.warn('Playback command failed', error);
      set({ error: error instanceof Error && error.message.includes('Set B')
        ? 'Set B at least 0.5 seconds after A.' : 'Playback failed. Check audio access and try again.' });
    });
    return pending;
  }

  const command: PlayerState['command'] = (action, value = 0, flag = false, key = '') =>
    run(() => Playback.command(action, key, value, flag));

  return {
    currentTrack: null, queue: [], isPlaying: false, position: 0, shuffle: false,
    repeat: RepeatMode.Off, error: null, session: null,
    connect: () => run(),
    accept: (event) => {
      const queue = event.entries ?? get().queue;
      const currentTrack = queue.find((entry) => entry.entryId === event.active) ?? null;
      set({ queue, currentTrack, session: event, position: event.positionMs / 1000,
        isPlaying: event.playing, shuffle: event.shuffle, repeat: event.repeat, error: event.error });
    },
    command,
    playTrack: (tracks, index) => run(async () => {
      const playable = tracks.filter((track) => !track.unavailable);
      const selected = playable.indexOf(tracks[index]);
      if (selected >= 0) await Playback.enqueue(playable, 'play', selected);
    }),
    enqueue: (track, next) => run(async () => {
      if (!track.unavailable) await Playback.enqueue([track], next ? 'next' : 'append', 0);
    }),
    pause: () => command('pause'),
    resume: () => command('resume'),
    seekTo: (position, key = get().currentTrack?.entryId) => key && Number.isFinite(position)
      ? command('seek', Math.round(position * 1000), false, key) : Promise.resolve(),
    skipToNext: () => command('next'),
    skipToPrevious: () => command('previous'),
    toggleShuffle: () => command('shuffle'),
    toggleRepeat: () => command('repeat'),
  };
});
