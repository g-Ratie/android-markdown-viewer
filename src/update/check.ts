import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Alert, Linking } from 'react-native';

import { createClient } from '../github/client';
import { isNewer, toAppRelease, type AppRelease } from './release';

const LAST_CHECK_KEY = 'update/last-check/v1';
const DISMISSED_KEY = 'update/dismissed/v1';
const AUTO_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

type LastCheck = { checkedAt: number; release: AppRelease | null };

export const currentVersion = Constants.expoConfig?.version ?? '';

const newerOnly = (release: AppRelease | null) =>
  release && isNewer(release.version, currentVersion) ? release : null;

async function loadLastCheck(): Promise<LastCheck | null> {
  try {
    return JSON.parse((await AsyncStorage.getItem(LAST_CHECK_KEY)) ?? 'null') as LastCheck | null;
  } catch {
    return null;
  }
}

/** 今すぐ確認し、新しいバージョンがあれば返す。公開リポジトリなのでトークンは使わない */
export async function checkForUpdate(): Promise<AppRelease | null> {
  const release = toAppRelease(await createClient().latestRelease('g-Ratie', 'android-markdown-viewer'));
  const lastCheck: LastCheck = { checkedAt: Date.now(), release };
  await AsyncStorage.setItem(LAST_CHECK_KEY, JSON.stringify(lastCheck)).catch(() => undefined);
  return newerOnly(release);
}

/** 起動時の確認。通信は 1 日 1 回までで、「あとで」を押したバージョンは返さない */
export async function autoCheckForUpdate(): Promise<AppRelease | null> {
  const last = await loadLastCheck();
  const elapsed = last ? Date.now() - last.checkedAt : -1;
  const fresh = elapsed >= 0 && elapsed < AUTO_CHECK_INTERVAL_MS;
  const update = last && fresh ? newerOnly(last.release) : await checkForUpdate();
  return update && (await AsyncStorage.getItem(DISMISSED_KEY)) !== update.version ? update : null;
}

export async function dismissUpdate(version: string): Promise<void> {
  await AsyncStorage.setItem(DISMISSED_KEY, version);
}

/** ブラウザで APK をダウンロードする。インストールは端末の画面で行う */
export function downloadUpdate(release: AppRelease): void {
  Linking.openURL(release.apkUrl).catch(() => {
    Alert.alert('ダウンロードを開けませんでした', 'ブラウザが使えるか確かめてください。');
  });
}
