import { createMMKV, type MMKV } from 'react-native-mmkv';
import { create } from 'zustand';

import NativeDsp, { type DspCapabilities, type Tuning } from '../audio/dsp/NativeDsp';

import { getDatabase } from '../db/schema';
import { inRange, presets, validateEq, type DspSettings, type Preset, type Strength } from '../types/equalizer';
export { presetNames, type Strength } from '../types/equalizer';

interface DspState {
  tuning: Tuning;
  tune: (change: Partial<Tuning>) => void;
  settings: DspSettings;
  capabilities: DspCapabilities | null;
  storageError: boolean;
  setEnabled: (enabled: boolean) => void;
  selectPreset: (preset: Preset) => void;
  setBand: (slot: number, level: number, save: boolean) => void;
  setStrength: (effect: Strength, value: number, save: boolean) => void;
}

export const neutralTuning: Tuning = { speed: 1, semitones: 0, vinyl: false };
const defaults: DspSettings = {
  enabled: false, levels: presets.Flat, bassBoost: 0, virtualizer: 0, preset: 'Flat',
};
const storageKey = 'dsp.settings.v1';
let storage: MMKV | undefined;

function restore(): DspSettings {
  try {
    storage = createMMKV({ id: 'astra.dsp' });
    const saved = storage.getString(storageKey);
    if (!saved) return defaults;
    return validateEq(JSON.parse(saved));
  } catch (error) {
    if (__DEV__) console.warn('Could not restore DSP settings', error);
  }
  return defaults;
}

function apply({ enabled, levels, bassBoost, virtualizer }: DspSettings) {
  NativeDsp?.configure(enabled, levels, bassBoost, virtualizer);
}

export const useDspStore = create<DspState>((set, get) => {
  function update(change: Partial<DspSettings>, save = true) {
    const settings = { ...get().settings, ...change };
    set({ settings });
    apply(settings);
    if (save && storage) {
      try {
        storage.set(storageKey, JSON.stringify(settings));
        if (get().storageError) set({ storageError: false });
      } catch {
        set({ storageError: true });
      }
    }
  }

  return {
    tuning: neutralTuning,
    tune: (change) => {
      const previous = get().tuning;
      const { speed, semitones, vinyl } = { ...previous, ...change };
      if (!NativeDsp || !Number.isFinite(speed) || !Number.isFinite(semitones)) return;
      const next = {
        speed: Math.min(2.5, Math.max(0.5, Math.round(speed * 100) / 100)),
        semitones: Math.min(12, Math.max(-12, Math.round(semitones * 100) / 100)),
        vinyl,
      };
      if (previous.speed === next.speed && previous.semitones === next.semitones && previous.vinyl === vinyl) return;
      set({ tuning: next });
      NativeDsp.setTuning(next.speed, next.semitones, vinyl);
    },
    settings: restore(),
    capabilities: null,
    storageError: !storage,
    setEnabled: (enabled) => update({ enabled }),
    selectPreset: (preset) => update({ preset, levels: presets[preset] }),
    setBand: (slot, level, save) => {
      const levels = get().settings.levels.slice();
      if (!inRange(slot, 0, 9) || !inRange(level, -1500, 1500)) return;
      levels[slot] = level;
      update({ levels, preset: 'Custom' }, save);
    },
    setStrength: (effect, value, save) => {
      if (inRange(value, 0, 1000)) update({ [effect]: value }, save);
    },
  };
});

export async function applyPendingEq() {
  const db = await getDatabase();
  const { rows } = await db.execute('SELECT settings FROM pending_eq WHERE id=1');
  if (!rows.length) return;
  const json = String(rows[0].settings);
  const settings = validateEq(JSON.parse(json));
  if (!storage) throw new Error('EQ storage unavailable');
  storage.set(storageKey, json);
  useDspStore.setState({ settings, storageError: false });
  apply(settings);
  await db.execute('DELETE FROM pending_eq WHERE settings=?', [json]);
}

export function initializeDsp() {
  void applyPendingEq().catch(() => useDspStore.setState({ storageError: true }));
  const tuning = NativeDsp?.onTuningSession((tuning) => useDspStore.setState({ tuning }));
  NativeDsp?.observeTuning(true);
  const capabilities = NativeDsp?.onCapabilitiesChanged((capabilities) => {
    useDspStore.setState({ capabilities: capabilities.connected ? capabilities : null });
  });
  apply(useDspStore.getState().settings);
  return () => {
    NativeDsp?.observeTuning(false);
    tuning?.remove();
    capabilities?.remove();
  };
}
