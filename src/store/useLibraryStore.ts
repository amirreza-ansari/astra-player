import { PermissionsAndroid, Platform } from 'react-native';
import { create } from 'zustand';

import MediaStore from '../audio/NativeMediaStore';
import { getAlbums, getArtists, getPreview, getTracks, indexTracks } from '../db/queries';
import type { Track } from '../types/library';

interface LibraryState {
  preview: Track[];
  total: number;
  status: 'idle' | 'loading' | 'scanning' | 'ready' | 'denied' | 'blocked' | 'error';
  loadLibrary: () => Promise<void>;
  scanDevice: () => Promise<void>;
  getTracks: typeof getTracks;
  getAlbums: typeof getAlbums;
  getArtists: typeof getArtists;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  preview: [],
  total: 0,
  status: 'idle',
  getTracks,
  getAlbums,
  getArtists,

  async loadLibrary() {
    if (get().status !== 'idle') return;
    set({ status: 'loading' });
    try {
      set({ ...(await getPreview()), status: 'ready' });
    } catch {
      set({ status: 'error' });
    }
  },

  async scanDevice() {
    const { status } = get();
    if (status === 'loading' || status === 'scanning') return;
    set({ status: 'scanning' });
    try {
      if (Platform.OS !== 'android' || !MediaStore) {
        throw new Error('The Android MediaStore module is unavailable.');
      }
      const permission = Platform.Version >= 33
        ? PermissionsAndroid.PERMISSIONS.READ_MEDIA_AUDIO
        : PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE;
      const result = await PermissionsAndroid.request(permission);
      if (result !== PermissionsAndroid.RESULTS.GRANTED) {
        set({ status: result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ? 'blocked' : 'denied' });
        return;
      }

      await indexTracks(await MediaStore.scan());
      set({ ...(await getPreview()), status: 'ready' });
    } catch (error) {
      const denied = error instanceof Error && 'code' in error && error.code === 'E_AUDIO_PERMISSION';
      set({ status: denied ? 'denied' : 'error' });
    }
  },
}));
