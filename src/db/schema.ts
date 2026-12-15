import { open, type DB } from '@op-engineering/op-sqlite';
import { backfillSearch } from './search';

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
    const { rows } = await db.execute('PRAGMA table_info(tracks)');
    const columns = new Set(rows.map((row) => row.name));
    const additions = ['albumId TEXT', 'trackNumber INTEGER', 'fingerprint TEXT', 'bpm INTEGER',
      'bpmAnalyzed INTEGER NOT NULL DEFAULT 0', 'folder TEXT', 'present INTEGER NOT NULL DEFAULT 1',
      'searchTitle TEXT', 'searchArtist TEXT', 'searchAlbum TEXT',
      'favorite INTEGER NOT NULL DEFAULT 0', 'playCount INTEGER NOT NULL DEFAULT 0',
      'lastPlayed INTEGER', 'unresolved TEXT', 'backupKey TEXT',
    ].filter((definition) => !columns.has(definition.split(' ')[0]));
    if (additions.length) {
      await db.executeBatch(additions.map((definition) => [`ALTER TABLE tracks ADD COLUMN ${definition}`]));
    }
    const indexText = `
      INSERT INTO search_grams(gram, trackId)
      WITH RECURSIVE offsets(pos, value) AS (
        SELECT 1, NEW.searchTitle || char(10) || NEW.searchArtist || char(10) || NEW.searchAlbum
        UNION ALL SELECT pos + 1, value FROM offsets WHERE pos < length(value)
      )
      SELECT DISTINCT substr(value, pos, 3), NEW.id FROM offsets;`;
    await db.executeBatch([
      ['CREATE TABLE IF NOT EXISTS excluded_folders (folder TEXT PRIMARY KEY NOT NULL)'],
      [`CREATE TABLE IF NOT EXISTS user_lyrics (
        signature TEXT PRIMARY KEY NOT NULL, draft TEXT NOT NULL, selected TEXT)`],
      ['CREATE TABLE IF NOT EXISTS counted_plays (token TEXT PRIMARY KEY NOT NULL)'],
      [`CREATE TABLE IF NOT EXISTS manual_links (
        backupKey TEXT PRIMARY KEY NOT NULL, trackId TEXT NOT NULL REFERENCES tracks(id))`],
      ['CREATE TABLE IF NOT EXISTS pending_eq (id INTEGER PRIMARY KEY, settings TEXT NOT NULL)'],
      [`CREATE TABLE IF NOT EXISTS search_grams (
        gram TEXT NOT NULL, trackId TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
        PRIMARY KEY(gram, trackId)) WITHOUT ROWID`],
      ['CREATE INDEX IF NOT EXISTS grams_track ON search_grams(trackId)'],
      ['CREATE INDEX IF NOT EXISTS tracks_folder ON tracks(folder, present)'],
      ['CREATE INDEX IF NOT EXISTS tracks_unindexed ON tracks(id) WHERE searchTitle IS NULL'],
      ['CREATE INDEX IF NOT EXISTS tracks_match ON tracks(searchTitle,searchArtist,searchAlbum,duration)'],
      ['CREATE UNIQUE INDEX IF NOT EXISTS tracks_backup ON tracks(backupKey)'],
      ['UPDATE tracks SET backupKey=lower(hex(randomblob(16))) WHERE backupKey IS NULL'],
      [`CREATE TRIGGER IF NOT EXISTS index_insert AFTER INSERT ON tracks BEGIN
        UPDATE tracks SET backupKey=lower(hex(randomblob(16))) WHERE id=NEW.id AND backupKey IS NULL;
        ${indexText} END`],
      [`CREATE TRIGGER IF NOT EXISTS index_update AFTER UPDATE OF searchTitle, searchArtist, searchAlbum ON tracks
        WHEN OLD.searchTitle IS NOT NEW.searchTitle OR OLD.searchArtist IS NOT NEW.searchArtist
          OR OLD.searchAlbum IS NOT NEW.searchAlbum BEGIN
        DELETE FROM search_grams WHERE trackId=NEW.id;
        ${indexText} END`],
      [`CREATE VIEW IF NOT EXISTS library_tracks AS SELECT tracks.*,
        CASE WHEN present=0 THEN coalesce(unresolved,'Missing')
          WHEN folder IN (SELECT folder FROM excluded_folders) THEN 'Excluded' END AS unavailable
        FROM tracks`],
    ]);
    await backfillSearch(db);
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
