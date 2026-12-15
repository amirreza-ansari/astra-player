import { Linking, Pressable, Text, TextInput, View } from 'react-native';

import { useLibraryStore } from '../../store/useLibraryStore';
import { Icon } from './Icon';

const tabs = ['Tracks', 'Albums', 'Artists', 'Playlists'] as const;
export type LibraryTab = typeof tabs[number];

interface LibraryHeaderProps {
  title?: string;
  onBack: () => void;
  onSettings: () => void;
  tab: LibraryTab;
  onSelect: (tab: LibraryTab) => void;
  search: string;
  onSearch: (text: string) => void;
}

export function LibraryHeader({ title, onBack, onSettings, tab, onSelect, search, onSearch }: LibraryHeaderProps) {
  const status = useLibraryStore((state) => state.status);
  const scanDevice = useLibraryStore((state) => state.scanDevice);
  const scanning = status === 'scanning';
  return (
    <View className="px-5 pt-3">
      <View className="mb-4 flex-row items-center gap-3">
        {title ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Back to library" className="-ml-3 p-3" onPress={onBack}>
            <Icon name="arrow-back" className="text-slate-50" size={24} />
          </Pressable>
        ) : (
          <View className="flex-row items-center gap-1">
            {[10, 20, 28, 16, 9].map((height, index) => (
              <View
                key={height}
                className={index < 3 ? 'w-1 rounded-full bg-signal' : 'w-1 rounded-full bg-overtone'}
                style={{ height }}
              />
            ))}
          </View>
        )}
        <Text accessibilityRole="header" numberOfLines={1} className="flex-1 text-3xl font-bold tracking-tight text-slate-50">
          {title ?? 'Library'}
        </Text>
        {!title && (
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
      <View className="h-12 flex-row items-center rounded-2xl border border-slate-800 bg-slate-900 pl-4">
        <Icon name="search" className="text-slate-400" size={20} />
        <TextInput
          accessibilityLabel="Search library"
          className="h-full flex-1 px-3 text-base text-slate-50 placeholder:text-slate-400"
          value={search}
          onChangeText={onSearch}
          autoCorrect={false}
          autoCapitalize="none"
          placeholder="Search tracks, artists, albums"
          returnKeyType="search"
        />
        {search.length > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" className="p-3" onPress={() => onSearch('')}>
            <Icon name="close-circle" className="text-slate-400" size={22} />
          </Pressable>
        )}
      </View>
      {!title && (
        <View className="mt-2 flex-row justify-between border-b border-slate-800">
          {tabs.map((name) => (
            <Pressable
              key={name}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === name }}
              className={tab === name ? 'border-b-2 border-signal py-3.5' : 'border-b-2 border-transparent py-3.5'}
              onPress={() => onSelect(name)}
            >
              <Text className={tab === name ? 'text-base font-semibold text-signal' : 'text-base font-medium text-slate-400'}>
                {name}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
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
