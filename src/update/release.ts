/** 公開されているリリースのうち、アプリの更新に使う部分 */
export type AppRelease = { version: string; apkUrl: string };

/** GitHub の「最新のリリース」の応答 */
export type ApiRelease = { tag_name: string; assets: { name: string; browser_download_url: string }[] };

function parseVersion(version: string): number[] | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version);
  return match ? match.slice(1).map(Number) : null;
}

/** candidate が current より新しいか。読み取れない番号は新しいとみなさない */
export function isNewer(candidate: string, current: string): boolean {
  const a = parseVersion(candidate);
  const b = parseVersion(current);
  if (!a || !b) return false;
  const i = a.findIndex((n, index) => n !== b[index]);
  return i >= 0 && a[i] > b[i];
}

/** APK が付いていないリリースは更新に使えないので null */
export function toAppRelease(release: ApiRelease): AppRelease | null {
  const apk = release.assets.find((asset) => asset.name.endsWith('.apk'));
  if (!apk || !parseVersion(release.tag_name)) return null;
  return { version: release.tag_name.replace(/^v/, ''), apkUrl: apk.browser_download_url };
}
