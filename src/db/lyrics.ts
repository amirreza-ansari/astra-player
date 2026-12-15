import type { SessionEntry } from '../audio/NativePlayback';
import { getDatabase } from './schema';

export function lyricsKey(track: SessionEntry) {
  return JSON.stringify([track.uri, track.duration, track.fingerprint]);
}

export async function userLyrics(key: string) {
  const db = await getDatabase();
  const { rows: [row] } = await db.execute('SELECT draft, selected FROM user_lyrics WHERE signature=?', [key]);
  return {
    draft: typeof row?.draft === 'string' ? row.draft : undefined,
    selected: typeof row?.selected === 'string' ? row.selected : undefined,
  };
}

export async function saveLyrics(key: string, draft: string, apply: boolean) {
  const db = await getDatabase();
  await db.execute(`INSERT INTO user_lyrics(signature, draft, selected) VALUES (?, ?, ?)
    ON CONFLICT(signature) DO UPDATE SET draft=excluded.draft,
    selected=coalesce(excluded.selected, user_lyrics.selected)`, [key, draft, apply ? draft : null]);
}

export async function clearOverride(key: string) {
  await (await getDatabase()).execute('UPDATE user_lyrics SET selected=NULL WHERE signature=?', [key]);
}
