import { useCallback, useEffect, useState } from 'react';
import { AppState, Modal, PermissionsAndroid, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RepeatMode } from 'react-native-track-player';

import type { PlayerArtwork } from '../audio/NativeMediaStore';
import { Icon } from '../components/common/Icon';
import { AmbientBackground } from '../components/player/AmbientBackground';
import { Marquee } from '../components/player/Marquee';
import { OutputIndicator } from '../components/player/OutputIndicator';
import { PitchTempoModal } from '../components/player/PitchTempoModal';
import { PlayPause } from '../components/player/PlaybackControls';
import { ScrubBar } from '../components/player/ScrubBar';
import { AudioVisualizer } from '../components/visualizer/AudioVisualizer';
import { OrbitalCover } from '../components/player/OrbitalCover';
import { useDspStore } from '../store/useDspStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { PlaybackPanel } from '../components/player/PlaybackPanel';
import { LyricsScreen } from './LyricsScreen';
import { EqualizerScreen } from './EqualizerScreen';

interface PlayerProps {
  palette?: PlayerArtwork | null;
  cover?: string;
  onMinimize: () => void;
}

function Transport() {
  const shuffle = usePlayerStore((state) => state.shuffle);
  const repeat = usePlayerStore((state) => state.repeat);
  const { toggleShuffle, toggleRepeat, skipToNext, skipToPrevious } = usePlayerStore.getState();

  return (
    <View className="mt-4 flex-row items-center justify-between">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Shuffle"
        accessibilityState={{ selected: shuffle }}
        onPress={toggleShuffle}
        className="h-12 w-12 items-center justify-center active:opacity-60"
      >
        <Icon name="shuffle" size={23} className={shuffle ? 'text-signal' : 'text-slate-400'} />
        {shuffle && <View className="absolute bottom-0 h-1 w-1 rounded-full bg-signal" />}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Previous track"
        onPress={skipToPrevious}
        className="h-12 w-12 items-center justify-center active:opacity-60"
      >
        <Icon name="play-skip-back" size={28} className="text-white" />
      </Pressable>
      <PlayPause large />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Next track"
        onPress={skipToNext}
        className="h-12 w-12 items-center justify-center active:opacity-60"
      >
        <Icon name="play-skip-forward" size={28} className="text-white" />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={repeat === RepeatMode.Track ? 'Repeat one' : repeat === RepeatMode.Queue ? 'Repeat queue' : 'Repeat off'}
        accessibilityState={{ selected: repeat !== RepeatMode.Off }}
        onPress={toggleRepeat}
        className="h-12 w-12 items-center justify-center active:opacity-60"
      >
        <Icon name="repeat" size={23} className={repeat === RepeatMode.Off ? 'text-slate-400' : 'text-signal'} />
        {repeat === RepeatMode.Track && <Text className="absolute right-0 top-0 text-xs font-bold text-signal">1</Text>}
        {repeat !== RepeatMode.Off && <View className="absolute bottom-0 h-1 w-1 rounded-full bg-signal" />}
      </Pressable>
    </View>
  );
}

