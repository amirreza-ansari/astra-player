export interface LyricLine {
  timeMs: number;
  text: string;
}

export function parseLyrics(source: string): LyricLine[] {
  const offset = Number(source.match(/^\s*\[offset:\s*([+-]?\d+)\s*\]/im)?.[1] ?? 0);
  const lines: LyricLine[] = [];
  for (const row of source.replace(/^\uFEFF/, '').split(/\r\n?|\n/)) {
    const times: number[] = [];
    const text = row.trim().replace(/\[(\d{1,5}):([0-5]\d)(?:[.:](\d{1,3}))?\]/g,
      (_, minutes: string, seconds: string, fraction: string | undefined) => {
        times.push(Number(minutes) * 60000 + Number(seconds) * 1000 + Number((fraction ?? '').padEnd(3, '0')));
        return '';
      }).trim();
    for (const time of times) {
      if (text) lines.push({ timeMs: Math.max(0, time + offset), text });
    }
  }
  return lines.sort((left, right) => left.timeMs - right.timeMs);
}

export async function loadLyrics(uri: string) {
  const { default: playback } = await import('../audio/NativePlayback');
  const source = (await playback.lyrics(uri))?.trim() ?? '';
  const timed = parseLyrics(source);
  return timed.length ? timed : source.split(/\r\n?|\n/).filter((text) => text.trim())
    .map((text) => ({ timeMs: -1, text }));
}

export function activeLine(times: number[], position: number) {
  'worklet';
  let low = 0;
  let high = times.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (times[middle] <= position) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}
