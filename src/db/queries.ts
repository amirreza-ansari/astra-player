import type { SQLBatchTuple } from '@op-engineering/op-sqlite';

import type { TrackRow } from '../audio/NativeMediaStore';
import type { Album, Artist, Track } from '../types/library';
import { getDatabase } from './schema';

const fields = 'id, title, artist, album, duration, uri, albumArtUri, bitrate, mimeType, dateAdded';

export async function indexTracks(rows: TrackRow[]) {
  const db = await getDatabase();
  const batch: SQLBatchTuple[] = [
    [`CREATE TEMP TABLE scanned AS SELECT ${fields} FROM tracks WHERE 0`],
  ];
  if (rows.length > 0) {
    batch.push([`INSERT INTO scanned (${fields}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, rows]);
  }
  batch.push(
    [`INSERT INTO tracks (${fields}) SELECT ${fields} FROM scanned WHERE true
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title, artist = excluded.artist, album = excluded.album,
        duration = excluded.duration, uri = excluded.uri, albumArtUri = excluded.albumArtUri,
        bitrate = excluded.bitrate, mimeType = excluded.mimeType, dateAdded = excluded.dateAdded`],
    ['DELETE FROM tracks WHERE id NOT IN (SELECT id FROM scanned)'],
    ['DROP TABLE scanned'],
  );
  await db.executeBatch(batch);
}

async function select<Result>(sql: string, params: number[] = []): Promise<Result[]> {
  const db = await getDatabase();
  const { rows } = await db.execute(sql, params);
  return rows as Result[];
}

export function getTracks(limit = -1) {
  return select<Track>(`SELECT ${fields} FROM tracks ORDER BY title COLLATE NOCASE, id LIMIT ?`, [limit]);
}

export function getAlbums() {
  return select<Album>(`
    SELECT album, artist, MAX(albumArtUri) AS albumArtUri, COUNT(*) AS trackCount
    FROM tracks GROUP BY album, artist ORDER BY album COLLATE NOCASE, artist COLLATE NOCASE
  `);
}

export function getArtists() {
  return select<Artist>(`
    SELECT artist, COUNT(*) AS trackCount, COUNT(DISTINCT album) AS albumCount
    FROM tracks GROUP BY artist ORDER BY artist COLLATE NOCASE
  `);
}

export async function getPreview() {
  const [counts, preview] = await Promise.all([
    select<{ total: number }>('SELECT COUNT(*) AS total FROM tracks'),
    getTracks(5),
  ]);
  return { total: counts[0].total, preview };
}
