import { FlashList } from '@shopify/flash-list';
import { type ReactNode, useEffect, useState } from 'react';
import { Modal, Pressable, Switch, Text, TextInput, type TextInputProps, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation, clamp, Easing, ReduceMotion, useAnimatedProps, useAnimatedStyle, useSharedValue, withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import type { SessionEntry, SessionState } from '../../audio/NativePlayback';
import Playback from '../../audio/NativePlayback';
import { useDspStore } from '../../store/useDspStore';
import { usePlayerStore } from '../../store/usePlayerStore';
import { formatDuration } from '../../utils/library';
import { Artwork } from '../common/Artwork';
import { Icon } from '../common/Icon';

type Panel = 'Queue' | 'Sleep timer' | 'Playback settings';
const ClockText = Animated.createAnimatedComponent(TextInput);

function Remaining({ session }: { session: SessionState }) {
  const remaining = useSharedValue(session.remainingMs);
  const speed = useDspStore((state) => state.tuning.speed);
  const duration = usePlayerStore((state) => state.currentTrack?.duration ?? 0);
  const position = usePlayerStore((state) => state.position);
  useEffect(() => {
    if (session.timer !== 'duration') return;
    remaining.value = session.remainingMs;
    remaining.value = withTiming(0, { duration: session.remainingMs, easing: Easing.linear, reduceMotion: ReduceMotion.Never });
    return () => cancelAnimation(remaining);
  }, [remaining, session]);
  const props = useAnimatedProps<TextInputProps & { text: string }>(() => {
    const text = formatDuration(session.timer === 'end' ? Math.max(0, duration - position * 1000) / speed : remaining.value);
    return { text, defaultValue: text };
  });
  return <ClockText editable={false} animatedProps={props} className="text-2xl font-bold tabular-nums text-signal" />;
}

function Button({ children, onPress, selected = false }: { children: ReactNode; onPress: () => void; selected?: boolean }) {
  return <Pressable accessibilityRole="button" onPress={onPress} className={selected
    ? 'min-h-12 justify-center rounded-xl bg-signal px-4' : 'min-h-12 justify-center rounded-xl bg-white/10 px-4'}>
    <Text className={selected ? 'text-center font-bold text-canvas' : 'text-center font-semibold text-white'}>{children}</Text>
  </Pressable>;
}

function QueueRow({ entry, index, count }: { entry: SessionEntry; index: number; count: number }) {
  const active = usePlayerStore((state) => state.currentTrack?.entryId === entry.entryId);
  const command = usePlayerStore.getState().command;
  const delta = useSharedValue(0);
  const move = (target: number) => {
    if (target !== index) void command('move', target, false, entry.entryId);
  };
  const gesture = usePanGesture({
    activeOffsetY: [-3, 3],
    onUpdate: ({ translationY }) => {
      'worklet';
      delta.value = clamp(translationY, -index * 68, (count - index - 1) * 68);
    },
    onDeactivate: ({ canceled }) => {
      'worklet';
      if (!canceled) scheduleOnRN(move, index + Math.round(delta.value / 68));
      delta.value = 0;
    },
  });
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: delta.value }], elevation: delta.value === 0 ? 0 : 12,
  }));
  return <Animated.View style={style} className="h-[68px] flex-row items-center bg-slate-900">
    <GestureDetector gesture={gesture}>
      <View className="h-full w-12 items-center justify-center" accessible accessibilityLabel="Reorder song"
        accessibilityRole="adjustable" accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => move(index + (nativeEvent.actionName === 'increment' ? 1 : -1))}>
        <Icon name="reorder-three-outline" size={24} className="text-slate-400" />
      </View>
    </GestureDetector>
    <Artwork uri={entry.albumArtUri} size={44} seed={entry.title} />
    <Pressable className="ml-3 flex-1 py-2" accessibilityState={{ selected: active }}
      onPress={() => command('playEntry', 0, false, entry.entryId)}>
      <Text numberOfLines={1} className={active ? 'text-base font-bold text-signal' : 'text-base font-semibold text-white'}>{entry.title}</Text>
      <Text numberOfLines={1} className="text-slate-400">{active ? 'Now playing · ' : ''}{entry.artist}</Text>
    </Pressable>
    <Pressable accessibilityLabel={`Remove ${entry.title} from queue`} className="p-4"
      onPress={() => command('remove', 0, false, entry.entryId)}>
      <Icon name="close" size={20} className="text-slate-300" />
    </Pressable>
  </Animated.View>;
}

