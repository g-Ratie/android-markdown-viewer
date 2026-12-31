import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { useColors } from '../ui/colors';

type Props = { refreshing: boolean; onPress: () => void };

/** ヘッダーの右に置く更新ボタン。読み込み中は押せなくする */
export function HeaderRefreshButton({ refreshing, onPress }: Props) {
  const colors = useColors();
  return (
    <Pressable
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      onPress={onPress}
      disabled={refreshing}
      accessibilityRole="button"
      accessibilityLabel="GitHub から最新の一覧を読み込む"
      accessibilityState={{ busy: refreshing, disabled: refreshing }}
    >
      {refreshing ? (
        <ActivityIndicator color={colors.accent} />
      ) : (
        <Text style={[styles.text, { color: colors.accent }]}>更新</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minWidth: 48, minHeight: 48, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  text: { fontSize: 15 },
});
