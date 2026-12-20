import { describe, expect, it } from 'vitest';

import { buildReaderHtml, jsonForScript, toViewConfig } from './document';
import { parseNovel } from './parse';
import { DEFAULT_SETTINGS, normalizeSettings } from './settings';

describe('buildReaderHtml', () => {
  it('ページごとに section を出し、最後以外に次ページボタンを付ける', () => {
    const html = buildReaderHtml(
      parseNovel('一\n[newpage]\n二'),
      toViewConfig(DEFAULT_SETTINGS),
      { page: 0, ratio: 0 },
    );
    expect(html.match(/<section class="page"/g)).toHaveLength(2);
    expect(html.match(/data-nav="next"/g)).toHaveLength(1);
    expect(html).toContain('<html lang="ja" class="gothic">');
  });

  it('埋め込む JSON で script タグを閉じられない', () => {
    expect(jsonForScript({ a: '</script><script>' })).not.toContain('</script>');
  });
});

describe('toViewConfig', () => {
  it('既定は文字サイズ中 (16px)、行間広い (1.8)', () => {
    const view = toViewConfig(DEFAULT_SETTINGS);
    expect(view.size).toBe(16);
    expect(view.lineHeight).toBe('1.8');
  });
});

describe('normalizeSettings', () => {
  it('壊れた値は既定値に戻す', () => {
    expect(normalizeSettings({ fontFamily: 'x', fontSize: 99, lineSpacing: 'x', theme: 'nope' })).toEqual({
      ...DEFAULT_SETTINGS,
      fontSize: 2,
    });
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
  });
});
