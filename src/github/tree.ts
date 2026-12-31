import type { MarkdownTree } from './client';

export type FolderItem = { kind: 'folder' | 'file'; name: string; path: string };

/**
 * フォルダーの直下にあるものを、GitHub と同じくフォルダーを先にして返す。
 * files は Markdown だけなので、中に Markdown が一つもないフォルダーは出てこない。
 */
export function listFolder(files: string[], dir: string): FolderItem[] {
  const prefix = dir ? `${dir}/` : '';
  const folders = new Map<string, FolderItem>();
  const items: FolderItem[] = [];
  for (const path of files) {
    if (!path.startsWith(prefix)) continue;
    const [name, ...below] = path.slice(prefix.length).split('/');
    if (below.length === 0) items.push({ kind: 'file', name, path });
    else if (!folders.has(name)) folders.set(name, { kind: 'folder', name, path: prefix + name });
  }
  return [...folders.values(), ...items];
}

// フォルダーを開くたびに読み直さないよう、最後に読んだリポジトリの一覧を覚えておく
let last: { key: string; tree: MarkdownTree } | null = null;
const listeners = new Set<() => void>();

export function rememberTree(key: string, tree: MarkdownTree): void {
  last = { key, tree };
  listeners.forEach((listener) => listener());
}

/** 一覧が読み直されたら知らせる。戻った先のフォルダーにも新しい一覧を出すために使う */
export function subscribeTree(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function recallTree(key: string): MarkdownTree | null {
  return last?.key === key ? last.tree : null;
}
