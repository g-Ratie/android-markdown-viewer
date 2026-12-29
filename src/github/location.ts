/** GitHub 上の場所の解釈と URL の組み立て。React Native には依存しない */

/** 本棚の項目がどのリポジトリのどのファイルかを表す */
export type GitHubSource = {
  owner: string;
  repo: string;
  /** ブランチ、タグ、コミット。既定のブランチを追うときは HEAD */
  ref: string;
  path: string;
};

export type GitHubLocation =
  | { kind: 'owner'; owner: string }
  /** rest は「ref/パス」。ref に / を含むことがあるので、ここでは分けない */
  | { kind: 'repo'; owner: string; repo: string; rest: string }
  | { kind: 'file'; owner: string; repo: string; rest: string };

const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/;
const REPO_RE = /^[A-Za-z0-9._-]+$/;
const MARKDOWN_RE = /\.(md|markdown|mdown|mkd)$/i;

export function isMarkdownPath(path: string): boolean {
  return MARKDOWN_RE.test(path);
}

function decode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** 入力欄の文字列 (ユーザー名、owner/repo、GitHub の URL) を読み取る。読めなければ null */
export function parseLocation(input: string): GitHubLocation | null {
  let text = input.trim();
  const isUrl = /^(https?:\/\/)?(www\.)?github\.com\//i.test(text);
  if (isUrl) text = text.replace(/[?#].*$/, '');
  text = text
    .replace(/^git@github\.com:/i, '')
    .replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '')
    .replace(/^@/, '');
  const segments = text.split('/').filter(Boolean).map((s) => (isUrl ? decode(s) : s));
  const [owner, rawRepo, type, ...rest] = segments;
  if (!owner || !OWNER_RE.test(owner)) return null;
  if (rawRepo === undefined) return { kind: 'owner', owner };
  const repo = rawRepo.replace(/\.git$/i, '');
  if (!REPO_RE.test(repo) || repo === '.' || repo === '..') return null;
  if (type === 'blob' && rest.length >= 2) return { kind: 'file', owner, repo, rest: rest.join('/') };
  if (type === 'tree' && rest.length >= 1) return { kind: 'repo', owner, repo, rest: rest.join('/') };
  // URL の issues などのページは、リポジトリそのものとして扱う
  if (type === undefined || isUrl) return { kind: 'repo', owner, repo, rest: '' };
  return null;
}

/** 「ref/パス」の分け方の候補。/ を含まない ref を先に試す */
export function splitRest(rest: string, limit = 4): { ref: string; path: string }[] {
  const segments = rest.split('/').filter(Boolean);
  if (segments.length === 0) return [{ ref: 'HEAD', path: '' }];
  return segments.slice(0, limit).map((_, i) => ({
    ref: segments.slice(0, i + 1).join('/'),
    path: segments.slice(i + 1).join('/'),
  }));
}

export function encodePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

export function rawUrl({ owner, repo, ref, path }: GitHubSource): string {
  return `https://raw.githubusercontent.com/${owner}/${repo}/${encodePath(ref)}/${encodePath(path)}`;
}

export function sameSource(a: GitHubSource, b: GitHubSource): boolean {
  return (
    a.owner.toLowerCase() === b.owner.toLowerCase() &&
    a.repo.toLowerCase() === b.repo.toLowerCase() &&
    a.ref === b.ref &&
    a.path === b.path
  );
}

/**
 * 本文の中の相対リンクを GitHub の URL にする。
 * 画像は中身を直接、リンクは GitHub のページを指す。相対でないものはそのまま返す。
 */
export function resolveRelative(source: GitHubSource, href: string, kind: 'image' | 'link'): string {
  if (!href || /^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(href)) return href;
  const match = /^([^?#]*)(.*)$/.exec(href);
  const target = match?.[1] ?? href;
  const suffix = match?.[2] ?? '';
  if (!target) return href;
  const base = target.startsWith('/') ? [] : source.path.split('/').slice(0, -1).map(encodeURIComponent);
  for (const segment of target.split('/')) {
    if (segment === '..') base.pop();
    else if (segment && segment !== '.') base.push(segment);
  }
  const root =
    kind === 'image'
      ? `https://raw.githubusercontent.com/${source.owner}/${source.repo}`
      : `https://github.com/${source.owner}/${source.repo}/blob`;
  return `${root}/${encodePath(source.ref)}/${base.join('/')}${suffix}`;
}

/** resolveRelative で作った画像の URL から、リポジトリの中の場所を取り出す。ほかの場所なら null */
export function imageSource(source: GitHubSource, url: string): GitHubSource | null {
  const prefix = rawUrl({ ...source, path: '' });
  if (!url.startsWith(prefix)) return null;
  const path = url.slice(prefix.length).replace(/[?#].*$/, '').split('/').map(decode).join('/');
  return path ? { ...source, path } : null;
}

const IMAGE_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  svg: 'image/svg+xml',
};

export function imageType(path: string): string | null {
  return IMAGE_TYPES[path.split('.').pop()?.toLowerCase() ?? ''] ?? null;
}
