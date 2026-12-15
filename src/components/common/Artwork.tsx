import { useMemo, useState } from 'react';
import { Image, View } from 'react-native';
import { generatedPalette, signature } from '../../utils/theme';

interface ArtworkProps {
  uri?: string | null;
  size?: number;
  kind?: 'album' | 'playlist' | 'artist' | 'folder';
  seed?: string;
  radius?: number;
}

function Sleeve({ seed, size }: { seed: string; size: number }) {
  const palette = useMemo(() => generatedPalette(seed), [seed]);
  const hash = signature(seed);
  const rings = size > 100 ? 13 : 4;
  return <View className="absolute inset-0 overflow-hidden" style={{ backgroundColor: palette.primary }}>
    <View style={{
      position: 'absolute', top: size * (0.08 + hash % 22 / 100), left: size * 0.2,
      width: size * 1.15, height: size * 1.15, borderRadius: size, backgroundColor: palette.secondary,
    }} />
    <View className="absolute inset-0 items-center justify-center" style={{ transform: [{ rotate: (hash % 160) + 'deg' }] }}>
      {Array.from({ length: rings }, (_, index) => {
        const scale = 0.18 + index / rings * 1.25;
        return <View key={index} style={{
          position: 'absolute', width: size * scale, height: size * scale * 0.66,
          borderRadius: size, borderWidth: Math.max(1, size * 0.009),
          borderColor: palette.accent, transform: [{ translateX: index * size / rings * 0.21 }],
        }} />;
      })}
      <View className="rounded-full bg-canvas" style={{ width: size * 0.12, height: size * 0.12 }} />
    </View>
  </View>;
}

export function Artwork({ uri, size = 50, kind = 'album', seed, radius }: ArtworkProps) {
  const [failed, setFailed] = useState<string>();
  const local = uri && uri !== failed && (uri.startsWith('content://media/') || uri.startsWith('file:///'));
  return <View className="overflow-hidden bg-surface" style={{
    width: size, height: size, borderRadius: radius ?? (kind === 'artist' ? size / 2 : Math.min(16, size / 7)),
  }}>
    {local ? <Image key={uri} source={{ uri }} className="absolute inset-0" resizeMethod="resize"
      fadeDuration={0} onError={() => setFailed(uri)} accessible={false} />
      : <Sleeve size={size} seed={seed ?? uri ?? kind} />}
    <View className="absolute inset-0 border border-white/10" style={{ borderRadius: radius ?? (kind === 'artist' ? size / 2 : Math.min(16, size / 7)) }} />
  </View>;
}
