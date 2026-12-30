import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import { RemoteList } from '../../../components/RemoteList';
import { rememberRepo } from '../../../github/recent';
import { getClient } from '../../../github/session';
import { listFolder, recallTree, rememberTree } from '../../../github/tree';
import { useRemote } from '../../../github/useRemote';
import { importGitHubText } from '../../../library/store';

/** リポジトリの中をフォルダーごとにたどる画面。ファイルを選ぶと本棚に入れて開く */
export default function RepoScreen() {
  // dir はフォルダーをたどって開いたときだけ付く
  const { owner, repo, rest = '', dir } = useLocalSearchParams<{
    owner: string;
    repo: string;
    rest?: string;
    dir?: string;
  }>();
  const [busyPath, setBusyPath] = useState<string | null>(null);
  const load = useCallback(async () => {
    const key = `${owner}/${repo}/${rest}`;
    const known = dir === undefined ? null : recallTree(key);
    if (known) return known;
    const tree = await (await getClient()).listMarkdown(owner, repo, rest);
    rememberTree(key, tree);
    void rememberRepo(`${owner}/${repo}`);
    return tree;
  }, [owner, repo, rest, dir]);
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

  const current = dir ?? data?.dir ?? '';
  const items = data ? listFolder(data.files, current) : null;

  const select = (path: string) => {
    if (items?.find((item) => item.path === path)?.kind === 'folder') {
      router.push({ pathname: '/github/[owner]/[repo]', params: { owner, repo, rest, dir: path } });
    } else {
      void openFile(path);
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: current.split('/').pop() || repo }} />
      <RemoteList
        rows={
          items?.map(({ kind, name, path }) => ({ key: path, title: name, icon: kind === 'folder' ? '📁' : '📄' })) ??
          null
        }
        error={error}
        emptyText="Markdown ファイルがありません。"
        notice={data?.truncated ? 'ファイルが多いため、一部だけを表示しています。' : null}
        busyKey={busyPath}
        onRetry={retry}
        onSelect={select}
      />
    </>
  );
}
