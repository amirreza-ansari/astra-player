import { type CodegenTypes, type TurboModule, TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  setActive(active: boolean): void;
  readonly onCaptureError: CodegenTypes.EventEmitter<string>;
}

export default TurboModuleRegistry.get<Spec>('Visualizer');
