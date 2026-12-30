import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { checkForUpdate, currentVersion, downloadUpdate } from '../update/check';
import type { AppRelease } from '../update/release';
import { useColors, type Colors } from '../ui/colors';

/** 今のバージョンの表示と、手動での更新の確認 */
export default function AboutScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [update, setUpdate] = useState<AppRelease | null>(null);

  const check = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const found = await checkForUpdate();
      setUpdate(found);
      setMessage(found ? `新しいバージョン ${found.version} があります。` : '最新のバージョンです。');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
    >
      <Text style={styles.version}>バージョン {currentVersion}</Text>
      {message && (
        <Text style={styles.text} accessibilityLiveRegion="polite">
          {message}
        </Text>
      )}
      {update ? (
        <>
          <Pressable
            style={({ pressed }) => [styles.button, pressed && styles.dimmed]}
            onPress={() => downloadUpdate(update)}
            accessibilityRole="button"
          >
            <Text style={styles.buttonText}>ダウンロード</Text>
          </Pressable>
          <Text style={styles.text}>
            ブラウザで APK をダウンロードします。終わったら開いて、上書きでインストールしてください。本棚と設定は残ります。
          </Text>
        </>
      ) : (
        <Pressable
          style={({ pressed }) => [styles.button, (pressed || busy) && styles.dimmed]}
          onPress={() => void check()}
          disabled={busy}
          accessibilityRole="button"
        >
          {busy ? (
            <ActivityIndicator color={colors.accentText} />
          ) : (
            <Text style={styles.buttonText}>更新を確認する</Text>
          )}
        </Pressable>
      )}
    </ScrollView>
  );
}

function createStyles(colors: Colors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 16, gap: 16 },
    version: { fontSize: 16, fontWeight: 'bold', color: colors.text },
    text: { fontSize: 14, lineHeight: 22, color: colors.sub },
    button: {
      height: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent,
    },
    buttonText: { color: colors.accentText, fontSize: 16, fontWeight: 'bold' },
    dimmed: { opacity: 0.6 },
  });
}
