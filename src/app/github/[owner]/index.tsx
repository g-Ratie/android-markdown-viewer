import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';

import { RemoteList, repoDetail } from '../../../components/RemoteList';
import { getClient } from '../../../github/session';
import { useRemote } from '../../../github/useRemote';

/** ユーザーや組織のリポジトリの一覧 */
export default function OwnerScreen() {
  const { owner } = useLocalSearchParams<{ owner: string }>();
  const { data, error, retry } = useRemote(useCallback(async () => (await getClient()).listRepos(owner), [owner]));
  return (
    <>
      <Stack.Screen options={{ title: owner }} />
      <RemoteList
        rows={data?.map((repo) => ({ key: repo.name, title: repo.name, detail: repoDetail(repo) })) ?? null}
        error={error}
        emptyText="リポジトリがありません。"
        notice={data && data.length >= 100 ? '公開リポジトリは、更新の新しい 100 件だけを表示しています。' : null}
        onRetry={retry}
        onSelect={(repo) => router.push({ pathname: '/github/[owner]/[repo]', params: { owner, repo } })}
      />
    </>
  );
}
