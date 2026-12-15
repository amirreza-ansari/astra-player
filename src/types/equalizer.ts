export const presets = {
  Flat:           [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  'Heavy Bass':   [800, 700, 600, 350, 100, 0, -100, 0, 50, 100],
  Rock:           [450, 400, 250, -100, -250, -100, 200, 350, 450, 500],
  Electronic:     [500, 450, 200, 0, -200, 100, 0, 250, 400, 550],
  Vocal:          [-300, -200, -100, 100, 250, 400, 450, 300, 100, 0],
  Acoustic:       [300, 250, 100, 0, 150, 200, 100, 200, 300, 250],
  Club:           [400, 550, 450, 200, 0, -150, 100, 300, 350, 200],
};

export type Preset = keyof typeof presets;
export const presetNames = Object.keys(presets) as Preset[];
export type Strength = 'bassBoost' | 'virtualizer';

export interface DspSettings {
  enabled: boolean;
  levels: number[];
  bassBoost: number;
  virtualizer: number;
  preset: Preset | 'Custom';
}

export function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

export function validateEq(value: unknown): DspSettings {
  if (value && typeof value === 'object') {
    const { enabled, levels, preset, bassBoost, virtualizer } = value as Partial<DspSettings>;
    if (typeof enabled === 'boolean' && Array.isArray(levels) && levels.length === 10 &&
        levels.every((level) => inRange(level, -1500, 1500)) &&
        preset && (preset === 'Custom' || presetNames.includes(preset)) &&
        inRange(bassBoost, 0, 1000) && inRange(virtualizer, 0, 1000)) {
      return { enabled, levels, preset, bassBoost, virtualizer };
    }
  }
  throw new Error('Invalid equalizer settings');
}
