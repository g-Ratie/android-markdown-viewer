import { isMarkdownPath, rawUrl, splitRest, type GitHubSource } from './location';

/** 公開リポジトリをログインなしで読むためのクライアント */

export type RepoSummary = { name: string; description: string | null };
export type MarkdownTree = { ref: string; files: string[]; truncated: boolean };

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

const API = 'https://api.github.com';
const TIMEOUT_MS = 20_000;

export class GitHubError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'GitHubError';
  }
}

function messageFor(response: Response): string {
  const { status } = response;
  if (status === 429 || (status === 403 && response.headers.get('x-ratelimit-remaining') === '0')) {
    const reset = Number(response.headers.get('x-ratelimit-reset'));
    const minutes = reset > 0 ? Math.max(1, Math.ceil((reset * 1000 - Date.now()) / 60_000)) : null;
    return `GitHub の利用回数の上限に達しました。${minutes ? `${minutes} 分ほど` : 'しばらく'}待ってからやり直してください。`;
  }
  if (status === 404) return '見つかりませんでした。名前を確かめてください。非公開のリポジトリは開けません。';
  if (status === 409) return 'このリポジトリは空です。';
  return `GitHub から読み込めませんでした (${status})。`;
}

async function request<T>(url: string, read: (response: Response) => Promise<T>, fetchImpl: Fetch): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, { signal: controller.signal });
    if (!response.ok) throw new GitHubError(messageFor(response), response.status);
    return await read(response);
  } catch (error) {
    if (error instanceof GitHubError) throw error;
    throw new GitHubError('GitHub に接続できませんでした。通信環境を確かめてください。', 0);
  } finally {
    clearTimeout(timer);
  }
}

/** 候補を順に試し、404 のときだけ次へ進む */
async function firstFound<C, T>(candidates: C[], load: (candidate: C) => Promise<T>): Promise<T> {
  let firstError: unknown;
  for (const candidate of candidates) {
    try {
      return await load(candidate);
    } catch (error) {
      if (!(error instanceof GitHubError) || error.status !== 404) throw error;
      firstError ??= error;
    }
  }
  throw firstError;
}

/** 公開リポジトリを更新の新しい順に返す (最大 100 件) */
export async function listRepos(owner: string, fetchImpl: Fetch = fetch): Promise<RepoSummary[]> {
  const url = `${API}/users/${encodeURIComponent(owner)}/repos?sort=pushed&per_page=100`;
  const repos = await request(url, (r) => r.json() as Promise<RepoSummary[]>, fetchImpl);
  return repos.map(({ name, description }) => ({ name, description }));
}

/** リポジトリ (またはその中のフォルダー) にある Markdown ファイルを一覧にする */
export function listMarkdown(
  owner: string,
  repo: string,
  rest: string,
  fetchImpl: Fetch = fetch,
): Promise<MarkdownTree> {
  return firstFound(splitRest(rest), async ({ ref, path }) => {
    const url = `${API}/repos/${owner}/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`;
    const body = await request(
      url,
      (r) => r.json() as Promise<{ tree: { path: string; type: string }[]; truncated: boolean }>,
      fetchImpl,
    );
    const prefix = path ? `${path}/` : '';
    const files = body.tree
      .filter((item) => item.type === 'blob' && item.path.startsWith(prefix) && isMarkdownPath(item.path))
      .map((item) => item.path);
    return { ref, files, truncated: body.truncated };
  });
}

export function fetchMarkdown(source: GitHubSource, fetchImpl: Fetch = fetch): Promise<string> {
  return request(rawUrl(source), (r) => r.text(), fetchImpl);
}

/**
 * ファイルの URL から本文を読む。
 * 取得先の URL はどこまでが ref でも同じ形になるので、最初の区切りまでを ref とみなす。
 */
export async function fetchFromRest(
  owner: string,
  repo: string,
  rest: string,
  fetchImpl: Fetch = fetch,
): Promise<{ source: GitHubSource; text: string }> {
  const source = { owner, repo, ...splitRest(rest, 1)[0] };
  return { source, text: await fetchMarkdown(source, fetchImpl) };
}
