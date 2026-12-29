import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import { RemoteList } from '../../../components/RemoteList';
import { rememberRepo } from '../../../github/recent';
import { getClient } from '../../../github/session';
import { useRemote } from '../../../github/useRemote';
import { importGitHubText } from '../../../library/store';

/** リポジトリにある Markdown ファイルの一覧。選ぶと本棚に入れて開く */
export default function RepoScreen() {
  const { owner, repo, rest = '' } = useLocalSearchParams<{ owner: string; repo: string; rest?: string }>();
  const [busyPath, setBusyPath] = useState<string | null>(null);
  const load = useCallback(async () => {
    const tree = await (await getClient()).listMarkdown(owner, repo, rest);
    void rememberRepo(`${owner}/${repo}`);
    return tree;
  }, [owner, repo, rest]);
  const { data, error, retry } = useRemote(load);

  const openFile = async (path: string) => {
    if (!data) return;
    setBusyPath(path);
    try {
      const source = { owner, repo, ref: data.ref, path };
      const entry = await importGitHubText(source, await (await getClient()).fetchMarkdown(source));
      router.push({ pathname: '/reader/[id]', params: { id: entry.id } });
    } catch (e) {
      Alert.alert('ファイルを開けませんでした', e instanceof Error ? e.message : String(e));
    } finally {
      setBusyPath(null);
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: repo }} />
      <RemoteList
        rows={
          data?.files.map((path) => {
            const slash = path.lastIndexOf('/');
            return { key: path, title: path.slice(slash + 1), detail: slash >= 0 ? path.slice(0, slash) : null };
          }) ?? null
        }
        error={error}
        emptyText="Markdown ファイルがありません。"
        notice={data?.truncated ? 'ファイルが多いため、一部だけを表示しています。' : null}
        busyKey={busyPath}
        onRetry={retry}
        onSelect={(path) => void openFile(path)}
      />
    </>
  );
}
