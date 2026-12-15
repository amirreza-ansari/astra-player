import type { Transaction } from '@op-engineering/op-sqlite';

import { validateEq, type DspSettings } from '../types/equalizer';
import { getDatabase } from './schema';
import { normalize } from './search';

interface Hint {
  key: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  favorite: boolean;
}

interface List {
  id: string;
  name: string;
  tracks: string[];
}

interface Backup {
  version: 1;
  tracks: Hint[];
  playlists: List[];
  eq: DspSettings;
}

function valid(condition: unknown): asserts condition {
  if (!condition) throw new Error('Invalid or unsupported Astra backup');
}

function label(value: unknown, length = 1024): value is string {
  return typeof value === 'string' && !!value.trim() && value.length <= length && !value.includes('\0');
}

function unique(value: unknown, seen: Set<string>) {
  valid(typeof value === 'string' && /^[0-9a-f]{32}$/.test(value) && !seen.has(value));
  seen.add(value);
}

function parse(json: string): Backup {
  const data: unknown = JSON.parse(json);
  valid(data && typeof data === 'object');
  const { version, tracks, playlists, eq } = data as Partial<Backup>;
  valid(version === 1 && Array.isArray(tracks) && Array.isArray(playlists));
  const keys = new Set<string>();
  const ids = new Set<string>();
  for (const hint of tracks) {
    valid(hint && label(hint.title) && label(hint.artist) && label(hint.album)
      && Number.isSafeInteger(hint.duration) && hint.duration > 0 && typeof hint.favorite === 'boolean');
    unique(hint.key, keys);
  }
  for (const list of playlists) {
    valid(list && label(list.name, 100) && Array.isArray(list.tracks));
    unique(list.id, ids);
    valid(list.tracks.every((key) => keys.has(key)) && new Set(list.tracks).size === list.tracks.length);
  }
  return { version, tracks, playlists, eq: validateEq(eq) };
}

export async function exportBackup(settings: DspSettings) {
  const db = await getDatabase();
  const backup: Backup = { version: 1, tracks: [], playlists: [], eq: validateEq(settings) };
  await db.transaction(async (tx) => {
    const { rows } = await tx.execute(`SELECT backupKey AS key,title,artist,album,duration,favorite
      FROM tracks WHERE favorite=1 OR id IN (SELECT trackId FROM playlist_tracks) ORDER BY backupKey`);
    backup.tracks = rows.map((row) => ({
      key: String(row.key), title: String(row.title), artist: String(row.artist),
      album: String(row.album), duration: Number(row.duration), favorite: !!row.favorite,
    }));
    const lists = await tx.execute(`SELECT playlists.id,name,backupKey FROM playlists
      LEFT JOIN playlist_tracks ON playlistId=playlists.id LEFT JOIN tracks ON tracks.id=trackId
      ORDER BY name COLLATE NOCASE, playlists.id, position`);
    for (const row of lists.rows) {
      let list = backup.playlists[backup.playlists.length - 1];
      if (!list || list.id !== row.id) {
        list = { id: String(row.id), name: String(row.name), tracks: [] };
        backup.playlists.push(list);
      }
      if (row.backupKey) list.tracks.push(String(row.backupKey));
    }
  });
  const json = JSON.stringify(backup);
  parse(json);
  return json;
}

interface Resolution {
  id: string;
  reason: 'Missing' | 'Ambiguous' | null;
}

export interface Preview {
  json: string;
  playlists: number;
  matched: number;
  missing: number;
  ambiguous: number;
  resolutions: Resolution[];
}

async function resolve(tx: Pick<Transaction, 'execute'>, tracks: Hint[]): Promise<Resolution[]> {
  const hints = tracks.map(({ title, artist, album, duration, key }) =>
    [normalize(title), normalize(artist), normalize(album), duration, key]);
  const { rows } = await tx.execute(`
    SELECT hint.key AS ordinal, COUNT(tracks.id) AS matches, MIN(tracks.id) AS candidate,
      manual_links.trackId AS linked
    FROM json_each(?) AS hint
    LEFT JOIN manual_links ON manual_links.backupKey=json_extract(hint.value,'$[4]')
    LEFT JOIN tracks ON present=1 AND searchTitle=json_extract(hint.value,'$[0]')
      AND searchArtist=json_extract(hint.value,'$[1]') AND searchAlbum=json_extract(hint.value,'$[2]')
      AND duration BETWEEN json_extract(hint.value,'$[3]')-1000 AND json_extract(hint.value,'$[3]')+1000
    GROUP BY hint.key ORDER BY ordinal`, [JSON.stringify(hints)]);
  const candidates = new Set<string>();
  const conflicts = new Set<string>();
  for (const row of rows) {
    if (!row.linked && row.matches !== 1) continue;
    const id = String(row.linked ?? row.candidate);
    if (candidates.has(id)) conflicts.add(id);
    candidates.add(id);
  }
  return rows.map((row, index) => {
    if (row.linked) return { id: String(row.linked), reason: null };
    if (row.matches === 1 && !conflicts.has(String(row.candidate))) {
      return { id: String(row.candidate), reason: null };
    }
    return { id: 'pending:' + tracks[index].key, reason: row.matches ? 'Ambiguous' : 'Missing' };
  });
}

