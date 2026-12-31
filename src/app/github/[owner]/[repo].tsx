import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState, useSyncExternalStore } from 'react';
import { Alert } from 'react-native';

import { HeaderRefreshButton } from '../../../components/HeaderRefreshButton';
import { RemoteList } from '../../../components/RemoteList';
import { rememberRepo } from '../../../github/recent';
import { getClient } from '../../../github/session';
import { listFolder, recallTree, rememberTree, subscribeTree } from '../../../github/tree';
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
  const [refreshing, setRefreshing] = useState(false);
  const key = `${owner}/${repo}/${rest}`;
  const fetchTree = useCallback(async () => {
    const tree = await (await getClient()).listMarkdown(owner, repo, rest);
    rememberTree(key, tree);
    void rememberRepo(`${owner}/${repo}`);
    return tree;
  }, [key, owner, repo, rest]);
  const load = useCallback(
    async () => (dir === undefined ? null : recallTree(key)) ?? (await fetchTree()),
    [dir, key, fetchTree],
  );
  const { data: loaded, error, retry } = useRemote(load);
  // ほかのフォルダーで更新したときは、その新しい一覧を使う
  const latest = useSyncExternalStore(subscribeTree, () => recallTree(key));
  const data = loaded && (latest ?? loaded);

  /** GitHub から一覧を取り直す。失敗したら今の一覧を残す */
  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await fetchTree();
    } catch (e) {
      Alert.alert('更新できませんでした', e instanceof Error ? e.message : String(e));
    } finally {
      setRefreshing(false);
    }
  };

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
      <Stack.Screen
        options={{
          title: current.split('/').pop() || repo,
          headerRight: data
            ? () => <HeaderRefreshButton refreshing={refreshing} onPress={() => void refresh()} />
            : undefined,
        }}
      />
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
