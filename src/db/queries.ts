import type { SQLBatchTuple } from '@op-engineering/op-sqlite';

import type { TrackRow } from '../audio/NativeMediaStore';
import type { Album, Artist, Collection, DiscoveryTrack, Folder, MusicFolder, Playlist, SmartPlaylist, Track, TrackSort } from '../types/library';
import { match, normalize } from './search';
import { getDatabase } from './schema';

const displayFields = 'id, title, artist, album, duration, uri, albumArtUri, bitrate, mimeType, dateAdded, albumId, trackNumber, fingerprint, folder';
const fields = displayFields + ', searchTitle, searchArtist, searchAlbum';

export async function indexTracks(rows: TrackRow[]) {
  const db = await getDatabase();
  const batch: SQLBatchTuple[] = [
    [`CREATE TEMP TABLE scanned AS SELECT ${fields} FROM tracks WHERE 0`],
  ];
  if (rows.length > 0) {
    batch.push([`INSERT INTO scanned (${fields}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      rows.map((row) => [...row, normalize(row[1]), normalize(row[2]), normalize(row[3])])]);
  }
  batch.push(
    [`INSERT INTO tracks (${fields}) SELECT ${fields} FROM scanned WHERE true
      ON CONFLICT(id) DO UPDATE SET
        present = 1, folder = excluded.folder, searchTitle = excluded.searchTitle,
        searchArtist = excluded.searchArtist, searchAlbum = excluded.searchAlbum,
        title = excluded.title, artist = excluded.artist, album = excluded.album,
        duration = excluded.duration, uri = excluded.uri, albumArtUri = excluded.albumArtUri,
        bitrate = excluded.bitrate, mimeType = excluded.mimeType, dateAdded = excluded.dateAdded,
        albumId = excluded.albumId, trackNumber = excluded.trackNumber, fingerprint = excluded.fingerprint,
        bpm = CASE WHEN tracks.fingerprint IS excluded.fingerprint AND tracks.uri = excluded.uri THEN tracks.bpm END,
        bpmAnalyzed = CASE WHEN tracks.fingerprint IS excluded.fingerprint AND tracks.uri = excluded.uri THEN tracks.bpmAnalyzed ELSE 0 END`],
    ['UPDATE tracks SET present = 0 WHERE present = 1 AND id NOT IN (SELECT id FROM scanned)'],
    ['DROP TABLE scanned'],
  );
  await db.executeBatch(batch);
}

async function select<Result>(sql: string, params: (string | number)[] = []): Promise<Result[]> {
  const db = await getDatabase();
  const { rows } = await db.execute(sql, params);
  return rows as Result[];
}

export function getFolders() {
  return select<MusicFolder>(`SELECT folder, COUNT(*) AS trackCount,
    folder IN (SELECT folder FROM excluded_folders) AS excluded FROM tracks
    WHERE present=1 AND folder IS NOT NULL GROUP BY folder ORDER BY folder COLLATE NOCASE, folder`);
}

export async function includeFolder(folder: string, include: boolean) {
  const db = await getDatabase();
  await db.execute(include ? 'DELETE FROM excluded_folders WHERE folder=?'
    : 'INSERT OR IGNORE INTO excluded_folders VALUES (?)', [folder]);
}

export async function unavailableTracks(ids: string[]) {
  const rows = await select<{ id: string }>(`SELECT id FROM library_tracks WHERE
    id IN (SELECT value FROM json_each(?)) AND unavailable IS NOT NULL`, [JSON.stringify(ids)]);
  return new Set(rows.map((row) => row.id));
}

export async function setFavorite(id: string, favorite: boolean) {
  const db = await getDatabase();
  await db.execute('UPDATE tracks SET favorite=? WHERE id=?', [Number(favorite), id]);
}

export async function recordPlay(token: string, id: string, at: number) {
  const db = await getDatabase();
  await db.executeBatch([
    ['INSERT OR IGNORE INTO counted_plays VALUES (?)', [token]],
    [`UPDATE tracks SET playCount=playCount+1, lastPlayed=max(coalesce(lastPlayed,0),?)
      WHERE id=? AND changes()=1`, [at, id]],
  ]);
}

const titleOrder = 'title COLLATE NOCASE, id';
const smart = {
  favorites: { name: 'Favorites', filter: 'favorite=1', order: titleOrder },
  recent: { name: 'Recently Added', filter: 'dateAdded>0', order: 'dateAdded DESC, ' + titleOrder },
  most: { name: 'Most Played', filter: 'playCount>0', order: 'playCount DESC, lastPlayed DESC, ' + titleOrder },
  stale: { name: 'Not Played Recently', filter: "(lastPlayed IS NULL OR lastPlayed < (unixepoch()-2592000)*1000)",
    order: 'lastPlayed, ' + titleOrder },
};

export async function smartPlaylists(): Promise<SmartPlaylist[]> {
  const ids = Object.keys(smart) as SmartPlaylist['id'][];
  const counts = ids.map((id) =>
    `COUNT(*) FILTER (WHERE ${id === 'favorites' ? '' : 'unavailable IS NULL AND '}${smart[id].filter}) AS ${id}`);
  const [row] = await select<Record<string, number>>(`SELECT ${counts.join(',')} FROM library_tracks`);
  return ids.map((id) => ({ kind: 'smart', id, name: smart[id].name, trackCount: row[id] }));
}

export type BpmRange = { min: number; max: number };

export async function hasBpm() {
  return (await select('SELECT 1 FROM library_tracks WHERE unavailable IS NULL AND bpm>0 LIMIT 1')).length > 0;
}

export function getTracks(query = '', collection?: Collection, range?: BpmRange, sort: TrackSort = 'Default') {
  const { sql, params: search } = match(query);
  const params: (string | number)[] = search;
  const filters = [sql];
  let from = 'library_tracks AS tracks';
  let order = titleOrder;
  if (collection?.kind !== 'playlist' && !(collection?.kind === 'smart' && collection.id === 'favorites')) {
    filters.push('unavailable IS NULL');
  }
  if (range) {
    filters.push('bpm BETWEEN ? AND ?');
    params.push(range.min, range.max);
  }
  if (collection?.kind === 'smart') {
    filters.push(smart[collection.id].filter);
    order = smart[collection.id].order;
  } else if (collection?.kind === 'album') {
    filters.push('album = ? AND artist = ?');
    params.push(collection.album, collection.artist);
  } else if (collection?.kind === 'folder') {
    filters.push('folder = ?');
    params.push(collection.folder);
  } else if (collection?.kind === 'artist') {
    filters.push('artist = ?');
    params.push(collection.artist);
  } else if (collection?.kind === 'playlist') {
    from += ' JOIN playlist_tracks ON trackId = tracks.id';
    filters.push('playlistId = ?');
    params.push(collection.id);
    order = 'position';
  }
  if (sort === 'Artist') order = 'artist COLLATE NOCASE, ' + titleOrder;
  if (sort === 'Newest') order = 'dateAdded DESC, ' + titleOrder;
  if (sort === 'Duration') order = 'duration DESC, ' + titleOrder;
  return select<Track>(`SELECT ${displayFields}, bpm, unavailable, favorite, playCount FROM ${from}
    WHERE ${filters.join(' AND ')} ORDER BY ${order}`, params);
}

export function getAlbums(query = '') {
  const { sql, params } = match(query);
  return select<Album>(`
    SELECT 'album' AS kind, album, artist, MAX(albumArtUri) AS albumArtUri, COUNT(*) AS trackCount
    FROM library_tracks AS tracks WHERE unavailable IS NULL
    ${query ? `AND (album,artist) IN (SELECT album,artist FROM library_tracks AS tracks WHERE unavailable IS NULL AND ${sql})` : ''}
    GROUP BY album, artist ORDER BY album COLLATE NOCASE, artist COLLATE NOCASE
  `, params);
}

export function getArtists(query = '') {
  const { sql, params } = match(query);
  return select<Artist>(`
    SELECT 'artist' AS kind, artist, MAX(albumArtUri) AS albumArtUri, COUNT(*) AS trackCount, COUNT(DISTINCT album) AS albumCount
    FROM library_tracks AS tracks WHERE unavailable IS NULL
    ${query ? `AND artist IN (SELECT artist FROM library_tracks AS tracks WHERE unavailable IS NULL AND ${sql})` : ''}
    GROUP BY artist ORDER BY artist COLLATE NOCASE
  `, params);
}

export function getMusicFolders(query = '') {
  return select<Folder>(`SELECT 'folder' AS kind, folder, COUNT(*) AS trackCount, 0 AS excluded FROM library_tracks
    WHERE unavailable IS NULL AND folder IS NOT NULL AND instr(lower(folder), lower(?))
    GROUP BY folder ORDER BY folder COLLATE NOCASE`, [query]);
}

export async function getPlaylists(query = '') {
  const { sql, params } = match(query);
  const lists = await select<Omit<Playlist, 'covers'> & { art: string }>(`
    SELECT 'playlist' AS kind, playlists.id, name, COUNT(trackId) AS trackCount,
      (SELECT json_group_array(albumArtUri) FROM (
        SELECT DISTINCT albumArtUri FROM playlist_tracks AS links JOIN library_tracks AS music ON music.id=links.trackId
        WHERE links.playlistId=playlists.id AND music.unavailable IS NULL AND albumArtUri IS NOT NULL LIMIT 4
      )) AS art
    FROM playlists LEFT JOIN playlist_tracks ON playlistId = playlists.id
    ${query ? `WHERE instr(lower(name), lower(?)) OR playlists.id IN
      (SELECT playlistId FROM playlist_tracks JOIN tracks ON tracks.id=trackId WHERE ${sql})` : ''}
    GROUP BY playlists.id ORDER BY name COLLATE NOCASE, playlists.id
  `, query ? [query, ...params] : []);
  return lists.map(({ art, ...list }) => ({ ...list, covers: JSON.parse(art) as string[] }));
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

export async function cachedBpm(uri: string, analyze: () => Promise<number>, onCached?: () => void) {
  const [track] = await select<{ bpm: number | null; bpmAnalyzed: number; fingerprint: string | null }>(
    'SELECT bpm, bpmAnalyzed, fingerprint FROM tracks WHERE uri = ?', [uri],
  );
  if (!track || track.bpmAnalyzed) return track?.bpm ?? null;
  const bpm = await analyze() || null;
  const db = await getDatabase();
  await db.execute('UPDATE tracks SET bpm = ?, bpmAnalyzed = 1 WHERE uri = ? AND fingerprint IS ?',
    [bpm, uri, track.fingerprint]);
  if (bpm) onCached?.();
  return bpm;
}

export async function discoveryTracks(saved: string[]) {
  const source = 'SELECT ' + displayFields + ', bpm, unavailable, favorite, playCount, lastPlayed FROM library_tracks WHERE unavailable IS NULL';
  const [kept, history, recent, forgotten, favorites, rotation] = await Promise.all([
    select<DiscoveryTrack>(source + ' AND id IN (SELECT value FROM json_each(?))', [JSON.stringify(saved)]),
    select<DiscoveryTrack>(source + ' AND lastPlayed IS NOT NULL ORDER BY lastPlayed DESC, id LIMIT 10'),
    select<DiscoveryTrack>(source + ' AND dateAdded>0 ORDER BY dateAdded DESC, id LIMIT 32'),
    select<DiscoveryTrack>(source + ' AND ' + smart.stale.filter + ' ORDER BY lastPlayed DESC, random() LIMIT 40'),
    select<DiscoveryTrack>(source + ' AND favorite=1 ORDER BY random() LIMIT 24'),
    select<DiscoveryTrack>(source + ' ORDER BY random() LIMIT 40'),
  ]);
  return { kept, history, recent, forgotten, favorites, rotation };
}
