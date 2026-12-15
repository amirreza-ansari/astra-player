import { parseLyrics, plainLines, type LyricLine } from '../utils/lyricsParser';

export interface Song {
  title: string;
  artist: string;
  album: string;
  duration: number;
}

export interface Candidate extends Song {
  instrumental: boolean;
  lines: LyricLine[];
}

export interface LyricsProvider {
  name: string;
  lookup(song: Song): Promise<Candidate | null>;
  search(title: string, artist: string): Promise<Candidate[]>;
  cancel(): void;
  clear(): void;
}

export function metadata(value: string) {
  const clean = value.trim();
  return !clean || clean.length > 256 || /[\\/\u0000-\u001f]|%2f|%5c/i.test(clean)
    || /^(?:<unknown>|unknown(?: artist| album| title)?|untitled|n\/a)$/i.test(clean)
    || /\.(?:mp3|m4a|flac|wav|ogg|aac|opus|wma)$/i.test(clean) ? '' : clean;
}

function normalized(value: string) {
  return metadata(value).normalize('NFC').toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک')
    .replace(/[\s\u200c]+/g, ' ');
}

function versions(song: Song) {
  const text = normalized(song.title) + ' ' + normalized(song.album);
  return [/\blive\b|زنده/, /\b(?:remix|mix)\b|ریمیکس/, /\bstudio\b|استودیو/, /\bacoustic\b|آکوستیک/,
    /\b(?:instrumental|karaoke)\b|بی کلام/, /\bremaster(?:ed)?\b/].map(pattern => pattern.test(text)).join();
}

export function confident(song: Song, candidate: Song) {
  return Boolean(metadata(song.title) && metadata(song.artist)
    && normalized(song.title) === normalized(candidate.title)
    && normalized(song.artist) === normalized(candidate.artist)
    && (!metadata(song.album) || normalized(song.album) === normalized(candidate.album))
    && versions(song) === versions(candidate)
    && song.duration > 0 && candidate.duration > 0 && Math.abs(song.duration - candidate.duration) <= 2000);
}

function decode(value: unknown): Candidate {
  if (!value || typeof value !== 'object') throw new Error('Invalid response');
  const row = value as Record<string, unknown>;
  const duration = typeof row.duration === 'number' ? Math.round(row.duration * 1000) : 0;
  const synced = typeof row.syncedLyrics === 'string' ? parseLyrics(row.syncedLyrics, duration || undefined) : [];
  const plain = typeof row.plainLyrics === 'string' ? row.plainLyrics : '';
  return {
    title: typeof row.trackName === 'string' ? row.trackName : '',
    artist: typeof row.artistName === 'string' ? row.artistName : '',
    album: typeof row.albumName === 'string' ? row.albumName : '',
    duration, instrumental: row.instrumental === true,
    lines: row.instrumental === true ? [] : synced.length ? synced : plainLines(plain),
  };
}

function retryDelay(header: string | null) {
  const seconds = header && /^\d+$/.test(header) ? Number(header) : NaN;
  const delay = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header ?? '') - Date.now();
  return Math.max(1000, delay || 60000) * (1 + Math.random() * 0.2);
}

export function lrclib(client: string, request = fetch, timeout = 10000): LyricsProvider {
  let blockedUntil = 0;
  const misses = new Map<string, number>();
  let active: { url: string; controller: AbortController; result: Promise<Candidate[]> } | undefined;

  function cancel() {
    active?.controller.abort();
    active = undefined;
  }

  function query(method: 'get' | 'search', params: Record<string, string>) {
    const url = 'https://lrclib.net/api/' + method + '?' + Object.entries(params)
      .filter(([, value]) => value).map(([key, value]) => key + '=' + encodeURIComponent(value)).join('&');
    if (active?.url === url) return active.result;
    cancel();
    if ((misses.get(url) ?? 0) > Date.now()) return Promise.resolve([]);
    if (blockedUntil > Date.now()) throw new Error('LRCLIB is busy. Try again later.');
    const controller = new AbortController();
    const { signal } = controller;
    let expired = false;
    const timer = setTimeout(() => { expired = true; controller.abort(); }, timeout);
    const result = request(url, {
      signal, credentials: 'omit',
      headers: { 'User-Agent': client, 'Cache-Control': 'no-store', Accept: 'application/json' },
    }).then(async response => {
      if (response.status === 429 || response.status === 503) {
        blockedUntil = Math.max(blockedUntil, Date.now() + retryDelay(response.headers.get('Retry-After')));
        throw new Error('LRCLIB is busy. Try again later.');
      }
      if (response.status === 404) return [];
      if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) {
        throw new Error('LRCLIB could not complete this request.');
      }
      const body: unknown = await response.json();
      if (method === 'search' && !Array.isArray(body)) throw new Error('Invalid response');
      if (method === 'get' && Array.isArray(body)) throw new Error('Invalid response');
      return (Array.isArray(body) ? body : [body]).map(decode);
    }, () => { throw new Error('Can’t reach LRCLIB. Check your connection.'); })
      .then(rows => {
        if (signal.aborted) throw new Error('Cancelled');
        if (!rows.length) {
          for (const [key, until] of misses) if (until <= Date.now()) misses.delete(key);
          misses.set(url, Date.now() + 15 * 60000);
        }
        return rows;
      }).catch((error: unknown) => {
        if (expired) throw new Error('LRCLIB timed out. Try again later.');
        if (error instanceof SyntaxError) throw new Error('Invalid LRCLIB response.');
        throw error;
      }).finally(() => {
        clearTimeout(timer);
        if (active?.controller === controller) active = undefined;
      });
    active = { url, controller, result };
    return result;
  }

  return {
    name: 'LRCLIB', cancel, clear() { cancel(); misses.clear(); },
    async lookup(song) {
      const title = metadata(song.title);
      const artist = metadata(song.artist);
      const seconds = Math.round(song.duration / 1000);
      if (!title || !artist || !(seconds >= 1 && seconds <= 3600)) {
        throw new Error('Incomplete tags or unsupported duration. Try manual search.');
      }
      const [candidate] = await query('get', {
        track_name: title, artist_name: artist, album_name: metadata(song.album), duration: String(seconds),
      });
      if (!candidate) return null;
      if (!confident(song, candidate)) throw new Error('Uncertain match. Choose a version in search.');
      return candidate;
    },
    async search(title, artist) {
      const trackName = metadata(title);
      const artistName = metadata(artist);
      if (!trackName && !artistName) throw new Error('Enter a title or artist.');
      return query('search', trackName ? { track_name: trackName, artist_name: artistName } : { q: artistName });
    },
  };
}
