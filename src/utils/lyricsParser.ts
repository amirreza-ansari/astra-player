export interface LyricLine {
  timeMs: number;
  text: string;
}

export function readLrc(source: string, duration = Infinity) {
  const offset = Number(source.match(/^\s*\[offset:\s*([+-]?\d{1,9})\s*\]/im)?.[1] ?? 0);
  const lines: LyricLine[] = [];
  const invalid: number[] = [];
  const rows = source.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  for (const [index, row] of rows.entries()) {
    if (/^\s*\[(?:ar|ti|al|by|au|re|ve|length|la):.*\]\s*$/i.test(row)
      || /^\s*\[offset:\s*[+-]?\d{1,9}\s*\]\s*$/i.test(row)) continue;
    const times: number[] = [];
    let bad = false;
    const text = row.trim().replace(/\[(\d{1,5}):([0-5]\d)(?:[.:](\d{1,3}))?\]/g,
      (_, minutes: string, seconds: string, fraction: string | undefined) => {
        const ms = Number(minutes) * 60000 + Number(seconds) * 1000 + Number((fraction ?? '').padEnd(3, '0'));
        const time = Math.max(0, ms + offset);
        if (time >= duration || time >= 6000000000) bad = true;
        else times.push(time);
        return '';
      }).trim();
    if (bad || /\[\s*(?:[+-]?\d+\s*[:.]|offset:|[^:\]]*:\d)/i.test(text)) invalid.push(index + 1);
    if (!text) continue;
    if (!times.length) lines.push({ timeMs: -1, text });
    for (const timeMs of times) lines.push({ timeMs, text });
  }
  return { lines, invalid };
}

export function parseLyrics(source: string, duration?: number): LyricLine[] {
  return readLrc(source, duration).lines.filter(line => line.timeMs >= 0)
    .sort((left, right) => left.timeMs - right.timeMs);
}

export function plainLines(text: string): LyricLine[] {
  return text.split(/\r\n?|\n/).filter(row => row.trim()).map(row => ({ timeMs: -1, text: row }));
}

export function timestamp(ms: number) {
  return [Math.floor(ms / 60000), Math.floor(ms / 1000) % 60].map(value => String(value).padStart(2, '0')).join(':')
    + '.' + String(ms % 1000).padStart(3, '0');
}

export function writeLrc(lines: LyricLine[]) {
  return lines.map(line => (line.timeMs < 0 ? '' : '[' + timestamp(line.timeMs) + ']') + line.text).join('\n');
}

export function hasTiming(lines: LyricLine[]) {
  return lines.some(line => line.timeMs >= 0);
}

export function localLyrics(embedded: string | null, sidecar: string | null, duration: number) {
  const tags = readLrc(embedded ?? '', duration).lines;
  const file = readLrc(sidecar ?? '', duration).lines;
  return hasTiming(tags) || (!hasTiming(file) && tags.length) ? tags : file;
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
