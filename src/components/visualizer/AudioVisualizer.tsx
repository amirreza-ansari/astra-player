import { BlurMask, Canvas, Circle, LinearGradient, Path, usePathValue, vec } from '@shopify/react-native-skia';
import { useUnstableNativeVariable } from 'nativewind';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Image, Pressable, View } from 'react-native';
import {
  type FrameInfo, type SharedValue, useDerivedValue, useFrameCallback, useReducedMotion, useSharedValue,
} from 'react-native-reanimated';

import NativeVisualizer from '../../audio/dsp/NativeVisualizer';
import type { PlayerArtwork } from '../../audio/NativeMediaStore';
import { PulseOrb } from './PulseOrb';

const bands = 48;
const samples = 256;
const energy = bands + samples;
const peakStart = energy + 1;
const trailStart = peakStart + bands;
const modes = ['Neon bars', 'Oscilloscope', 'Audio halo'];

interface Drawing {
  size: number;
  levels: SharedValue<Float32Array<ArrayBuffer>>;
  primary: string;
  secondary: string;
}

function Bars({ size, levels, primary, secondary }: Drawing) {
  const spacing = size / (bands + 2);
  const baseline = size * 0.83;
  const height = size * 0.68;
  const columns = usePathValue((path) => {
    'worklet';
    const values = levels.value;
    for (let index = 0; index < bands; index++) {
      const left = (index + 1.5) * spacing;
      path.moveTo(left, baseline);
      path.lineTo(left, baseline - Math.max(2, height * values[index]));
    }
  });
  const peaks = usePathValue((path) => {
    'worklet';
    const values = levels.value;
    for (let index = 0; index < bands; index++) {
      const left = (index + 1.5) * spacing;
      const top = baseline - height * values[peakStart + index] - spacing;
      path.moveTo(left - spacing * 0.29, top);
      path.lineTo(left + spacing * 0.29, top);
    }
  });
  return (
    <>
      <Path path={columns} style="stroke" strokeWidth={spacing} color={primary} opacity={0.5}>
        <BlurMask blur={spacing} style="normal" />
      </Path>
      <Path path={columns} style="stroke" strokeCap="round" strokeWidth={spacing * 0.64}>
        <LinearGradient start={vec(0, baseline)} end={vec(0, baseline - height)} colors={[secondary, primary]} />
      </Path>
      <Path path={peaks} style="stroke" strokeWidth={2} color={primary} strokeCap="round" />
    </>
  );
}

function useTrace(size: number, levels: Drawing['levels'], start: number) {
  return usePathValue((path) => {
    'worklet';
    const values = levels.value;
    const unit = size / (samples - 1);
    let previous = size * (0.5 - values[start] * 0.4);
    path.moveTo(0, previous);
    for (let index = 1; index < samples; index++) {
      const next = size * (0.5 - values[start + index] * 0.4);
      path.quadTo((index - 1) * unit, previous, (index - 0.5) * unit, (previous + next) * 0.5);
      previous = next;
    }
    path.lineTo(size, previous);
  });
}

function Wave({ size, levels, primary, secondary }: Drawing) {
  const trace = useTrace(size, levels, bands);
  const trail = useTrace(size, levels, trailStart);
  return (
    <>
      <Path path={trail} style="stroke" strokeWidth={3} color={secondary} opacity={0.45} />
      <Path path={trace} style="stroke" strokeWidth={8} color={primary} opacity={0.7}>
        <BlurMask blur={6} style="normal" />
      </Path>
      <Path path={trace} style="stroke" strokeJoin="round" strokeWidth={2.5}>
        <LinearGradient start={vec(0, 0)} end={vec(size, 0)} colors={[secondary, primary, secondary]} />
      </Path>
    </>
  );
}

function Halo({ size, levels, primary, secondary }: Drawing) {
  const center = size / 2;
  const radius = useDerivedValue(() => size * (0.335 + 0.04 * levels.value[energy]));
  const rays = usePathValue((path) => {
    'worklet';
    const values = levels.value;
    const inner = radius.value + 5;
    for (let index = 0; index < bands * 2; index++) {
      const angle = index * Math.PI / bands;
      const horizontal = Math.sin(angle);
      const vertical = -Math.cos(angle);
      const band = index < bands ? index : bands * 2 - 1 - index;
      const outer = inner + 2 + size * 0.09 * values[band];
      path.moveTo(center + horizontal * inner, center + vertical * inner);
      path.lineTo(center + horizontal * outer, center + vertical * outer);
    }
  });
  return (
    <>
      <Circle cx={center} cy={center} r={radius} style="stroke" strokeWidth={12} color={primary} opacity={0.7}>
        <BlurMask blur={10} style="normal" />
      </Circle>
      <Circle cx={center} cy={center} r={radius} style="stroke" strokeWidth={2} color={primary} />
      <Path path={rays} style="stroke" strokeCap="round" strokeWidth={size / 130}>
        <LinearGradient start={vec(0, 0)} end={vec(size, size)} colors={[primary, secondary]} />
      </Path>
    </>
  );
}

