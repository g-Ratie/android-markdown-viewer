import MarkdownIt from 'markdown-it';
import type { MarkdownIt as MarkdownItInstance, StateBlock, StateCore, StateInline, Token } from 'markdown-it';

/**
 * Markdown に小説向けの独自記法を足したパーサー。
 *
 * 対応する記法:
 * - `[newpage]`                       改ページ
 * - `[chapter:章タイトル]`             章見出し
 * - `[[rb:漢字 > かんじ]]`             ルビ
 * - `|漢字《かんじ》` / `漢字《かんじ》` ルビ (青空文庫形式)
 * - `[jump:3]`                         3 ページ目へのリンク
 * - `[[jumpuri:テキスト > https://…]]` 外部リンク
 * - `^^強調^^`                         傍点
 */

/** 本文の中の画像とリンクの URL を書き換える */
export type UrlResolver = (href: string, kind: 'image' | 'link') => string;

export type NovelPage = {
  html: string;
};

export type NovelDocument = {
  title: string | null;
  author: string | null;
  pages: NovelPage[];
  /** 本文の文字数。空白と改行、記法の記号、ルビの読みは数えない */
  characterCount: number;
};

const NEWPAGE_RE = /^\[newpage\]\s*$/;
const CHAPTER_RE = /^\[chapter:(.*)\]\s*$/;
const BRACKET_TAG_RE = /^\[\[(rb|jumpuri):([^\]\n]*?)>([^\]\n]*?)\]\]/;
const JUMP_RE = /^\[jump:(\d+)\]/;
const EMPHASIS_DOTS_RE = /^\^\^([^\^\n]+?)\^\^/;
/** `|親文字《ルビ》` 形式、または漢字の連続 + `《ルビ》` 形式 */
const AOZORA_RUBY_RE =
  /[|｜]([^|｜《》\n]+)《([^《》\n]+)》|([\u3005\u3006\u303B\u3400-\u9FFF\uF900-\uFAFF\u30F5\u30F6]+)《([^《》\n]+)》/g;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isSafeUrl(url: string): boolean {
  return /^(https?:|mailto:)/i.test(url.trim());
}

/** 単独行の `[newpage]` を改ページトークンにする */
function newpageBlock(state: StateBlock, startLine: number, _endLine: number, silent: boolean): boolean {
  const start = state.bMarks[startLine] + state.tShift[startLine];
  const max = state.eMarks[startLine];
  if (state.sCount[startLine] - state.blkIndent >= 4) return false;
  const line = state.src.slice(start, max);
  if (!NEWPAGE_RE.test(line)) return false;
  if (silent) return true;
  const token = state.push('novel_newpage', '', 0);
  token.map = [startLine, startLine + 1];
  token.block = true;
  state.line = startLine + 1;
  return true;
}

/** 単独行の `[chapter:…]` を章見出しにする */
function chapterBlock(state: StateBlock, startLine: number, _endLine: number, silent: boolean): boolean {
  const start = state.bMarks[startLine] + state.tShift[startLine];
  const max = state.eMarks[startLine];
  if (state.sCount[startLine] - state.blkIndent >= 4) return false;
  const match = CHAPTER_RE.exec(state.src.slice(start, max));
  if (!match) return false;
  if (silent) return true;

  const open = state.push('heading_open', 'h2', 1);
  open.attrSet('class', 'chapter');
  open.map = [startLine, startLine + 1];
  open.markup = '[chapter:';
  const inline = state.push('inline', '', 0);
  inline.content = match[1].trim();
  inline.map = [startLine, startLine + 1];
  inline.children = [];
  state.push('heading_close', 'h2', -1);
  state.line = startLine + 1;
  return true;
}

/** `[[rb:…]]` と `[[jumpuri:…]]` */
function bracketTagInline(state: StateInline, silent: boolean): boolean {
  if (state.src.charCodeAt(state.pos) !== 0x5b /* [ */) return false;
  const match = BRACKET_TAG_RE.exec(state.src.slice(state.pos));
  if (!match) return false;
  const [whole, kind, left, right] = match;
  const base = left.trim();
  const extra = right.trim();
  if (!base || !extra) return false;
  if (!silent) {
    if (kind === 'rb') {
      const token = state.push('novel_ruby', '', 0);
      token.meta = { base, ruby: extra };
    } else {
      const token = state.push('novel_link', '', 0);
      token.meta = { text: base, href: extra };
    }
  }
  state.pos += whole.length;
  return true;
}

/** `[jump:N]` */
function jumpInline(state: StateInline, silent: boolean): boolean {
  if (state.src.charCodeAt(state.pos) !== 0x5b /* [ */) return false;
  const match = JUMP_RE.exec(state.src.slice(state.pos));
  if (!match) return false;
  if (!silent) {
    const token = state.push('novel_jump', '', 0);
    token.meta = { page: Number(match[1]) };
  }
  state.pos += match[0].length;
  return true;
}

