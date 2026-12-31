import { describe, expect, it, vi } from 'vitest';

import { findSameDocument, findSameSource, parseEntries, type LibraryEntry } from '../library/entries';
import { parseNovel } from '../novel/parse';
import { createClient } from './client';
import { listFolder, recallTree, rememberTree, subscribeTree } from './tree';
import { imageSource, parseLocation, rawUrl, resolveRelative, splitRest } from './location';

const source = { owner: 'o', repo: 'r', ref: 'HEAD', path: 'docs/第1話.md' };

/** URL ごとの応答を返す fetch。ない URL は 404 */
function fakeFetch(routes: Record<string, unknown>) {
  const calls: { url: string; auth?: string }[] = [];
  const impl = async (url: string, init?: RequestInit) => {
    calls.push({ url, auth: (init?.headers as Record<string, string> | undefined)?.Authorization });
    if (!(url in routes)) return new Response('', { status: 404 });
    const body = routes[url];
    return body instanceof Response ? body : new Response(typeof body === 'string' ? body : JSON.stringify(body));
  };
  return { impl, calls };
}

describe('parseLocation', () => {
  it.each([
    ['octocat', { kind: 'owner', owner: 'octocat' }],
    ['https://github.com/octocat/', { kind: 'owner', owner: 'octocat' }],
    [' o/r ', { kind: 'repo', owner: 'o', repo: 'r', rest: '' }],
    ['git@github.com:o/r.git', { kind: 'repo', owner: 'o', repo: 'r', rest: '' }],
    ['github.com/o/r?tab=readme-ov-file#top', { kind: 'repo', owner: 'o', repo: 'r', rest: '' }],
    ['https://github.com/o/r/issues/3', { kind: 'repo', owner: 'o', repo: 'r', rest: '' }],
    ['https://github.com/o/r/tree/main/docs', { kind: 'repo', owner: 'o', repo: 'r', rest: 'main/docs' }],
    [
      'https://github.com/o/r/blob/main/%E7%AC%AC1%E8%A9%B1.md#L3',
      { kind: 'file', owner: 'o', repo: 'r', rest: 'main/第1話.md' },
    ],
  ])('%s', (input, expected) => {
    expect(parseLocation(input)).toEqual(expected);
  });

  it.each(['', 'https://example.com/o/r', 'o/r/x', 'o/..', 'あ/い'])('読めない入力: %s', (input) => {
    expect(parseLocation(input)).toBeNull();
  });
});

describe('URL', () => {
  it('パスをエンコードする', () => {
    expect(rawUrl({ ...source, path: 'a b/#1.md' })).toBe('https://raw.githubusercontent.com/o/r/HEAD/a%20b/%231.md');
  });

  it('ref の候補を短い順に出す', () => {
    expect(splitRest('')).toEqual([{ ref: 'HEAD', path: '' }]);
    expect(splitRest('feat/x/a.md').slice(0, 2)).toEqual([
      { ref: 'feat', path: 'x/a.md' },
      { ref: 'feat/x', path: 'a.md' },
    ]);
  });

  it('相対パスを解決する', () => {
    expect(resolveRelative(source, '../img/a.png?x=1', 'image')).toBe(
      'https://raw.githubusercontent.com/o/r/HEAD/img/a.png?x=1',
    );
    expect(resolveRelative(source, './b.md#s', 'link')).toBe('https://github.com/o/r/blob/HEAD/docs/b.md#s');
    expect(resolveRelative(source, '/b.md', 'link')).toBe('https://github.com/o/r/blob/HEAD/b.md');
    for (const href of ['#page-2', 'https://example.com/', '//example.com/a', 'mailto:a@example.com']) {
      expect(resolveRelative(source, href, 'link')).toBe(href);
    }
  });

  it('本文の画像とリンクに反映する', () => {
    const { html } = parseNovel('![絵](a.png) [次](b.md) [跳ぶ](#page-2)', (h, k) => resolveRelative(source, h, k)).pages[0];
    expect(html).toContain('src="https://raw.githubusercontent.com/o/r/HEAD/docs/a.png"');
    expect(html).toContain('href="https://github.com/o/r/blob/HEAD/docs/b.md"');
    expect(html).toContain('data-jump="2"');
    expect(parseNovel('![絵](a.png)').pages[0].html).toContain('src="a.png"');
  });
});

