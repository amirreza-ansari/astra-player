import { PermissionsAndroid, Platform } from 'react-native';
import { create } from 'zustand';

import MediaStore from '../audio/NativeMediaStore';
import { indexTracks } from '../db/queries';

interface LibraryState {
  revision: number;
  status: 'ready' | 'scanning' | 'denied' | 'blocked' | 'error';
  refresh: () => void;
  scanDevice: () => Promise<void>;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  revision: 0,
  status: 'ready',
  refresh: () => set((state) => ({ revision: state.revision + 1 })),

  async scanDevice() {
    if (get().status === 'scanning') return;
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
      set((state) => ({ status: 'ready', revision: state.revision + 1 }));
    } catch (error) {
      const denied = error instanceof Error && 'code' in error && error.code === 'E_AUDIO_PERMISSION';
      set({ status: denied ? 'denied' : 'error' });
    }
  },
}));
