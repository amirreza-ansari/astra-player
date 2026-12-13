import { Pressable, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { usePlayerStore } from '../../store/usePlayerStore';
import { Artwork } from '../common/Artwork';
import { Icon } from '../common/Icon';
import { PlaybackProgress, PlayPause } from './PlaybackControls';

export function MiniPlayer({ onOpen }: { onOpen: () => void }) {
  const track = usePlayerStore((state) => state.currentTrack);
  const error = usePlayerStore((state) => state.error);
  const swipeUp = usePanGesture({
    activeOffsetY: -32,
    failOffsetX: [-30, 30],
    runOnJS: true,
    onActivate: onOpen,
  });

  if (!track && !error) return null;

  return (
    <View className="mx-3 mb-2 mt-1 overflow-hidden rounded-2xl border border-slate-700 bg-slate-900">
      {error && <Text accessibilityRole="alert" className="p-3 text-sm text-slate-300">{error}</Text>}
      {track && (
        <GestureDetector gesture={swipeUp}>
          <View>
            <View className="flex-row items-center gap-3 px-3 py-2.5">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Now playing: ${track.title} by ${track.artist}`}
                accessibilityHint="Open full player"
                className="flex-1 flex-row items-center gap-3"
                onPress={onOpen}
              >
                <Artwork uri={track.albumArtUri} size={46} />
                <View className="flex-1 gap-0.5">
                  <Text numberOfLines={1} className="text-base font-semibold text-slate-50">{track.title}</Text>
                  <Text numberOfLines={1} className="text-sm text-slate-400">{track.artist}</Text>
                </View>
                <Icon name="chevron-up" size={20} className="text-slate-400" />
              </Pressable>
              <PlayPause />
            </View>
            <PlaybackProgress duration={track.duration} />
          </View>
        </GestureDetector>
      )}
    </View>
  );
}
