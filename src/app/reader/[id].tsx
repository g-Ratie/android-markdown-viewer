import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type ComponentType, type Ref } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { DisplaySettingsSheet } from '../../components/DisplaySettingsSheet';
import { loadImage } from '../../github/images';
import { resolveRelative } from '../../github/location';
import { getClient } from '../../github/session';
import type { LibraryEntry } from '../../library/entries';
import { getEntry, importGitHubText, loadSettings, readContent, updateEntry } from '../../library/store';
import { buildReaderHtml, jsonForScript, toViewConfig, type ViewConfig } from '../../novel/document';
import { parseNovel } from '../../novel/parse';
import { THEMES } from '../../novel/settings';
import { useSettings } from '../../settings/SettingsContext';

type ReaderMessage =
  | { type: 'ready'; total: number }
  | { type: 'page'; page: number; total: number }
  | { type: 'progress'; page: number; ratio: number }
  | { type: 'tap' }
  | { type: 'link'; href: string }
  | { type: 'image'; src: string };

type Loaded = { entry: LibraryEntry; content: string; initialView: ViewConfig };

type WebViewHandle = { injectJavaScript: (script: string) => void };
// 型定義では ref を受け取れないことになっているが、実装は forwardRef なので型だけ補う
const ReaderWebView = WebView as unknown as ComponentType<
  ComponentProps<typeof WebView> & { ref?: Ref<WebViewHandle> }
>;

