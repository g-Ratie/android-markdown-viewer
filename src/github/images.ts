import { imageSource, imageType, type GitHubSource } from './location';
import { getClient } from './session';

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^[^,]*,/, ''));
    reader.onerror = () => reject(reader.error ?? new Error('画像を読めませんでした。'));
    reader.readAsDataURL(blob);
  });
}

/**
 * 非公開リポジトリの画像をアプリ側で読み、data: URL にして返す。
 * トークンを WebView に渡さずに画像を表示するためのもの。
 */
export async function loadImage(document: GitHubSource, url: string): Promise<string | null> {
  const source = imageSource(document, url);
  const type = source && imageType(source.path);
  if (!source || !type) return null;
  const blob = await (await getClient()).fetchImage(source);
  return `data:${type};base64,${await toBase64(blob)}`;
}
