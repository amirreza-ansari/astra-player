import { Canvas, Fill, mixColors, RadialGradient, Skia, vec } from '@shopify/react-native-skia';
import { useUnstableNativeVariable } from 'nativewind';
import { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { Easing, useDerivedValue, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import type { PlayerArtwork } from '../../audio/NativeMediaStore';

function useColor(name: string) {
  const value: unknown = useUnstableNativeVariable(name);
  return typeof value === 'string' ? value : 'transparent';
}

export function AmbientBackground({ palette }: { palette?: PlayerArtwork | null }) {
  const { width, height } = useWindowDimensions();
  const base = useColor('--canvas');
  const primary = useColor('--orb-primary');
  const secondary = useColor('--orb-secondary');
  const stops = useMemo(() => {
    const first = palette?.primary ?? primary;
    const second = palette?.secondary ?? secondary;
    return [...Skia.Color(first), ...Skia.Color(second)];
  }, [palette, primary, secondary]);
  const tones = useSharedValue(stops);
  const reduced = useReducedMotion();

  useEffect(() => {
    tones.value = withTiming(stops, { duration: reduced ? 0 : 500, easing: Easing.inOut(Easing.cubic) });
  }, [stops, tones, reduced]);

  const colors = useDerivedValue(() => {
    const first = new Float32Array(tones.value.slice(0, 4));
    const second = new Float32Array(tones.value.slice(4));
    return [
      mixColors(0.42, base, first),
      mixColors(0.24, base, mixColors(0.55, first, second)),
      mixColors(0.13, base, second),
      Skia.Color(base),
    ];
  });

  return (
    <Canvas pointerEvents="none" style={StyleSheet.absoluteFill} colorSpace="srgb">
      <Fill>
        <RadialGradient
          c={vec(width * 0.43, height * 0.32)}
          r={Math.max(height * 0.73, width * 0.84)}
          colors={colors}
          positions={[0, 0.42, 0.74, 1]}
        />
      </Fill>
    </Canvas>
  );
}
