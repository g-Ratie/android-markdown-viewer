import { describe, expect, it } from 'vitest';

import { createClient } from '../github/client';
import { isNewer, toAppRelease } from './release';

const apk = { name: 'markdown-viewer-v0.2.0.apk', browser_download_url: 'https://example.com/app.apk' };

describe('isNewer', () => {
  it.each([
    ['0.1.4', '0.1.3', true],
    ['0.1.10', '0.1.9', true],
    ['1.0.0', '0.9.9', true],
    ['0.1.3', '0.1.3', false],
    ['0.1.9', '0.2.0', false],
    ['0.1.4', '', false],
    ['nightly', '0.1.3', false],
  ])('%s と %s', (candidate, current, expected) => {
    expect(isNewer(candidate, current)).toBe(expected);
  });
});

describe('toAppRelease', () => {
  it('APK の URL とバージョンを取り出す', () => {
    const fingerprint = { name: 'native-fingerprint.txt', browser_download_url: 'https://example.com/f.txt' };
    expect(toAppRelease({ tag_name: 'v0.2.0', assets: [fingerprint, apk] })).toEqual({
      version: '0.2.0',
      apkUrl: apk.browser_download_url,
    });
  });

  it('APK がないか、番号が読めなければ null', () => {
    expect(toAppRelease({ tag_name: 'v0.2.0', assets: [] })).toBeNull();
    expect(toAppRelease({ tag_name: 'nightly', assets: [apk] })).toBeNull();
  });
});

it('最新のリリースを読む', async () => {
  const release = { tag_name: 'v0.2.0', assets: [apk] };
  const urls: string[] = [];
  const fetchImpl = async (url: string) => {
    urls.push(url);
    return new Response(JSON.stringify(release));
  };
  expect(await createClient({ fetchImpl }).latestRelease('o', 'r')).toEqual(release);
  expect(urls).toEqual(['https://api.github.com/repos/o/r/releases/latest']);
});
