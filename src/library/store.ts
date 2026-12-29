import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';

import type { GitHubSource } from '../github/location';
import { extractTitle } from '../novel/parse';
import { normalizeSettings, type ReaderSettings } from '../novel/settings';
import {
  fileNameFromUri,
  findSameDocument,
  findSameSource,
  newEntryId,
  parseEntries,
  removeEntry,
  sortEntries,
  titleFromFileName,
  upsertEntry,
  type LibraryEntry,
} from './entries';
import { SAMPLE_ID, SAMPLE_MARKDOWN } from './sample';

const ENTRIES_KEY = 'library/entries/v1';
const SETTINGS_KEY = 'reader/settings/v1';
const SAMPLE_SEEDED_KEY = 'library/sample-seeded/v1';

function libraryDir(): Directory {
  return new Directory(Paths.document, 'library');
}

function contentFile(id: string): File {
  return new File(libraryDir(), `${id}.md`);
}

// 保存の書き込みが重ならないように順番に処理する
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task);
  queue = next.catch(() => undefined);
  return next;
}

async function readEntries(): Promise<LibraryEntry[]> {
  return parseEntries(await AsyncStorage.getItem(ENTRIES_KEY));
}

async function writeEntries(entries: LibraryEntry[]): Promise<void> {
  await AsyncStorage.setItem(ENTRIES_KEY, JSON.stringify(entries));
}

/** 初回だけサンプルを本棚に入れる。削除したあとは戻さない */
async function seedSample(entries: LibraryEntry[]): Promise<LibraryEntry[]> {
  if (await AsyncStorage.getItem(SAMPLE_SEEDED_KEY)) return entries;
  await AsyncStorage.setItem(SAMPLE_SEEDED_KEY, '1');
  if (entries.some((e) => e.id === SAMPLE_ID)) return entries;
  const now = Date.now();
  const sample: LibraryEntry = {
    id: SAMPLE_ID,
    title: extractTitle(SAMPLE_MARKDOWN) ?? 'サンプル',
    fileName: 'sample.md',
    addedAt: now,
    openedAt: now,
    page: 0,
    ratio: 0,
    totalPages: 0,
  };
  const next = upsertEntry(entries, sample);
  await writeEntries(next);
  return next;
}

export function listEntries(): Promise<LibraryEntry[]> {
  return serial(async () => sortEntries(await seedSample(await readEntries())));
}

export async function getEntry(id: string): Promise<LibraryEntry | null> {
  const entries = await listEntries();
  return entries.find((e) => e.id === id) ?? null;
}

export async function readContent(id: string): Promise<string> {
  if (id === SAMPLE_ID) return SAMPLE_MARKDOWN;
  return contentFile(id).text();
}

/** 本文を書き込んで登録する。existing があれば、読んでいた位置を残したまま本文だけ差し替える */
async function saveText(
  entries: LibraryEntry[],
  existing: LibraryEntry | undefined,
  text: string,
  info: Pick<LibraryEntry, 'title' | 'fileName' | 'source'>,
): Promise<LibraryEntry> {
  const id = existing?.id ?? newEntryId();
  const dir = libraryDir();
  if (!dir.exists) dir.create({ intermediates: true });
  const file = contentFile(id);
  file.create({ overwrite: true });
  await file.write(text);

  const now = Date.now();
  const entry: LibraryEntry = existing
    ? { ...existing, ...info, openedAt: now }
    : { id, ...info, addedAt: now, openedAt: now, page: 0, ratio: 0, totalPages: 0 };
  await writeEntries(upsertEntry(entries, entry));
  return entry;
}

/** 端末のファイルを本棚にコピーして登録する。同じ名前とタイトルのものは差し替える */
export function importDocument(sourceUri: string, fileName: string | null): Promise<LibraryEntry> {
  return serial(async () => {
    const text = await new File(sourceUri).text();
    const name = fileName ?? fileNameFromUri(sourceUri) ?? 'document.md';
    const title = extractTitle(text) ?? titleFromFileName(name);
    const entries = await readEntries();
    return saveText(entries, findSameDocument(entries, name, title), text, { title, fileName: name });
  });
}

/** GitHub から読んだ本文を登録する。同じ場所のファイルは差し替える */
export function importGitHubText(source: GitHubSource, text: string): Promise<LibraryEntry> {
  return serial(async () => {
    const fileName = source.path.split('/').pop() ?? source.path;
    const title = extractTitle(text) ?? titleFromFileName(fileName);
    const entries = await readEntries();
    return saveText(entries, findSameSource(entries, source), text, { title, fileName, source });
  });
}

export function updateEntry(
  id: string,
  patch: Partial<Omit<LibraryEntry, 'id'>>,
): Promise<LibraryEntry | null> {
  return serial(async () => {
    const entries = await readEntries();
    const current = entries.find((e) => e.id === id);
    if (!current) return null;
    const next = { ...current, ...patch };
    await writeEntries(entries.map((e) => (e.id === id ? next : e)));
    return next;
  });
}

export function deleteEntry(id: string): Promise<void> {
  return serial(async () => {
    await writeEntries(removeEntry(await readEntries(), id));
    if (id !== SAMPLE_ID) {
      const file = contentFile(id);
      if (file.exists) file.delete();
    }
  });
}

export async function loadSettings(): Promise<ReaderSettings> {
  const raw = await AsyncStorage.getItem(SETTINGS_KEY);
  try {
    return normalizeSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return normalizeSettings(null);
  }
}

export async function saveSettings(settings: ReaderSettings): Promise<void> {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}
