import { Canvas, Circle, Group, Path, Skia, vec } from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useDerivedValue, useReducedMotion,
  useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import type { PlayerArtwork } from '../../audio/NativeMediaStore';
import { usePlayerStore } from '../../store/usePlayerStore';
import { identity } from '../../utils/theme';
import { Artwork } from '../common/Artwork';
import { PulseOrb } from '../visualizer/PulseOrb';

interface Props {
  size: number;
  cover?: string;
  duration: number;
  paused: boolean;
  palette?: PlayerArtwork | null;
  title: string;
}

export function OrbitalCover({ size, cover, duration, paused, palette, title }: Props) {
  const center = size / 2;
  const radius = center - 7;
  const edge = Math.round(size * 0.705);
  const accent = palette?.accent ?? identity.accent;
  const position = usePlayerStore(state => state.position);
  const reduced = useReducedMotion();
  const phase = useSharedValue(0);
  const progress = useSharedValue(0);
  const orbit = useMemo(() => Skia.Path.Circle(center, center, Math.max(1, radius)), [center, radius]);
  useEffect(() => {
    progress.value = withTiming(Math.min(1, Math.max(0, position * 1000 / Math.max(1, duration))),
      { duration: reduced ? 0 : 240 });
  }, [position, duration, progress, reduced]);
  useEffect(() => {
    if (paused || reduced) return;
    phase.value = withRepeat(withTiming(1, { duration: 3800, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(phase);
  }, [paused, reduced, phase]);
  const breathe = useAnimatedStyle(() => ({ transform: [{ scale: 1 + phase.value * 0.024 }] }));
  const markerX = useDerivedValue(() => center + radius * Math.cos(progress.value * Math.PI * 2));
  const markerY = useDerivedValue(() => center + radius * Math.sin(progress.value * Math.PI * 2));
  return <View className="items-center justify-center" style={{ width: size, height: size }}>
    <Canvas style={{ position: 'absolute', width: size, height: size }} pointerEvents="none">
      <Group origin={vec(center, center)} transform={[{ rotate: -Math.PI / 2 }]}>
        <Path path={orbit} style="stroke" strokeWidth={1} color={accent} opacity={0.25} />
        <Path path={orbit} style="stroke" strokeWidth={2} color={accent} end={progress} />
        <Circle cx={markerX} cy={markerY} r={6} color={accent} />
      </Group>
    </Canvas>
    {cover ? <Animated.View style={breathe} className="rounded-3xl shadow-2xl" accessible accessibilityLabel={'Artwork for ' + title}>
      <Artwork uri={cover} size={edge} radius={Math.round(edge * 0.13)} seed={title} />
    </Animated.View> : <PulseOrb size={size * 0.92} paused={paused || reduced} />}
  </View>;
}
