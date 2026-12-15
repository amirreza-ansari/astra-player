import { FlashList } from '@shopify/flash-list';
import { useMemo, useRef, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';

import MediaStore from '../../audio/NativeMediaStore';
import Playback, { type SessionEntry } from '../../audio/NativePlayback';
import { lyricsKey, saveLyrics } from '../../db/lyrics';
import { readLrc, timestamp, writeLrc, type LyricLine } from '../../utils/lyricsParser';

export function LyricsAction({ label, onPress, disabled = false }: {
  label: string; onPress: () => void; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" className="rounded-xl bg-white/10 px-3 py-3 active:opacity-60"
      disabled={disabled} style={{ opacity: disabled ? 0.45 : 1 }} onPress={onPress}>
      <Text className="text-center font-semibold text-white">{label}</Text>
    </Pressable>
  );
}

export function LyricsEditor({ track, initial, onApply, onPreview, onDraft }: {
  track: SessionEntry; initial: string; onApply: (source: string) => void;
  onPreview: (lines: LyricLine[], text: string) => void;
  onDraft: (text: string) => void;
}) {
  const [source, setSource] = useState(initial);
  const [timing, setTiming] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const { lines, invalid } = useMemo(() => readLrc(source, track.duration), [source, track.duration]);

  function change(value: string) {
    generation.current++;
    setSource(value);
    setMessage('');
  }

  function update(index: number, timeMs: number) {
    setSource(previous => {
      const edited = readLrc(previous, track.duration).lines;
      if (!edited[index]) return previous;
      edited[index].timeMs = Math.min(track.duration - 1, timeMs);
      return writeLrc(edited);
    });
    setMessage('');
  }

  async function capture(index: number) {
    const revision = generation.current;
    try {
      const position = await Playback.lyricsPosition(track.entryId);
      if (revision === generation.current) update(index, position);
    } catch {
      setMessage('Could not read this song’s position.');
    }
  }

  async function pick() {
    try {
      const result = await MediaStore?.openLrc();
      if (result === null) return;
      if (!result || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(result)
        || !readLrc(result, track.duration).lines.length) throw new Error();
      const load = () => { change(result.replace(/^\uFEFF/, '')); setTiming(false); };
      if (!source) load();
      else Alert.alert('Replace editor text?', 'Saved lyrics stay unchanged until you save or apply.', [
        { text: 'Cancel', style: 'cancel' }, { text: 'Import', onPress: load },
      ]);
    } catch {
      setMessage('Choose a UTF-8 lyrics file up to 1 MiB with at least one line.');
    }
  }

  async function save(action: 'draft' | 'apply' | 'export') {
    setBusy(true);
    try {
      if (action === 'export') {
        if (!MediaStore) throw new Error();
        if (await MediaStore.saveLrc(writeLrc(lines))) setMessage('Exported a new .lrc file.');
      } else {
        await saveLyrics(lyricsKey(track), source, action === 'apply');
        if (action === 'apply') onApply(source);
        else { onDraft(source); setMessage('Draft saved on this device.'); }
      }
    } catch {
      setMessage('Could not save lyrics. Check storage and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View className="flex-1 gap-3 px-4 pb-2">
      <View className="flex-row flex-wrap gap-2">
        <LyricsAction label={timing ? 'Edit text' : 'Time lines'} disabled={!timing && !lines.length}
          onPress={() => setTiming(!timing)} />
        <LyricsAction label="Import .lrc" onPress={pick} />
        <LyricsAction label="Export .lrc" disabled={busy || !lines.length || !!invalid.length}
          onPress={() => save('export')} />
      </View>
      {!!invalid.length && <Text accessibilityRole="alert" className="text-white">
        Invalid or out-of-range timestamps on rows {invalid.slice(0, 8).join(', ')}. Fix or remove them before export.
      </Text>}
      {timing ? <>
        <Text className="text-slate-300">Tap the words as you hear them. Adjust by 0.1 seconds.</Text>
        <FlashList data={lines} keyExtractor={(_, index) => String(index)}
          renderItem={({ item, index }) => (
            <View className="border-b border-white/10 py-1">
              <Pressable accessibilityRole="button" onPress={() => capture(index)} className="py-3">
                <Text className="text-lg text-white" style={{ writingDirection: 'auto' }}>{item.text}</Text>
              </Pressable>
              {item.timeMs >= 0 && <View className="flex-row items-center gap-2">
                <Text className="flex-1 font-mono text-slate-300">{timestamp(item.timeMs)}</Text>
                <LyricsAction label="−0.1" onPress={() => update(index, Math.max(0, item.timeMs - 100))} />
                <LyricsAction label="+0.1" onPress={() => update(index, item.timeMs + 100)} />
                <LyricsAction label="Clear" onPress={() => update(index, -1)} />
              </View>}
            </View>
          )} />
      </> : <>
        <Text className="text-slate-300">Type or paste one line per verse. Timing is optional.</Text>
        <TextInput multiline accessibilityLabel="Lyrics text" className="flex-1 rounded-2xl bg-white/10 p-4 text-lg text-white"
          textAlignVertical="top" style={{ writingDirection: 'auto', textAlign: 'auto' }}
          editable={!busy} value={source} onChangeText={change} />
      </>}
      {!!message && <Text accessibilityLiveRegion="polite" className="text-slate-200">{message}</Text>}
      <View className="flex-row flex-wrap gap-2">
        <LyricsAction label="Save draft" disabled={busy} onPress={() => save('draft')} />
        <LyricsAction label="Preview" disabled={!lines.length} onPress={() => onPreview(lines, source)} />
        <LyricsAction label="Use lyrics" disabled={busy || !lines.length || !!invalid.length} onPress={() => save('apply')} />
      </View>
    </View>
  );
}
