import { Modal, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, useNativeGesture } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';

import NativeDsp, { type DspBand } from '../audio/dsp/NativeDsp';
import type { PlayerArtwork } from '../audio/NativeMediaStore';
import { Icon } from '../components/common/Icon';
import { AmbientBackground } from '../components/player/AmbientBackground';
import { DspSlider } from '../components/player/DspSlider';
import { presetNames, type Strength, useDspStore } from '../store/useDspStore';

type ScrollGesture = ReturnType<typeof useNativeGesture>;

function Presets() {
  const preset = useDspStore((state) => state.settings.preset);
  const select = useDspStore((state) => state.selectPreset);
  return (
    <View className="gap-3">
      <View className="flex-row items-center justify-between">
        <Text className="text-base font-semibold text-white">Preset</Text>
        <Text className="font-medium text-signal">{preset}</Text>
      </View>
      <View className="flex-row flex-wrap gap-2">
        {presetNames.map((name) => (
          <Pressable
            key={name}
            accessibilityRole="button"
            accessibilityState={{ selected: name === preset }}
            onPress={() => select(name)}
            className={name === preset
              ? 'min-h-12 justify-center rounded-full bg-signal px-3.5'
              : 'min-h-12 justify-center rounded-full bg-white/10 px-3.5 active:opacity-60'}
          >
            <Text className={name === preset ? 'font-semibold text-canvas' : 'font-medium text-white'}>
              {name}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function gain(level: number) {
  return (level > 0 ? '+' : '') + level / 100;
}

function Band({ band, min, max, scroll }: {
  band: DspBand; min: number; max: number; scroll: ScrollGesture;
}) {
  const { slot, frequencyHz } = band;
  const level = useDspStore((state) => Math.max(min, Math.min(max, state.settings.levels[slot])));
  const setBand = useDspStore((state) => state.setBand);
  const frequency = frequencyHz >= 1000
    ? `${Math.round(frequencyHz / 100) / 10}k`
    : Math.round(frequencyHz);

  return (
    <View className="flex-1 gap-2">
      <Text adjustsFontSizeToFit numberOfLines={1} className="text-center text-xs font-semibold tabular-nums text-signal">
        {gain(level)}
      </Text>
      <DspSlider
        vertical
        scroll={scroll}
        label={`${frequencyHz} hertz`}
        description={`${gain(level)} decibels`}
        value={level}
        min={min}
        max={max}
        step={50}
        onChange={(value, save) => setBand(slot, value, save)}
      />
      <Text adjustsFontSizeToFit numberOfLines={1} className="text-center text-xs font-medium text-slate-300">
        {frequency}
      </Text>
    </View>
  );
}

function StrengthControl({ effect, scroll }: { effect: Strength; scroll: ScrollGesture }) {
  const supported = useDspStore((state) => state.capabilities?.[effect]);
  const value = useDspStore((state) => state.settings[effect]);
  const setStrength = useDspStore((state) => state.setStrength);
  const label = effect === 'bassBoost' ? 'Bass Boost' : '3D Virtualizer';
  return (
    <View className="pt-4">
      <View className="flex-row items-center gap-2">
        <Icon name={effect === 'bassBoost' ? 'stats-chart' : 'headset-outline'} size={18} className="text-signal" />
        <Text className="flex-1 text-base font-semibold text-white">{label}</Text>
        {supported ? (
          <Text className="tabular-nums text-slate-300">
            <Text className="font-semibold text-signal">{value}</Text> / 1000
          </Text>
        ) : <Text className="text-sm text-slate-300">Unavailable</Text>}
      </View>
      {supported && (
        <DspSlider
          scroll={scroll}
          label={label}
          description={`${value} of 1000`}
          value={value}
          min={0}
          max={1000}
          step={10}
          onChange={(next, save) => setStrength(effect, next, save)}
        />
      )}
    </View>
  );
}

interface EqualizerProps {
  palette?: PlayerArtwork | null;
  onClose: () => void;
}

export function EqualizerScreen({ palette, onClose }: EqualizerProps) {
  const scroll = useNativeGesture();
  const enabled = useDspStore((state) => state.settings.enabled);
  const setEnabled = useDspStore((state) => state.setEnabled);
  const capabilities = useDspStore((state) => state.capabilities);
  const storageError = useDspStore((state) => state.storageError);
  const available = !!(capabilities?.bands.length || capabilities?.bassBoost || capabilities?.virtualizer);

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
              <View className="flex-1">
                <Text accessibilityRole="header" className="text-[30px] font-black tracking-tight text-white">Equalizer</Text>
                <Text className="text-sm text-slate-300">
                  {!available ? 'Effects inactive' : enabled ? 'Effects on' : 'Bypassed'}
                </Text>
              </View>
              <Switch
                accessibilityLabel="Enable audio effects"
                disabled={!available}
                value={enabled && available}
                thumbColor={enabled && available ? palette?.accent : undefined}
                onValueChange={setEnabled}
              />
            </View>
            <GestureDetector gesture={scroll}>
              <ScrollView showsVerticalScrollIndicator={false}>
                <View className="gap-5 pb-6 pt-2">
                  {storageError && (
                    <Text accessibilityRole="alert" className="text-slate-300">Settings couldn’t be saved.</Text>
                  )}
                  {!capabilities ? (
                    <Text className="text-slate-300">
                      {NativeDsp ? 'Waiting for an audio session…' : 'Audio effects are unavailable on this device.'}
                    </Text>
                  ) : (
                    <>
                      {capabilities.bands.length > 0 ? (
                        <>
                          <Presets />
                          <View className="gap-4 rounded-[28px] border border-white/10 bg-surface/80 px-2 py-4">
                            <View className="flex-row items-center justify-between px-2">
                              <Text className="font-semibold text-white">Frequency (Hz)</Text>
                              <Text className="text-sm tabular-nums text-slate-300">
                                {gain(capabilities.minLevel)} to {gain(capabilities.maxLevel)} dB
                              </Text>
                            </View>
                            <View className="flex-row">
                              {capabilities.bands.map((band) => (
                                <Band key={band.slot} band={band} scroll={scroll}
                                  min={capabilities.minLevel} max={capabilities.maxLevel} />
                              ))}
                            </View>
                          </View>
                        </>
                      ) : <Text className="text-slate-300">Frequency controls are unavailable on this device.</Text>}
                      <View className="rounded-3xl border border-white/10 bg-black/20 px-4 pb-4">
                        <StrengthControl effect="bassBoost" scroll={scroll} />
                        <View className="mt-2 h-px bg-white/10" />
                        <StrengthControl effect="virtualizer" scroll={scroll} />
                      </View>
                    </>
                  )}
                </View>
              </ScrollView>
            </GestureDetector>
          </View>
        </SafeAreaView>
      </GestureHandlerRootView>
    </Modal>
  );
}
