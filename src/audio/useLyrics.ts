import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

import { clearOverride, lyricsKey, userLyrics } from '../db/lyrics';
import { usePlayerStore } from '../store/usePlayerStore';
import { hasTiming, localLyrics, readLrc, type LyricLine } from '../utils/lyricsParser';
import Playback, { type SessionEntry } from './NativePlayback';
import { lrclib, type Candidate } from './lyricsProvider';

const client = Playback.lyricsClient();
const provider = client ? lrclib(client) : undefined;
const preferences = () => createMMKV({ id: 'astra.lyrics' });

function consent() {
  try { return provider && preferences().getBoolean('online'); }
  catch { return undefined; }
}

interface Local {
  draft?: string;
  selected?: string;
  lines: LyricLine[];
}

export function useLyrics(track: SessionEntry, reading: boolean) {
  const [enabled, setEnabled] = useState(consent);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [revision, setRevision] = useState(0);
  const [local, setLocal] = useState<Local>();
  const [result, setResult] = useState<Candidate | null>();
  const [status, setStatus] = useState('');
  const [warning, setWarning] = useState('');
  const key = lyricsKey(track);
  const online = enabled && foreground ? provider : undefined;
  const selected = useMemo(() => local?.selected ? readLrc(local.selected, track.duration).lines : [],
    [local?.selected, track.duration]);
  const files = local?.lines ?? [];
  const authored = hasTiming(selected) || (!hasTiming(files) && selected.length) ? selected : files;
  const timed = hasTiming(authored);
  const remote = online && !timed && result?.lines.length && (!authored.length || hasTiming(result.lines))
    ? result.lines : undefined;

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') provider?.cancel();
      setForeground(state === 'active');
    });
    return () => { subscription.remove(); provider?.cancel(); };
  }, []);

  useEffect(() => {
    let live = true;
    setLocal(undefined);
    Promise.allSettled([userLyrics(key), Playback.lyrics(track.uri)]).then(([saved, files]) => {
      if (!live) return;
      const tags = files.status === 'fulfilled' ? files.value : undefined;
      if (saved.status === 'rejected') setWarning('Could not read saved lyrics.');
      if (files.status === 'rejected') setWarning('Could not read local tags.');
      setLocal({
        ...(saved.status === 'fulfilled' ? saved.value : {}),
        lines: localLyrics(tags?.embedded ?? null, tags?.sidecar ?? null, track.duration),
      });
    });
    return () => { live = false; };
  }, [key, track.uri, track.duration, revision]);

  useEffect(() => {
    if (!online || !reading || !local || timed || result !== undefined) return;
    let live = true;
    const current = () => live && AppState.currentState === 'active'
      && usePlayerStore.getState().currentTrack?.entryId === track.entryId;
    const settle = (match: Candidate | null, message: string) => {
      if (current()) { setResult(match); setStatus(message); }
    };
    const delay = setTimeout(() => {
      if (!current()) return;
      setStatus('Finding lyrics…');
      online.lookup(track).then(match => settle(match, match?.instrumental ? 'Instrumental · ' + online.name
        : !match?.lines.length ? 'No match found.' : ''),
      (error: unknown) => settle(null, error instanceof Error ? error.message : 'Lookup failed.'));
    }, 300);
    return () => { live = false; clearTimeout(delay); online.cancel(); };
  }, [online, reading, local, timed, result, track]);

  function reset() {
    provider?.clear();
    setResult(undefined);
    setStatus('');
  }

  function choose(value: boolean) {
    reset();
    setEnabled(value);
    try { preferences().set('online', value); }
    catch { setWarning('Could not save your lookup preference.'); }
  }

  async function remove() {
    try {
      await clearOverride(key);
      setLocal(previous => previous && { ...previous, selected: undefined });
    } catch { setWarning('Could not remove the override.'); }
  }

  async function folder() {
    try {
      if (await Playback.chooseFolder()) {
        setLocal(undefined);
        setRevision(previous => previous + 1);
      }
    } catch { setWarning('Could not open the folder.'); }
  }

  return {
    available: !!provider, enabled, online, choose, reset, folder, remove, local, authored, timed, warning,
    lines: remote ?? authored,
    label: remote ? 'Lyrics · ' + online?.name : authored === selected ? 'My lyrics' : '',
    status: online && !timed ? status : '',
    editorSource: local?.draft ?? local?.selected,
    clear() {
      reset();
      setResult(null);
      setStatus('Lookup data cleared.');
    },
    draft(text: string) {
      setLocal(previous => previous && { ...previous, draft: text });
    },
    apply(source: string) {
      setResult(undefined);
      setStatus('');
      setLocal(previous => previous && { ...previous, selected: source, draft: source });
    },
    select(match: Candidate) {
      setResult(match);
      setStatus(match.instrumental ? 'Instrumental · ' + online?.name : !match.lines.length ? 'No lyrics available.' : '');
    },
  };
}
