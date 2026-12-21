import { describe, expect, it } from 'vitest';

import {
  fileNameFromUri,
  findSameDocument,
  newEntryId,
  parseEntries,
  readingProgress,
  removeEntry,
  titleFromFileName,
  upsertEntry,
  type LibraryEntry,
} from './entries';

const entry = (id: string, openedAt: number): LibraryEntry => ({
  id,
  title: id,
  fileName: `${id}.md`,
  addedAt: 0,
  openedAt,
  page: 0,
  ratio: 0,
  totalPages: 0,
});

describe('entries', () => {
  it('ファイル名から拡張子を外す', () => {
    expect(titleFromFileName('物語.md')).toBe('物語');
    expect(titleFromFileName('dir/note.markdown')).toBe('note');
    expect(titleFromFileName('README')).toBe('README');
  });

  it('更新したものを先頭にして重複させない', () => {
    const list = upsertEntry([entry('a', 1), entry('b', 2)], entry('a', 3));
    expect(list.map((e) => e.id)).toEqual(['a', 'b']);
    expect(removeEntry(list, 'a').map((e) => e.id)).toEqual(['b']);
  });

  it('読書の進み具合を計算する', () => {
    expect(readingProgress({ page: 1, ratio: 0.5, totalPages: 3 })).toBeCloseTo(0.5);
    expect(readingProgress({ page: 0, ratio: 0, totalPages: 0 })).toBe(0);
  });

  it('壊れた保存データは無視する', () => {
    expect(parseEntries('not json')).toEqual([]);
    expect(parseEntries(JSON.stringify([entry('a', 1), { id: 1 }]))).toHaveLength(1);
  });

  it('ID は衝突しにくい文字列', () => {
    expect(newEntryId(1, 0.5)).not.toBe(newEntryId(1, 0.6));
  });

  it('URI からファイル名を取り出す', () => {
    expect(fileNameFromUri('file:///storage/emulated/0/Download/%E7%89%A9%E8%AA%9E.md')).toBe('物語.md');
    expect(
      fileNameFromUri('content://com.android.externalstorage.documents/document/primary%3ADocuments%2Fnote.markdown'),
    ).toBe('note.markdown');
    expect(fileNameFromUri('content://com.android.providers.downloads.documents/document/msf%3A1000')).toBeNull();
  });

  it('同じ名前とタイトルの項目を見つける', () => {
    const list = [{ ...entry('a', 1), fileName: 'x.md', title: 'X' }];
    expect(findSameDocument(list, 'x.md', 'X')?.id).toBe('a');
    expect(findSameDocument(list, 'x.md', 'Y')).toBeUndefined();
  });
});
