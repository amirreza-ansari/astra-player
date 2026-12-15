import { useCallback, useState } from 'react';
import { Image, PermissionsAndroid, Pressable, Text, View } from 'react-native';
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
import { PulseOrb } from '../components/visualizer/PulseOrb';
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
  const [panel, setPanel] = useState<'Queue' | 'Sleep timer' | 'Playback settings' | 'Lyrics'>();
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
        <View className="w-full max-w-[500px] flex-1 px-6 pb-3">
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
            className="my-4 flex-1 items-center justify-center"
            onLayout={({ nativeEvent: { layout } }) => setSize(Math.min(layout.width, layout.height))}
          >
            {size > 0 && (visualizer ? (
              <AudioVisualizer
                size={size}
                playing={playing && !pitchTempo && !equalizer && !panel}
                palette={palette}
                cover={hasCover ? cover : undefined}
                onCoverError={() => setFailedCover(cover)}
                onError={captureFailed}
              />
            ) : !hasCover ? (
              <PulseOrb size={size} paused={reducedMotion || !playing || pitchTempo || equalizer || !!panel} />
            ) : (
              <View
                className="overflow-hidden rounded-2xl bg-canvas shadow-2xl"
                style={{ width: size, height: size }}
              >
                <Image
                  key={cover}
                  source={{ uri: cover }}
                  accessibilityLabel={`Album cover for ${track.album}`}
                  className="h-full w-full"
                  resizeMethod="resize"
                  resizeMode="cover"
                  onError={() => setFailedCover(cover)}
                />
                <View className="absolute inset-0 rounded-2xl border border-white/10" />
              </View>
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
          <View className="mt-2 flex-row items-center justify-between">
            {(['Lyrics', 'Queue', 'Sleep timer', 'Playback settings'] as const).map((name, index) => (
              <Pressable accessibilityRole="button" accessibilityLabel={name} key={name} onPress={() => setPanel(name)}
                className="h-12 w-12 items-center justify-center">
                <Icon name={(['mic-outline', 'list', 'moon-outline', 'settings-outline'] as const)[index]}
                  size={22} className={name === 'Sleep timer' && session?.timer ? 'text-signal' : 'text-white'} />
              </Pressable>
            ))}
            <Pressable accessibilityLabel="Practice loop" className="h-12 w-12 items-center justify-center"
              onPress={() => setPractice((current) => !current)}>
              <Text className={practice || (session?.startMs ?? -1) >= 0 ? 'font-bold text-signal' : 'font-bold text-white'}>A–B</Text>
            </Pressable>
          </View>
          <View className="mt-1 flex-row items-center gap-3 border-t border-white/10 pt-2">
            <View className="flex-1">
              <OutputIndicator />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open pitch and tempo"
              accessibilityState={{ selected: tuned }}
              onPress={() => setPitchTempo(true)}
              className="h-12 w-12 items-center justify-center active:opacity-60"
            >
              <Icon name="speedometer-outline" size={23} className={tuned ? 'text-signal' : 'text-white'} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open equalizer"
              onPress={() => setEqualizer(true)}
              className="h-12 flex-row items-center gap-1 pl-2 active:opacity-60"
            >
              <Icon name="options-outline" size={20} className={effectsEnabled ? 'text-signal' : 'text-white'} />
              <Text className={effectsEnabled ? 'font-bold text-signal' : 'font-bold text-white'}>EQ</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
      {panel === 'Lyrics' ? <LyricsScreen palette={palette} onClose={() => setPanel(undefined)} />
        : panel && <PlaybackPanel panel={panel} close={() => setPanel(undefined)} />}
      {equalizer && <EqualizerScreen palette={palette} onClose={() => setEqualizer(false)} />}
      {pitchTempo && <PitchTempoModal palette={palette} onClose={() => setPitchTempo(false)} />}
    </View>
  );
}
