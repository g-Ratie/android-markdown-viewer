export type FontFamily = 'gothic' | 'mincho';
export type ThemeName = 'white' | 'black' | 'blue' | 'yellow' | 'gray';
export type LineSpacing = 'narrow' | 'wide';

export type ReaderSettings = {
  fontFamily: FontFamily;
  /** FONT_SIZES のインデックス (0: 小, 1: 中, 2: 大) */
  fontSize: number;
  lineSpacing: LineSpacing;
  theme: ThemeName;
};

/** 基準 16px に対する倍率 */
export const BASE_FONT_SIZE = 16;
export const FONT_SCALES = [0.8, 1, 1.2] as const;
export const FONT_SIZES = FONT_SCALES.map((scale) => Math.round(BASE_FONT_SIZE * scale * 10) / 10);
export const FONT_SIZE_LABELS = ['小', '中', '大'] as const;

/** CSS の line-height に渡す値 */
export const LINE_HEIGHTS: Record<LineSpacing, string> = {
  narrow: 'normal',
  wide: '1.8',
};
export const LINE_SPACING_LABELS: Record<LineSpacing, string> = {
  narrow: 'せまい',
  wide: '広い',
};

/** 文字サイズ「中」、行間「広い」が基準 */
export const DEFAULT_SETTINGS: ReaderSettings = {
  fontFamily: 'gothic',
  fontSize: 1,
  lineSpacing: 'wide',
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
    sub: '#969696',
    accent: '#0096fa',
    bar: 'rgba(255,255,255,0.97)',
    barText: '#1f1f1f',
    statusBar: 'dark',
  },
  black: {
    background: '#1f1f1f',
    text: '#b7b7b7',
    sub: '#858585',
    accent: '#5fb6f5',
    bar: 'rgba(31,31,31,0.97)',
    barText: '#b7b7b7',
    statusBar: 'light',
  },
  blue: {
    background: '#edf7ff',
    text: '#4d3e2a',
    sub: '#969696',
    accent: '#0096fa',
    bar: 'rgba(237,247,255,0.97)',
    barText: '#4d3e2a',
    statusBar: 'dark',
  },
  yellow: {
    background: '#fbf0d9',
    text: '#4d3e2a',
    sub: '#969696',
    accent: '#a45a1c',
    bar: 'rgba(251,240,217,0.97)',
    barText: '#4d3e2a',
    statusBar: 'dark',
  },
  gray: {
    background: '#f5f5f5',
    text: '#333333',
    sub: '#969696',
    accent: '#0096fa',
    bar: 'rgba(245,245,245,0.97)',
    barText: '#333333',
    statusBar: 'dark',
  },
};

export const THEME_ORDER: ThemeName[] = ['white', 'gray', 'yellow', 'blue', 'black'];

export const THEME_LABELS: Record<ThemeName, string> = {
  white: '白',
  black: '黒',
  blue: '青',
  yellow: '黄',
  gray: '灰',
};

export function normalizeSettings(value: unknown): ReaderSettings {
  const v = (typeof value === 'object' && value !== null ? value : {}) as Partial<ReaderSettings>;
  return {
    fontFamily: v.fontFamily === 'mincho' ? 'mincho' : 'gothic',
    fontSize:
      typeof v.fontSize === 'number' && Number.isInteger(v.fontSize)
        ? Math.min(Math.max(v.fontSize, 0), FONT_SCALES.length - 1)
        : DEFAULT_SETTINGS.fontSize,
    lineSpacing: v.lineSpacing === 'narrow' ? 'narrow' : 'wide',
    theme: v.theme && v.theme in THEMES ? v.theme : DEFAULT_SETTINGS.theme,
  };
}
