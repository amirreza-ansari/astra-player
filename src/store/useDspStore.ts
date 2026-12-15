import { createMMKV, type MMKV } from 'react-native-mmkv';
import { create } from 'zustand';

import NativeDsp, { type DspCapabilities, type Tuning } from '../audio/dsp/NativeDsp';

const presets = {
  Flat:           [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  'Heavy Bass':   [800, 700, 600, 350, 100, 0, -100, 0, 50, 100],
  Rock:           [450, 400, 250, -100, -250, -100, 200, 350, 450, 500],
  Electronic:     [500, 450, 200, 0, -200, 100, 0, 250, 400, 550],
  Vocal:          [-300, -200, -100, 100, 250, 400, 450, 300, 100, 0],
  Acoustic:       [300, 250, 100, 0, 150, 200, 100, 200, 300, 250],
  Club:           [400, 550, 450, 200, 0, -150, 100, 300, 350, 200],
};

type Preset = keyof typeof presets;
export const presetNames = Object.keys(presets) as Preset[];
export type Strength = 'bassBoost' | 'virtualizer';

interface DspSettings {
  enabled: boolean;
  levels: number[];
  bassBoost: number;
  virtualizer: number;
  preset: Preset | 'Custom';
}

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

function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function restore(): DspSettings {
  try {
    storage = createMMKV({ id: 'astra.dsp' });
    const saved = storage.getString(storageKey);
    if (!saved) return defaults;
    const settings: Partial<DspSettings> = JSON.parse(saved);
    const { enabled, levels, preset, bassBoost, virtualizer } = settings;
    if (typeof enabled === 'boolean' && Array.isArray(levels) && levels.length === 10 &&
        levels.every((level) => inRange(level, -1500, 1500)) &&
        preset && (preset === 'Custom' || presetNames.includes(preset)) &&
        inRange(bassBoost, 0, 1000) && inRange(virtualizer, 0, 1000)) {
      return { enabled, levels, preset, bassBoost, virtualizer };
    }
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

export function initializeDsp() {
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
