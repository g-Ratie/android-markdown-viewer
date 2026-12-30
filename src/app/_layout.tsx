import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SettingsProvider } from '../settings/SettingsContext';
import { useColors } from '../ui/colors';

export default function RootLayout() {
  const colors = useColors();
  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <StatusBar style="auto" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.text,
            headerShadowVisible: false,
            contentStyle: { backgroundColor: colors.background },
          }}
        >
          <Stack.Screen name="index" options={{ title: '本棚' }} />
          <Stack.Screen name="about" options={{ title: 'アプリ情報' }} />
          <Stack.Screen name="reader/[id]" options={{ headerShown: false, animation: 'fade' }} />
          <Stack.Screen name="github/index" options={{ title: 'GitHub から開く' }} />
          <Stack.Screen name="github-token" options={{ title: 'GitHub の接続設定' }} />
          <Stack.Screen name="my-repos" options={{ title: '自分のリポジトリ' }} />
          <Stack.Screen name="github/[owner]/index" options={{ title: '' }} />
          <Stack.Screen name="github/[owner]/[repo]" options={{ title: '' }} />
          <Stack.Screen name="open" options={{ title: '読み込み中', headerShown: false }} />
        </Stack>
      </SettingsProvider>
    </SafeAreaProvider>
  );
}
