import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import NativeAudioOutput, { type AudioOutput } from '../../audio/NativeAudioOutput';
import { Icon } from '../common/Icon';

export function OutputIndicator() {
  const [output, setOutput] = useState<AudioOutput | null>(null);

  useEffect(() => {
    const module = NativeAudioOutput;
    if (!module) return;
    const subscription = module.onOutputChanged(setOutput);
    module.observe(true);
    return () => {
      subscription.remove();
      module.observe(false);
    };
  }, []);

  const percent = Math.round(Math.min(1, Math.max(0, output?.volume ?? 0)) * 100);
  return (
    <View
      accessible
      accessibilityLabel={output ? `${output.name}, volume ${percent}%` : 'Audio output unavailable'}
      className="h-11 flex-row items-center gap-2"
    >
      <Icon name={output?.bluetooth ? 'bluetooth' : 'radio-outline'} size={18} className="text-signal" />
      <Text numberOfLines={1} className="flex-1 text-sm font-medium text-slate-300">
        {output?.name ?? 'Audio output unavailable'}
      </Text>
      {output && (
        <>
          <Icon
            name={percent === 0 ? 'volume-mute' : percent < 50 ? 'volume-low' : 'volume-high'}
            size={17}
            className="text-slate-300"
          />
          <View className="h-1 w-16 overflow-hidden rounded-full bg-white/20">
            <View className="h-full rounded-full bg-slate-300" style={{ width: `${percent}%` }} />
          </View>
          <Text className="text-sm tabular-nums text-slate-300">{percent}%</Text>
        </>
      )}
    </View>
  );
}