describe('client', () => {
  const treeUrl = (ref: string) => `https://api.github.com/repos/o/r/git/trees/${ref}?recursive=1`;
  const tree = {
    truncated: false,
    tree: [
      { path: 'README.md', type: 'blob' },
      { path: 'docs', type: 'tree' },
      { path: 'docs/a.markdown', type: 'blob' },
      { path: 'docs/a.png', type: 'blob' },
    ],
  };

  it('Markdown だけを一覧にする', async () => {
    const { impl } = fakeFetch({ [treeUrl('HEAD')]: tree });
    expect((await createClient({ fetchImpl: impl }).listMarkdown('o', 'r', '')).files).toEqual(['README.md', 'docs/a.markdown']);
  });

  it('/ を含むブランチのフォルダーを見つける', async () => {
    const { impl } = fakeFetch({ [treeUrl('feat%2Fx')]: tree });
    expect(await createClient({ fetchImpl: impl }).listMarkdown('o', 'r', 'feat/x/docs')).toEqual({
      ref: 'feat/x',
      dir: 'docs',
      files: ['docs/a.markdown'],
      truncated: false,
    });
  });

  it('/ を含むブランチのファイルを読む', async () => {
    const { impl } = fakeFetch({ 'https://raw.githubusercontent.com/o/r/feat/x/a.md': '# A' });
    const result = await createClient({ fetchImpl: impl }).fetchFromRest('o', 'r', 'feat/x/a.md');
    expect(result.text).toBe('# A');
  });

  it('失敗の理由を伝える', async () => {
    const limited = new Response('', { status: 403, headers: { 'x-ratelimit-remaining': '0' } });
    const { impl, calls } = fakeFetch({ [treeUrl('a')]: limited });
    await expect(createClient({ fetchImpl: impl }).listMarkdown('o', 'r', 'a/b')).rejects.toThrow('上限');
    expect(calls).toHaveLength(1);
    await expect(createClient({ fetchImpl: impl }).listRepos('none')).rejects.toThrow('見つかりません');
    await expect(createClient({ fetchImpl: () => Promise.reject(new TypeError('offline')) }).listRepos('o')).rejects.toThrow('接続できません');
  });
});

describe('listFolder', () => {
  const files = ['README.md', 'novel/ch1/a.md', 'novel/ch1/b.md', 'novel/intro.md', 'novel2/x.md'];

  it('フォルダーを先に、直下のものだけを返す', () => {
    expect(listFolder(files, '')).toEqual([
      { kind: 'folder', name: 'novel', path: 'novel' },
      { kind: 'folder', name: 'novel2', path: 'novel2' },
      { kind: 'file', name: 'README.md', path: 'README.md' },
    ]);
    expect(listFolder(files, 'novel').map((i) => i.path)).toEqual(['novel/ch1', 'novel/intro.md']);
    expect(listFolder(files, 'novel/ch1').map((i) => i.name)).toEqual(['a.md', 'b.md']);
    expect(listFolder(files, 'none')).toEqual([]);
  });
});

