import * as SecureStore from 'expo-secure-store';

import { createClient, type GitHubClient } from './client';

/** GitHub のトークンは端末の暗号化された領域にだけ保存する */
const TOKEN_KEY = 'github-token';
const LOGIN_KEY = 'github-login';

export async function getClient(): Promise<GitHubClient> {
  return createClient({ token: await SecureStore.getItemAsync(TOKEN_KEY) });
}

/** 接続しているユーザー名。接続していなければ null */
export function getLogin(): Promise<string | null> {
  return SecureStore.getItemAsync(LOGIN_KEY);
}

/** トークンが使えることを確かめてから保存する */
export async function connect(token: string): Promise<string> {
  const login = await createClient({ token }).whoAmI();
  await SecureStore.setItemAsync(TOKEN_KEY, token);
  await SecureStore.setItemAsync(LOGIN_KEY, login);
  return login;
}

export async function disconnect(): Promise<void> {
  await SecureStore.deleteItemAsync(LOGIN_KEY);
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}