function Queue() {
  const queue = usePlayerStore((state) => state.queue);
  const current = usePlayerStore((state) => state.currentTrack);
  return <View className="h-[75%]">
    <FlashList data={queue} keyExtractor={(item) => item.entryId}
      initialScrollIndex={Math.max(0, queue.findIndex((item) => item.entryId === current?.entryId) - 1)}
      maintainVisibleContentPosition={{ disabled: true }}
      renderItem={({ item, index }) => <QueueRow entry={item} index={index} count={queue.length} />} />
  </View>;
}

export function PlaybackPanel({ panel, close }: { panel: Panel; close: () => void }) {
  const session = usePlayerStore((state) => state.session);
  const command = usePlayerStore.getState().command;
  const [fade, setFade] = useState(session?.fade ?? false);
  const [minutes, setMinutes] = useState('30');
  useEffect(() => {
    if (panel === 'Sleep timer') void Playback.command('refresh', '', 0, false).catch(() => close());
  }, [panel]);
  if (!session) return null;

  return <Modal transparent animationType="slide" onRequestClose={close}>
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaView className="flex-1 justify-end bg-black/60">
        <Pressable className="absolute inset-0" onPress={close} accessibilityLabel="Dismiss" />
        <View className="rounded-t-[32px] border-t border-white/10 bg-surface pb-6 pt-2">
          <View className="flex-row items-center px-5 py-2">
            <Text className="flex-1 text-2xl font-bold tracking-tight text-white">{panel}</Text>
            <Pressable className="p-3" onPress={close} accessibilityLabel="Close">
              <Icon name="chevron-down" size={24} className="text-white" />
            </Pressable>
          </View>
          {panel === 'Queue' ? <Queue /> : panel === 'Playback settings' ? (
            <View className="gap-4 px-5">
              <View className="flex-row items-center justify-between">
                <Text className="text-base font-semibold text-white">Smart crossfade</Text>
                <Button onPress={() => command('crossfade', session.crossfade - 1)}>−</Button>
                <Text className="font-bold tabular-nums text-signal">{session.crossfade ? session.crossfade + ' s' : 'Off'}</Text>
                <Button onPress={() => command('crossfade', session.crossfade + 1)}>+</Button>
              </View>
              <Text className="leading-5 text-slate-300">Trim silence and mix up to 10 seconds between songs. Consecutive album tracks play unchanged.</Text>
              <View className="flex-row items-center justify-between">
                <Text className="text-base font-semibold text-white">ReplayGain · Track</Text>
                <Switch accessibilityLabel="ReplayGain" value={session.replayGain} onValueChange={(value) => command('gain', 0, value)} />
              </View>
              <Text className="text-slate-300">Use local volume tags. Songs without gain tags play at their original level.</Text>
            </View>
          ) : session.timer ? (
            <View className="gap-4 px-5">
              <Text className="text-slate-300">{session.timer === 'end' ? 'End of current track' : 'Time remaining'}{session.fade ? ' · Fade out' : ''}</Text>
              <Remaining session={session} />
              <Button onPress={() => command('cancel', 0, false, session.active ?? '')}>Cancel timer</Button>
            </View>
          ) : (
            <View className="gap-4 px-5">
              <View className="flex-row items-center gap-4">
                <TextInput value={minutes} keyboardType="number-pad" accessibilityLabel="Minutes" maxLength={4}
                  onChangeText={(text) => setMinutes(text.replace(/\D/g, ''))}
                  className="h-12 min-w-20 rounded-xl bg-white/10 px-4 text-lg text-white" />
                <Text className="text-slate-300">minutes (1–1440)</Text>
              </View>
              <View className="flex-row items-center justify-between">
                <Text className="text-base text-white">Fade out over 10 seconds</Text>
                <Switch accessibilityLabel="Fade out" value={fade} onValueChange={setFade} />
              </View>
              <Button selected onPress={() => {
                if (Number(minutes) >= 1 && Number(minutes) <= 1440) void command('duration', Number(minutes) * 60000, fade, session.active ?? '');
                else setMinutes('30');
              }}>Stop after duration</Button>
              <Button onPress={() => command('end', 0, fade, session.active ?? '')}>Stop at end of current track</Button>
            </View>
          )}
        </View>
      </SafeAreaView>
    </GestureHandlerRootView>
  </Modal>;
}
