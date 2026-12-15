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
  albumId: string | null,
  trackNumber: number | null,
  fingerprint: string,
  folder: string | null,
];

export type PlayerArtwork = {
  uri: string;
  primary: string;
  secondary: string;
  accent: string;
};

export interface Spec extends TurboModule {
  scan(): Promise<TrackRow[]>;
  saveBackup(json: string): Promise<boolean>;
  openBackup(): Promise<string | null>;
  openLrc(): Promise<string | null>;
  saveLrc(text: string): Promise<boolean>;
  getPreviewArtwork(trackUri: string, albumUri: string | null): Promise<PlayerArtwork | null>;
  getPlayerArtwork(trackUri: string, albumUri: string | null): Promise<PlayerArtwork | null>;
}

export default TurboModuleRegistry.get<Spec>('MediaStoreScanner');
