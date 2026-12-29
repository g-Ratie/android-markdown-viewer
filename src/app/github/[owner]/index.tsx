import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';

import { RemoteList } from '../../../components/RemoteList';
import { listRepos } from '../../../github/client';
import { useRemote } from '../../../github/useRemote';

/** ユーザーや組織の公開リポジトリの一覧 */
export default function OwnerScreen() {
  const { owner } = useLocalSearchParams<{ owner: string }>();
  const { data, error, retry } = useRemote(useCallback(() => listRepos(owner), [owner]));
  return (
    <>
      <Stack.Screen options={{ title: owner }} />
      <RemoteList
        rows={data?.map((repo) => ({ key: repo.name, title: repo.name, detail: repo.description })) ?? null}
        error={error}
        emptyText="公開リポジトリがありません。"
        notice={data && data.length >= 100 ? '更新の新しい 100 件だけを表示しています。' : null}
        onRetry={retry}
        onSelect={(repo) => router.push({ pathname: '/github/[owner]/[repo]', params: { owner, repo } })}
      />
    </>
  );
}
