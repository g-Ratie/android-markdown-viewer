import * as DocumentPicker from 'expo-document-picker';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { UpdateBanner } from '../components/UpdateBanner';
import { readingProgress, type LibraryEntry } from '../library/entries';
import { deleteEntry, importDocument, listEntries } from '../library/store';
import { useColors, type Colors } from '../ui/colors';

function formatDate(time: number): string {
  const d = new Date(time);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [entries, setEntries] = useState<LibraryEntry[] | null>(null);
  const [importing, setImporting] = useState(false);

  const reload = useCallback(() => {
    listEntries()
      .then(setEntries)
      .catch(() => setEntries([]));
  }, []);

  useFocusEffect(reload);

  const openFile = useCallback(async () => {
    if (importing) return;
    setImporting(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        // .md の MIME タイプは端末やファイルアプリによってまちまちなので絞らない
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || result.assets.length === 0) return;
      const asset = result.assets[0];
      const entry = await importDocument(asset.uri, asset.name);
      reload();
      router.push({ pathname: '/reader/[id]', params: { id: entry.id } });
    } catch (error) {
      Alert.alert('ファイルを開けませんでした', error instanceof Error ? error.message : String(error));
    } finally {
      setImporting(false);
    }
  }, [importing, reload]);

  const confirmDelete = useCallback(
    (entry: LibraryEntry) => {
      Alert.alert('本棚から削除', `「${entry.title}」を本棚から削除しますか？`, [
        { text: 'キャンセル', style: 'cancel' },
        {
          text: '削除',
          style: 'destructive',
          onPress: () => {
            deleteEntry(entry.id).finally(reload);
          },
        },
      ]);
    },
    [reload],
  );

  if (entries === null) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              style={({ pressed }) => [styles.headerButton, pressed && styles.cardPressed]}
              onPress={() => router.push('/about')}
              accessibilityRole="button"
            >
              <Text style={styles.headerButtonText}>アプリ情報</Text>
            </Pressable>
          ),
        }}
      />
      <UpdateBanner />
      <FlatList
        data={entries}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 96 }]}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>本棚は空です</Text>
            <Text style={styles.emptyText}>下のボタンから、端末か GitHub の Markdown を開いてください。</Text>
          </View>
        }
        renderItem={({ item }) => {
          const progress = readingProgress(item);
          return (
            <Pressable
              style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
              onPress={() => router.push({ pathname: '/reader/[id]', params: { id: item.id } })}
              onLongPress={() => confirmDelete(item)}
              accessibilityRole="button"
              accessibilityHint="長押しで本棚から削除できます"
            >
              <Text style={styles.title} numberOfLines={2}>
                {item.title}
              </Text>
              <Text style={styles.meta} numberOfLines={1}>
                {item.source ? `${item.source.owner}/${item.source.repo}・` : ''}
                {item.fileName}・{formatDate(item.openedAt)}
              </Text>
              <View style={styles.progressRow}>
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%` }]} />
                </View>
                <Text style={styles.progressText}>
                  {item.totalPages > 0 ? `${Math.round(progress * 100)}%` : '未読'}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
      <View style={[styles.actions, { bottom: insets.bottom + 20 }]}>
        <Pressable
          style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
          onPress={openFile}
          disabled={importing}
          accessibilityLabel="ファイルを開く"
          accessibilityRole="button"
        >
          {importing ? (
            <ActivityIndicator color={colors.accentText} />
          ) : (
            <Text style={styles.fabText}>＋ ファイル</Text>
          )}
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
          onPress={() => router.push('/github')}
          accessibilityRole="button"
          accessibilityLabel="GitHub から開く"
        >
          <Text style={styles.fabText}>＋ GitHub</Text>
        </Pressable>
      </View>
    </View>
  );
}

function createStyles(colors: Colors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
    headerButton: { minHeight: 48, paddingHorizontal: 8, justifyContent: 'center' },
    headerButtonText: { color: colors.accent, fontSize: 15 },
    list: { padding: 16, gap: 12 },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 16,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    cardPressed: { opacity: 0.7 },
    title: { fontSize: 17, fontWeight: 'bold', color: colors.text, lineHeight: 24 },
    meta: { marginTop: 4, fontSize: 12, color: colors.sub },
    progressRow: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
    progressTrack: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' },
    progressFill: { height: 4, backgroundColor: colors.accent },
    progressText: { fontSize: 12, color: colors.sub, minWidth: 36, textAlign: 'right' },
    empty: { alignItems: 'center', paddingTop: 80, gap: 8 },
    emptyTitle: { fontSize: 16, fontWeight: 'bold', color: colors.text },
    emptyText: { fontSize: 14, color: colors.sub },
    actions: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'center', gap: 12 },
    fab: {
      flex: 1,
      maxWidth: 200,
      height: 52,
      paddingHorizontal: 12,
      borderRadius: 26,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      elevation: 4,
    },
    fabPressed: { opacity: 0.85 },
    fabText: { color: colors.accentText, fontSize: 16, fontWeight: 'bold' },
  });
}
