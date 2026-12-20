import type { NovelDocument } from './parse';
import { READER_RUNTIME } from './runtime';
import { FONT_SIZES, LINE_HEIGHTS, THEMES, type ReaderSettings, type ThemeColors } from './settings';

/** WebView 内のランタイムに渡す表示設定 */
export type ViewConfig = {
  font: 'mincho' | 'gothic';
  size: number;
  lineHeight: string;
  colors: Pick<ThemeColors, 'background' | 'text' | 'sub' | 'accent'>;
};

export type ReaderPosition = {
  page: number;
  /** ページ内のスクロール位置 (0 から 1) */
  ratio: number;
};

export function toViewConfig(settings: ReaderSettings): ViewConfig {
  const theme = THEMES[settings.theme];
  return {
    font: settings.fontFamily,
    size: FONT_SIZES[settings.fontSize] ?? FONT_SIZES[1],
    lineHeight: LINE_HEIGHTS[settings.lineSpacing],
    colors: {
      background: theme.background,
      text: theme.text,
      sub: theme.sub,
      accent: theme.accent,
    },
  };
}

/** `</script>` などで埋め込みが壊れないように JSON をエスケープする */
export function jsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export const READER_CSS = `
:root {
  --bg: #fff;
  --fg: #1f1f1f;
  --sub: #969696;
  --accent: #0096fa;
  --fs: 16px;
  --lh: 1.8;
  --font-gothic: "YuGothic", "Hiragino Kaku Gothic Pro", "Meiryo", "Source Han Sans", "Source Han Sans JP", "Noto Sans CJK JP", "Noto Sans JP", sans-serif;
  --font-mincho: "Yu Mincho", "YuMincho", "Hiragino Mincho ProN", "Hiragino Mincho Pro", "Source Han Serif", "Source Han Serif JP", "BIZ UDMincho Medium", "Noto Serif JP", "Noto Serif CJK JP", serif;
}
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: var(--bg);
  color: var(--fg);
  -webkit-text-size-adjust: 100%;
  -webkit-tap-highlight-color: transparent;
}
body {
  font-family: var(--font-gothic);
  font-size: var(--fs);
  line-height: var(--lh);
  text-align: left;
  overflow-wrap: break-word;
  word-wrap: break-word;
}
html.mincho body { font-family: var(--font-mincho); }

.page { display: none; }
.page.active { display: block; }
.page {
  /* 上下の余白はメニューの高さぶん少し広めにとる */
  padding: 64px 16px 40px;
}

p { margin: 0; }
p.blank { margin: 0; }

h1, h2, h3, h4, h5, h6 {
  font-weight: bold;
  margin: 1em 0;
}
h1 { font-size: 1.5em; line-height: 1.5; }
h2 { font-size: 20px; }
h3, h4, h5, h6 { font-size: 1.1em; }
h2.chapter {
  color: #969696;
  font-size: 20px;
  margin: 1em 0;
  padding: 0 10px;
}

.cover { margin-bottom: 1.5em; }
.cover h1 { margin: 0 0 0.4em; }
.cover .author { color: var(--sub); margin: 0; }

ruby, ruby > rt { white-space: normal; }
rt { font-size: 0.5em; }
em { font-style: normal; -webkit-text-emphasis: filled sesame; text-emphasis: filled sesame; }
em.dots { -webkit-text-emphasis: filled sesame; text-emphasis: filled sesame; }
strong { font-weight: bold; }
del { color: var(--sub); }

a { color: var(--accent); text-decoration: none; }
a.jump { text-decoration: underline; }

blockquote {
  margin: 0.5em 0 0.5em 1em;
  padding-left: 1em;
  border-left: 3px solid color-mix(in srgb, var(--fg) 20%, transparent);
  color: var(--sub);
}
ul, ol { margin: 0.4em 0; padding-left: 1.6em; }
li { margin: 0; }

.separator {
  text-align: center;
  color: var(--sub);
  margin: 1em 0;
  letter-spacing: 0.6em;
}

pre, table {
  max-width: 100%;
  overflow: auto;
  margin: 0.6em 0;
}
pre {
  font-family: ui-monospace, "Roboto Mono", monospace;
  font-size: 0.8em;
  line-height: 1.6;
  padding: 0.8em 1em;
  border-radius: 6px;
  background: color-mix(in srgb, var(--fg) 7%, transparent);
}
code {
  font-family: ui-monospace, "Roboto Mono", monospace;
  font-size: 0.88em;
}
p code, li code { background: color-mix(in srgb, var(--fg) 8%, transparent); border-radius: 3px; padding: 0 0.2em; }
table { border-collapse: collapse; font-size: 0.85em; line-height: 1.6; display: block; }
th, td { border: 1px solid color-mix(in srgb, var(--fg) 25%, transparent); padding: 0.3em 0.6em; }
img { display: block; max-width: 100%; height: auto; margin: 24px auto; }

.page-nav {
  margin: 3em 0 1em;
  text-align: center;
  font-family: var(--font-gothic);
  font-size: 14px;
  line-height: 1.6;
}
.page-nav button {
  font: inherit;
  color: var(--accent);
  background: transparent;
  border: 1px solid currentColor;
  border-radius: 999px;
  padding: 0.6em 1.6em;
}
.page-nav .end { color: var(--sub); letter-spacing: 0.3em; }
`;

export function buildReaderHtml(
  doc: NovelDocument,
  view: ViewConfig,
  position: ReaderPosition,
): string {
  const total = doc.pages.length;
  const pages = doc.pages
    .map((page, index) => {
      const nav =
        index < total - 1
          ? `<nav class="page-nav"><button type="button" data-nav="next">次のページへ</button></nav>`
          : `<nav class="page-nav"><span class="end">おわり</span></nav>`;
      return `<section class="page" id="page-${index + 1}" data-index="${index}">\n${page.html}\n${nav}\n</section>`;
    })
    .join('\n');

  const init = { view, page: position.page, ratio: position.ratio };
  const title = escapeHtml(doc.title ?? '');

  return `<!DOCTYPE html>
<html lang="ja" class="${view.font}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover">
<title>${title}</title>
<style>${READER_CSS}</style>
</head>
<body>
<main id="pages">
${pages}
</main>
<script>window.__READER_INIT__ = ${jsonForScript(init)};</script>
<script>${READER_RUNTIME}</script>
</body>
</html>`;
}
