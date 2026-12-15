import { useEffect } from 'react';
import { Text, TextInput, type TextInputProps, View } from 'react-native';
import {
  GestureDetector, useCompetingGestures, usePanGesture, useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation, clamp, Easing, type SharedValue, useAnimatedProps, useAnimatedStyle, useDerivedValue,
  useReducedMotion, useSharedValue, withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useDspStore } from '../../store/useDspStore';
import { usePlayerStore } from '../../store/usePlayerStore';
import { formatDuration } from '../../utils/library';

const TimeInput = Animated.createAnimatedComponent(TextInput);

function TimeLabel({ time, remaining }: { time: SharedValue<number>; remaining?: boolean }) {
  const seconds = useDerivedValue(() => Math.floor(time.value / 1000));
  const props = useAnimatedProps<TextInputProps & { text: string }>(() => {
    const text = (remaining ? '−' : '') + formatDuration(seconds.value * 1000);
    return { text, defaultValue: text };
  });
  return (
    <TimeInput
      accessible={false}
      editable={false}
      pointerEvents="none"
      underlineColorAndroid="transparent"
      style={{ minWidth: 82, textAlign: remaining ? 'right' : 'left' }}
      className="m-0 p-0 text-sm font-medium tabular-nums text-slate-300"
      animatedProps={props}
    />
  );
}

export function ScrubBar({ duration, trackId }: { duration: number; trackId: string }) {
  const position = usePlayerStore((state) => state.position);
  const pointA = usePlayerStore((state) => state.session?.startMs ?? -1);
  const pointB = usePlayerStore((state) => state.session?.endMs ?? -1);
  const playing = usePlayerStore((state) => state.isPlaying);
  const speed = useDspStore((state) => state.tuning.speed);
  const reducedMotion = useReducedMotion();
  const width = useSharedValue(0);
  const playback = useSharedValue(position * 1000);
  const preview = useSharedValue(-1);

  useEffect(() => {
    playback.value = clamp(position * 1000, 0, duration);
  }, [duration, playback, position]);

  useEffect(() => {
    if (!playing || reducedMotion) return;
    const remainingMs = duration - playback.value;
    if (remainingMs > 0) {
      playback.value = withTiming(duration, { duration: remainingMs / speed, easing: Easing.linear });
    }
    return () => cancelAnimation(playback);
  }, [duration, playback, playing, position, reducedMotion, speed]);

  const elapsed = useDerivedValue(() => preview.value >= 0 ? preview.value : playback.value);
  const remaining = useDerivedValue(() => Math.max(0, duration - elapsed.value));
  const offset = useDerivedValue(() => width.value * elapsed.value / Math.max(duration, 1));
  const fill = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value - width.value }] }));
  const thumb = useAnimatedStyle(() => ({
    transform: [
      { translateX: offset.value },
      { scale: withTiming(preview.value >= 0 ? 1.45 : 1, { duration: 100 }) },
    ],
  }));

  function seek(milliseconds: number) {
    void usePlayerStore.getState().seekTo(milliseconds / 1000, trackId);
  }

  function target(coordinate: number) {
    'worklet';
    return clamp(coordinate / Math.max(1, width.value), 0, 1) * duration;
  }

  function commit(coordinate: number) {
    'worklet';
    if (width.value <= 0) return;
    scheduleOnRN(seek, target(coordinate));
  }

  const pan = usePanGesture({
    activeOffsetX: [-4, 4],
    failOffsetY: [-9, 9],
    onActivate: (event) => {
      'worklet';
      preview.value = target(event.x);
    },
    onUpdate: (event) => {
      'worklet';
      preview.value = target(event.x);
    },
    onDeactivate: (event) => {
      'worklet';
      if (!event.canceled) commit(event.x);
      preview.value = -1;
    },
  });
  const tap = useTapGesture({
    maxDistance: 9,
    onActivate: (event) => {
      'worklet';
      commit(event.x);
    },
  });
  const gesture = useCompetingGestures(pan, tap);

  return (
    <GestureDetector gesture={gesture}>
      <View
        className="justify-center"
        onLayout={({ nativeEvent }) => { width.value = nativeEvent.layout.width; }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Playback position"
        accessibilityValue={{
          min: 0, max: Math.ceil(duration / 1000), now: Math.floor(position),
          text: `${formatDuration(position * 1000)} of ${formatDuration(duration)}`,
        }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => {
          seek((position + (nativeEvent.actionName === 'increment' ? 10 : -10)) * 1000);
        }}
      >
        <View className="h-9 justify-center">
          <View className="h-[5px] overflow-hidden rounded-full bg-white/20">
            <Animated.View className="h-full rounded-full bg-signal" style={fill} />
          </View>
          {[pointA, pointB].map((point, index) => point >= 0 && (
            <View key={index} style={{ left: `${100 * point / duration}%` }} className="absolute -ml-2 items-center">
              <Text className="text-xs font-bold text-white">{index ? 'B' : 'A'}</Text>
              <View className="h-4 w-0.5 bg-white" />
            </View>
          ))}
          <Animated.View className="absolute -left-[7px] h-3.5 w-3.5 rounded-full bg-signal" style={thumb} />
        </View>
        <View className="flex-row justify-between">
          <TimeLabel time={elapsed} />
          <TimeLabel time={remaining} remaining />
        </View>
      </View>
    </GestureDetector>
  );
}