describe('rememberTree', () => {
  it('読み直した一覧に置き換え、開いている画面に知らせる', () => {
    const tree = (files: string[]) => ({ ref: 'HEAD', dir: '', files, truncated: false });
    const listener = vi.fn();
    const unsubscribe = subscribeTree(listener);
    rememberTree('o/r/', tree(['a.md']));
    rememberTree('o/r/', tree(['a.md', 'b.md']));
    expect(listener).toHaveBeenCalledTimes(2);
    expect(recallTree('o/r/')?.files).toEqual(['a.md', 'b.md']);
    expect(recallTree('o/other/')).toBeNull();

    unsubscribe();
    rememberTree('o/r/', tree([]));
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe('トークンあり', () => {
  const api = 'https://api.github.com';
  const repo = (owner: string, name: string, isPrivate: boolean) => ({
    owner: { login: owner },
    name,
    description: null,
    private: isPrivate,
  });

  it('非公開のファイルは API から読み、/ を含むブランチも見つける', async () => {
    const { impl, calls } = fakeFetch({ [`${api}/repos/o/r/contents/docs/a.md?ref=feat%2Fx`]: '# A' });
    const client = createClient({ token: 't', fetchImpl: impl });
    expect((await client.fetchFromRest('o', 'r', 'feat/x/docs/a.md')).source).toEqual({
      owner: 'o',
      repo: 'r',
      ref: 'feat/x',
      path: 'docs/a.md',
    });
    expect(calls.every((c) => c.url.startsWith(`${api}/`) && c.auth === 'Bearer t')).toBe(true);
  });

  it('既定のブランチは ref を付けずに読む', async () => {
    const { impl } = fakeFetch({ [`${api}/repos/o/r/contents/docs/%E7%AC%AC1%E8%A9%B1.md`]: 'x' });
    expect(await createClient({ token: 't', fetchImpl: impl }).fetchMarkdown(source)).toBe('x');
  });

  it('自分のリポジトリを次のページまで読む', async () => {
    const page = (n: number) => `${api}/user/repos?sort=pushed&per_page=100&page=${n}`;
    const { impl } = fakeFetch({
      [page(1)]: Array.from({ length: 100 }, (_, i) => repo('me', `r${i}`, true)),
      [page(2)]: [repo('org', 'last', false)],
    });
    const repos = await createClient({ token: 't', fetchImpl: impl }).listMyRepos();
    expect(repos).toHaveLength(101);
    expect(repos[100]).toEqual({ owner: 'org', name: 'last', description: null, isPrivate: false });
  });

  it('ユーザーの一覧に、読める非公開のものだけを足す', async () => {
    const { impl } = fakeFetch({
      [`${api}/users/me/repos?sort=pushed&per_page=100`]: [repo('me', 'open', false)],
      [`${api}/user/repos?sort=pushed&per_page=100&page=1`]: [
        repo('me', 'open', false),
        repo('me', 'secret', true),
        repo('org', 'other', true),
      ],
    });
    const repos = await createClient({ token: 't', fetchImpl: impl }).listRepos('me');
    expect(repos.map((r) => r.name)).toEqual(['secret', 'open']);
  });

  it('無効なトークンを伝える', async () => {
    const { impl } = fakeFetch({ [`${api}/user`]: new Response('', { status: 401 }) });
    await expect(createClient({ token: 't', fetchImpl: impl }).whoAmI()).rejects.toThrow('無効');
  });

  it('同じリポジトリの画像だけをアプリ側で読む', () => {
    const url = resolveRelative(source, '../img/%E7%B5%B5 1.png?raw=1', 'image');
    expect(imageSource(source, url)?.path).toBe('img/絵 1.png');
    expect(imageSource(source, 'https://raw.githubusercontent.com/o/r2/HEAD/a.png')).toBeNull();
    expect(imageSource(source, 'https://example.com/a.png')).toBeNull();
  });
});

describe('本棚', () => {
  const base = { title: 'T', fileName: 'a.md', addedAt: 0, openedAt: 0, page: 0, ratio: 0, totalPages: 0 };
  const list: LibraryEntry[] = [
    { ...base, id: 'gh', source },
    { ...base, id: 'local' },
  ];

  it('GitHub のものと端末のものを混同しない', () => {
    expect(findSameDocument(list, 'a.md', 'T')?.id).toBe('local');
    expect(findSameSource(list, { ...source, owner: 'O' })?.id).toBe('gh');
    expect(findSameSource(list, { ...source, path: 'other.md' })).toBeUndefined();
  });

  it('source を保存して読み戻せる', () => {
    expect(parseEntries(JSON.stringify(list))).toEqual(list);
  });
});
