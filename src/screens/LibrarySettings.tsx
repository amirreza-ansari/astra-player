import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { FlashList } from '@shopify/flash-list';
import { useEffect, useState } from 'react';
import { Alert, Pressable, Switch, Text, View } from 'react-native';

import MediaStore from '../audio/NativeMediaStore';
import { Icon } from '../components/common/Icon';
import { exportBackup, mergeBackup, previewBackup, type Preview } from '../db/backup';
import { getFolders, includeFolder } from '../db/queries';
import { applyPendingEq, useDspStore } from '../store/useDspStore';
import { useLibraryStore } from '../store/useLibraryStore';
import type { MusicFolder } from '../types/library';
import type { LibraryStackParams } from '../types/navigation';
import { countLabel } from '../utils/library';

function summary(preview: Preview) {
  return `${countLabel(preview.playlists, 'playlist')} · ${preview.matched} matched · ${preview.missing} missing · ${preview.ambiguous} ambiguous`;
}

export function LibrarySettings({ navigation }: NativeStackScreenProps<LibraryStackParams, 'Settings'>) {
  const revision = useLibraryStore((state) => state.revision);
  const scanning = useLibraryStore((state) => state.status === 'scanning');
  const [folders, setFolders] = useState<MusicFolder[]>([]);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    getFolders().then((rows) => {
      if (active) { setFolders(rows); setFailed(false); }
    }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [revision]);

  async function run(action: () => Promise<void>, message: string) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch {
      Alert.alert(message);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!MediaStore) throw new Error('Android unavailable');
    const json = await exportBackup(useDspStore.getState().settings);
    if (await MediaStore.saveBackup(json)) Alert.alert('Backup saved');
  }

  async function open() {
    if (!MediaStore) throw new Error('Android unavailable');
    const json = await MediaStore.openBackup();
    if (json !== null) setPreview(await previewBackup(json));
  }

  async function restore() {
    if (!preview) return;
    const added = await mergeBackup(preview);
    setPreview(null);
    useLibraryStore.getState().refresh();
    const eq = await applyPendingEq().then(() => 'EQ restored.', () => 'EQ saved for retry on startup.');
    Alert.alert('Restore complete', `${summary(preview)}\n${added} playlist ${added === 1 ? 'entry' : 'entries'} added. ${eq}`);
  }

  return (
    <View className="flex-1 bg-canvas px-5">
      <View className="flex-row items-center gap-3 py-3">
        <Pressable accessibilityRole="button" accessibilityLabel="Back" className="-ml-3 p-3" onPress={navigation.goBack}>
          <Icon name="arrow-back" size={24} className="text-slate-50" />
        </Pressable>
        <Text className="shrink text-[29px] font-black tracking-tight text-white">Library settings</Text>
      </View>
      <FlashList
        data={folders}
        keyExtractor={(item) => item.folder}
        ListHeaderComponent={
          <View>
            <View className="gap-3 rounded-[28px] border border-white/10 bg-surface p-5">
              <Icon name="archive-outline" size={27} className="text-signal" />
              <Text className="text-xl font-bold tracking-tight text-white">{preview ? 'Restore preview' : 'Local backup'}</Text>
              <Text className="leading-5 text-slate-300">
                {preview ? summary(preview) + '\nMerge playlists and favorites, and apply the saved EQ. Missing and ambiguous tracks can be linked from their menus.'
                  : 'Save playlists, favorites and the current EQ as JSON. Music stays on this device.'}
              </Text>
              <View className="flex-row justify-between">
                <Pressable accessibilityRole="button" disabled={busy} className="py-3"
                  onPress={() => preview ? setPreview(null) : run(save, 'Couldn’t save the backup.')}>
                  <Text className="font-semibold text-slate-100">{preview ? 'Cancel' : 'Export backup'}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" disabled={busy} className="py-3"
                  onPress={() => preview ? run(restore, 'Restore failed. Preview the file again.')
                    : run(open, 'Couldn’t read a valid Astra backup (version 1, up to 16 MB).')}>
                  <Text className="font-semibold text-signal">{busy ? 'Working…' : preview ? 'Merge and restore' : 'Choose backup'}</Text>
                </Pressable>
              </View>
            </View>
            <View className="mt-7 flex-row items-center justify-between">
              <Text className="text-lg font-semibold text-slate-50">Music folders</Text>
              <Pressable accessibilityRole="button" disabled={busy || scanning} className="py-3" onPress={useLibraryStore.getState().scanDevice}>
                <Text className="font-semibold text-signal">{scanning ? 'Scanning…' : 'Scan device'}</Text>
              </Pressable>
            </View>
            <Text className="mb-3 leading-5 text-slate-400">Each switch controls only that folder. Subfolders have their own switches. Hidden tracks stay in playlists and favorites.</Text>
          </View>
        }
        ListEmptyComponent={<Text className="text-slate-300">{failed ? 'Couldn’t load folders.' : 'Scan your device to find music folders.'}</Text>}
        renderItem={({ item }) => (
          <View className="flex-row items-center gap-3 border-b border-slate-800 py-4">
            <View className="flex-1 gap-1">
              <Text className="text-base font-medium text-slate-100">{item.folder}</Text>
              <Text className="text-slate-400">{countLabel(item.trackCount, 'track')}{item.excluded ? ' · Excluded' : ''}</Text>
            </View>
            <Switch accessibilityLabel={item.folder} value={!item.excluded} disabled={busy}
              onValueChange={(include) => run(async () => {
                await includeFolder(item.folder, include);
                useLibraryStore.getState().refresh(true);
              }, 'Couldn’t change this folder.')} />
          </View>
        )}
      />
    </View>
  );
}
