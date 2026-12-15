import { FlashList } from '@shopify/flash-list';
import { Linking, Pressable, Text, TextInput, View } from 'react-native';

import { useLibraryStore } from '../../store/useLibraryStore';
import { Icon } from './Icon';

const tabs = ['Tracks', 'Albums', 'Artists', 'Playlists', 'Folders'] as const;
export type LibraryTab = typeof tabs[number] | 'All';

interface LibraryHeaderProps {
  title?: string;
  searching: boolean;
  onBack: () => void;
  onSettings: () => void;
  tab: LibraryTab;
  onSelect: (tab: LibraryTab) => void;
  search: string;
  onSearch: (text: string) => void;
}

export function LibraryHeader({ title, searching, onBack, onSettings, tab, onSelect, search, onSearch }: LibraryHeaderProps) {
  const status = useLibraryStore((state) => state.status);
  const scanDevice = useLibraryStore((state) => state.scanDevice);
  const scanning = status === 'scanning';
  return (
    <View className="px-5 pt-3">
      <View className="mb-3 flex-row items-center gap-3">
        {title && (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" className="-ml-3 p-3" onPress={onBack}>
            <Icon name="arrow-back" className="text-slate-50" size={24} />
          </Pressable>
        )}
        <Text accessibilityRole="header" numberOfLines={1} className="flex-1 text-[33px] font-black tracking-tight text-slate-50">
          {title ?? (searching ? 'Search' : 'Library')}
        </Text>
        {!title && !searching && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: scanning, busy: scanning }}
            className="h-12 flex-row items-center gap-2 rounded-full bg-slate-900 px-4 active:opacity-60"
            disabled={scanning}
            onPress={scanDevice}
          >
            <Icon name="scan-outline" className="text-signal" size={18} />
            <Text className="font-semibold text-signal">{scanning ? 'Scanning…' : 'Scan'}</Text>
          </Pressable>
        )}
        {!title && (
          <Pressable accessibilityRole="button" accessibilityLabel="Library settings" className="p-2" onPress={onSettings}>
            <Icon name="settings-outline" size={23} className="text-slate-300" />
          </Pressable>
        )}
      </View>
      {(searching || title) && <View className="h-12 flex-row items-center rounded-2xl border border-slate-800 bg-slate-900 pl-4">
        <Icon name="search" className="text-slate-400" size={20} />
        <TextInput
          autoFocus={searching}
          accessibilityLabel="Search library"
          className="h-full flex-1 px-3 text-base text-slate-50 placeholder:text-slate-400"
          value={search}
          onChangeText={onSearch}
          autoCorrect={false}
          autoCapitalize="none"
          placeholder={title ? "Search this collection" : "Songs, albums, artists, playlists"}
          returnKeyType="search"
        />
        {search.length > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" className="p-3" onPress={() => onSearch('')}>
            <Icon name="close-circle" className="text-slate-400" size={22} />
          </Pressable>
        )}
      </View>}
      {!title && <View className="-mx-5 mt-2 h-14">
        <FlashList horizontal data={searching ? ['All' as const, ...tabs] : [...tabs]} showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 20 }} keyExtractor={item => item}
          renderItem={({ item }) => (
            <Pressable accessibilityRole="tab" accessibilityState={{ selected: tab === item }}
              className={tab === item ? 'mr-2 h-12 justify-center rounded-full bg-signal px-4' : 'mr-2 h-12 justify-center rounded-full bg-surface px-4'}
              onPress={() => onSelect(item)}>
              <Text className={tab === item ? 'font-bold text-canvas' : 'font-medium text-slate-300'}>{item}</Text>
            </Pressable>
          )} />
      </View>}
      {(status === 'denied' || status === 'blocked') && (
        <View className="pt-3">
          <Text accessibilityRole="alert" className="text-slate-300">Allow audio access to scan your device.</Text>
          {status === 'blocked' && (
            <Pressable accessibilityRole="button" className="self-start py-3" onPress={Linking.openSettings}>
              <Text className="font-semibold text-signal">Open app settings</Text>
            </Pressable>
          )}
        </View>
      )}
      {status === 'error' && (
        <Text accessibilityRole="alert" className="pt-3 text-slate-300">Couldn’t scan your library. Please try again.</Text>
      )}
    </View>
  );
}
