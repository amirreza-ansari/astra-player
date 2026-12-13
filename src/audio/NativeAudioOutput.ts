import { type CodegenTypes, TurboModuleRegistry, type TurboModule } from 'react-native';

export type AudioOutput = {
  name: string;
  volume: number;
  bluetooth: boolean;
};

export interface Spec extends TurboModule {
  observe(enabled: boolean): void;
  readonly onOutputChanged: CodegenTypes.EventEmitter<AudioOutput>;
}

export default TurboModuleRegistry.get<Spec>('AudioOutput');
