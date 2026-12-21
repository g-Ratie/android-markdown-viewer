/**
 * 他のアプリ (ファイルマネージャーなど) から Markdown ファイルを開いたときの入り口。
 * content:// や file:// の URI を、取り込み用の画面へ振り向ける。
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    if (/^(content|file):\/\//i.test(path)) {
      return `/open?uri=${encodeURIComponent(path)}`;
    }
    return path;
  } catch {
    return '/';
  }
}
