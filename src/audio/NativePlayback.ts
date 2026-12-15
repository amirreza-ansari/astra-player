import { type CodegenTypes, TurboModuleRegistry, type TurboModule } from 'react-native';

export type SessionEntry = {
  entryId: string;
  id: string;
  uri: string;
  title: string;
  artist: string;
  album: string;
  albumArtUri: string | null;
  duration: number;
  albumId: string | null;
  trackNumber: number | null;
  fingerprint: string | null;
};

export type SessionState = {
  entries: SessionEntry[] | null;
  active: string | null;
  positionMs: number;
  playing: boolean;
  shuffle: boolean;
  repeat: number;
  startMs: number;
  endMs: number;
  timer: string;
  remainingMs: number;
  fade: boolean;
  crossfade: number;
  replayGain: boolean;
  error: string | null;
};

export type CountedPlay = { token: string; id: string; at: number };

export interface Spec extends TurboModule {
  connect(): Promise<void>;
  removeUnavailable(entryIds: string[]): Promise<void>;
  enqueue(tracks: Object[], action: string, index: number): Promise<void>;
  command(action: string, entryId: string, value: number, flag: boolean): Promise<void>;
  lyrics(uri: string): Promise<{ embedded: string | null; sidecar: string | null }>;
  lyricsPosition(entryId: string): Promise<number>;
  lyricsClient(): string | null;
  chooseFolder(): Promise<boolean>;
  estimateBpm(uri: string): Promise<number>;
  readonly onSession: CodegenTypes.EventEmitter<SessionState>;
  readonly onCountedPlay: CodegenTypes.EventEmitter<CountedPlay>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('Playback');