export default function ReaderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { settings, update } = useSettings();
  const theme = THEMES[settings.theme];

  const webRef = useRef<WebViewHandle>(null);
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [barsVisible, setBarsVisible] = useState(true);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(1);

  useEffect(() => {
    let alive = true;
    (async () => {
      const entry = await getEntry(id);
      if (!entry) throw new Error('本棚に見つかりませんでした。');
      const [content, initialSettings] = await Promise.all([readContent(id), loadSettings()]);
      if (!alive) return;
      setData({ entry, content, initialView: toViewConfig(initialSettings) });
      setPage(entry.page);
      void updateEntry(id, { openedAt: Date.now() });
    })().catch((e: unknown) => {
      if (alive) setError(e instanceof Error ? e.message : String(e));
    });
    return () => {
      alive = false;
    };
  }, [id]);

  const doc = useMemo(() => {
    if (!data) return null;
    const { source } = data.entry;
    return parseNovel(data.content, source && ((href, kind) => resolveRelative(source, href, kind)));
  }, [data]);

  // HTML は本文を読み込んだときに一度だけ作る。表示設定の変更はスクリプトで反映する
  const html = useMemo(() => {
    if (!doc || !data) return null;
    const lastPage = Math.min(data.entry.page, doc.pages.length - 1);
    return buildReaderHtml(doc, data.initialView, {
      page: lastPage,
      ratio: lastPage === data.entry.page ? data.entry.ratio : 0,
    });
  }, [doc, data]);

  const ready = useRef(false);
  useEffect(() => {
    if (!ready.current) return;
    webRef.current?.injectJavaScript(`window.__reader && window.__reader.apply(${jsonForScript(toViewConfig(settings))});true;`);
  }, [settings]);

  // 読んだ位置は少し待ってからまとめて保存する
  const pending = useRef<{ page: number; ratio: number; totalPages: number } | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    const value = pending.current;
    pending.current = null;
    if (value) void updateEntry(id, value);
  }, [id]);
  useEffect(() => flush, [flush]);

  const [refreshing, setRefreshing] = useState(false);
  const source = data?.entry.source;
  /** GitHub から最新の本文を取り直す。読んでいた位置はそのまま使う */
  const refresh = async () => {
    if (!source || refreshing) return;
    setRefreshing(true);
    try {
      const content = await (await getClient()).fetchMarkdown(source);
      flush();
      const entry = await importGitHubText(source, content);
      setData({ entry, content, initialView: toViewConfig(settings) });
    } catch (e) {
      Alert.alert('更新できませんでした', e instanceof Error ? e.message : String(e));
    } finally {
      setRefreshing(false);
    }
  };

  const savePosition = useCallback(
    (value: { page: number; ratio: number; totalPages: number }) => {
      pending.current = value;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(flush, 600);
    },
    [flush],
  );

  const totalRef = useRef(1);
  const onMessage = useCallback(
    (event: WebViewMessageEvent) => {
      let message: ReaderMessage;
      try {
        message = JSON.parse(event.nativeEvent.data) as ReaderMessage;
      } catch {
        return;
      }
      switch (message.type) {
        case 'ready':
          ready.current = true;
          totalRef.current = message.total;
          setTotal(message.total);
          // 読み込み中に設定が変わっていても反映されるようにする
          webRef.current?.injectJavaScript(
            `window.__reader && window.__reader.apply(${jsonForScript(toViewConfig(settings))});true;`,
          );
          break;
        case 'page':
          setPage(message.page);
          setTotal(message.total);
          totalRef.current = message.total;
          break;
        case 'progress':
          savePosition({ page: message.page, ratio: message.ratio, totalPages: totalRef.current });
          break;
        case 'tap':
          setBarsVisible((v) => !v);
          break;
        case 'link':
          void Linking.openURL(message.href).catch(() => undefined);
          break;
        case 'image':
          if (!source) break;
          loadImage(source, message.src)
            .then((dataUrl) => {
              if (!dataUrl) return;
              const args = `${jsonForScript(message.src)},${jsonForScript(dataUrl)}`;
              webRef.current?.injectJavaScript(`window.__reader && window.__reader.setImage(${args});true;`);
            })
            .catch(() => undefined);
          break;
      }
    },
    [savePosition, settings, source],
  );

  const run = (script: string) => webRef.current?.injectJavaScript(`${script};true;`);

  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Text style={{ color: theme.text, marginBottom: 16 }}>{error}</Text>
        <Pressable onPress={() => router.back()}>
          <Text style={{ color: theme.accent }}>本棚に戻る</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.statusBar} hidden={!barsVisible && !sheetVisible} animated />
      {html ? (
        <ReaderWebView
          ref={webRef}
          source={{ html, baseUrl: '' }}
          originWhitelist={['*']}
          onMessage={onMessage}
          onShouldStartLoadWithRequest={(request) => {
            if (request.url === 'about:blank' || request.url.startsWith('data:')) return true;
            if (/^(https?:|mailto:)/i.test(request.url) && request.isTopFrame) {
              void Linking.openURL(request.url).catch(() => undefined);
              return false;
            }
            return request.url.startsWith('about:');
          }}
          setSupportMultipleWindows={false}
          textZoom={100}
          style={{ backgroundColor: theme.background }}
          containerStyle={{ backgroundColor: theme.background }}
          overScrollMode="never"
          javaScriptEnabled
          domStorageEnabled={false}
          allowFileAccess={false}
          webviewDebuggingEnabled={__DEV__}
        />
      ) : (
        <View style={styles.center}>
          <ActivityIndicator color={theme.accent} />
        </View>
      )}

      {barsVisible && (
        <>
          <View
            style={[styles.topBar, { paddingTop: insets.top, backgroundColor: theme.bar, borderColor: theme.sub }]}
          >
            <Pressable onPress={() => router.back()} style={styles.iconButton} accessibilityLabel="本棚に戻る">
              <Text style={[styles.icon, { color: theme.barText }]}>‹</Text>
            </Pressable>
            <Text style={[styles.title, { color: theme.barText }]} numberOfLines={1}>
              {doc?.title ?? data?.entry.title ?? ''}
            </Text>
            {source ? (
              <Pressable
                onPress={() => void refresh()}
                disabled={refreshing}
                style={styles.iconButton}
                accessibilityRole="button"
                accessibilityLabel="GitHub から最新の内容を読み込む"
              >
                {refreshing ? (
                  <ActivityIndicator color={theme.barText} />
                ) : (
                  <Text style={[styles.settingsText, { color: theme.barText }]}>更新</Text>
                )}
              </Pressable>
            ) : (
              <View style={styles.iconButton} />
            )}
          </View>

          <View
            style={[
              styles.bottomBar,
              { paddingBottom: insets.bottom + 6, backgroundColor: theme.bar, borderColor: theme.sub },
            ]}
          >
            <Pressable
              onPress={() => run('window.__reader.prev()')}
              disabled={page <= 0}
              style={[styles.navButton, page <= 0 && styles.disabled]}
              accessibilityLabel="前のページ"
            >
              <Text style={[styles.navText, { color: theme.barText }]}>‹ 前へ</Text>
            </Pressable>
            <Text style={[styles.pageText, { color: theme.barText }]}>
              {page + 1} / {total}
            </Text>
            <Pressable
              onPress={() => run('window.__reader.next()')}
              disabled={page >= total - 1}
              style={[styles.navButton, page >= total - 1 && styles.disabled]}
              accessibilityLabel="次のページ"
            >
              <Text style={[styles.navText, { color: theme.barText }]}>次へ ›</Text>
            </Pressable>
            <Pressable
              onPress={() => setSheetVisible(true)}
              style={[styles.settingsButton, { borderColor: theme.barText }]}
              accessibilityLabel="表示設定"
            >
              <Text style={[styles.settingsText, { color: theme.barText }]}>表示</Text>
            </Pressable>
          </View>
        </>
      )}

      <DisplaySettingsSheet
        visible={sheetVisible}
        settings={settings}
        characterCount={doc?.characterCount ?? null}
        onChange={update}
        onClose={() => setSheetVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  icon: { fontSize: 32, lineHeight: 36 },
  title: { flex: 1, fontSize: 15, fontWeight: 'bold', textAlign: 'center' },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 6,
    gap: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  navButton: { paddingHorizontal: 10, height: 44, justifyContent: 'center' },
  navText: { fontSize: 14 },
  disabled: { opacity: 0.3 },
  pageText: { flex: 1, textAlign: 'center', fontSize: 14 },
  settingsButton: {
    marginLeft: 4,
    paddingHorizontal: 14,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    justifyContent: 'center',
  },
  settingsText: { fontSize: 13 },
});
