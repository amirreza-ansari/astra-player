import { FlashList } from '@shopify/flash-list';
import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { addToPlaylist, createPlaylist, getPlaylists } from '../../db/queries';
import { useLibraryStore } from '../../store/useLibraryStore';
import type { Playlist, Track } from '../../types/library';
import { Icon } from './Icon';
import { CollectionRow } from './LibraryRows';

interface PlaylistDialogProps {
  track?: Track;
  onClose: () => void;
}

export function PlaylistDialog({ track, onClose }: PlaylistDialogProps) {
  const [name, setName] = useState('');
  const [lists, setLists] = useState<Playlist[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!track) return;
    let active = true;
    getPlaylists().then(
      (items) => { if (active) setLists(items); },
      () => { if (active) setError('Couldn’t load playlists.'); },
    );
    return () => { active = false; };
  }, [track]);

  async function save(playlist?: Playlist) {
    if (saving || (!playlist && !name.trim())) return;
    setSaving(true);
    try {
      if (playlist && track) await addToPlaylist(playlist.id, track.id);
      else await createPlaylist(name.trim(), track?.id);
      useLibraryStore.getState().refresh();
      onClose();
    } catch {
      setError('Couldn’t save the playlist. Please try again.');
      setSaving(false);
    }
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <SafeAreaView className="flex-1 justify-end bg-black/60">
        <Pressable className="absolute inset-0" accessibilityLabel="Dismiss" onPress={onClose} />
        <View className="rounded-t-[32px] border-t border-white/10 bg-surface pb-5 pt-5">
          <View className="flex-row items-center pl-5 pr-2">
            <Text className="flex-1 text-2xl font-bold tracking-tight text-white">
              {track ? 'Add to playlist' : 'New playlist'}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" className="p-3" onPress={onClose}>
              <Icon name="close" size={24} className="text-slate-300" />
            </Pressable>
          </View>
          {track && <Text numberOfLines={1} className="px-5 text-slate-400">{track.title}</Text>}
          <View className="mx-5 my-4 flex-row items-center gap-3">
            <TextInput
              accessibilityLabel="New playlist name"
              className="h-12 flex-1 rounded-xl bg-slate-800 px-4 text-base text-slate-50 placeholder:text-slate-400"
              value={name}
              placeholder="New playlist name"
              onChangeText={setName}
              onSubmitEditing={() => save()}
              maxLength={100}
              returnKeyType="done"
              autoFocus={!track}
            />
            <Pressable
              accessibilityRole="button"
              className="h-12 justify-center rounded-xl bg-signal px-4 disabled:opacity-50"
              onPress={() => save()}
              disabled={!name.trim() || saving}
            >
              <Text className="font-semibold text-canvas">Create</Text>
            </Pressable>
          </View>
          {error && <Text accessibilityRole="alert" className="px-5 text-slate-300">{error}</Text>}
          {lists.length > 0 && (
            <View style={{ height: Math.min(lists.length * 72, 216), flexShrink: 1 }}>
              <FlashList
                data={lists}
                keyExtractor={(item) => item.id}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item }) => (
                  <CollectionRow item={item} onPress={() => save(item)} />
                )}
              />
            </View>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}
