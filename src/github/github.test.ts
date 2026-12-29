import { describe, expect, it } from 'vitest';

import { findSameDocument, findSameSource, parseEntries, type LibraryEntry } from '../library/entries';
import { parseNovel } from '../novel/parse';
import { fetchFromRest, listMarkdown, listRepos } from './client';
import { parseLocation, rawUrl, resolveRelative, splitRest } from './location';

const source = { owner: 'o', repo: 'r', ref: 'HEAD', path: 'docs/第1話.md' };

/** URL ごとの応答を返す fetch。ない URL は 404 */
function fakeFetch(routes: Record<string, unknown>) {
  const calls: string[] = [];
  const impl = async (url: string) => {
    calls.push(url);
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
    expect((await listMarkdown('o', 'r', '', impl)).files).toEqual(['README.md', 'docs/a.markdown']);
  });

  it('/ を含むブランチのフォルダーを見つける', async () => {
    const { impl } = fakeFetch({ [treeUrl('feat%2Fx')]: tree });
    expect(await listMarkdown('o', 'r', 'feat/x/docs', impl)).toEqual({
      ref: 'feat/x',
      files: ['docs/a.markdown'],
      truncated: false,
    });
  });

  it('/ を含むブランチのファイルを読む', async () => {
    const { impl } = fakeFetch({ 'https://raw.githubusercontent.com/o/r/feat/x/a.md': '# A' });
    const result = await fetchFromRest('o', 'r', 'feat/x/a.md', impl);
    expect(result.text).toBe('# A');
  });

  it('失敗の理由を伝える', async () => {
    const limited = new Response('', { status: 403, headers: { 'x-ratelimit-remaining': '0' } });
    const { impl, calls } = fakeFetch({ [treeUrl('a')]: limited });
    await expect(listMarkdown('o', 'r', 'a/b', impl)).rejects.toThrow('上限');
    expect(calls).toHaveLength(1);
    await expect(listRepos('none', impl)).rejects.toThrow('見つかりません');
    await expect(listRepos('o', () => Promise.reject(new TypeError('offline')))).rejects.toThrow('接続できません');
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
