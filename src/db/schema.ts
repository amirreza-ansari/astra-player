import { open, type DB } from '@op-engineering/op-sqlite';

let database: Promise<DB> | undefined;

async function initialize(): Promise<DB> {
  const db = open({ name: 'library.sqlite' });
  try {
    await db.execute('PRAGMA foreign_keys = ON');
    await db.executeBatch([
      [`CREATE TABLE IF NOT EXISTS tracks (
        id TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL,
        artist TEXT NOT NULL,
        album TEXT NOT NULL,
        duration INTEGER NOT NULL,
        uri TEXT NOT NULL UNIQUE,
        albumArtUri TEXT,
        bitrate INTEGER,
        mimeType TEXT,
        dateAdded INTEGER NOT NULL
      )`],
      [`CREATE TABLE IF NOT EXISTS playlists (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        createdAt INTEGER NOT NULL
      )`],
      [`CREATE TABLE IF NOT EXISTS playlist_tracks (
        playlistId TEXT NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
        trackId TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        PRIMARY KEY (playlistId, position)
      )`],
      ['CREATE INDEX IF NOT EXISTS tracks_title ON tracks(title COLLATE NOCASE, id)'],
      ['CREATE INDEX IF NOT EXISTS tracks_artist_album ON tracks(artist, album)'],
      ['CREATE INDEX IF NOT EXISTS tracks_album_artist ON tracks(album, artist)'],
      ['CREATE INDEX IF NOT EXISTS playlist_tracks_track ON playlist_tracks(trackId)'],
    ]);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

export function getDatabase(): Promise<DB> {
  database ??= initialize().catch((error: unknown) => {
    database = undefined;
    throw error;
  });
  return database;
}
