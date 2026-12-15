import { FlashList } from '@shopify/flash-list';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { metadata, type Candidate, type LyricsProvider, type Song } from '../audio/lyricsProvider';
import { LyricsAction } from '../components/player/LyricsEditor';
import { formatDuration } from '../utils/library';
import { hasTiming } from '../utils/lyricsParser';

export function LyricsSearch({ song, provider, onSelect }: {
  song: Song; provider: LyricsProvider; onSelect: (result: Candidate) => void;
}) {
  const [title, setTitle] = useState(metadata(song.title));
  const [artist, setArtist] = useState(metadata(song.artist));
  const [message, setMessage] = useState('Enter a title or artist, then choose a recording.');
  const [results, setResults] = useState<Candidate[]>([]);
  const current = useRef(0);

  useEffect(() => () => {
    current.current++;
    provider.cancel();
  }, [provider]);

  async function search() {
    const request = ++current.current;
    setResults([]);
    setMessage('Searching…');
    try {
      const rows = await provider.search(title, artist);
      if (request !== current.current) return;
      setResults(rows);
      setMessage(rows.length ? 'Choose a recording for this visit.' : 'No matches. Try another spelling.');
    } catch (error) {
      if (request === current.current) setMessage(error instanceof Error ? error.message : 'Search failed.');
    }
  }

  return (
    <View className="flex-1 gap-2 px-4">
      <Text className="text-xl font-bold text-white">Search {provider.name}</Text>
      <TextInput className="rounded-xl bg-white/10 p-3 text-white" accessibilityLabel="Title" placeholder="Title"
        returnKeyType="search" onSubmitEditing={search} value={title} maxLength={256} onChangeText={setTitle} />
      <TextInput className="rounded-xl bg-white/10 p-3 text-white" accessibilityLabel="Artist" placeholder="Artist"
        returnKeyType="search" onSubmitEditing={search} value={artist} maxLength={256} onChangeText={setArtist} />
      <LyricsAction label="Search" onPress={search} />
      <Text accessibilityLiveRegion="polite" className="text-slate-300">{message}</Text>
      <FlashList data={results} keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" onPress={() => onSelect(item)}
            className="gap-1 border-b border-white/10 py-4 active:opacity-60">
            <Text className="text-lg font-bold text-white">{item.title || 'Untitled'}</Text>
            <Text className="text-slate-200">{item.artist || 'Unknown artist'} · {item.album || 'Unknown album'}</Text>
            <Text className="text-slate-300">{item.duration ? formatDuration(item.duration) : '—'} · {
              item.instrumental ? 'Instrumental' : hasTiming(item.lines) ? 'Synced' : item.lines.length ? 'Plain' : 'No lyrics'
            }</Text>
          </Pressable>
        )} />
    </View>
  );
}
