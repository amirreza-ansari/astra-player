import { vars } from 'nativewind';
import type { PlayerArtwork } from '../audio/NativeMediaStore';

export function signature(seed: string) {
  let hash = 5381;
  for (const character of seed) hash = (hash * 33 ^ character.charCodeAt(0)) >>> 0;
  return hash;
}

function tint(hue: number, saturation: number, light: number) {
  const chroma = saturation * Math.min(light, 1 - light);
  const channels = [0, 8, 4].map(offset => {
    const sector = (offset + hue / 30) % 12;
    const value = light - chroma * Math.max(-1, Math.min(sector - 3, 9 - sector, 1));
    return Math.round(value * 255).toString(16).padStart(2, '0');
  });
  return '#' + channels.join('');
}

export function generatedPalette(seed: string): PlayerArtwork {
  const hash = signature(seed);
  const hue = hash % 360;
  const complement = (hue + 50 + (hash >>> 8) % 150) % 360;
  return {
    uri: '',
    primary: tint(hue, 0.66, 0.47),
    secondary: tint(complement, 0.80, 0.67),
    accent: tint(hue, 0.86, 0.79),
  };
}

export const identity = generatedPalette('AstraPlayer');

export function themeVars(palette: PlayerArtwork = identity) {
  return vars({
    '--orb-primary': palette.accent,
    '--orb-secondary': palette.secondary,
  });
}
