import { Pressable, Text, View } from 'react-native';

import { usePlayerStore } from '../../store/usePlayerStore';
import { Artwork } from '../common/Artwork';
import { Icon } from '../common/Icon';
import { PlaybackProgress, PlayPause } from './PlaybackControls';

export function MiniPlayer({ onOpen, cover }: { onOpen: () => void; cover?: string }) {
  const track = usePlayerStore((state) => state.currentTrack);
  const error = usePlayerStore((state) => state.error);
  if (!track && !error) return null;

  return (
    <View className="mx-4 mb-2 mt-1 overflow-hidden rounded-[22px] border border-white/10 bg-surface">
      {error && <Text accessibilityRole="alert" className="p-3 text-sm text-slate-300">{error}</Text>}
      {track && (
        <>
          <View className="flex-row items-center gap-1 px-2 py-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Now playing: ${track.title} by ${track.artist}`}
              accessibilityHint="Open full player"
              className="flex-1 flex-row items-center gap-3"
              onPress={onOpen}
            >
              <Artwork uri={cover ?? track.albumArtUri} seed={track.title} size={44} />
              <View className="flex-1 gap-0.5">
                <Text numberOfLines={1} className="text-base font-semibold text-slate-50">{track.title}</Text>
                <Text numberOfLines={1} className="text-sm text-slate-400">{track.artist}</Text>
              </View>
              <Icon name="chevron-up" size={20} className="text-slate-400" />
            </Pressable>
            <PlayPause />
            <Pressable accessibilityRole="button" accessibilityLabel="Next track" className="h-12 w-12 items-center justify-center"
              onPress={usePlayerStore.getState().skipToNext}>
              <Icon name="play-skip-forward" size={21} className="text-white" />
            </Pressable>
          </View>
          <PlaybackProgress duration={track.duration} />
        </>
      )}
    </View>
  );
}
