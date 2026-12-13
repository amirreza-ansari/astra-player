import { TurboModuleRegistry, type TurboModule } from 'react-native';

export type TrackRow = [
  id: string,
  title: string,
  artist: string,
  album: string,
  duration: number,
  uri: string,
  albumArtUri: string | null,
  bitrate: number | null,
  mimeType: string | null,
  dateAdded: number,
];

export interface Spec extends TurboModule {
  scan(): Promise<TrackRow[]>;
  getArtworkAccent(uri: string): Promise<string | null>;
}

export default TurboModuleRegistry.get<Spec>('MediaStoreScanner');
