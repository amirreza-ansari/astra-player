import { Canvas, Fill, RadialGradient, Shader, Skia, vec } from '@shopify/react-native-skia';
import { useUnstableNativeVariable } from 'nativewind';
import { useEffect, useMemo } from 'react';
import {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

const orb = Skia.RuntimeEffect.Make(`
  uniform float size;
  uniform float pulse;
  uniform float4 background;
  uniform float4 primary;
  uniform float4 secondary;

  half4 main(float2 position) {
    float2 point = (position / size - 0.5) * 2.0;
    float distanceFromCenter = length(point);
    float radius = 0.595 + 0.055 * pulse;
    float2 surface = point / radius;
    float depth = distanceFromCenter / radius;
    float edge = abs(depth - 1.0);
    float3 tint = mix(primary.rgb, secondary.rgb,
                      smoothstep(-1.0, 1.0, surface.x + surface.y * 0.6));

    float glow = (0.36 + 0.18 * pulse) * exp(-edge * 7.0);
    float3 light = tint * (glow + 0.58 * exp(-edge * 72.0));
    if (depth < 1.0) {
      float curve = sqrt(1.0 - depth * depth);
      float flow = surface.x * 3.6 + pulse * 1.7;
      float wave = surface.y + 0.22 * sin(flow) * curve;
      float spread = 0.09 + 0.32 * curve * (0.6 + 0.4 * cos(flow + 1.3));
      float band = wave / spread;
      float strands = pow(0.5 + 0.5 * cos(48.0 * band), 4.0);
      float veil = exp(-band * band * 1.4);
      light += tint * (0.09 + 0.17 * (1.0 - curve) + veil * (0.3 + strands * 0.55));
      light += mix(tint, float3(1.0), 0.55) * exp(-abs(wave) * 30.0);
    }
    light *= 1.0 - smoothstep(0.84, 1.0, distanceFromCenter);
    return half4(min(background.rgb + light, float3(1.0)), 1.0);
  }
`);

function useOrbColor(name: string) {
  const value: unknown = useUnstableNativeVariable(name);
  return useMemo(() => Skia.Color(typeof value === 'string' ? value : 'white'), [value]);
}

interface PulseOrbProps {
  size: number;
  paused: boolean;
}

export function PulseOrb({ size, paused }: PulseOrbProps) {
  const background = useOrbColor('--canvas');
  const primary = useOrbColor('--orb-primary');
  const secondary = useOrbColor('--orb-secondary');
  const phase = useSharedValue(0);

  useEffect(() => {
    if (paused) return;
    phase.value = withRepeat(
      withTiming(phase.value + Math.PI * 2, {
        duration: 4400,
        easing: Easing.linear,
        reduceMotion: ReduceMotion.Never,
      }),
      -1,
      false,
      undefined,
      ReduceMotion.Never,
    );
    return () => cancelAnimation(phase);
  }, [paused, phase]);

  const uniforms = useDerivedValue(() => ({
    size,
    background,
    primary,
    secondary,
    pulse: 0.5 - 0.5 * Math.cos(phase.value),
  }));

  return (
    <Canvas
      opaque
      android={{ zOrderOnTop: true }}
      colorSpace="srgb"
      style={{ width: size, height: size }}
    >
      <Fill>
        {orb ? (
          <Shader source={orb} uniforms={uniforms} />
        ) : (
          <RadialGradient
            c={vec(size / 2, size / 2)}
            r={size / 2}
            colors={[primary, secondary, background]}
          />
        )}
      </Fill>
    </Canvas>
  );
}
