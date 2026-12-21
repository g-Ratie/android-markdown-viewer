import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { importDocument } from '../library/store';
import { useColors, type Colors } from '../ui/colors';

/** 外部から渡されたファイルを本棚に取り込み、そのままリーダーで開く */
export default function OpenScreen() {
  const { uri } = useLocalSearchParams<{ uri?: string }>();
  const [error, setError] = useState<string | null>(null);
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);

  useEffect(() => {
    if (!uri) {
      router.replace('/');
      return;
    }
    let alive = true;
    importDocument(uri, null)
      .then((entry) => {
        if (!alive) return;
        router.replace('/');
        router.push({ pathname: '/reader/[id]', params: { id: entry.id } });
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      alive = false;
    };
  }, [uri]);

  return (
    <View style={styles.container}>
      {error ? (
        <>
          <Text style={styles.title}>ファイルを開けませんでした</Text>
          <Text style={styles.message}>{error}</Text>
          <Pressable onPress={() => router.replace('/')} accessibilityRole="button">
            <Text style={styles.link}>本棚へ</Text>
          </Pressable>
        </>
      ) : (
        <ActivityIndicator color={colors.accent} />
      )}
    </View>
  );
}

function createStyles(colors: Colors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      gap: 12,
      backgroundColor: colors.background,
    },
    title: { fontSize: 16, fontWeight: 'bold', color: colors.text },
    message: { fontSize: 13, color: colors.sub, textAlign: 'center' },
    link: { fontSize: 15, color: colors.accent, marginTop: 8 },
  });
}