/** `^^傍点^^` */
function emphasisDotsInline(state: StateInline, silent: boolean): boolean {
  if (state.src.charCodeAt(state.pos) !== 0x5e /* ^ */) return false;
  const match = EMPHASIS_DOTS_RE.exec(state.src.slice(state.pos));
  if (!match) return false;
  if (!silent) {
    const token = state.push('novel_dots', '', 0);
    token.content = match[1];
  }
  state.pos += match[0].length;
  return true;
}

/** テキストトークンから青空文庫形式のルビを切り出す */
function splitTextTokens(state: StateCore): void {
  for (const blockToken of state.tokens) {
    if (blockToken.type !== 'inline' || !blockToken.children) continue;
    const next: Token[] = [];
    for (const child of blockToken.children) {
      if (child.type !== 'text') {
        next.push(child);
        continue;
      }
      next.push(...splitText(state, child.content));
    }
    blockToken.children = next;
  }
}

function splitText(state: StateCore, text: string): Token[] {
  const out: Token[] = [];
  const pushText = (content: string) => {
    if (!content) return;
    const t = new state.Token('text', '', 0);
    t.content = content;
    out.push(t);
  };

  let last = 0;
  for (const m of text.matchAll(AOZORA_RUBY_RE)) {
    const index = m.index ?? 0;
    pushText(text.slice(last, index));
    const ruby = new state.Token('novel_ruby', '', 0);
    ruby.meta = { base: m[1] ?? m[3], ruby: m[2] ?? m[4] };
    out.push(ruby);
    last = index + m[0].length;
  }
  pushText(text.slice(last));
  return out;
}

/**
 * 空行を本文の空白として残す。
 * 段落の間の空行の数だけ空の行を入れる (小説の「間」を再現するため)。
 */
function preserveBlankLines(state: StateCore): void {
  const out: Token[] = [];
  let lastEnd: number | null = null;
  for (const token of state.tokens) {
    if (token.level === 0 && token.nesting !== -1 && token.map) {
      const [start, end] = token.map;
      if (lastEnd !== null && token.type !== 'novel_newpage') {
        const gap = start - lastEnd;
        for (let i = 0; i < gap; i++) {
          out.push(new state.Token('novel_blank', '', 0));
        }
      }
      lastEnd = token.type === 'novel_newpage' ? null : end;
    }
    out.push(token);
  }
  state.tokens = out;
}

type RenderEnv = { resolveUrl?: UrlResolver };

export function createNovelMarkdown(): MarkdownItInstance {
  const md = new MarkdownIt({
    html: false,
    breaks: true,
    linkify: false,
    typographer: false,
  });

  const terminates = { alt: ['paragraph', 'reference', 'blockquote', 'list'] };
  md.block.ruler.before('paragraph', 'novel_newpage', newpageBlock, terminates);
  md.block.ruler.before('paragraph', 'novel_chapter', chapterBlock, terminates);
  md.inline.ruler.before('link', 'novel_bracket_tag', bracketTagInline);
  md.inline.ruler.before('link', 'novel_jump', jumpInline);
  md.inline.ruler.before('emphasis', 'novel_dots', emphasisDotsInline);
  md.core.ruler.push('novel_split_text', splitTextTokens);
  md.core.ruler.push('novel_blank_lines', preserveBlankLines);

  const rules = md.renderer.rules;
  rules.novel_ruby = (tokens, idx) => {
    const { base, ruby } = tokens[idx].meta as { base: string; ruby: string };
    return `<ruby>${escapeHtml(base)}<rp>(</rp><rt>${escapeHtml(ruby)}</rt><rp>)</rp></ruby>`;
  };
  rules.novel_link = (tokens, idx) => {
    const { text, href } = tokens[idx].meta as { text: string; href: string };
    if (!isSafeUrl(href)) return escapeHtml(text);
    return `<a href="${escapeHtml(href)}" class="external">${escapeHtml(text)}</a>`;
  };
  rules.novel_jump = (tokens, idx) => {
    const { page } = tokens[idx].meta as { page: number };
    return `<a href="#page-${page}" class="jump" data-jump="${page}">${page}ページへ</a>`;
  };
  rules.novel_dots = (tokens, idx) => `<em class="dots">${escapeHtml(tokens[idx].content)}</em>`;
  rules.novel_blank = () => '<p class="blank"><br></p>\n';
  rules.novel_newpage = () => '';
  rules.hr = () => '<div class="separator" role="separator">＊＊＊</div>\n';

  // 外部リンクだけを許し、それ以外は本文として表示する
  const defaultLinkOpen =
    rules.link_open ?? ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));
  rules.link_open = (tokens, idx, options, env, self) => {
    const original = String(tokens[idx].attrGet('href') ?? '');
    const href = (env as RenderEnv).resolveUrl?.(original, 'link') ?? original;
    tokens[idx].attrSet('href', href);
    const jump = /^#page-(\d+)$/.exec(href);
    if (jump) {
      tokens[idx].attrSet('class', 'jump');
      tokens[idx].attrSet('data-jump', jump[1]);
    } else if (isSafeUrl(href)) {
      tokens[idx].attrSet('class', 'external');
    }
    return defaultLinkOpen(tokens, idx, options, env, self);
  };

  const defaultImage =
    rules.image ?? ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));
  rules.image = (tokens, idx, options, env, self) => {
    const src = String(tokens[idx].attrGet('src') ?? '');
    tokens[idx].attrSet('src', (env as RenderEnv).resolveUrl?.(src, 'image') ?? src);
    return defaultImage(tokens, idx, options, env, self);
  };

  return md;
}

