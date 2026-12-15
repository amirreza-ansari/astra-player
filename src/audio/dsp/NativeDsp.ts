import { type CodegenTypes, type TurboModule, TurboModuleRegistry } from 'react-native';

export type DspBand = {
  slot: number;
  frequencyHz: number;
};

export type DspCapabilities = {
  connected: boolean;
  bands: DspBand[];
  minLevel: number;
  maxLevel: number;
  bassBoost: boolean;
  virtualizer: boolean;
};

export type Tuning = {
  speed: number;
  semitones: number;
  vinyl: boolean;
};

export interface Spec extends TurboModule {
  setTuning(speed: number, semitones: number, vinyl: boolean): void;
  observeTuning(enabled: boolean): void;
  readonly onTuningSession: CodegenTypes.EventEmitter<Tuning>;
  configure(enabled: boolean, levels: number[], bassBoost: number, virtualizer: number): void;
  readonly onCapabilitiesChanged: CodegenTypes.EventEmitter<DspCapabilities>;
}

export default TurboModuleRegistry.get<Spec>('Dsp');
