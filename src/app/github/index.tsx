import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isMarkdownPath, parseLocation } from '../../github/location';
import { loadRecentRepos } from '../../github/recent';
import { getClient, getLogin } from '../../github/session';
import { importGitHubText } from '../../library/store';
import { useColors, type Colors } from '../../ui/colors';

/** ユーザー名、リポジトリ名、URL のどれかを入れて GitHub の Markdown を探す画面 */
export default function GitHubScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  /** undefined は確認中、null は未接続 */
  const [login, setLogin] = useState<string | null | undefined>(undefined);

  useFocusEffect(
    useCallback(() => {
      void loadRecentRepos().then(setRecent);
      getLogin()
        .then(setLogin)
        .catch(() => setLogin(null));
    }, []),
  );

  const open = async (text: string) => {
    const location = parseLocation(text);
    if (!location) {
      Alert.alert('読み取れませんでした', 'ユーザー名、owner/repo、GitHub の URL のどれかを入れてください。');
      return;
    }
    if (location.kind === 'owner') {
      router.push({ pathname: '/github/[owner]', params: { owner: location.owner } });
      return;
    }
    const { owner, repo, rest } = location;
    if (location.kind === 'repo') {
      router.push({ pathname: '/github/[owner]/[repo]', params: { owner, repo, rest } });
      return;
    }
    if (!isMarkdownPath(rest)) {
      Alert.alert('開けないファイルです', 'Markdown ファイルの URL を入れてください。');
      return;
    }
    setBusy(true);
    try {
      const { source, text: body } = await (await getClient()).fetchFromRest(owner, repo, rest);
      const entry = await importGitHubText(source, body);
      router.push({ pathname: '/reader/[id]', params: { id: entry.id } });
    } catch (error) {
      Alert.alert('ファイルを開けませんでした', error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  const disabled = busy || input.trim() === '';
  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
      keyboardShouldPersistTaps="handled"
    >
      {login !== undefined && (
        <Pressable
          style={({ pressed }) => [styles.button, styles.account, pressed && styles.dimmed]}
          onPress={() => router.push(login ? '/my-repos' : '/github-token')}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>{login ? '自分のリポジトリから選ぶ' : 'GitHub に接続する'}</Text>
        </Pressable>
      )}
      {login ? (
        <Pressable style={styles.link} onPress={() => router.push('/github-token')} accessibilityRole="button">
          <Text style={styles.linkText}>{login} で接続中・設定</Text>
        </Pressable>
      ) : (
        <Text style={[styles.note, styles.accountNote]}>接続すると、非公開リポジトリも読めます。</Text>
      )}
      <Text style={styles.label}>ユーザー名、リポジトリ、または URL から開く</Text>
      <TextInput
        style={styles.input}
        value={input}
        onChangeText={setInput}
        onSubmitEditing={() => !disabled && void open(input)}
        placeholder="owner/repo"
        placeholderTextColor={colors.sub}
        accessibilityLabel="ユーザー名、リポジトリ、または URL"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        returnKeyType="go"
      />
      <Pressable
        style={({ pressed }) => [styles.button, (pressed || disabled) && styles.dimmed]}
        onPress={() => void open(input)}
        disabled={disabled}
        accessibilityRole="button"
      >
        {busy ? <ActivityIndicator color={colors.accentText} /> : <Text style={styles.buttonText}>開く</Text>}
      </Pressable>

      {recent.length > 0 && <Text style={[styles.label, styles.recentLabel]}>最近開いたリポジトリ</Text>}
      {recent.map((name) => (
        <Pressable
          key={name}
          style={({ pressed }) => [styles.recent, pressed && styles.dimmed]}
          onPress={() => void open(name)}
          disabled={busy}
          accessibilityRole="button"
        >
          <Text style={styles.recentText}>{name}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function createStyles(colors: Colors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 16 },
    label: { fontSize: 13, color: colors.sub, marginBottom: 8 },
    input: {
      height: 52,
      paddingHorizontal: 14,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      color: colors.text,
      fontSize: 16,
    },
    button: {
      marginTop: 12,
      height: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent,
    },
    buttonText: { color: colors.accentText, fontSize: 16, fontWeight: 'bold' },
    account: { marginTop: 0 },
    accountNote: { marginBottom: 32 },
    link: { minHeight: 48, justifyContent: 'center', marginBottom: 20 },
    linkText: { fontSize: 14, color: colors.accent },
    dimmed: { opacity: 0.6 },
    note: { marginTop: 12, fontSize: 13, lineHeight: 20, color: colors.sub },
    recentLabel: { marginTop: 32 },
    recent: {
      minHeight: 52,
      justifyContent: 'center',
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    recentText: { fontSize: 16, color: colors.text },
  });
}
