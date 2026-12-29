import { sameSource, type GitHubSource } from '../github/location';

/** 本棚に並べる 1 冊分の情報。本文はファイルに、これはストレージに保存する */
export type LibraryEntry = {
  id: string;
  title: string;
  fileName: string;
  addedAt: number;
  openedAt: number;
  /** 最後に読んでいたページ (0 始まり) */
  page: number;
  /** ページ内のスクロール位置 (0 から 1) */
  ratio: number;
  /** 総ページ数。開くまでは 0 */
  totalPages: number;
  /** GitHub から取り込んだものだけが持つ */
  source?: GitHubSource;
};

export function newEntryId(now: number = Date.now(), random: number = Math.random()): string {
  return `${now.toString(36)}-${Math.floor(random * 36 ** 6).toString(36).padStart(6, '0')}`;
}

/**
 * URI からファイル名らしきものを取り出す。
 * content:// の URI は名前を含まないことも多いので、その場合は null を返す。
 */
export function fileNameFromUri(uri: string): string | null {
  let tail = uri.split(/[?#]/)[0].split('/').pop() ?? '';
  try {
    tail = decodeURIComponent(tail);
  } catch {
    // そのまま使う
  }
  tail = tail.split(/[/:]/).pop() ?? '';
  return /\.(md|markdown|mdown|mkd|txt)$/i.test(tail) ? tail : null;
}

/** 同じファイルをもう一度開いたときに使う既存の項目を探す */
export function findSameDocument(
  entries: LibraryEntry[],
  fileName: string,
  title: string,
): LibraryEntry | undefined {
  return entries.find((e) => !e.source && e.fileName === fileName && e.title === title);
}

export function findSameSource(entries: LibraryEntry[], source: GitHubSource): LibraryEntry | undefined {
  return entries.find((e) => e.source && sameSource(e.source, source));
}

/** ファイル名から拡張子を外して表示名にする */
export function titleFromFileName(fileName: string): string {
  const base = fileName.split('/').pop() ?? fileName;
  const stripped = base.replace(/\.(md|markdown|mdown|mkd|txt)$/i, '');
  return stripped || base || '無題';
}

/** 最近開いた順に並べる */
export function sortEntries(entries: LibraryEntry[]): LibraryEntry[] {
  return [...entries].sort((a, b) => b.openedAt - a.openedAt);
}

export function upsertEntry(entries: LibraryEntry[], entry: LibraryEntry): LibraryEntry[] {
  return sortEntries([entry, ...entries.filter((e) => e.id !== entry.id)]);
}

export function removeEntry(entries: LibraryEntry[], id: string): LibraryEntry[] {
  return entries.filter((e) => e.id !== id);
}

/** 本棚に出す読書の進み具合 (0 から 1) */
export function readingProgress(entry: Pick<LibraryEntry, 'page' | 'ratio' | 'totalPages'>): number {
  if (entry.totalPages <= 0) return 0;
  const value = (entry.page + entry.ratio) / entry.totalPages;
  return Math.min(1, Math.max(0, value));
}

export function parseEntries(raw: string | null): LibraryEntry[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter(isEntry);
  } catch {
    return [];
  }
}

function isEntry(value: unknown): value is LibraryEntry {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'string' &&
    typeof v.title === 'string' &&
    typeof v.fileName === 'string' &&
    typeof v.addedAt === 'number' &&
    typeof v.openedAt === 'number' &&
    typeof v.page === 'number' &&
    typeof v.ratio === 'number' &&
    typeof v.totalPages === 'number' &&
    (v.source === undefined || isSource(v.source))
  );
}

function isSource(value: unknown): value is GitHubSource {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return [v.owner, v.repo, v.ref, v.path].every((x) => typeof x === 'string');
}
