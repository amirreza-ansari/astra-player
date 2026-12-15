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
}

export interface Album {
  kind: 'album';
  album: string;
  artist: string;
  albumArtUri: string | null;
  trackCount: number;
}

export interface Artist {
  kind: 'artist';
  artist: string;
  trackCount: number;
  albumCount: number;
}

export interface Playlist {
  kind: 'playlist';
  id: string;
  name: string;
  trackCount: number;
}

export type Collection = Album | Artist | Playlist;
