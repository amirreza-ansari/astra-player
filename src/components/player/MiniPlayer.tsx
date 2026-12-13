import { Pressable, Text, View } from 'react-native';
import { RepeatMode } from 'react-native-track-player';

import { usePlayerStore } from '../../store/usePlayerStore';

export function MiniPlayer() {
  const track = usePlayerStore((state) => state.currentTrack);
  const playing = usePlayerStore((state) => state.isPlaying);
  const shuffle = usePlayerStore((state) => state.shuffle);
  const repeat = usePlayerStore((state) => state.repeat);
  const error = usePlayerStore((state) => state.error);
  const { pause, resume, skipToPrevious, skipToNext, toggleShuffle, toggleRepeat } = usePlayerStore.getState();
  if (!track && !error) return null;

  return (
    <View className="border-t border-slate-800 bg-slate-900 px-5 pt-3">
      {error && <Text accessibilityRole="alert" className="pb-2 text-sm text-slate-300">{error}</Text>}
      {track && (
        <>
          <Text numberOfLines={1} className="text-center font-semibold text-slate-50">
            {track.title} <Text className="font-normal text-slate-400">· {track.artist}</Text>
          </Text>
          <View className="flex-row items-center justify-between py-2">
            <Pressable accessibilityRole="button" accessibilityState={{ selected: shuffle }} onPress={toggleShuffle} className="py-3">
              <Text className={shuffle ? 'text-signal' : 'text-slate-400'}>Shuffle</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Previous song" onPress={skipToPrevious} className="p-3">
              <Text className="font-medium text-slate-50">Prev</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={playing ? pause : resume} className="w-20 items-center rounded-full bg-signal py-3">
              <Text className="font-semibold text-canvas">{playing ? 'Pause' : 'Play'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Next song" onPress={skipToNext} className="p-3">
              <Text className="font-medium text-slate-50">Next</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityState={{ selected: repeat !== RepeatMode.Off }} onPress={toggleRepeat} className="py-3">
              <Text className={repeat === RepeatMode.Off ? 'text-slate-400' : 'text-signal'}>
                {repeat === RepeatMode.Track ? 'Repeat 1' : 'Repeat'}
              </Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}