const sharedMd = createNovelMarkdown();

type FrontMatter = { body: string; title: string | null; author: string | null };

/** 先頭の YAML 風フロントマターから title と author だけを読む */
export function readFrontMatter(source: string): FrontMatter {
  const normalized = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const match = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(normalized);
  if (!match) return { body: normalized, title: null, author: null };
  const lines = match[1].split('\n');
  if (!lines.every((line) => line.trim() === '' || /^[A-Za-z_][\w-]*\s*:/.test(line) || /^\s/.test(line))) {
    return { body: normalized, title: null, author: null };
  }
  const pick = (key: string) => {
    const line = lines.find((l) => l.toLowerCase().startsWith(`${key}:`));
    if (!line) return null;
    const value = line.slice(key.length + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
    return value || null;
  };
  return {
    body: normalized.slice(match[0].length),
    title: pick('title'),
    author: pick('author'),
  };
}

/** 最初の見出し (# / [chapter:]) か、フロントマターの title を返す */
export function extractTitle(source: string): string | null {
  const fm = readFrontMatter(source);
  if (fm.title) return fm.title;
  for (const line of fm.body.split('\n')) {
    const heading = /^#{1,2}\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) return heading[1];
    const chapter = CHAPTER_RE.exec(line);
    if (chapter) return chapter[1].trim() || null;
  }
  return null;
}

/** 画面に出る本文の文字数を数える */
function countCharacters(tokens: Token[]): number {
  let count = 0;
  for (const token of tokens) {
    count += token.type === 'inline' ? countCharacters(token.children ?? []) : countText(visibleText(token));
  }
  return count;
}

function visibleText(token: Token): string {
  switch (token.type) {
    case 'text':
    case 'code_inline':
    case 'code_block':
    case 'fence':
    case 'novel_dots':
      return token.content;
    case 'novel_ruby':
      return (token.meta as { base: string }).base;
    case 'novel_link':
      return (token.meta as { text: string }).text;
    default:
      return '';
  }
}

/** サロゲートペアの漢字や絵文字も 1 文字と数える */
function countText(text: string): number {
  return Array.from(text.replace(/\s/g, '')).length;
}

export function parseNovel(
  source: string,
  resolveUrl?: UrlResolver,
  md: MarkdownItInstance = sharedMd,
): NovelDocument {
  const env: RenderEnv = { resolveUrl };
  const fm = readFrontMatter(source);
  const tokens = md.parse(fm.body, env);

  const pageTokens: Token[][] = [[]];
  for (const token of tokens) {
    if (token.type === 'novel_newpage' && token.level === 0) {
      pageTokens.push([]);
      continue;
    }
    pageTokens[pageTokens.length - 1].push(token);
  }

  const pages = pageTokens
    .map((pageToken) => trimBlank(pageToken))
    .map((pageToken) => ({ html: md.renderer.render(pageToken, md.options, env) }));

  if (fm.title || fm.author) {
    const cover = [
      '<header class="cover">',
      fm.title ? `<h1>${escapeHtml(fm.title)}</h1>` : '',
      fm.author ? `<p class="author">${escapeHtml(fm.author)}</p>` : '',
      '</header>',
    ].join('');
    pages[0] = { html: cover + pages[0].html };
  }

  return {
    title: fm.title ?? extractTitle(fm.body),
    author: fm.author,
    pages: pages.length > 0 ? pages : [{ html: '' }],
    characterCount: countCharacters(tokens),
  };
}

/** ページ先頭と末尾の空行は不要なので取り除く */
function trimBlank(tokens: Token[]): Token[] {
  let start = 0;
  let end = tokens.length;
  while (start < end && tokens[start].type === 'novel_blank') start++;
  while (end > start && tokens[end - 1].type === 'novel_blank') end--;
  return tokens.slice(start, end);
}
