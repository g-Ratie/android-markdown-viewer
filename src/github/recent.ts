import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'github/recent-repos/v1';
const MAX = 8;

/** 最近開いたリポジトリ (owner/repo) */
export async function loadRecentRepos(): Promise<string[]> {
  try {
    const value: unknown = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]');
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export async function rememberRepo(name: string): Promise<void> {
  const others = (await loadRecentRepos()).filter((v) => v.toLowerCase() !== name.toLowerCase());
  await AsyncStorage.setItem(KEY, JSON.stringify([name, ...others].slice(0, MAX)));
}
