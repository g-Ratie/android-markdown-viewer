import { router } from 'expo-router';
import { useCallback } from 'react';

import { RemoteList, repoDetail } from '../components/RemoteList';
import { getClient } from '../github/session';
import { useRemote } from '../github/useRemote';

/** 接続したトークンで読めるリポジトリの一覧 */
export default function MyReposScreen() {
  const { data, error, retry } = useRemote(useCallback(async () => (await getClient()).listMyRepos(), []));
  return (
    <RemoteList
      rows={
        data?.map((repo) => {
          const name = `${repo.owner}/${repo.name}`;
          return { key: name, title: name, detail: repoDetail(repo) };
        }) ?? null
      }
      error={error}
      emptyText="読めるリポジトリがありません。トークンの対象リポジトリを確かめてください。"
      onRetry={retry}
      onSelect={(name) => {
        const [owner, repo] = name.split('/');
        router.push({ pathname: '/github/[owner]/[repo]', params: { owner, repo } });
      }}
    />
  );
}
