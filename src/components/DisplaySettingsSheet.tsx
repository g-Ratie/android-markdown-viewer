import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  FONT_SIZE_LABELS,
  LINE_SPACING_LABELS,
  THEME_LABELS,
  THEME_ORDER,
  THEMES,
  type FontFamily,
  type LineSpacing,
  type ReaderSettings,
} from '../novel/settings';

type Props = {
  visible: boolean;
  settings: ReaderSettings;
  /** 開いているファイルの文字数。読み込み中は null */
  characterCount: number | null;
  onChange: (patch: Partial<ReaderSettings>) => void;
  onClose: () => void;
};

const FONT_OPTIONS: { value: FontFamily; label: string }[] = [
  { value: 'gothic', label: 'ゴシック' },
  { value: 'mincho', label: '明朝' },
];

const SPACING_OPTIONS: LineSpacing[] = ['narrow', 'wide'];

export function DisplaySettingsSheet({ visible, settings, characterCount, onChange, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const theme = THEMES[settings.theme];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="閉じる" />
      <View
        style={[
          styles.sheet,
          { backgroundColor: theme.background, paddingBottom: insets.bottom + 20, borderColor: theme.sub },
        ]}
      >
        <View style={[styles.handle, { backgroundColor: theme.sub }]} />

        {characterCount !== null && (
          <View style={styles.countRow} accessible>
            <Text style={[styles.countLabel, { color: theme.sub }]}>文字数</Text>
            <Text style={[styles.countValue, { color: theme.text }]}>{characterCount.toLocaleString('ja-JP')}文字</Text>
          </View>
        )}

        <Text style={[styles.label, { color: theme.sub }]}>文字サイズ</Text>
        <View style={styles.row}>
          {FONT_SIZE_LABELS.map((label, index) => {
            const selected = settings.fontSize === index;
            return (
              <Pressable
                key={label}
                onPress={() => onChange({ fontSize: index })}
                style={[
                  styles.pill,
                  { borderColor: selected ? theme.accent : theme.sub },
                  selected && { borderWidth: 2 },
                ]}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={`文字サイズ ${label}`}
              >
                <Text style={{ color: selected ? theme.accent : theme.text, fontSize: 12 + index * 3 }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.label, { color: theme.sub }]}>行間</Text>
        <View style={styles.row}>
          {SPACING_OPTIONS.map((spacing) => {
            const selected = settings.lineSpacing === spacing;
            return (
              <Pressable
                key={spacing}
                onPress={() => onChange({ lineSpacing: spacing })}
                style={[
                  styles.pill,
                  { borderColor: selected ? theme.accent : theme.sub },
                  selected && { borderWidth: 2 },
                ]}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={`行間 ${LINE_SPACING_LABELS[spacing]}`}
              >
                <Text style={{ color: selected ? theme.accent : theme.text, fontSize: 15 }}>
                  {LINE_SPACING_LABELS[spacing]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.label, { color: theme.sub }]}>フォント</Text>
        <View style={styles.row}>
          {FONT_OPTIONS.map((option) => {
            const selected = settings.fontFamily === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => onChange({ fontFamily: option.value })}
                style={[
                  styles.pill,
                  { borderColor: selected ? theme.accent : theme.sub },
                  selected && { borderWidth: 2 },
                ]}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
              >
                <Text
                  style={{
                    color: selected ? theme.accent : theme.text,
                    fontFamily: option.value === 'mincho' ? 'serif' : 'sans-serif',
                    fontSize: 15,
                  }}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.label, { color: theme.sub }]}>背景色</Text>
        <View style={styles.row}>
          {THEME_ORDER.map((name) => {
            const t = THEMES[name];
            const selected = settings.theme === name;
            return (
              <Pressable
                key={name}
                onPress={() => onChange({ theme: name })}
                style={styles.swatchWrap}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={THEME_LABELS[name]}
              >
                <View
                  style={[
                    styles.swatch,
                    { backgroundColor: t.background, borderColor: selected ? theme.accent : theme.sub },
                    selected && { borderWidth: 3 },
                  ]}
                >
                  <Text style={{ color: t.text, fontSize: 14 }}>あ</Text>
                </View>
                <Text style={[styles.swatchLabel, { color: selected ? theme.accent : theme.sub }]}>
                  {THEME_LABELS[name]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.25)' },
  sheet: {
    paddingHorizontal: 20,
    paddingTop: 10,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, opacity: 0.5, marginBottom: 8 },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  countLabel: { fontSize: 12 },
  countValue: { fontSize: 15 },
  label: { fontSize: 12, marginTop: 16, marginBottom: 8 },
  row: { flexDirection: 'row', gap: 10 },
  pill: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchWrap: { flex: 1, alignItems: 'center', gap: 4 },
  swatch: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchLabel: { fontSize: 11 },
});
