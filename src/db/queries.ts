import type { SQLBatchTuple } from '@op-engineering/op-sqlite';

import type { TrackRow } from '../audio/NativeMediaStore';
import type { Album, Artist, Collection, Playlist, Track } from '../types/library';
import { getDatabase } from './schema';

const fields = 'id, title, artist, album, duration, uri, albumArtUri, bitrate, mimeType, dateAdded, albumId, trackNumber, fingerprint';

export async function indexTracks(rows: TrackRow[]) {
  const db = await getDatabase();
  const batch: SQLBatchTuple[] = [
    [`CREATE TEMP TABLE scanned AS SELECT ${fields} FROM tracks WHERE 0`],
  ];
  if (rows.length > 0) {
    batch.push([`INSERT INTO scanned (${fields}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, rows]);
  }
  batch.push(
    [`INSERT INTO tracks (${fields}) SELECT ${fields} FROM scanned WHERE true
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title, artist = excluded.artist, album = excluded.album,
        duration = excluded.duration, uri = excluded.uri, albumArtUri = excluded.albumArtUri,
        bitrate = excluded.bitrate, mimeType = excluded.mimeType, dateAdded = excluded.dateAdded,
        albumId = excluded.albumId, trackNumber = excluded.trackNumber, fingerprint = excluded.fingerprint,
        bpm = CASE WHEN tracks.fingerprint IS excluded.fingerprint AND tracks.uri = excluded.uri THEN tracks.bpm END,
        bpmAnalyzed = CASE WHEN tracks.fingerprint IS excluded.fingerprint AND tracks.uri = excluded.uri THEN tracks.bpmAnalyzed ELSE 0 END`],
    ['DELETE FROM tracks WHERE id NOT IN (SELECT id FROM scanned)'],
    ['DROP TABLE scanned'],
  );
  await db.executeBatch(batch);
}

async function select<Result>(sql: string, params: (string | number)[] = []): Promise<Result[]> {
  const db = await getDatabase();
  const { rows } = await db.execute(sql, params);
  return rows as Result[];
}

const matchesTrack = `(title LIKE ? ESCAPE '!' OR artist LIKE ? ESCAPE '!' OR album LIKE ? ESCAPE '!')`;

function searchParams(query: string, includePlaylistName = false): string[] {
  if (!query) return [];
  const pattern = `%${query.replace(/[!%_]/g, '!$&')}%`;
  return Array(includePlaylistName ? 4 : 3).fill(pattern);
}

export function getTracks(query = '', collection?: Collection) {
  const params = searchParams(query);
  const filters = query ? [matchesTrack] : [];
  let from = 'tracks';
  let order = 'title COLLATE NOCASE, id';
  if (collection?.kind === 'album') {
    filters.push('album = ? AND artist = ?');
    params.push(collection.album, collection.artist);
  } else if (collection?.kind === 'artist') {
    filters.push('artist = ?');
    params.push(collection.artist);
  } else if (collection?.kind === 'playlist') {
    from += ' JOIN playlist_tracks ON trackId = tracks.id';
    filters.push('playlistId = ?');
    params.push(collection.id);
    order = 'position';
  }
  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  return select<Track>(`SELECT ${fields}, bpm FROM ${from} ${where} ORDER BY ${order}`, params);
}

export function getAlbums(query = '') {
  return select<Album>(`
    SELECT 'album' AS kind, album, artist, MAX(albumArtUri) AS albumArtUri, COUNT(*) AS trackCount
    FROM tracks GROUP BY album, artist
    ${query ? `HAVING MAX(${matchesTrack})` : ''}
    ORDER BY album COLLATE NOCASE, artist COLLATE NOCASE
  `, searchParams(query));
}

export function getArtists(query = '') {
  return select<Artist>(`
    SELECT 'artist' AS kind, artist, COUNT(*) AS trackCount, COUNT(DISTINCT album) AS albumCount
    FROM tracks GROUP BY artist
    ${query ? `HAVING MAX(${matchesTrack})` : ''}
    ORDER BY artist COLLATE NOCASE
  `, searchParams(query));
}

export function getPlaylists(query = '') {
  return select<Playlist>(`
    SELECT 'playlist' AS kind, playlists.id, name, COUNT(trackId) AS trackCount
    FROM playlists LEFT JOIN playlist_tracks ON playlistId = playlists.id
    LEFT JOIN tracks ON tracks.id = trackId
    GROUP BY playlists.id
    ${query ? `HAVING name LIKE ? ESCAPE '!' OR MAX(${matchesTrack})` : ''}
    ORDER BY name COLLATE NOCASE, playlists.id
  `, searchParams(query, true));
}

export async function createPlaylist(name: string, trackId?: string) {
  const db = await getDatabase();
  const batch: SQLBatchTuple[] = [
    ['INSERT INTO playlists VALUES (lower(hex(randomblob(16))), ?, ?)', [name, Date.now()]],
  ];
  if (trackId) {
    batch.push([
      'INSERT INTO playlist_tracks SELECT id, ?, 0 FROM playlists WHERE rowid = last_insert_rowid()',
      [trackId],
    ]);
  }
  await db.executeBatch(batch);
}

export async function addToPlaylist(playlistId: string, trackId: string) {
  const db = await getDatabase();
  await db.execute(`
    INSERT INTO playlist_tracks (playlistId, trackId, position)
    SELECT ?1, ?2, COALESCE(MAX(position) + 1, 0) FROM playlist_tracks
    WHERE playlistId = ?1 HAVING COUNT(CASE WHEN trackId = ?2 THEN 1 END) = 0
  `, [playlistId, trackId]);
}

export async function removeFromPlaylist(playlistId: string, trackId: string) {
  const db = await getDatabase();
  await db.execute('DELETE FROM playlist_tracks WHERE playlistId = ? AND trackId = ?', [
    playlistId, trackId,
  ]);
}

export async function cachedBpm(uri: string, analyze: () => Promise<number>) {
  const [track] = await select<{ bpm: number | null; bpmAnalyzed: number; fingerprint: string | null }>(
    'SELECT bpm, bpmAnalyzed, fingerprint FROM tracks WHERE uri = ?', [uri],
  );
  if (!track || track.bpmAnalyzed) return track?.bpm ?? null;
  const bpm = await analyze() || null;
  const db = await getDatabase();
  await db.execute('UPDATE tracks SET bpm = ?, bpmAnalyzed = 1 WHERE uri = ? AND fingerprint IS ?',
    [bpm, uri, track.fingerprint]);
  return bpm;
}
