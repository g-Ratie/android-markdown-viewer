import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { connect, disconnect, getLogin } from '../github/session';
import { useColors, type Colors } from '../ui/colors';

/** 名前と読み取り権限を入れた状態でトークンの作成ページを開く */
const NEW_TOKEN_URL =
  'https://github.com/settings/personal-access-tokens/new?name=MD-Reader&description=Read+Markdown+files&contents=read';

export default function GitHubTokenScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [login, setLogin] = useState<string | null>(null);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getLogin()
      .then(setLogin)
      .catch(() => undefined);
  }, []);

  const run = async (task: () => Promise<unknown>, failure: string) => {
    setBusy(true);
    try {
      await task();
      router.back();
    } catch (error) {
      Alert.alert(failure, error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  const disabled = busy || token.trim() === '';
  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
      keyboardShouldPersistTaps="handled"
    >
      {login && <Text style={styles.status}>{login} で接続中です。</Text>}
      <Text style={styles.step}>1. GitHub でトークンを作る</Text>
      <Text style={styles.text}>
        「Repository access」で「All repositories」か、読みたいリポジトリを選んでください。権限は Contents
        の読み取りだけで足ります。
      </Text>
      <Pressable
        style={({ pressed }) => [styles.outline, pressed && styles.dimmed]}
        onPress={() => void Linking.openURL(NEW_TOKEN_URL).catch(() => undefined)}
        accessibilityRole="link"
      >
        <Text style={styles.outlineText}>トークンの作成ページを開く</Text>
      </Pressable>

      <Text style={styles.step}>2. トークンを貼り付ける</Text>
      <TextInput
        style={styles.input}
        value={token}
        onChangeText={setToken}
        placeholder="github_pat_..."
        placeholderTextColor={colors.sub}
        accessibilityLabel="トークン"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        importantForAutofill="no"
        secureTextEntry
      />
      <Text style={styles.text}>トークンはこの端末に暗号化して保存し、GitHub 以外には送りません。</Text>
      <Pressable
        style={({ pressed }) => [styles.button, (pressed || disabled) && styles.dimmed]}
        onPress={() => void run(() => connect(token.trim()), '接続できませんでした')}
        disabled={disabled}
        accessibilityRole="button"
      >
        {busy ? <ActivityIndicator color={colors.accentText} /> : <Text style={styles.buttonText}>接続する</Text>}
      </Pressable>

      {login && (
        <Pressable
          style={styles.disconnect}
          onPress={() => void run(disconnect, '接続を解除できませんでした')}
          disabled={busy}
          accessibilityRole="button"
        >
          <Text style={styles.disconnectText}>接続を解除する</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

function createStyles(colors: Colors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 16, gap: 12 },
    status: { fontSize: 14, color: colors.sub },
    step: { marginTop: 12, fontSize: 16, fontWeight: 'bold', color: colors.text },
    text: { fontSize: 14, lineHeight: 22, color: colors.sub },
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
    outline: {
      height: 48,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    outlineText: { color: colors.accent, fontSize: 15, fontWeight: 'bold' },
    button: {
      height: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent,
    },
    buttonText: { color: colors.accentText, fontSize: 16, fontWeight: 'bold' },
    dimmed: { opacity: 0.6 },
    disconnect: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    disconnectText: { color: colors.danger, fontSize: 15 },
  });
}
