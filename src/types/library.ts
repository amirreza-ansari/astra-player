export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  uri: string;
  albumArtUri: string | null;
  bitrate: number | null;
  mimeType: string | null;
  dateAdded: number;
  albumId: string | null;
  trackNumber: number | null;
  fingerprint: string | null;
  bpm: number | null;
  unavailable: 'Excluded' | 'Missing' | 'Ambiguous' | null;
  folder: string | null;
  favorite: number;
  playCount: number;
}

export interface Album {
  kind: 'album';
  album: string;
  artist: string;
  albumArtUri: string | null;
  trackCount: number;
}

export interface Artist {
  albumArtUri: string | null;
  kind: 'artist';
  artist: string;
  trackCount: number;
  albumCount: number;
}

export interface Playlist {
  covers: string[];
  kind: 'playlist';
  id: string;
  name: string;
  trackCount: number;
}

export interface SmartPlaylist {
  kind: 'smart';
  id: 'favorites' | 'recent' | 'most' | 'stale';
  name: string;
  trackCount: number;
}

export interface MusicFolder {
  folder: string;
  trackCount: number;
  excluded: number;
}

export interface Folder extends MusicFolder {
  kind: 'folder';
}

export type Collection = Album | Artist | Playlist | SmartPlaylist | Folder;
export type TrackSort = 'Default' | 'Artist' | 'Newest' | 'Duration';
export type DiscoveryTrack = Track & { lastPlayed: number | null };
