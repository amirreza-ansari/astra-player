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
}

export interface Album {
  album: string;
  artist: string;
  albumArtUri: string | null;
  trackCount: number;
}

export interface Artist {
  artist: string;
  trackCount: number;
  albumCount: number;
}
