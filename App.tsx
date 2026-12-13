import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView, Pressable } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { PulseOrb } from './src/components/visualizer/PulseOrb';

export default function App() {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const [paused, setPaused] = useState(reduceMotion);
  const size = Math.min(width, height * 0.52, 520);

  return (
    <GestureHandlerRootView>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <SafeAreaView className="flex-1 bg-slate-950">
          <View className="flex-row items-center justify-between bg-canvas px-7 py-5">
            <View className="flex-row items-center gap-3">
              <View className="flex-row items-center gap-1">
                {[10, 20, 28, 16, 9].map((barHeight, index) => (
                  <View
                    key={barHeight}
                    className={index < 3 ? 'w-1 rounded-full bg-signal' : 'w-1 rounded-full bg-overtone'}
                    style={{ height: barHeight }}
                  />
                ))}
              </View>
              <Text className="text-2xl font-semibold tracking-tight text-slate-50">
                Astra<Text className="font-normal text-slate-300">Player</Text>
              </Text>
            </View>
            <View className="flex-row items-center gap-2 rounded-full border border-slate-800 bg-slate-900/60 px-3 py-1.5">
              <View className="h-2 w-2 rounded-full bg-signal" />
              <Text className="text-sm font-medium text-slate-300">Offline</Text>
            </View>
          </View>

          <View className="flex-1 items-center justify-center pb-10">
            <PulseOrb size={size} paused={paused} />
            <Text className="text-xs font-semibold uppercase tracking-[3px] text-signal">
              Visualizer
            </Text>
            <Text className="mt-2 text-4xl font-semibold tracking-tight text-slate-50">
              Orbital Pulse
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={paused ? 'Resume visualizer' : 'Pause visualizer'}
              onPress={() => setPaused((current) => !current)}
            >
              <View className="mt-9 h-14 w-36 flex-row items-center justify-center gap-3 rounded-full border border-slate-700 bg-slate-900">
                {paused ? (
                  <View className="border-y-[7px] border-l-[11px] border-y-transparent border-l-signal" />
                ) : (
                  <View className="h-4 w-3 rounded-sm border-x-[3px] border-signal" />
                )}
                <Text className="text-base font-medium text-slate-100">
                  {paused ? 'Resume' : 'Pause'}
                </Text>
              </View>
            </Pressable>
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
