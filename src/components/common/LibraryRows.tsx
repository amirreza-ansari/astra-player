import { memo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { usePlayerStore } from '../../store/usePlayerStore';
import type { Collection, Track } from '../../types/library';
import { collectionTitle, countLabel, formatDuration } from '../../utils/library';
import { Artwork } from './Artwork';
import { Icon } from './Icon';

interface TrackRowProps {
  tracks: Track[];
  index: number;
  onMenu: (track: Track) => void;
}

export const TrackRow = memo(function TrackRow({ tracks, index, onMenu }: TrackRowProps) {
  const track = tracks[index];
  const active = usePlayerStore((state) => state.currentTrack?.id === track.id);
  return (
    <View className="h-[72px] flex-row items-center pl-5 pr-1">
      <Pressable
        accessibilityRole="button"
        disabled={!!track.unavailable}
        accessibilityState={{ selected: active, disabled: !!track.unavailable }}
        accessibilityLabel={`${track.unavailable ?? 'Play'} ${track.title} by ${track.artist}`}
        className="h-full flex-1 flex-row items-center gap-3 active:opacity-60"
        onPress={() => usePlayerStore.getState().playTrack(tracks, index)}
      >
        <Artwork seed={track.title} uri={track.unavailable ? null : track.albumArtUri} />
        <View className="flex-1 gap-0.5">
          <Text
            numberOfLines={1}
            className={active ? 'text-base font-semibold text-signal' : 'text-base font-semibold text-slate-50'}
          >
            {track.title}
          </Text>
          <Text className="text-sm text-slate-400" numberOfLines={1}>
            {track.unavailable ? track.unavailable + ' · ' : ''}{track.artist}
          </Text>
        </View>
        {!!track.favorite && <Icon name="heart" size={14} className="text-signal" />}
        <Text className="text-sm tabular-nums text-slate-400">{formatDuration(track.duration)}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`More options for ${track.title}`}
        className="h-14 w-12 items-center justify-center active:opacity-60"
        onPress={() => onMenu(track)}
      >
        <Icon name="ellipsis-vertical" size={20} className="text-slate-300" />
      </Pressable>
    </View>
  );
});

export function AlbumTile({ item, size, onPress }: CollectionRowProps & { size: number }) {
  if (item.kind !== 'album') return null;
  return <Pressable accessibilityRole="button" onPress={() => onPress(item)}
    className="mb-6 items-center active:opacity-75">
    <Artwork seed={item.album} uri={item.albumArtUri} size={size} />
    <View style={{ width: size }}>
      <Text numberOfLines={1} className="mt-2 text-base font-bold text-white">{item.album}</Text>
      <Text numberOfLines={1} className="text-sm text-quiet">{item.artist}</Text>
    </View>
  </Pressable>;
}

function CollectionCover({ item }: { item: Collection }) {
  if (item.kind === 'playlist' && item.covers.length > 1) {
    return <View className="h-[50px] w-[50px] flex-row flex-wrap overflow-hidden rounded-lg">
      {[0, 1, 2, 3].map(index => <Artwork key={index} size={25} radius={0} uri={item.covers[index % item.covers.length]} />)}
    </View>;
  }
  if (item.kind === 'folder' || item.kind === 'smart') {
    const icons = { favorites: 'heart', most: 'stats-chart', stale: 'time', recent: 'sparkles' } as const;
    return <View className="h-[50px] w-[50px] items-center justify-center rounded-2xl bg-surface">
      <Icon name={item.kind === 'folder' ? 'folder-open' : icons[item.id]} className="text-signal" size={22} />
    </View>;
  }
  return <Artwork seed={collectionTitle(item)} kind={item.kind} uri={item.kind === 'playlist' ? item.covers[0] : item.albumArtUri} />;
}

interface CollectionRowProps {
  item: Collection;
  onPress: (item: Collection) => void;
}

export function CollectionRow({ item, onPress }: CollectionRowProps) {
  const subtitle = item.kind === 'album' ? item.artist
    : item.kind === 'folder' ? item.folder : item.kind === 'artist' ? countLabel(item.albumCount, 'album') : null;
  return (
    <Pressable
      accessibilityRole="button"
      className="h-[72px] flex-row items-center gap-3 px-5 active:opacity-60"
      onPress={() => onPress(item)}
    >
      <CollectionCover item={item} />
      <View className="flex-1 gap-0.5">
        <Text className="text-base font-semibold text-slate-50" numberOfLines={1}>
          {collectionTitle(item)}
        </Text>
        <Text className="text-sm text-slate-400" numberOfLines={1}>
          {subtitle && `${subtitle} · `}{countLabel(item.trackCount, 'track')}
        </Text>
      </View>
      <Icon name="chevron-forward" size={18} className="text-slate-500" />
    </Pressable>
  );
}
