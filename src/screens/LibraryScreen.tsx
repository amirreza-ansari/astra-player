import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useEffect, useRef, useState } from 'react';
import { Alert, Modal, Pressable, Text, View } from 'react-native';

import { Icon } from '../components/common/Icon';
import { LibraryHeader, type LibraryTab } from '../components/common/LibraryHeader';
import { CollectionRow, TrackRow } from '../components/common/LibraryRows';
import { PlaylistDialog } from '../components/common/PlaylistDialog';
import { getAlbums, getArtists, getPlaylists, getTracks, removeFromPlaylist } from '../db/queries';
import { usePlayerStore } from '../store/usePlayerStore';
import { useLibraryStore } from '../store/useLibraryStore';
import type { Collection, Track } from '../types/library';
import type { LibraryStackParams } from '../types/navigation';
import { collectionTitle, countLabel, formatDuration } from '../utils/library';

type Results = { kind: 'tracks'; rows: Track[] } | { kind: 'collections'; rows: Collection[] };
const collectionQueries = { Albums: getAlbums, Artists: getArtists, Playlists: getPlaylists };

async function searchLibrary(tab: LibraryTab, query: string, collection?: Collection): Promise<Results> {
  if (tab === 'Tracks') return { kind: 'tracks', rows: await getTracks(query, collection) };
  return { kind: 'collections', rows: await collectionQueries[tab](query) };
}

function rowKey(item: Track | Collection) {
  if (!('kind' in item)) return item.id;
  if (item.kind === 'album') return JSON.stringify([item.album, item.artist]);
  return item.kind === 'artist' ? item.artist : item.id;
}

function emptyMessage(tab: LibraryTab, collection?: Collection) {
  if (tab === 'Playlists') return 'Create your first playlist or add a song from its three-dot menu.';
  if (collection?.kind === 'playlist') return 'Use the three-dot menu on a track to add it to this playlist.';
  if (collection) return 'No tracks left in this collection.';
  return 'Scan your device to find music. Clips shorter than 15 seconds are skipped.';
}

type LibraryProps = NativeStackScreenProps<LibraryStackParams, keyof LibraryStackParams>;

export function LibraryScreen({ navigation, route }: LibraryProps) {
  const collection = route.params;
  const revision = useLibraryStore((state) => state.revision);
  const scanning = useLibraryStore((state) => state.status === 'scanning');
  const [tab, setTab] = useState<LibraryTab>('Tracks');
  const [search, setSearch] = useState('');
  const [result, setResult] = useState<Results | 'error' | null>(null);
  const [dialog, setDialog] = useState<Track | 'new' | null>(null);
  const list = useRef<FlashListRef<Track | Collection>>(null);
  const query = search.trim();

  useEffect(() => {
    let active = true;
    searchLibrary(tab, query, collection).then(
      (items) => { if (active) setResult(items); },
      () => { if (active) setResult('error'); },
    );
    return () => { active = false; };
  }, [tab, query, collection, revision]);

  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [query]);

  const [menu, showMenu] = useState<Track | null>(null);
  const actions = [
    { name: 'Play Next', run: (track: Track) => usePlayerStore.getState().enqueue(track, true) },
    { name: 'Add to Queue', run: (track: Track) => usePlayerStore.getState().enqueue(track, false) },
    { name: 'Add to playlist', run: (track: Track) => setDialog(track) },
    ...(collection?.kind === 'playlist' ? [{
      name: 'Remove from playlist',
      run: async (track: Track) => {
        try {
          await removeFromPlaylist(collection.id, track.id);
          useLibraryStore.getState().refresh();
        } catch {
          Alert.alert('Couldn’t remove this track. Please try again.');
        }
      },
    }] : []),
  ];

  return (
    <View className="flex-1 bg-canvas">
      <LibraryHeader
        title={collection && collectionTitle(collection)}
        onBack={navigation.goBack}
        tab={tab}
        onSelect={(next) => {
          if (tab === next) return;
          setResult(null);
          setTab(next);
        }}
        search={search}
        onSearch={setSearch}
      />
      {result === 'error' ? (
        <Pressable accessibilityRole="button" className="p-5" onPress={useLibraryStore.getState().refresh}>
          <Text accessibilityRole="alert" className="text-slate-300">Couldn’t load the library. Tap to retry.</Text>
        </Pressable>
      ) : !result ? (
        <Text className="p-5 text-slate-400">Loading…</Text>
      ) : (
        <>
          <View className="h-12 flex-row items-center justify-between px-5">
            <Text accessibilityLiveRegion="polite" className="text-sm font-medium text-slate-400">
              {countLabel(result.rows.length, tab.toLowerCase().slice(0, -1))}
            </Text>
            {tab === 'Playlists' && (
              <Pressable
                accessibilityRole="button"
                className="h-full flex-row items-center gap-1"
                onPress={() => setDialog('new')}
              >
                <Icon name="add" size={18} className="text-signal" />
                <Text className="font-semibold text-signal">New playlist</Text>
              </Pressable>
            )}
          </View>
          <FlashList<Track | Collection>
            ref={list}
            data={result.rows}
            keyExtractor={rowKey}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            maintainVisibleContentPosition={{ disabled: true }}
            renderItem={({ index }) => result.kind === 'tracks' ? (
              <TrackRow tracks={result.rows} index={index} onMenu={showMenu} />
            ) : (
              <CollectionRow item={result.rows[index]} onPress={(item) => navigation.navigate('Collection', item)} />
            )}
            ListEmptyComponent={
              <Text className="px-5 pt-2 text-base leading-6 text-slate-400">
                {scanning ? 'Scanning your device…' : query ? 'No matches. Try another search.' : emptyMessage(tab, collection)}
              </Text>
            }
          />
        </>
      )}
      {menu && (
        <Modal transparent animationType="fade" onRequestClose={() => showMenu(null)}>
          <View className="flex-1 justify-end bg-black/60">
            <Pressable className="absolute inset-0" accessibilityLabel="Dismiss" onPress={() => showMenu(null)} />
            <View className="rounded-t-3xl bg-slate-900 px-6 pb-10 pt-6">
              <Text className="text-lg font-bold text-white" numberOfLines={1}>{menu.title}</Text>
              <Text className="mb-3 text-slate-400">{menu.artist} · {formatDuration(menu.duration)}{menu.bpm ? ' · ' + menu.bpm + ' BPM' : ''}</Text>
              {actions.map(({ name, run }) => (
                <Pressable accessibilityRole="button" key={name} className="justify-center py-4" onPress={() => {
                  showMenu(null);
                  void run(menu);
                }}>
                  <Text className="text-base font-semibold text-white">{name}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </Modal>
      )}
      {dialog && (
        <PlaylistDialog track={dialog === 'new' ? undefined : dialog} onClose={() => setDialog(null)} />
      )}
    </View>
  );
}
