import { View } from 'react-native';
import {
  GestureDetector, useCompetingGestures, type useNativeGesture, usePanGesture, useTapGesture,
} from 'react-native-gesture-handler';
import Animated, { clamp, useAnimatedStyle, useDerivedValue, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

interface SliderProps {
  label: string;
  description: string;
  value: number;
  min: number;
  max: number;
  step: number;
  neutral?: number;
  vertical?: boolean;
  scroll: ReturnType<typeof useNativeGesture>;
  onChange: (value: number, save: boolean) => void;
}

const radius = 9;

export function DspSlider({
  label, description, value, min, max, step, neutral, vertical = false, scroll, onChange,
}: SliderProps) {
  const length = useSharedValue(0);
  const preview = useSharedValue<number | null>(null);
  const current = useDerivedValue(() => preview.value ?? value);

  function move(coordinate: number, save: boolean) {
    'worklet';
    if (length.value <= 0) return;
    const distance = coordinate - radius;
    const fraction = clamp(distance / length.value, 0, 1);
    const raw = min + (vertical ? 1 - fraction : fraction) * (max - min);
    const next = clamp(Math.round(raw / step) * step, min, max);
    if (!save && preview.value === next) return;
    if (!save) preview.value = next;
    scheduleOnRN(onChange, next, save);
  }

  const pan = usePanGesture({
    block: scroll,
    activeOffsetX: vertical ? undefined : [-4, 4],
    activeOffsetY: vertical ? [-4, 4] : undefined,
    failOffsetY: vertical ? undefined : [-10, 10],
    onActivate: (event) => {
      'worklet';
      move(vertical ? event.y : event.x, false);
    },
    onUpdate: (event) => {
      'worklet';
      move(vertical ? event.y : event.x, false);
    },
    onDeactivate: () => {
      'worklet';
      if (preview.value !== null) scheduleOnRN(onChange, preview.value, true);
      preview.value = null;
    },
  });
  const tap = useTapGesture({
    maxDistance: 9,
    onActivate: (event) => {
      'worklet';
      move(vertical ? event.y : event.x, true);
    },
  });
  const gesture = useCompetingGestures(pan, tap);
  const thumb = useAnimatedStyle(() => {
    const fraction = (current.value - min) / (max - min);
    return {
      transform: [
        vertical ? { translateY: (1 - fraction) * length.value } : { translateX: fraction * length.value },
        { scale: preview.value !== null ? 1.2 : 1 },
      ],
    };
  });
  const fill = useAnimatedStyle(() => {
    const unit = length.value / (max - min);
    return vertical
      ? { top: (max - Math.max(0, current.value)) * unit, height: Math.abs(current.value) * unit }
      : { width: (current.value - min) * unit };
  });

  return (
    <GestureDetector gesture={gesture}>
      <View
        className={vertical ? 'h-52 items-center' : 'h-12 justify-center'}
        onLayout={({ nativeEvent: { layout } }) => {
          length.value = Math.max(0, (vertical ? layout.height : layout.width) - radius * 2);
        }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min, max, now: value, text: description }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => {
          const delta = nativeEvent.actionName === 'increment' ? step : -step;
          onChange(Math.max(min, Math.min(max, value + delta)), true);
        }}
      >
        <View
          className={vertical
            ? 'absolute bottom-[9px] top-[9px] w-1 rounded-full bg-white/20'
            : 'absolute left-[9px] right-[9px] h-1 rounded-full bg-white/20'}
        >
          <Animated.View
            className={vertical ? 'w-full rounded-full bg-signal' : 'h-full rounded-full bg-signal'}
            style={fill}
          />
          {neutral !== undefined && (
            <View
              className="absolute -top-1 h-3 w-0.5 rounded-full bg-white"
              style={{ left: `${100 * (neutral - min) / (max - min)}%` }}
            />
          )}
        </View>
        <Animated.View
          className={vertical
            ? 'absolute top-0 h-[18px] w-[18px] rounded-full border-2 border-white/40 bg-signal'
            : 'absolute left-0 h-[18px] w-[18px] rounded-full border-2 border-white/40 bg-signal'}
          style={thumb}
        />
      </View>
    </GestureDetector>
  );
}
