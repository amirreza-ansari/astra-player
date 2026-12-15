import { FlashList } from '@shopify/flash-list';
import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { relink } from '../../db/backup';
import { getTracks } from '../../db/queries';
import { useLibraryStore } from '../../store/useLibraryStore';
import type { Track } from '../../types/library';
import { formatDuration } from '../../utils/library';

export function RelinkDialog({ track, close }: { track: Track; close: () => void }) {
  const [query, setQuery] = useState(track.title);
  const [tracks, setTracks] = useState<Track[]>([]);
  useEffect(() => {
    let active = true;
    getTracks(query).then((rows) => { if (active) setTracks(rows); },
      () => { if (active) Alert.alert('Couldn’t search the library.'); });
    return () => { active = false; };
  }, [query]);

  async function choose(id: string) {
    try {
      await relink(track.id, id);
      useLibraryStore.getState().refresh();
      close();
    } catch {
      Alert.alert('Couldn’t link this track.');
    }
  }

  return (
    <Modal onRequestClose={close}>
      <SafeAreaView className="flex-1 bg-canvas px-5">
        <View className="flex-row items-center justify-between py-4">
          <Text className="text-xl font-semibold text-white">Link in all playlists</Text>
          <Pressable onPress={close} className="p-3"><Text className="text-signal">Cancel</Text></Pressable>
        </View>
        <Text className="text-slate-300">{track.title} · {track.artist} · {track.album} · {formatDuration(track.duration)}</Text>
        <TextInput accessibilityLabel="Find local track" value={query} onChangeText={setQuery}
          className="my-4 h-12 rounded-xl bg-slate-900 px-4 text-base text-white" />
        <FlashList data={tracks} keyExtractor={(item) => item.id} keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Text className="text-slate-400">No matches. Try another search or scan your device.</Text>}
          renderItem={({ item }) => (
            <Pressable className="gap-1 py-3" onPress={() => choose(item.id)}>
              <Text className="font-semibold text-white">{item.title} · {formatDuration(item.duration)}</Text>
              <Text className="text-slate-300">{item.artist} · {item.album}</Text>
              <Text className="text-slate-400">{item.folder} · #{item.id}</Text>
            </Pressable>
          )} />
      </SafeAreaView>
    </Modal>
  );
}
