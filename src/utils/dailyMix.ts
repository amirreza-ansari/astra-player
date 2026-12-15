import type { DiscoveryTrack } from '../types/library';

export function dailyMix(saved: string[], kept: DiscoveryTrack[], groups: DiscoveryTrack[][]) {
  const retained = new Map(kept.map(track => [track.id, track]));
  const chosen = new Map<string, DiscoveryTrack>();
  for (const id of saved) {
    const track = retained.get(id);
    if (track && !track.unavailable && chosen.size < 12) chosen.set(id, track);
  }
  const artists = new Set([...chosen.values()].map(track => track.artist));
  const albums = new Set([...chosen.values()].map(track => JSON.stringify([track.artist, track.album])));
  const longest = Math.max(0, ...groups.map(group => group.length));
  for (const variety of ['artist', 'album', 'any']) {
    for (let index = 0; index < longest; index++) {
      for (const group of groups) {
        if (chosen.size === 12) return [...chosen.values()];
        const track = group[index];
        if (!track || track.unavailable || chosen.has(track.id)) continue;
        const album = JSON.stringify([track.artist, track.album]);
        if (variety === 'artist' && artists.has(track.artist)) continue;
        if (variety === 'album' && albums.has(album)) continue;
        chosen.set(track.id, track);
        artists.add(track.artist);
        albums.add(album);
      }
    }
  }
  return [...chosen.values()];
}
