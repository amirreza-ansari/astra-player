import { themeVars } from '../../utils/theme';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { BackHandler, Keyboard, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation, clamp, Easing, useAnimatedStyle, useSharedValue, withTiming,
} from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import type { PlayerArtwork } from '../../audio/NativeMediaStore';
import { PlayerScreen } from '../../screens/PlayerScreen';
import { usePlayerStore } from '../../store/usePlayerStore';
import { MiniPlayer } from './MiniPlayer';

interface SheetProps {
  children: ReactNode;
  dock: ReactNode;
  palette?: PlayerArtwork | null;
  cover?: string;
}

export function PlayerSheet({ children, palette, cover, dock }: SheetProps) {
  const hasTrack = usePlayerStore((state) => state.currentTrack !== null);
  const { bottom } = useSafeAreaInsets();
  const [height, setHeight] = useState(0);
  const [dockHeight, setDockHeight] = useState(0);
  const [peek, setPeek] = useState(0);
  const [active, setActive] = useState(false);
  const progress = useSharedValue(0);
  const start = useSharedValue(0);
  const travel = Math.max(1, height - bottom - peek - dockHeight);

  const activate = useCallback(() => {
    Keyboard.dismiss();
    setActive(true);
  }, []);

  const settle = useCallback((open: boolean) => {
    'worklet';
    progress.value = withTiming(open ? 1 : 0, {
      duration: 320,
      easing: Easing.out(Easing.cubic),
    }, (finished) => {
      if (finished && !open) scheduleOnRN(setActive, false);
    });
  }, [progress]);

  const minimize = useCallback(() => scheduleOnUI(settle, false), [settle]);

  useEffect(() => {
    if (!hasTrack) {
      progress.value = 0;
      setActive(false);
    }
  }, [hasTrack, progress]);

  useEffect(() => {
    if (!active) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      minimize();
      return true;
    });
    return () => back.remove();
  }, [active, minimize]);

  const drag = usePanGesture({
    enabled: hasTrack,
    activeOffsetY: [-10, 10],
    failOffsetX: [-16, 16],
    onActivate: () => {
      'worklet';
      cancelAnimation(progress);
      start.value = progress.value;
      scheduleOnRN(activate);
    },
    onUpdate: ({ translationY }) => {
      'worklet';
      progress.value = clamp(start.value - translationY / travel, 0, 1);
    },
    onDeactivate: ({ velocityY, canceled }) => {
      'worklet';
      const opened = start.value > 0.5;
      const projected = progress.value - velocityY * 0.18 / travel;
      const threshold = Math.min(0.3, 112 / travel);
      settle(canceled ? opened : projected > (opened ? 1 - threshold : threshold));
    },
  });

  const sheet = useAnimatedStyle(() => ({
    transform: [{ translateY: travel * (1 - progress.value) }],
  }));
  const mini = useAnimatedStyle(() => ({ opacity: clamp(1 - progress.value * 5, 0, 1) }));
  const full = useAnimatedStyle(() => ({
    opacity: clamp(progress.value * 4, 0, 1),
    borderRadius: 26 * (1 - progress.value),
  }));
  const shade = useAnimatedStyle(() => ({ opacity: progress.value * 0.65 }));

  return (
    <View
      className="flex-1 overflow-hidden bg-canvas"
      style={themeVars(palette ?? undefined)}
      onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
    >
      <SafeAreaView
        className="flex-1"
        importantForAccessibility={active ? 'no-hide-descendants' : 'auto'}
        pointerEvents={active ? 'none' : 'auto'}
      >
        {children}
        <View style={{ height: peek }} />
        <View onLayout={event => setDockHeight(event.nativeEvent.layout.height)}>{dock}</View>
      </SafeAreaView>
      {active && <Animated.View pointerEvents="none" className="absolute inset-0 bg-canvas" style={shade} />}
      {height > 0 && (
        <GestureDetector gesture={drag}>
          <Animated.View pointerEvents="box-none" className="absolute inset-x-0 top-0"
            style={[active && { height }, sheet]}>
            {active && (
              <Animated.View className="absolute inset-0 overflow-hidden bg-canvas" style={full}>
                <PlayerScreen palette={palette} cover={cover} onMinimize={minimize} />
              </Animated.View>
            )}
            <Animated.View
              onLayout={({ nativeEvent }) => setPeek(nativeEvent.layout.height)}
              style={mini}
              pointerEvents={active ? 'none' : 'auto'}
              importantForAccessibility={active ? 'no-hide-descendants' : 'auto'}
            >
              <MiniPlayer cover={cover} onOpen={() => {
                activate();
                scheduleOnUI(settle, true);
              }} />
            </Animated.View>
          </Animated.View>
        </GestureDetector>
      )}
    </View>
  );
}
