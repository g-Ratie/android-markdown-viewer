import type { ApiRelease } from '../update/release';
import { encodePath, isMarkdownPath, rawUrl, splitRest, type GitHubSource } from './location';

/** GitHub を読むだけのクライアント。トークンがあれば非公開リポジトリも読める */

export type RepoSummary = { owner: string; name: string; description: string | null; isPrivate: boolean };
/** dir は最初に開くフォルダー。リポジトリ全体なら空 */
export type MarkdownTree = { ref: string; dir: string; files: string[]; truncated: boolean };

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
type ApiRepo = { owner: { login: string }; name: string; description: string | null; private: boolean };

const API = 'https://api.github.com';
const TIMEOUT_MS = 20_000;
const PER_PAGE = 100;
const MAX_PAGES = 5;

export class GitHubError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'GitHubError';
  }
}

function messageFor(response: Response, hasToken: boolean): string {
  const { status } = response;
  if (status === 429 || (status === 403 && response.headers.get('x-ratelimit-remaining') === '0')) {
    const reset = Number(response.headers.get('x-ratelimit-reset'));
    const minutes = reset > 0 ? Math.max(1, Math.ceil((reset * 1000 - Date.now()) / 60_000)) : null;
    return `GitHub の利用回数の上限に達しました。${minutes ? `${minutes} 分ほど` : 'しばらく'}待ってからやり直してください。`;
  }
  if (status === 401) return 'トークンが無効か、期限が切れています。GitHub の接続設定からやり直してください。';
  if (status === 403 && hasToken) return 'このトークンでは読めません。Contents の読み取り権限を確かめてください。';
  if (status === 404) {
    return hasToken
      ? '見つかりませんでした。名前と、トークンの対象に入っているリポジトリかどうかを確かめてください。'
      : '見つかりませんでした。非公開リポジトリなら、先に GitHub の接続設定をしてください。';
  }
  if (status === 409) return 'このリポジトリは空です。';
  return `GitHub から読み込めませんでした (${status})。`;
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

function toSummary(repo: ApiRepo): RepoSummary {
  return { owner: repo.owner.login, name: repo.name, description: repo.description, isPrivate: repo.private };
}

export type GitHubClient = ReturnType<typeof createClient>;

export function createClient({ token = null, fetchImpl = fetch }: { token?: string | null; fetchImpl?: Fetch } = {}) {
  async function request<T>(url: string, read: (response: Response) => Promise<T>, accept?: string): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    // トークンは API にだけ送る
    const authorized = token !== null && url.startsWith(`${API}/`);
    const headers: Record<string, string> = {};
    if (accept) headers.Accept = accept;
    if (authorized) headers.Authorization = `Bearer ${token}`;
    try {
      const response = await fetchImpl(url, { signal: controller.signal, headers, cache: 'no-store' });
      if (!response.ok) throw new GitHubError(messageFor(response, authorized), response.status);
      return await read(response);
    } catch (error) {
      if (error instanceof GitHubError) throw error;
      throw new GitHubError('GitHub に接続できませんでした。通信環境を確かめてください。', 0);
    } finally {
      clearTimeout(timer);
    }
  }

  const json = <T>(path: string) => request(`${API}${path}`, (r) => r.json() as Promise<T>);

  /** ファイルの中身を読む。トークンがなければ API の回数制限にかからない経路を使う */
  function readFile<T>(source: GitHubSource, read: (response: Response) => Promise<T>): Promise<T> {
    if (token === null) return request(rawUrl(source), read);
    const ref = source.ref === 'HEAD' ? '' : `?ref=${encodeURIComponent(source.ref)}`;
    const url = `${API}/repos/${source.owner}/${source.repo}/contents/${encodePath(source.path)}${ref}`;
    return request(url, read, 'application/vnd.github.raw+json');
  }

  const fetchMarkdown = (source: GitHubSource) => readFile(source, (r) => r.text());

  /** トークンで読めるリポジトリを更新の新しい順に返す (最大 500 件) */
  async function listMyRepos(): Promise<RepoSummary[]> {
    const all: RepoSummary[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const repos = await json<ApiRepo[]>(`/user/repos?sort=pushed&per_page=${PER_PAGE}&page=${page}`);
      all.push(...repos.map(toSummary));
      if (repos.length < PER_PAGE) break;
    }
    return all;
  }

  return {
    fetchMarkdown,
    listMyRepos,

    fetchImage: (source: GitHubSource) => readFile(source, (r) => r.blob()),

    /** 下書きとプレリリースを除いた最新のリリース */
    latestRelease: (owner: string, repo: string) => json<ApiRelease>(`/repos/${owner}/${repo}/releases/latest`),

    /** トークンの持ち主のユーザー名 */
    async whoAmI(): Promise<string> {
      return (await json<{ login: string }>('/user')).login;
    },

    /** ユーザーや組織のリポジトリ。公開のものに、トークンで読める非公開のものを足す */
    async listRepos(owner: string): Promise<RepoSummary[]> {
      const publicRepos = (
        await json<ApiRepo[]>(`/users/${encodeURIComponent(owner)}/repos?sort=pushed&per_page=${PER_PAGE}`)
      ).map(toSummary);
      if (token === null) return publicRepos;
      const mine = await listMyRepos();
      return [...mine.filter((r) => r.isPrivate && r.owner.toLowerCase() === owner.toLowerCase()), ...publicRepos];
    },

    /** リポジトリ (またはその中のフォルダー) にある Markdown ファイルを一覧にする */
    listMarkdown(owner: string, repo: string, rest: string): Promise<MarkdownTree> {
      return firstFound(splitRest(rest), async ({ ref, path }) => {
        const body = await json<{ tree: { path: string; type: string }[]; truncated: boolean }>(
          `/repos/${owner}/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`,
        );
        const prefix = path ? `${path}/` : '';
        const files = body.tree
          .filter((item) => item.type === 'blob' && item.path.startsWith(prefix) && isMarkdownPath(item.path))
          .map((item) => item.path);
        return { ref, dir: path, files, truncated: body.truncated };
      });
    },

    /** ファイルの URL の「ref/パス」から本文を読む。どこまでが ref かは、実際に読めたもので決める */
    fetchFromRest(owner: string, repo: string, rest: string): Promise<{ source: GitHubSource; text: string }> {
      const candidates = splitRest(rest).filter((c) => c.path);
      // トークンなしの URL は、どこまでが ref でも同じ形になる
      return firstFound(token === null ? candidates.slice(0, 1) : candidates, async ({ ref, path }) => {
        const source = { owner, repo, ref, path };
        return { source, text: await fetchMarkdown(source) };
      });
    },
  };
}
