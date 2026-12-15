import type { DB } from '@op-engineering/op-sqlite';

export function normalize(value: string) {
  return value.toLowerCase().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
    .replace(/[\s\u200c\u200d\u0640\u064b-\u065f\u0670\u06d6-\u06ed]/g, '');
}

export async function backfillSearch(db: DB) {
  for (;;) {
    const { rows } = await db.execute(
      'SELECT id,title,artist,album FROM tracks WHERE searchTitle IS NULL LIMIT 250',
    );
    if (!rows.length) return;
    await db.executeBatch([[
      'UPDATE tracks SET searchTitle=?, searchArtist=?, searchAlbum=? WHERE id=?',
      rows.map(({ title, artist, album, id }) => [
        normalize(String(title)), normalize(String(artist)), normalize(String(album)), id,
      ]),
    ]]);
  }
}

export function match(query: string) {
  const value = normalize(query);
  if (!value) return { sql: '1', params: [] as string[] };
  const prefix = Array.from(value).slice(0, 3).join('');
  return {
    sql: `tracks.id IN (SELECT trackId FROM search_grams WHERE gram >= ? AND gram < ?)
          AND (instr(searchTitle, ?) OR instr(searchArtist, ?) OR instr(searchAlbum, ?))`,
    params: [prefix, prefix + '\u{10ffff}', value, value, value],
  };
}
