import { useColorScheme } from 'react-native';

/** 本棚など、本文以外の画面の色 */
export type Colors = {
  background: string;
  surface: string;
  text: string;
  sub: string;
  border: string;
  accent: string;
  accentText: string;
  danger: string;
};

export const lightColors: Colors = {
  background: '#f5f5f5',
  surface: '#ffffff',
  text: '#1f1f1f',
  sub: '#7a7a7a',
  border: '#e3e3e3',
  accent: '#0f6fd6',
  accentText: '#ffffff',
  danger: '#d64545',
};

export const darkColors: Colors = {
  background: '#161616',
  surface: '#242424',
  text: '#e8e8e8',
  sub: '#9a9a9a',
  border: '#3a3a3a',
  accent: '#5aa9ff',
  accentText: '#0b1a2b',
  danger: '#ff6b6b',
};

export function colorsFor(scheme: string | null | undefined): Colors {
  return scheme === 'dark' ? darkColors : lightColors;
}

/** 端末のダークモード設定に合わせた色を返す */
export function useColors(): Colors {
  return colorsFor(useColorScheme());
}
