import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { RepeatMode } from 'react-native-track-player';

import { Icon } from '../components/common/Icon';
import { PlaybackProgress, PlayPause } from '../components/player/PlaybackControls';
import { PulseOrb } from '../components/visualizer/PulseOrb';
import { usePlayerStore } from '../store/usePlayerStore';
import type { RootStackParams } from '../types/navigation';

export function PlayerScreen({ navigation }: NativeStackScreenProps<RootStackParams, 'Player'>) {
  const track = usePlayerStore((state) => state.currentTrack);
  const error = usePlayerStore((state) => state.error);
  const shuffle = usePlayerStore((state) => state.shuffle);
  const repeat = usePlayerStore((state) => state.repeat);
  const playing = usePlayerStore((state) => state.isPlaying);
  const { toggleShuffle, toggleRepeat, skipToNext, skipToPrevious } = usePlayerStore.getState();
  const { width, height } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const [paused, setPaused] = useState(reducedMotion);
  const size = Math.min(width, Math.max(0, height - 400), 420);

  return (
    <View className="flex-1 bg-canvas px-5 pb-7 pt-3">
      <View className="flex-row items-center justify-between">
        <Pressable accessibilityRole="button" accessibilityLabel="Minimize player" onPress={navigation.goBack} className="p-3">
          <Icon name="chevron-down" size={24} className="text-slate-50" />
        </Pressable>
        <Text className="font-semibold uppercase tracking-widest text-slate-400">Now playing</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={paused ? 'Resume visualizer' : 'Pause visualizer'}
          accessibilityState={{ selected: !paused }}
          className="p-3"
          onPress={() => setPaused((current) => !current)}
        >
          <Icon name="pulse" size={24} className={paused ? 'text-slate-400' : 'text-signal'} />
        </Pressable>
      </View>
      <View className="flex-1 items-center justify-center">
        {size > 0 && <PulseOrb size={size} paused={paused || !playing} />}
      </View>
      {error && <Text accessibilityRole="alert" className="pb-2 text-center text-slate-300">{error}</Text>}
      {track ? (
        <>
          <View className="mb-7 items-center gap-1.5">
            <Text numberOfLines={2} className="text-center text-2xl font-bold text-slate-50">{track.title}</Text>
            <Text numberOfLines={1} className="text-base text-slate-400">{track.artist} · {track.album}</Text>
          </View>
          <PlaybackProgress duration={track.duration} showTimes />
          <View className="mt-5 flex-row items-center justify-between">
            <Pressable accessibilityRole="button" accessibilityLabel="Shuffle" accessibilityState={{ selected: shuffle }} onPress={toggleShuffle} className="p-3">
              <Icon name="shuffle" size={22} className={shuffle ? 'text-signal' : 'text-slate-400'} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Previous track" onPress={skipToPrevious} className="p-3">
              <Icon name="play-skip-back" size={26} className="text-slate-50" />
            </Pressable>
            <PlayPause large />
            <Pressable accessibilityRole="button" accessibilityLabel="Next track" onPress={skipToNext} className="p-3">
              <Icon name="play-skip-forward" size={26} className="text-slate-50" />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={repeat === RepeatMode.Track ? 'Repeat one' : repeat === RepeatMode.Queue ? 'Repeat queue' : 'Repeat off'}
              accessibilityState={{ selected: repeat !== RepeatMode.Off }}
              onPress={toggleRepeat}
              className="p-3"
            >
              <Icon name="repeat" size={22} className={repeat === RepeatMode.Off ? 'text-slate-400' : 'text-signal'} />
              {repeat === RepeatMode.Track && <Text className="absolute right-1 top-0 text-xs text-signal">1</Text>}
            </Pressable>
          </View>
        </>
      ) : (
        <Text className="text-center text-slate-400">No track selected</Text>
      )}
    </View>
  );
}
