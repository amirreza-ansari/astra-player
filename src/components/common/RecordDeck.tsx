import { useCallback, useLayoutEffect } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  clamp, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import type { DiscoveryTrack } from '../../types/library';
import { Artwork } from './Artwork';
import { Icon } from './Icon';

function Record({ track, side, drag, size, cover }: {
  track: DiscoveryTrack; side: number; drag: SharedValue<number>; size: number; cover?: string;
}) {
  const style = useAnimatedStyle(() => {
    const x = clamp(side + drag.value, -1.2, 1.2);
    const distance = Math.abs(x);
    return {
      zIndex: Math.round(100 * (1 - distance)) + 30,
      opacity: 1 - distance * 0.5,
      transform: [
        { perspective: 900 }, { translateX: x * size * 0.34 }, { translateY: distance * 7 },
        { rotate: x * 9 + 'deg' }, { rotateY: x * -14 + 'deg' }, { scale: 1 - distance * 0.16 },
      ],
    };
  });
  return <Animated.View className="absolute rounded-2xl bg-canvas shadow-2xl" style={style}>
    <Artwork size={size} uri={cover || track.albumArtUri} seed={track.title} radius={16} />
  </Animated.View>;
}

interface DeckProps {
  tracks: DiscoveryTrack[];
  index: number;
  cover?: string;
  choose: (id: string) => void;
}

export function RecordDeck({ tracks, index, cover, choose }: DeckProps) {
  const { width, height } = useWindowDimensions();
  const size = Math.round(Math.min(width * 0.67, height * 0.334, 355));
  const drag = useSharedValue(0);
  const reduced = useReducedMotion();
  const count = tracks.length;
  const turn = useCallback((direction: number) => {
    choose(tracks[(index + direction + count) % count].id);
  }, [choose, tracks, index, count]);
  useLayoutEffect(() => { drag.value = 0; }, [index, drag, count]);

  const swipe = usePanGesture({
    enabled: count > 1,
    activeOffsetX: [-12, 12],
    failOffsetY: [-10, 10],
    onUpdate: event => {
      'worklet';
      if (!reduced) drag.value = clamp(event.translationX / size, -1, 1);
    },
    onDeactivate: event => {
      'worklet';
      const projected = event.translationX + event.velocityX * 0.12;
      const direction = event.canceled || Math.abs(projected) < size * 0.22 ? 0 : Math.sign(projected);
      drag.value = withTiming(direction, { duration: reduced ? 0 : 190 }, finished => {
        if (finished && direction) scheduleOnRN(turn, -direction);
      });
    },
  });

  return <>
    <GestureDetector gesture={swipe}>
      <View className="items-center justify-center overflow-hidden" style={{ height: size + 42 }}
        accessible accessibilityRole="adjustable" accessibilityLabel="Daily mix"
        accessibilityValue={{ min: 1, max: count, now: index + 1, text: tracks[index].title }}
        accessibilityActions={count > 1 ? [{ name: 'increment' }, { name: 'decrement' }] : []}
        onAccessibilityAction={event => turn(event.nativeEvent.actionName === 'increment' ? 1 : -1)}>
        {(count === 1 ? [0] : [-1, 1, 0]).map(side => (
          <Record key={side} track={tracks[(index + side + count) % count]} side={side}
            size={size} drag={drag} cover={side === 0 ? cover : undefined} />
        ))}
      </View>
    </GestureDetector>
    {count > 1 && <View className="flex-row items-center justify-center gap-3">
      <Pressable accessibilityRole="button" accessibilityLabel="Previous pick" onPress={() => turn(-1)}
        className="h-12 w-12 items-center justify-center">
        <Icon name="arrow-back" className="text-white" size={19} />
      </Pressable>
      <View className="flex-row items-center gap-1">
        {tracks.map((item, slot) => <View key={item.id} className={slot === index
          ? 'h-4 w-1 rounded-full bg-signal' : 'h-1.5 w-1 rounded-full bg-white/30'} />)}
      </View>
      <Text className="text-xs font-medium tabular-nums text-white">{index + 1} / {count}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Next pick" onPress={() => turn(1)}
        className="h-12 w-12 items-center justify-center">
        <Icon name="arrow-forward" className="text-white" size={19} />
      </Pressable>
    </View>}
  </>;
}
