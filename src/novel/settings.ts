export type FontFamily = 'mincho' | 'gothic';
export type ThemeName = 'white' | 'cream' | 'gray' | 'black';

export type ReaderSettings = {
  fontFamily: FontFamily;
  /** FONT_SIZES のインデックス */
  fontSize: number;
  theme: ThemeName;
};

export const FONT_SIZES = [14, 16, 18, 20, 23] as const;

export const DEFAULT_SETTINGS: ReaderSettings = {
  fontFamily: 'mincho',
  fontSize: 2,
  theme: 'white',
};

export type ThemeColors = {
  background: string;
  text: string;
  sub: string;
  accent: string;
  /** 本文の上に重ねるツールバーの色 */
  bar: string;
  barText: string;
  statusBar: 'light' | 'dark';
};

export const THEMES: Record<ThemeName, ThemeColors> = {
  white: {
    background: '#ffffff',
    text: '#1f1f1f',
    sub: '#858585',
    accent: '#0f6fd6',
    bar: 'rgba(255,255,255,0.96)',
    barText: '#1f1f1f',
    statusBar: 'dark',
  },
  cream: {
    background: '#f6efdf',
    text: '#3a2f22',
    sub: '#8f806b',
    accent: '#a45a1c',
    bar: 'rgba(246,239,223,0.96)',
    barText: '#3a2f22',
    statusBar: 'dark',
  },
  gray: {
    background: '#3c3d40',
    text: '#e4e4e4',
    sub: '#a4a5a8',
    accent: '#8cc4ff',
    bar: 'rgba(60,61,64,0.96)',
    barText: '#e4e4e4',
    statusBar: 'light',
  },
  black: {
    background: '#111111',
    text: '#cfcfcf',
    sub: '#7c7c7c',
    accent: '#7db7ff',
    bar: 'rgba(17,17,17,0.96)',
    barText: '#cfcfcf',
    statusBar: 'light',
  },
};

export const THEME_LABELS: Record<ThemeName, string> = {
  white: '白',
  cream: '生成り',
  gray: 'グレー',
  black: '黒',
};

export function normalizeSettings(value: unknown): ReaderSettings {
  const v = (typeof value === 'object' && value !== null ? value : {}) as Partial<ReaderSettings>;
  return {
    fontFamily: v.fontFamily === 'gothic' ? 'gothic' : 'mincho',
    fontSize:
      typeof v.fontSize === 'number' && Number.isInteger(v.fontSize)
        ? Math.min(Math.max(v.fontSize, 0), FONT_SIZES.length - 1)
        : DEFAULT_SETTINGS.fontSize,
    theme: v.theme && v.theme in THEMES ? v.theme : DEFAULT_SETTINGS.theme,
  };
}
