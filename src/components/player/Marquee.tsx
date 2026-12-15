import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue,
  withDelay, withRepeat, withSequence, withTiming,
} from 'react-native-reanimated';

export function Marquee({ text, title }: { text: string; title?: boolean }) {
  const reducedMotion = useReducedMotion();
  const [available, setAvailable] = useState(0);
  const [measured, setMeasured] = useState(0);
  const offset = useSharedValue(0);
  const overflow = measured - available;

  useEffect(() => {
    offset.value = 0;
    if (reducedMotion || available === 0 || overflow <= 1) return;
    const timing = { duration: Math.max(1400, overflow * 32), easing: Easing.linear };
    offset.value = withRepeat(withSequence(
      withDelay(1500, withTiming(-overflow, timing)),
      withDelay(1200, withTiming(0, timing)),
    ), -1);
    return () => cancelAnimation(offset);
  }, [available, offset, overflow, reducedMotion, text]);

  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));
  return (
    <View
      className="overflow-hidden"
      onLayout={({ nativeEvent }) => setAvailable(nativeEvent.layout.width)}
    >
      <Animated.View className="flex-row" style={slide}>
        <Text
          key={text}
          maxFontSizeMultiplier={1.4}
          numberOfLines={1}
          style={{ flexShrink: reducedMotion ? 1 : 0 }}
          onLayout={({ nativeEvent }) => setMeasured(nativeEvent.layout.width)}
          className={title ? 'text-[30px] font-black tracking-tight text-white' : 'text-lg text-slate-300'}
        >
          {text}
        </Text>
      </Animated.View>
    </View>
  );
}
