import { Modal, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, useNativeGesture } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';

import NativeDsp from '../../audio/dsp/NativeDsp';
import type { PlayerArtwork } from '../../audio/NativeMediaStore';
import { neutralTuning, useDspStore } from '../../store/useDspStore';
import { Icon } from '../common/Icon';
import { AmbientBackground } from './AmbientBackground';
import { DspSlider } from './DspSlider';

function keyLabel(value: number) {
  return `${value > 0 ? '+' : ''}${value.toFixed(2)} st`;
}

function Control({ tempo = false, scroll }: { tempo?: boolean; scroll: ReturnType<typeof useNativeGesture> }) {
  const field = tempo ? 'speed' : 'semitones';
  const value = useDspStore((state) => state.tuning[field]);
  const tune = useDspStore((state) => state.tune);
  const label = tempo ? 'Tempo' : 'Key';
  const min = tempo ? 0.5 : -12;
  const max = tempo ? 2.5 : 12;
  const format = tempo ? (speed: number) => speed.toFixed(2) + '×' : keyLabel;
  const step = 0.01;

  function nudge(direction: number) {
    const disabled = direction > 0 ? value >= max : value <= min;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${direction > 0 ? 'Increase' : 'Decrease'} ${label}`}
        disabled={disabled}
        className="h-12 w-11 items-center justify-center rounded-full bg-white/10 active:opacity-60 disabled:opacity-30"
        onPress={() => tune({ [field]: useDspStore.getState().tuning[field] + direction * step })}
      >
        <Icon name={direction > 0 ? 'add' : 'remove'} size={20} className="text-white" />
      </Pressable>
    );
  }

  return (
    <View className="gap-3 rounded-[28px] border border-white/10 bg-white/5 p-5">
      <View className="flex-row items-center justify-between">
        <Text className="text-lg font-semibold text-white">{label}</Text>
        <Text className="text-2xl font-bold tabular-nums text-signal">{format(value)}</Text>
      </View>
      <View className="flex-row items-center gap-2">
        {nudge(-1)}
        <View className="flex-1">
          <DspSlider
            label={label}
            description={tempo ? format(value) : `${value} semitones`}
            value={value}
            min={min}
            max={max}
            neutral={neutralTuning[field]}
            step={step}
            scroll={scroll}
            onChange={(next) => tune({ [field]: next })}
          />
        </View>
        {nudge(1)}
      </View>
      <View className="flex-row justify-between">
        <Text className="text-xs tabular-nums text-slate-300">{format(min)}</Text>
        <Text className="text-xs text-slate-300">{tempo ? 'Speed' : 'Semitones'}</Text>
        <Text className="text-xs tabular-nums text-slate-300">{format(max)}</Text>
      </View>
    </View>
  );
}

export function PitchTempoModal({ palette, onClose }: { palette?: PlayerArtwork | null; onClose: () => void }) {
  const vinyl = useDspStore((state) => state.tuning.vinyl);
  const speed = useDspStore((state) => state.tuning.vinyl ? state.tuning.speed : 1);
  const tune = useDspStore((state) => state.tune);
  const scroll = useNativeGesture();
  return (
    <Modal animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <GestureHandlerRootView className="flex-1 bg-canvas">
        <AmbientBackground palette={palette} />
        <SafeAreaView className="flex-1">
          <View className="w-full max-w-[500px] flex-1 self-center px-5">
            <View className="flex-row items-center gap-3 py-3">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back to Now Playing"
                className="-ml-2 h-12 w-12 items-center justify-center active:opacity-60"
                onPress={onClose}
              >
                <Icon name="arrow-back" size={24} className="text-white" />
              </Pressable>
              <Text accessibilityRole="header" className="shrink text-[29px] font-black tracking-tight text-white">Pitch &amp; Tempo</Text>
            </View>
            {!NativeDsp ? <Text className="text-slate-300">Playback controls unavailable.</Text> : (
              <GestureDetector gesture={scroll}>
                <ScrollView showsVerticalScrollIndicator={false}>
                  <View className="gap-4 pb-6 pt-2">
                    <Control tempo scroll={scroll} />
                    {vinyl ? (
                      <View className="gap-2 rounded-[28px] border border-white/10 bg-white/5 p-5">
                        <View className="flex-row items-center justify-between">
                          <Text className="text-lg font-semibold text-white">Key</Text>
                          <Text className="text-2xl font-bold tabular-nums text-signal">{keyLabel(12 * Math.log2(speed))}</Text>
                        </View>
                        <Text className="text-slate-300">Linked to tempo. Turn off Vinyl to restore your key.</Text>
                      </View>
                    ) : <Control scroll={scroll} />}
                    <View className="flex-row items-center gap-3 px-1 py-3">
                      <Icon name="disc-outline" size={26} className="text-signal" />
                      <View className="flex-1 gap-1">
                        <Text className="text-base font-semibold text-white">Vinyl Turntable</Text>
                        <Text className="text-sm text-slate-300">Change speed and pitch together.</Text>
                      </View>
                      <Switch accessibilityLabel="Vinyl Turntable" value={vinyl}
                        thumbColor={vinyl ? palette?.accent : undefined} onValueChange={(next) => tune({ vinyl: next })} />
                    </View>
                    <Pressable accessibilityRole="button" onPress={() => tune(neutralTuning)}
                      className="min-h-14 flex-row items-center justify-center gap-2 rounded-full bg-signal px-3 active:opacity-70">
                      <Icon name="refresh" size={20} className="text-canvas" />
                      <Text className="font-bold text-canvas">Reset to 1.0× / 0 semitones</Text>
                    </Pressable>
                  </View>
                </ScrollView>
              </GestureDetector>
            )}
          </View>
        </SafeAreaView>
      </GestureHandlerRootView>
    </Modal>
  );
}
