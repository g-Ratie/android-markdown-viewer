import { useMemo } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColors, type Colors } from '../ui/colors';

export type RemoteRow = { key: string; title: string; detail?: string | null; icon?: string };

/** リポジトリの行に添える説明 */
export function repoDetail(repo: { isPrivate: boolean; description: string | null }): string | null {
  return [repo.isPrivate ? '非公開' : null, repo.description].filter(Boolean).join('・') || null;
}

type Props = {
  rows: RemoteRow[] | null;
  error: string | null;
  emptyText: string;
  notice?: string | null;
  /** 読み込み中の行。ほかの行も押せなくする */
  busyKey?: string | null;
  onRetry: () => void;
  onSelect: (key: string) => void;
};

/** GitHub から読み込んだ一覧。読み込み中、失敗、空の表示もまとめて受け持つ */
export function RemoteList({ rows, error, emptyText, notice, busyKey, onRetry, onSelect }: Props) {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.message}>{error}</Text>
        <Pressable onPress={onRetry} accessibilityRole="button" style={styles.retry}>
          <Text style={styles.retryText}>もう一度読み込む</Text>
        </Pressable>
      </View>
    );
  }
  if (!rows) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  return (
    <FlatList
      style={styles.list}
      data={rows}
      keyExtractor={(row) => row.key}
      contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
      ListHeaderComponent={notice ? <Text style={styles.notice}>{notice}</Text> : undefined}
      ListEmptyComponent={<Text style={[styles.message, styles.empty]}>{emptyText}</Text>}
      renderItem={({ item }) => (
        <Pressable
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          onPress={() => onSelect(item.key)}
          disabled={busyKey != null}
          accessibilityRole="button"
        >
          {item.icon ? (
            <Text style={styles.icon} importantForAccessibility="no">
              {item.icon}
            </Text>
          ) : null}
          <View style={styles.rowText}>
            <Text style={styles.title} numberOfLines={2}>
              {item.title}
            </Text>
            {item.detail ? (
              <Text style={styles.detail} numberOfLines={2}>
                {item.detail}
              </Text>
            ) : null}
          </View>
          {busyKey === item.key ? <ActivityIndicator color={colors.accent} /> : null}
        </Pressable>
      )}
    />
  );
}

function createStyles(colors: Colors) {
  return StyleSheet.create({
    list: { flex: 1, backgroundColor: colors.background },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      gap: 12,
      backgroundColor: colors.background,
    },
    message: { fontSize: 14, lineHeight: 22, color: colors.sub, textAlign: 'center' },
    empty: { padding: 40 },
    notice: { padding: 16, fontSize: 13, lineHeight: 20, color: colors.sub },
    retry: { minHeight: 48, paddingHorizontal: 16, justifyContent: 'center' },
    retryText: { fontSize: 15, fontWeight: 'bold', color: colors.accent },
    row: {
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 12,
      backgroundColor: colors.surface,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    pressed: { opacity: 0.7 },
    icon: { width: 24, fontSize: 18, textAlign: 'center' },
    rowText: { flex: 1 },
    title: { fontSize: 16, lineHeight: 22, color: colors.text },
    detail: { marginTop: 2, fontSize: 12, lineHeight: 18, color: colors.sub },
  });
}
