import { createMMKV } from 'react-native-mmkv';
import { create } from 'zustand';
import { discoveryTracks } from '../db/queries';
import type { DiscoveryTrack } from '../types/library';
import { dailyMix } from '../utils/dailyMix';

export interface Shelf {
  title: string;
  tracks: DiscoveryTrack[];
}

interface Discovery {
  mix: DiscoveryTrack[];
  shelves: Shelf[];
  day: string;
  revision: number;
  error: boolean;
  refresh: (revision: number) => Promise<void>;
}

let request = 0;
const storage = createMMKV({ id: 'astra.discovery' });

function readMix(day: string): string[] {
  try {
    const saved: unknown = JSON.parse(storage.getString('mix') ?? 'null');
    if (saved && typeof saved === 'object' && 'day' in saved && saved.day === day &&
        'ids' in saved && Array.isArray(saved.ids)) {
      return saved.ids.filter((id): id is string => typeof id === 'string').slice(0, 12);
    }
  } catch { return []; }
  return [];
}

export const useDiscoveryStore = create<Discovery>((set, get) => ({
  mix: [], shelves: [], day: '', revision: -1, error: false,
  async refresh(revision) {
    const day = new Date().toDateString();
    const previous = get();
    if (!previous.error && previous.day === day && previous.revision === revision) return;
    const token = ++request;
    const saved = previous.day === day ? previous.mix.map(track => track.id) : readMix(day);
    try {
      const { kept, history, recent, forgotten, favorites, rotation } = await discoveryTracks(saved);
      if (token !== request) return;
      const mix = dailyMix(saved, kept, [forgotten, recent, favorites, rotation]);
      const shelves = [
        { title: 'Recently played', tracks: history },
        { title: 'Rediscover', tracks: forgotten.filter(track => track.playCount > 0).slice(0, 10) },
        { title: 'New arrivals', tracks: recent.slice(0, 10) },
      ].filter(shelf => shelf.tracks.length > 0);
      set({ mix, shelves, day, revision, error: false });
      storage.set('mix', JSON.stringify({ day, ids: mix.map(track => track.id) }));
    } catch {
      if (token === request) set({ error: true });
    }
  },
}));
