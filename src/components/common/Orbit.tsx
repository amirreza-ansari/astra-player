import { Canvas, Circle, Group, Oval, Path, vec } from '@shopify/react-native-skia';
import { Text, View } from 'react-native';
import { useUnstableNativeVariable } from 'nativewind';
import { identity } from '../../utils/theme';

export function Orbit({ size = 34 }: { size?: number }) {
  const signal = useUnstableNativeVariable('--orb-primary');
  const ink = typeof signal === 'string' ? signal : identity.accent;
  return <Canvas style={{ width: size, height: size }} pointerEvents="none">
    <Group transform={[{ scale: size / 48 }]}>
      <Circle cx={24} cy={24} r={14} style="stroke" strokeWidth={3.6} color={ink} />
      <Group origin={vec(24, 24)} transform={[{ rotate: -0.55 }]}>
        <Oval x={1} y={17} width={46} height={14} style="stroke" strokeWidth={2} color={ink} />
      </Group>
      <Path path="M24 15 Q25 23 32 24 Q25 25 24 33 Q23 25 16 24 Q23 23 24 15Z" color={ink} />
      <Circle cx={37} cy={9} r={3} color={ink} />
    </Group>
  </Canvas>;
}

export function Wordmark() {
  return <View className="flex-row items-center gap-2" accessible accessibilityLabel="Astra">
    <Orbit />
    <Text style={{ fontFamily: 'sans-serif-black', letterSpacing: -1.6 }} className="text-[29px] text-white">astra</Text>
  </View>;
}
