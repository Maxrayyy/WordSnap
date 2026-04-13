import { describe, it, expect, beforeEach } from 'vitest';
import { closeDB } from '../../src/background/storage/db';
import {
  addWord,
  removeWord,
  getWords,
  getAllWords,
  getWordByText,
  importWords,
  updateWord,
} from '../../src/background/storage/word-store';

beforeEach(async () => {
  closeDB();
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase('wordsnap-db');
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
});

describe('addWord', () => {
  it('adds a new word and returns success', async () => {
    const result = await addWord({ word: 'hello', translation: '你好' });
    expect(result.success).toBe(true);
    expect(result.duplicate).toBeUndefined();
  });

  it('detects duplicate words', async () => {
    await addWord({ word: 'hello', translation: '你好' });
    const result = await addWord({ word: 'hello', translation: '你好啊' });
    expect(result.success).toBe(false);
    expect(result.duplicate).toBe(true);
  });
});

describe('getWords', () => {
  it('returns words sorted by createdAt descending', async () => {
    await addWord({ word: 'apple', translation: '苹果' });
    await new Promise(resolve => setTimeout(resolve, 10)); // Ensure different timestamps
    await addWord({ word: 'banana', translation: '香蕉' });
    const result = await getWords();
    expect(result.words).toHaveLength(2);
    expect(result.words[0].word).toBe('banana');
    expect(result.words[1].word).toBe('apple');
    expect(result.total).toBe(2);
  });

  it('filters by query string', async () => {
    await addWord({ word: 'apple', translation: '苹果' });
    await addWord({ word: 'banana', translation: '香蕉' });
    const result = await getWords('apple');
    expect(result.words).toHaveLength(1);
    expect(result.words[0].word).toBe('apple');
  });

  it('supports pagination with offset and limit', async () => {
    await addWord({ word: 'a', translation: '1' });
    await addWord({ word: 'b', translation: '2' });
    await addWord({ word: 'c', translation: '3' });
    const result = await getWords(undefined, 1, 1);
    expect(result.words).toHaveLength(1);
    expect(result.total).toBe(3);
  });
});

describe('removeWord', () => {
  it('removes a word by id', async () => {
    await addWord({ word: 'hello', translation: '你好' });
    const all = await getAllWords();
    expect(all).toHaveLength(1);
    await removeWord(all[0].id);
    const afterRemove = await getAllWords();
    expect(afterRemove).toHaveLength(0);
  });
});

describe('getWordByText', () => {
  it('finds a word by text', async () => {
    await addWord({ word: 'hello', translation: '你好' });
    const found = await getWordByText('hello');
    expect(found).not.toBeNull();
    expect(found!.translation).toBe('你好');
  });

  it('returns null for missing word', async () => {
    const found = await getWordByText('missing');
    expect(found).toBeNull();
  });
});

describe('importWords', () => {
  it('imports new words and skips duplicates', async () => {
    await addWord({ word: 'hello', translation: '你好' });
    const data = [
      { id: 'x1', word: 'hello', translation: '你好', createdAt: Date.now(), reviewCount: 0 },
      { id: 'x2', word: 'world', translation: '世界', createdAt: Date.now(), reviewCount: 0 },
    ];
    const result = await importWords(data as any);
    expect(result.imported).toBe(1);
    expect(result.skipped).toBe(1);
  });
});

describe('updateWord', () => {
  it('updates word fields', async () => {
    await addWord({ word: 'hello', translation: '你好' });
    const all = await getAllWords();
    const result = await updateWord(all[0].id, { reviewCount: 5 });
    expect(result.success).toBe(true);
    const updated = await getWordByText('hello');
    expect(updated!.reviewCount).toBe(5);
  });

  it('returns false for non-existent id', async () => {
    const result = await updateWord('non-existent', { reviewCount: 1 });
    expect(result.success).toBe(false);
  });
});