interface VisualizerProps {
  size: number;
  playing: boolean;
  cover?: string;
  palette?: PlayerArtwork | null;
  onError: (message: string) => void;
  onCoverError: () => void;
}

interface FrameReader {
  read: (target: ArrayBufferLike) => boolean;
}

export function AudioVisualizer({ size, playing, cover, palette, onError, onCoverError }: VisualizerProps) {
  const [mode, setMode] = useState(0);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const reduced = useReducedMotion();
  const primary = useUnstableNativeVariable('--orb-primary');
  const secondary = useUnstableNativeVariable('--orb-secondary');
  const reader = NativeVisualizer && (globalThis as typeof globalThis & { __astraVisualizer?: FrameReader }).__astraVisualizer;
  const raw = useSharedValue(new Float32Array(energy + 1));
  const levels = useSharedValue(new Float32Array(trailStart + samples));
  const active = playing && foreground;
  const update = useFrameCallback(useCallback(({ timeSincePreviousFrame }: FrameInfo) => {
    'worklet';
    const values = raw.value;
    if (!reader?.read(values.buffer)) return;
    const elapsed = Math.min(64, timeSincePreviousFrame ?? 16);
    const attack = 1 - Math.exp(-elapsed / (reduced ? 130 : 26));
    const decay = 1 - Math.exp(-elapsed / (reduced ? 210 : 105));
    const fade = 1 - Math.exp(-elapsed / 115);
    levels.modify((current) => {
      if (mode === 1) {
        for (let index = 0; index < samples; index++) {
          const sample = bands + index;
          const trail = trailStart + index;
          current[trail] += (current[sample] - current[trail]) * fade;
          current[sample] += (values[sample] - current[sample]) * attack;
        }
      } else {
        for (let index = 0; index < bands; index++) {
          const delta = values[index] - current[index];
          current[index] += delta * (delta > 0 ? attack : decay);
          const peak = peakStart + index;
          current[peak] = Math.max(current[index], current[peak] - elapsed * 0.00065);
        }
        const delta = values[energy] - current[energy];
        current[energy] += delta * (delta > 0 ? attack : decay);
      }
      return current;
    });
  }, [levels, mode, raw, reader, reduced]), false);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setForeground(state === 'active'));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!NativeVisualizer || !reader) {
      onError('Visualizer unavailable on this device.');
      return;
    }
    const subscription = NativeVisualizer.onCaptureError(onError);
    NativeVisualizer.setActive(active);
    update.setActive(active);
    return () => {
      update.setActive(false);
      NativeVisualizer?.setActive(false);
      subscription.remove();
    };
  }, [active, onError, reader, update]);

  const drawing = {
    size, levels,
    primary: palette?.accent ?? String(primary),
    secondary: palette?.secondary ?? String(secondary),
  };
  const diameter = size * 0.63;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={modes[mode]}
      accessibilityHint={`Switch to ${modes[(mode + 1) % modes.length]}`}
      onPress={() => setMode((current) => (current + 1) % modes.length)}
      className="items-center justify-center"
      style={{ width: size, height: size }}
    >
      <Canvas pointerEvents="none" colorSpace="srgb" style={{ position: 'absolute', width: size, height: size }}>
        {mode === 0 ? <Bars {...drawing} /> : mode === 1 ? <Wave {...drawing} /> : <Halo {...drawing} />}
      </Canvas>
      {mode === 2 && (
        <View pointerEvents="none" className="overflow-hidden rounded-full" style={{ width: diameter, height: diameter }}>
          {cover ? (
            <Image source={{ uri: cover }} className="h-full w-full" resizeMethod="resize" onError={onCoverError} />
          ) : <PulseOrb size={diameter} paused />}
        </View>
      )}
    </Pressable>
  );
}