export async function previewBackup(json: string): Promise<Preview> {
  const backup = parse(json);
  const resolutions = await resolve(await getDatabase(), backup.tracks);
  const missing = resolutions.filter((item) => item.reason === 'Missing').length;
  const ambiguous = resolutions.filter((item) => item.reason === 'Ambiguous').length;
  return { json, playlists: backup.playlists.length, matched: resolutions.length - missing - ambiguous,
    missing, ambiguous, resolutions };
}

async function replaceReferences(tx: Transaction, oldId: string, id: string) {
  await tx.execute(`UPDATE tracks SET favorite=1 WHERE id=? AND EXISTS
    (SELECT 1 FROM tracks WHERE id=? AND favorite=1)`, [id, oldId]);
  await tx.execute(`UPDATE playlist_tracks SET trackId=? WHERE trackId=?
    AND playlistId NOT IN (SELECT playlistId FROM playlist_tracks WHERE trackId=?)`, [id, oldId, id]);
  await tx.execute('DELETE FROM playlist_tracks WHERE trackId=?', [oldId]);
  await tx.execute('DELETE FROM tracks WHERE id=? AND unresolved IS NOT NULL', [oldId]);
}

export async function relink(oldId: string, id: string) {
  const db = await getDatabase();
  await db.transaction(async (tx) => {
    const { rows } = await tx.execute(`SELECT 1 FROM tracks WHERE id=? AND unresolved IS NOT NULL
      AND EXISTS (SELECT 1 FROM library_tracks WHERE id=? AND unavailable IS NULL)`, [oldId, id]);
    valid(rows.length === 1);
    await tx.execute('INSERT OR REPLACE INTO manual_links VALUES (?,?)', [oldId.slice('pending:'.length), id]);
    await replaceReferences(tx, oldId, id);
  });
}

export async function mergeBackup(preview: Preview) {
  const backup = parse(preview.json);
  const db = await getDatabase();
  let added = 0;
  await db.transaction(async (tx) => {
    const resolutions = await resolve(tx, backup.tracks);
    if (JSON.stringify(preview.resolutions) !== JSON.stringify(resolutions)) {
      throw new Error('Library changed. Preview the file again.');
    }
    const lookup = new Map<string, string>();
    const pending = [];
    const favorites = [];
    for (const [index, hint] of backup.tracks.entries()) {
      const { id, reason } = resolutions[index];
      lookup.set(hint.key, id);
      if (hint.favorite) favorites.push(id);
      if (reason) pending.push([id, hint.title, hint.artist, hint.album, hint.duration, reason,
        normalize(hint.title), normalize(hint.artist), normalize(hint.album)]);
    }
    const previous = await tx.execute("SELECT id FROM tracks WHERE unresolved IS NOT NULL");
    for (const row of previous.rows) {
      const oldId = String(row.id);
      const id = lookup.get(oldId.slice('pending:'.length));
      if (id && id !== oldId) await replaceReferences(tx, oldId, id);
    }
    await tx.execute(`INSERT INTO tracks (id,title,artist,album,duration,uri,dateAdded,present,
      unresolved,searchTitle,searchArtist,searchAlbum)
      SELECT value->>0,value->>1,value->>2,value->>3,value->>4,value->>0,0,0,
        value->>5,value->>6,value->>7,value->>8 FROM json_each(?) WHERE true
      ON CONFLICT(id) DO UPDATE SET unresolved=excluded.unresolved`, [JSON.stringify(pending)]);
    await tx.execute('UPDATE tracks SET favorite=1 WHERE id IN (SELECT value FROM json_each(?))',
      [JSON.stringify(favorites)]);
    for (const list of backup.playlists) {
      await tx.execute('INSERT OR IGNORE INTO playlists(id,name,createdAt) VALUES (?,?,?)',
        [list.id, list.name, Date.now()]);
      const ids = Array.from(new Set(list.tracks.map((key) => lookup.get(key))));
      const result = await tx.execute(`INSERT INTO playlist_tracks (playlistId,trackId,position)
        SELECT ?1,value,(SELECT coalesce(max(position),-1) FROM playlist_tracks WHERE playlistId=?1)
          + row_number() OVER (ORDER BY key)
        FROM json_each(?2) WHERE value NOT IN (SELECT trackId FROM playlist_tracks WHERE playlistId=?1)`,
        [list.id, JSON.stringify(ids)]);
      added += result.rowsAffected;
    }
    await tx.execute('INSERT OR REPLACE INTO pending_eq VALUES (1,?)', [JSON.stringify(backup.eq)]);
  });
  return added;
}
