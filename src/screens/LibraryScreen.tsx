import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useEffect, useRef, useState } from 'react';
import { Alert, Modal, Pressable, Text, TextInput, View } from 'react-native';

import { Icon } from '../components/common/Icon';
import { LibraryHeader, type LibraryTab } from '../components/common/LibraryHeader';
import { CollectionRow, TrackRow } from '../components/common/LibraryRows';
import { PlaylistDialog } from '../components/common/PlaylistDialog';
import { RelinkDialog } from '../components/common/RelinkDialog';
import {
  getAlbums, getArtists, getPlaylists, getTracks, hasBpm, removeFromPlaylist,
  setFavorite, smartPlaylists, type BpmRange,
} from '../db/queries';
import { normalize } from '../db/search';
import { usePlayerStore } from '../store/usePlayerStore';
import { useLibraryStore } from '../store/useLibraryStore';
import type { Collection, SmartPlaylist, Track } from '../types/library';
import type { LibraryStackParams } from '../types/navigation';
import { collectionTitle, countLabel, formatDuration } from '../utils/library';

type Results = { kind: 'tracks'; rows: Track[] } | { kind: 'collections'; rows: Collection[] };
const collectionQueries = { Albums: getAlbums, Artists: getArtists, Playlists: getPlaylists };

async function searchLibrary(tab: LibraryTab, query: string, smartLists: SmartPlaylist[], collection?: Collection, range?: BpmRange): Promise<Results> {
  if (tab === 'Tracks') return { kind: 'tracks', rows: await getTracks(query, collection, range) };
  if (tab === 'Playlists') {
    const lists = await getPlaylists(query);
    const smart = smartLists.filter((list) => normalize(list.name).includes(normalize(query)));
    return { kind: 'collections', rows: [...smart, ...lists] };
  }
  return { kind: 'collections', rows: await collectionQueries[tab](query) };
}

function rowKey(item: Track | Collection) {
  if (!('kind' in item)) return item.id;
  if (item.kind === 'album') return JSON.stringify([item.album, item.artist]);
  return item.kind === 'artist' ? item.artist : item.id;
}

function emptyMessage(tab: LibraryTab, collection?: Collection) {
  if (collection?.kind === 'smart') return {
    favorites: 'Choose Add to favorites from a track’s menu.',
    recent: 'Scan your device to find recently added music.',
    most: 'Listen for 30 seconds or half a track, whichever comes first.',
    stale: 'No tracks are unplayed or older than 30 days since their last play.',
  }[collection.id];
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
  const [link, setLink] = useState<Track | null>(null);
  const [cached, setCached] = useState(false);
  const [smartLists, setSmartLists] = useState<SmartPlaylist[]>([]);
  const [filtering, setFiltering] = useState(false);
  const [minimum, setMinimum] = useState('');
  const [maximum, setMaximum] = useState('');
  const min = Number(minimum || 1);
  const max = Number(maximum || 999);
  const list = useRef<FlashListRef<Track | Collection>>(null);
  const query = search.trim();

  useEffect(() => {
    let active = true;
    if (tab === 'Playlists') {
      smartPlaylists().then((lists) => { if (active) setSmartLists(lists); }, () => { if (active) setResult('error'); });
    } else if (tab === 'Tracks') {
      hasBpm().then((value) => { if (active) setCached(value); }, () => { if (active) setCached(false); });
    }
    return () => { active = false; };
  }, [revision, tab]);

  useEffect(() => {
    let active = true;
    searchLibrary(tab, query, smartLists, collection, filtering && cached ? { min, max } : undefined).then(
      (items) => { if (active) setResult(items); },
      () => { if (active) setResult('error'); },
    );
    return () => { active = false; };
  }, [tab, query, smartLists, collection, revision, filtering, cached, min, max]);

  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [query]);

  const [menu, showMenu] = useState<Track | null>(null);
  const actions = [
    ...(menu?.unavailable ? [] : [
      { name: 'Play Next', run: (track: Track) => usePlayerStore.getState().enqueue(track, true) },
      { name: 'Add to Queue', run: (track: Track) => usePlayerStore.getState().enqueue(track, false) },
      { name: 'Add to playlist', run: (track: Track) => setDialog(track) },
    ]),
    ...(menu?.id.startsWith('pending:') ? [{ name: 'Link to local track', run: setLink }] : []),
    {
      name: menu?.favorite ? 'Remove from favorites' : 'Add to favorites',
      run: async (track: Track) => {
        try {
          await setFavorite(track.id, !track.favorite);
          useLibraryStore.getState().refresh();
        } catch {
          Alert.alert('Couldn’t update favorites.');
        }
      },
    },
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
        onSettings={() => navigation.navigate('Settings')}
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
        <Pressable accessibilityRole="button" className="p-5" onPress={() => useLibraryStore.getState().refresh()}>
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
            {tab === 'Tracks' && cached && (
              <Pressable accessibilityRole="button" className="justify-center py-3" onPress={() => setFiltering(!filtering)}>
                <Text className="font-semibold text-signal">{filtering ? 'Clear BPM filter' : 'Filter by BPM'}</Text>
              </Pressable>
            )}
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
          {tab === 'Tracks' && cached && filtering && (
            <View className="flex-row items-center gap-3 px-5 pb-3">
              <TextInput accessibilityLabel="Minimum BPM" keyboardType="number-pad" maxLength={3}
                className="h-12 flex-1 rounded-xl bg-slate-900 px-3 text-white placeholder:text-slate-400"
                placeholder="Min BPM" value={minimum} onChangeText={(value) => setMinimum(value.replace(/\D/g, ''))} />
              <TextInput accessibilityLabel="Maximum BPM" keyboardType="number-pad" maxLength={3}
                className="h-12 flex-1 rounded-xl bg-slate-900 px-3 text-white placeholder:text-slate-400"
                placeholder="Max BPM" value={maximum} onChangeText={(value) => setMaximum(value.replace(/\D/g, ''))} />
            </View>
          )}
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
                {scanning ? 'Scanning your device…' : tab === 'Tracks' && filtering && cached
                  ? 'No matches with a known BPM in this range.'
                  : query ? 'No matches. Try another search.' : emptyMessage(tab, collection)}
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
      {link && <RelinkDialog track={link} close={() => setLink(null)} />}
      {dialog && (
        <PlaylistDialog track={dialog === 'new' ? undefined : dialog} onClose={() => setDialog(null)} />
      )}
    </View>
  );
}
