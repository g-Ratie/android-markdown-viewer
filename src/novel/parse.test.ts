import { describe, expect, it } from 'vitest';

import { extractTitle, parseNovel, readFrontMatter } from './parse';

describe('parseNovel', () => {
  it('[newpage] でページを分ける', () => {
    const doc = parseNovel('一ページ目\n\n[newpage]\n\n二ページ目\n[newpage]\n三ページ目');
    expect(doc.pages).toHaveLength(3);
    expect(doc.pages[0].html).toContain('一ページ目');
    expect(doc.pages[1].html).toContain('二ページ目');
    expect(doc.pages[2].html).toContain('三ページ目');
  });

  it('コードブロック内の [newpage] は改ページにしない', () => {
    const doc = parseNovel('```\n[newpage]\n```\n');
    expect(doc.pages).toHaveLength(1);
    expect(doc.pages[0].html).toContain('[newpage]');
  });

  it('[chapter:] を章見出しにする', () => {
    const doc = parseNovel('[chapter:第一章 はじまり]\n本文');
    expect(doc.pages[0].html).toContain('<h2 class="chapter">第一章 はじまり</h2>');
  });

  it('[[rb:]] をルビにする', () => {
    const doc = parseNovel('[[rb:薔薇 > ばら]]が咲く');
    expect(doc.pages[0].html).toContain('<ruby>薔薇<rp>(</rp><rt>ばら</rt><rp>)</rp></ruby>が咲く');
  });

  it('青空文庫形式のルビに対応する', () => {
    const html = parseNovel('|夕暮れ《ゆうぐれ》に、漢字《かんじ》と｜ひらがな《平仮名》').pages[0].html;
    expect(html).toContain('<ruby>夕暮れ<rp>(</rp><rt>ゆうぐれ</rt>');
    expect(html).toContain('、<ruby>漢字<rp>(</rp><rt>かんじ</rt>');
    expect(html).toContain('<ruby>ひらがな<rp>(</rp><rt>平仮名</rt>');
  });

  it('[jump:] をページ内リンクにする', () => {
    const html = parseNovel('[jump:2]\n[newpage]\n二').pages[0].html;
    expect(html).toContain('data-jump="2"');
  });

  it('[[jumpuri:]] は http(s) だけをリンクにする', () => {
    const ok = parseNovel('[[jumpuri:サイト > https://example.com/a_b]]').pages[0].html;
    expect(ok).toContain('<a href="https://example.com/a_b" class="external">サイト</a>');
    const ng = parseNovel('[[jumpuri:危険 > javascript:alert(1)]]').pages[0].html;
    expect(ng).not.toContain('<a');
    expect(ng).toContain('危険');
  });

  it('^^ で傍点を付ける', () => {
    expect(parseNovel('^^ここ^^が大事').pages[0].html).toContain('<em class="dots">ここ</em>が大事');
  });

  it('改行をそのまま改行として扱う', () => {
    expect(parseNovel('一行目\n二行目').pages[0].html).toContain('一行目<br>\n二行目');
  });

  it('段落の間の空行を残す', () => {
    const html = parseNovel('あ\n\n\n\nい').pages[0].html;
    expect(html.match(/class="blank"/g)).toHaveLength(3);
  });

  it('ページの先頭と末尾の空行は残さない', () => {
    const html = parseNovel('あ\n\n\n[newpage]\n\n\nい').pages[1].html;
    expect(html).not.toContain('blank');
  });

  it('生の HTML はエスケープする', () => {
    const html = parseNovel('<script>alert(1)</script>').pages[0].html;
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('ルビの中の HTML もエスケープする', () => {
    const html = parseNovel('[[rb:a<b"c > d&e]]').pages[0].html;
    expect(html).toContain('<ruby>a&lt;b&quot;c<rp>(</rp><rt>d&amp;e</rt>');
  });

  it('水平線を区切り記号にする', () => {
    expect(parseNovel('あ\n\n---\n\nい').pages[0].html).toContain('class="separator"');
  });

  it('フロントマターから表紙を作る', () => {
    const doc = parseNovel('---\ntitle: "星の話"\nauthor: 名無し\n---\n本文');
    expect(doc.title).toBe('星の話');
    expect(doc.author).toBe('名無し');
    expect(doc.pages[0].html).toContain('<header class="cover"><h1>星の話</h1><p class="author">名無し</p></header>');
  });
});

describe('characterCount', () => {
  const count = (source: string) => parseNovel(source).characterCount;

  it('空白と改行を除いて全ページの文字を数える', () => {
    expect(count('　一行目。\n二 行目\n\n[newpage]\n\n三')).toBe(8);
    expect(count('')).toBe(0);
  });

  it('記法の記号とルビの読みは数えない', () => {
    expect(count('# 見出し\n\n**太字**と[リンク](https://example.com)')).toBe(9);
    expect(count('[chapter:序章]\n[[rb:薔薇 > ばら]]と漢字《かんじ》と^^点^^')).toBe(9);
    expect(count('[[jumpuri:サイト > https://example.com]][jump:2]![絵](a.png)')).toBe(3);
  });

  it('フロントマターは数えず、コードは数える', () => {
    expect(count('---\ntitle: 題名\n---\n本文`ab`\n\n```js\ncd\n```')).toBe(6);
  });

  it('サロゲートペアを 1 文字と数える', () => {
    expect(count('𠮟る😀')).toBe(3);
  });
});

describe('readFrontMatter', () => {
  it('フロントマターがなければ本文をそのまま返す', () => {
    expect(readFrontMatter('# 見出し').body).toBe('# 見出し');
  });

  it('改行コードと BOM を正規化する', () => {
    expect(readFrontMatter('\uFEFFa\r\nb').body).toBe('a\nb');
  });

  it('区切り線で始まるだけの本文はフロントマター扱いしない', () => {
    const fm = readFrontMatter('---\nこれは本文\n---\n続き');
    expect(fm.title).toBeNull();
    expect(fm.body).toContain('これは本文');
  });
});

describe('extractTitle', () => {
  it('最初の見出しを使う', () => {
    expect(extractTitle('前書き\n# 本題\n## 小見出し')).toBe('本題');
  });

  it('[chapter:] も見出しとして扱う', () => {
    expect(extractTitle('[chapter:序章]\n本文')).toBe('序章');
  });

  it('見出しがなければ null', () => {
    expect(extractTitle('ただの本文')).toBeNull();
  });
});
