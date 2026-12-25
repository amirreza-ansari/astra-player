import { type CodegenTypes, TurboModuleRegistry, type TurboModule } from 'react-native';

export type VideoChoice = { uri: string; title: string };

export type VideoRow = {
  uri: string;
  title: string;
  folder: string;
  duration: number;
  position: number;
  updated: number;
  completed: boolean;
  active: boolean;
  listening: boolean;
  added: number;
  version: string;
};

export interface Spec extends TurboModule {
  scan(): Promise<VideoRow[]>;
  open(uri: string | null, following: VideoChoice[]): Promise<void>;
  thumbnail(uri: string, version: string): Promise<string | null>;
  removeHistory(uri: string): Promise<void>;
  readonly onVideoChanged: CodegenTypes.EventEmitter<string>;
  language(): string;
}

export default TurboModuleRegistry.getEnforcing<Spec>('Videos');
