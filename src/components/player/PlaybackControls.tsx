import { Pressable, Text, View } from 'react-native';

import { usePlayerStore } from '../../store/usePlayerStore';
import { formatDuration } from '../../utils/library';
import { Icon } from '../common/Icon';

export function PlayPause({ large = false }: { large?: boolean }) {
  const playing = usePlayerStore((state) => state.isPlaying);
  const { pause, resume } = usePlayerStore.getState();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={playing ? 'Pause' : 'Play'}
      className="items-center justify-center rounded-full bg-signal active:opacity-70"
      style={{ width: large ? 68 : 48, height: large ? 68 : 48 }}
      onPress={playing ? pause : resume}
    >
      <Icon name={playing ? 'pause' : 'play'} size={large ? 32 : 22} className="text-canvas" />
    </Pressable>
  );
}

export function PlaybackProgress({ duration, showTimes }: { duration: number; showTimes?: boolean }) {
  const elapsed = usePlayerStore((state) => state.position) * 1000;
  const progress = duration > 0 ? Math.min(1, Math.max(0, elapsed / duration)) : 0;
  return (
    <View>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel="Playback progress"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
        className="h-[3px] overflow-hidden rounded-full bg-slate-700"
      >
        <View className="h-full bg-signal" style={{ width: `${progress * 100}%` }} />
      </View>
      {showTimes && (
        <View className="mt-2 flex-row justify-between">
          <Text className="text-sm tabular-nums text-slate-400">{formatDuration(elapsed)}</Text>
          <Text className="text-sm tabular-nums text-slate-400">{formatDuration(duration)}</Text>
        </View>
      )}
    </View>
  );
}
