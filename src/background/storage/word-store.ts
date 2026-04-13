import type { WordEntry } from '../../shared/types';
import { STORE_NAME } from '../../shared/constants';
import { getDB } from './db';

type NewWordInput = {
  word: string;
  translation: string;
  phonetic?: string;
  context?: string;
  sourceUrl?: string;
};

export async function addWord(input: NewWordInput): Promise<{ success: boolean; duplicate?: boolean }> {
  const existing = await getWordByText(input.word);
  if (existing) {
    return { success: false, duplicate: true };
  }

  const entry: WordEntry = {
    id: crypto.randomUUID(),
    word: input.word,
    translation: input.translation,
    phonetic: input.phonetic,
    context: input.context,
    sourceUrl: input.sourceUrl,
    createdAt: Date.now(),
    reviewCount: 0,
  };

  const db = await getDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.add(entry);
    request.onsuccess = () => resolve({ success: true });
    request.onerror = () => reject(request.error);
  });
}

export async function removeWord(id: string): Promise<{ success: boolean }> {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.delete(id);
    request.onsuccess = () => resolve({ success: true });
    request.onerror = () => reject(request.error);
  });
}

export async function getWords(
  query?: string,
  offset = 0,
  limit = 50,
): Promise<{ words: WordEntry[]; total: number }> {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const index = store.index('createdAt');
    const allWords: WordEntry[] = [];

    const request = index.openCursor(null, 'prev');
    request.onsuccess = (event) => {
      const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
      if (cursor) {
        allWords.push(cursor.value);
        cursor.continue();
      } else {
        let filtered = allWords;
        if (query) {
          const q = query.toLowerCase();
          filtered = allWords.filter(
            (w) => w.word.toLowerCase().includes(q) || w.translation.toLowerCase().includes(q),
          );
        }
        resolve({
          words: filtered.slice(offset, offset + limit),
          total: filtered.length,
        });
      }
    };
    request.onerror = () => reject(request.error);
  });
}

export async function getWordByText(word: string): Promise<WordEntry | null> {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const index = store.index('word');
    const request = index.get(word);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });
}

export async function getAllWords(): Promise<WordEntry[]> {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function importWords(data: WordEntry[]): Promise<{ imported: number; skipped: number }> {
  let imported = 0;
  let skipped = 0;

  for (const entry of data) {
    const existing = await getWordByText(entry.word);
    if (existing) {
      skipped++;
      continue;
    }

    const db = await getDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const request = store.add({ ...entry, id: entry.id || crypto.randomUUID() });
      request.onsuccess = () => {
        imported++;
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
  }

  return { imported, skipped };
}

export async function updateWord(
  id: string,
  updates: Partial<WordEntry>,
): Promise<{ success: boolean }> {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const getRequest = store.get(id);
    getRequest.onsuccess = () => {
      const existing = getRequest.result;
      if (!existing) {
        resolve({ success: false });
        return;
      }
      const updated = { ...existing, ...updates };
      const putRequest = store.put(updated);
      putRequest.onsuccess = () => resolve({ success: true });
      putRequest.onerror = () => reject(putRequest.error);
    };
    getRequest.onerror = () => reject(getRequest.error);
  });
}
