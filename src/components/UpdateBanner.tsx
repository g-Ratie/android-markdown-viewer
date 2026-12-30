import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { autoCheckForUpdate, dismissUpdate, downloadUpdate } from '../update/check';
import type { AppRelease } from '../update/release';
import { useColors, type Colors } from '../ui/colors';

/** 新しいバージョンがあるときだけ、本棚の上に出すお知らせ */
export function UpdateBanner() {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [update, setUpdate] = useState<AppRelease | null>(null);

  useEffect(() => {
    // 自動の確認なので、オフラインなどの失敗は知らせない
    autoCheckForUpdate()
      .then(setUpdate)
      .catch(() => undefined);
  }, []);

  if (!update) return null;
  return (
    <View style={styles.banner}>
      <Text style={styles.text}>新しいバージョン {update.version} があります</Text>
      <View style={styles.actions}>
        <Pressable
          style={({ pressed }) => [styles.button, pressed && styles.dimmed]}
          onPress={() => {
            setUpdate(null);
            void dismissUpdate(update.version).catch(() => undefined);
          }}
          accessibilityRole="button"
        >
          <Text style={styles.later}>あとで</Text>
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.button, styles.primary, pressed && styles.dimmed]}
          onPress={() => downloadUpdate(update)}
          accessibilityRole="button"
        >
          <Text style={styles.primaryText}>ダウンロード</Text>
        </Pressable>
      </View>
    </View>
  );
}

function createStyles(colors: Colors) {
  return StyleSheet.create({
    banner: {
      margin: 16,
      marginBottom: 0,
      padding: 16,
      gap: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.accent,
      backgroundColor: colors.surface,
    },
    text: { fontSize: 15, fontWeight: 'bold', color: colors.text },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
    button: { minHeight: 48, paddingHorizontal: 20, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
    primary: { backgroundColor: colors.accent },
    primaryText: { color: colors.accentText, fontSize: 15, fontWeight: 'bold' },
    later: { color: colors.sub, fontSize: 15 },
    dimmed: { opacity: 0.6 },
  });
}
