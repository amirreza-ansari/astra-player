import { StatusBar } from 'expo-status-bar';
import { Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { LibraryScreen } from './src/screens/LibraryScreen';

export default function App() {
  return (
    <GestureHandlerRootView>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <SafeAreaView className="flex-1 bg-canvas">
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

          <LibraryScreen />
        </SafeAreaView>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