export function PlayerScreen({ palette, cover, onMinimize }: PlayerProps) {
  const track = usePlayerStore((state) => state.currentTrack);
  const error = usePlayerStore((state) => state.error);
  const playing = usePlayerStore((state) => state.isPlaying);
  const reducedMotion = useReducedMotion();
  const { height, fontScale } = useWindowDimensions();
  const compact = height < 700 || fontScale > 1.3;
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => listener.remove();
  }, []);
  const [panel, setPanel] = useState<'Queue' | 'Sleep timer' | 'Playback settings' | 'Lyrics'>();
  const [tools, setTools] = useState<'Sound' | 'More'>();
  const [practice, setPractice] = useState(false);
  const session = usePlayerStore((state) => state.session);
  const command = usePlayerStore.getState().command;
  const [size, setSize] = useState(0);
  const [visualizer, setVisualizer] = useState(false);
  const [captureError, setCaptureError] = useState<string>();
  const [requesting, setRequesting] = useState(false);
  const [pitchTempo, setPitchTempo] = useState(false);
  const tuned = useDspStore(({ tuning }) => tuning.vinyl || tuning.speed !== 1 || tuning.semitones !== 0);
  const [equalizer, setEqualizer] = useState(false);
  const effectsEnabled = useDspStore((state) => state.settings.enabled && !!state.capabilities &&
    (state.capabilities.bands.length > 0 || state.capabilities.bassBoost || state.capabilities.virtualizer));
  const [failedCover, setFailedCover] = useState<string>();
  const hasCover = !!cover && cover !== failedCover;
  const captureFailed = useCallback((reason: string) => {
    setVisualizer(false);
    setCaptureError(reason);
  }, []);

  async function toggleVisualizer() {
    setCaptureError(undefined);
    if (visualizer) {
      setVisualizer(false);
      return;
    }
    setRequesting(true);
    try {
      const permission = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;
      if (!await PermissionsAndroid.check(permission)) {
        const result = await PermissionsAndroid.request(permission, {
          title: 'Enable music visualization',
          message: 'Android requires microphone permission to visualize this player’s audio. Nothing is saved or sent.',
          buttonPositive: 'Continue',
          buttonNegative: 'Cancel',
        });
        if (result !== PermissionsAndroid.RESULTS.GRANTED) {
          captureFailed(result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN
            ? 'Allow microphone access in app settings to use the visualizer.'
            : 'Audio permission is needed for visualization.');
          return;
        }
      }
      setVisualizer(true);
    } catch {
      captureFailed('Couldn’t request audio permission.');
    } finally {
      setRequesting(false);
    }
  }
  if (!track) return null;

  return (
    <View className="flex-1 bg-canvas">
      <AmbientBackground palette={palette} />
      <SafeAreaView className="flex-1 items-center">
        <View className={compact ? 'w-full max-w-[500px] flex-1 px-4' : 'w-full max-w-[500px] flex-1 px-6 pb-3'}>
          <View className="mb-1 mt-2 h-1 w-10 self-center rounded-full bg-white/30" />
          <View className="-mx-2 flex-row items-center">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Minimize player"
              onPress={onMinimize}
              className="p-3 active:opacity-60"
            >
              <Icon name="chevron-down" size={25} className="text-white" />
            </Pressable>
            <View className="flex-1 items-center gap-0.5">
              <Text className="text-xs font-bold uppercase tracking-[2px] text-white">Now playing</Text>
              <Text numberOfLines={1} className="text-sm text-slate-300">{track.album}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={visualizer ? 'Hide visualizer' : 'Show visualizer'}
              accessibilityState={{ selected: visualizer }}
              disabled={requesting}
              className="p-3 active:opacity-60"
              onPress={toggleVisualizer}
            >
              <Icon
                name={visualizer ? 'image-outline' : 'pulse'}
                size={25}
                className={visualizer ? 'text-signal' : 'text-white'}
              />
            </Pressable>
          </View>
          <View
            className="my-2 flex-1 items-center justify-center"
            onLayout={({ nativeEvent: { layout } }) => setSize(Math.min(layout.width, layout.height))}
          >
            {size > 0 && (visualizer ? (
              <AudioVisualizer
                size={size}
                playing={foreground && playing && !pitchTempo && !equalizer && !panel && !tools}
                palette={palette}
                cover={hasCover ? cover : undefined}
                onCoverError={() => setFailedCover(cover)}
                onError={captureFailed}
              />
            ) : (
              <OrbitalCover key={track.entryId} size={size} duration={track.duration} title={track.title}
                cover={hasCover ? cover : undefined} palette={palette}
                paused={!foreground || reducedMotion || !playing || pitchTempo || equalizer || !!panel || !!tools} />
            ))}
          </View>
          {(error || captureError) && (
            <Text accessibilityRole="alert" className="pb-2 text-center text-slate-300">{error || captureError}</Text>
          )}
          <View className="mb-2 gap-1">
            <Marquee title text={track.title} />
            <Marquee text={track.artist} />
          </View>
          {practice && (
            <View className="flex-row items-center justify-around">
              {(['setA', 'setB', 'clear'] as const).map((action, index) => (
                <Pressable key={action} accessibilityRole="button" className="p-3"
                  onPress={() => command(action, 0, false, track.entryId)}>
                  <Text className="font-semibold text-signal">{['Set A', 'Set B', 'Clear loop'][index]}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <ScrubBar key={track.entryId} trackId={track.entryId} duration={track.duration} />
          <Transport />
          <View className="mb-1 mt-2 flex-row items-center rounded-3xl border border-white/10 bg-white/5" style={{ paddingVertical: compact ? 0 : 8 }}>
            {(['Lyrics', 'Queue', 'Sound', 'More'] as const).map((name, index) => {
              const highlighted = name === 'Sound' ? tuned || effectsEnabled :
                name === 'More' && (practice || !!session?.timer || (session?.startMs ?? -1) >= 0);
              return <Pressable key={name} accessibilityRole="button" accessibilityLabel={name}
                onPress={() => name === 'Lyrics' || name === 'Queue' ? setPanel(name) : setTools(name)}
                className="min-h-12 flex-1 items-center justify-center gap-1">
                <Icon name={(['mic-outline', 'list-outline', 'options-outline', 'ellipsis-horizontal'] as const)[index]}
                  size={21} className={highlighted ? 'text-signal' : 'text-slate-200'} />
                <Text maxFontSizeMultiplier={1.3} className={highlighted ? 'text-xs font-bold text-signal' : 'text-xs font-semibold text-slate-300'}>{name}</Text>
              </Pressable>;
            })}
          </View>
          <OutputIndicator />
        </View>
      </SafeAreaView>
      {tools && <Modal transparent animationType="fade" onRequestClose={() => setTools(undefined)}>
        <SafeAreaView className="flex-1 justify-end bg-black/60">
          <Pressable className="absolute inset-0" accessibilityLabel="Dismiss" onPress={() => setTools(undefined)} />
          <View className="rounded-t-[32px] border-t border-white/10 bg-surface px-6 pb-7 pt-5">
            <Text className="mb-3 text-2xl font-bold tracking-tight text-white">{tools}</Text>
            {(tools === 'Sound' ? [
              { name: 'Equalizer', detail: effectsEnabled ? 'On' : 'Off', action: () => setEqualizer(true) },
              { name: 'Pitch & tempo', detail: tuned ? 'Adjusted' : 'Original', action: () => setPitchTempo(true) },
            ] : [
              { name: 'Sleep timer', detail: session?.timer ? 'Active' : 'Off', action: () => setPanel('Sleep timer') },
              { name: 'A–B practice loop', detail: practice ? 'Hide controls' : 'Show controls', action: () => setPractice(!practice) },
              { name: 'Playback settings', detail: 'Crossfade · ReplayGain', action: () => setPanel('Playback settings') },
            ]).map(item => (
              <Pressable key={item.name} accessibilityRole="button" className="min-h-16 flex-row items-center gap-3 border-b border-white/10"
                onPress={() => { setTools(undefined); item.action(); }}>
                <Text className="flex-1 text-base font-semibold text-white">{item.name}</Text>
                <Text className="shrink text-sm text-signal">{item.detail}</Text>
                <Icon name="chevron-forward" size={17} className="text-quiet" />
              </Pressable>
            ))}
          </View>
        </SafeAreaView>
      </Modal>}
      {panel === 'Lyrics' ? <LyricsScreen palette={palette} onClose={() => setPanel(undefined)} />
        : panel && <PlaybackPanel panel={panel} close={() => setPanel(undefined)} />}
      {equalizer && <EqualizerScreen palette={palette} onClose={() => setEqualizer(false)} />}
      {pitchTempo && <PitchTempoModal palette={palette} onClose={() => setPitchTempo(false)} />}
    </View>
  );
}
