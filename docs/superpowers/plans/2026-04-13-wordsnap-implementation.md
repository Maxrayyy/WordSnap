# WordSnap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Chrome extension (MV3) for AI-powered English-Chinese translation with word book management and flashcard review.

**Architecture:** Modular message bus architecture. Service Worker handles API calls, storage, and business logic. Content Script handles UI with Shadow DOM isolation. Typed messages via `chrome.runtime.sendMessage` connect the two layers. Each module (adapter, storage, translator) is independent and testable.

**Tech Stack:** TypeScript (no framework), esbuild, Chrome Manifest V3, IndexedDB, vitest

---

## File Structure

```
WordSnap/
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── esbuild.config.ts
├── .gitignore
├── src/
│   ├── manifest.json
│   ├── shared/
│   │   ├── types.ts
│   │   ├── constants.ts
│   │   └── messages.ts
│   ├── background/
│   │   ├── index.ts
│   │   ├── api-adapter/
│   │   │   ├── types.ts
│   │   │   ├── openai-adapter.ts
│   │   │   └── registry.ts
│   │   ├── storage/
│   │   │   ├── db.ts
│   │   │   └── word-store.ts
│   │   └── translator/
│   │       └── index.ts
│   ├── content/
│   │   ├── index.ts
│   │   ├── selection.ts
│   │   ├── trigger.ts
│   │   └── popup.ts
│   ├── popup/
│   │   ├── index.html
│   │   ├── index.ts
│   │   └── styles.css
│   └── options/
│       ├── index.html
│       ├── index.ts
│       ├── api-settings.ts
│       ├── word-book.ts
│       ├── flashcard.ts
│       └── styles.css
└── tests/
    ├── setup.ts
    ├── storage/
    │   └── word-store.test.ts
    ├── api-adapter/
    │   └── openai-adapter.test.ts
    └── translator/
        └── index.test.ts
```

---

### Task 1: Project Scaffolding & Build System

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `esbuild.config.ts`
- Create: `.gitignore`
- Create: `src/manifest.json`
- Create: `tests/setup.ts`

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "wordsnap",
  "version": "1.0.0",
  "private": true,
  "scripts": {
    "build": "tsx esbuild.config.ts",
    "dev": "tsx esbuild.config.ts --watch",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "devDependencies": {
    "@types/chrome": "^0.0.270",
    "esbuild": "^0.24.0",
    "fake-indexeddb": "^6.0.0",
    "tsx": "^4.19.0",
    "typescript": "^5.6.0",
    "vitest": "^2.1.0"
  }
}
```

- [ ] **Step 2: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "outDir": "dist",
    "rootDir": "src",
    "declaration": false,
    "sourceMap": true,
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "types": ["chrome"]
  },
  "include": ["src/**/*.ts"],
  "exclude": ["node_modules", "dist", "tests"]
}
```

- [ ] **Step 3: Create `vitest.config.ts`**

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['tests/setup.ts'],
    include: ['tests/**/*.test.ts'],
  },
});
```

- [ ] **Step 4: Create `tests/setup.ts`**

```typescript
import 'fake-indexeddb/auto';
import { vi } from 'vitest';

globalThis.chrome = {
  runtime: {
    sendMessage: vi.fn(),
    onMessage: { addListener: vi.fn() },
    lastError: null as any,
    openOptionsPage: vi.fn(),
    getURL: vi.fn((path: string) => `chrome-extension://test/${path}`),
  },
  storage: {
    local: {
      get: vi.fn((_keys: any, cb: any) => cb({})),
      set: vi.fn((_items: any, cb: any) => cb?.()),
    },
  },
  contextMenus: {
    create: vi.fn(),
    removeAll: vi.fn((cb: any) => cb?.()),
    onClicked: { addListener: vi.fn() },
  },
  tabs: {
    query: vi.fn(),
    sendMessage: vi.fn(),
    create: vi.fn(),
  },
  commands: {
    onCommand: { addListener: vi.fn() },
  },
} as any;
```

- [ ] **Step 5: Create `esbuild.config.ts`**

```typescript
import * as esbuild from 'esbuild';
import { cpSync, mkdirSync } from 'fs';

async function build() {
  const isWatch = process.argv.includes('--watch');

  const commonOptions: esbuild.BuildOptions = {
    bundle: true,
    target: 'chrome120',
    format: 'iife',
    sourcemap: isWatch ? 'inline' : false,
    minify: !isWatch,
  };

  const entries = [
    { entryPoints: ['src/background/index.ts'], outfile: 'dist/background.js' },
    { entryPoints: ['src/content/index.ts'], outfile: 'dist/content.js' },
    { entryPoints: ['src/popup/index.ts'], outfile: 'dist/popup.js' },
    { entryPoints: ['src/options/index.ts'], outfile: 'dist/options.js' },
  ];

  mkdirSync('dist', { recursive: true });

  if (isWatch) {
    for (const entry of entries) {
      const ctx = await esbuild.context({ ...commonOptions, ...entry });
      await ctx.watch();
    }
    console.log('Watching for changes...');
  } else {
    await Promise.all(entries.map(entry => esbuild.build({ ...commonOptions, ...entry })));
    console.log('Build complete!');
  }

  cpSync('src/manifest.json', 'dist/manifest.json');
  cpSync('src/popup/index.html', 'dist/popup.html');
  cpSync('src/popup/styles.css', 'dist/popup.css');
  cpSync('src/options/index.html', 'dist/options.html');
  cpSync('src/options/styles.css', 'dist/options.css');
}

build().catch(console.error);
```

- [ ] **Step 6: Create `src/manifest.json`**

```json
{
  "manifest_version": 3,
  "name": "WordSnap",
  "version": "1.0.0",
  "description": "AI 驱动的浏览器划词翻译插件，助力英语学习",
  "permissions": ["storage", "contextMenus", "activeTab"],
  "background": {
    "service_worker": "background.js"
  },
  "content_scripts": [
    {
      "matches": ["<all_urls>"],
      "js": ["content.js"]
    }
  ],
  "action": {
    "default_popup": "popup.html"
  },
  "options_page": "options.html",
  "commands": {
    "translate-selection": {
      "suggested_key": {
        "default": "Alt+T"
      },
      "description": "翻译选中文本"
    }
  }
}
```

- [ ] **Step 7: Create `.gitignore`**

```
node_modules/
dist/
.superpowers/
```

- [ ] **Step 8: Install dependencies**

Run: `npm install`
Expected: All packages installed, `node_modules/` created, `package-lock.json` generated.

- [ ] **Step 9: Commit**

```bash
git add package.json package-lock.json tsconfig.json vitest.config.ts esbuild.config.ts .gitignore src/manifest.json tests/setup.ts
git commit -m "feat: project scaffolding with esbuild, vitest, and MV3 manifest"
```

---

### Task 2: Shared Types, Constants & Message Bus

**Files:**
- Create: `src/shared/types.ts`
- Create: `src/shared/constants.ts`
- Create: `src/shared/messages.ts`

- [ ] **Step 1: Create `src/shared/types.ts`**

```typescript
export interface WordEntry {
  id: string;
  word: string;
  translation: string;
  phonetic?: string;
  context?: string;
  sourceUrl?: string;
  createdAt: number;
  reviewCount: number;
  lastReviewAt?: number;
}

export interface TranslationDetails {
  phonetic?: string;
  partOfSpeech?: string;
  definitions: string[];
  examples?: string[];
  synonyms?: string[];
}

export interface Settings {
  provider: string;
  apiEndpoint: string;
  apiKey: string;
  model: string;
  triggerModes: TriggerMode[];
  shortcutKey: string;
}

export type TriggerMode = 'icon' | 'shortcut' | 'contextMenu';

export interface ProviderPreset {
  name: string;
  endpoint: string;
  model: string;
}
```

- [ ] **Step 2: Create `src/shared/constants.ts`**

```typescript
import type { Settings, ProviderPreset } from './types';

export const DB_NAME = 'wordsnap-db';
export const DB_VERSION = 1;
export const STORE_NAME = 'words';
export const MAX_TEXT_LENGTH = 500;

export const DEFAULT_SETTINGS: Settings = {
  provider: '',
  apiEndpoint: '',
  apiKey: '',
  model: '',
  triggerModes: ['icon'],
  shortcutKey: 'Alt+T',
};

export const PROVIDER_PRESETS: ProviderPreset[] = [
  { name: 'OpenAI', endpoint: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { name: 'DeepSeek', endpoint: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { name: 'Moonshot', endpoint: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
];
```

- [ ] **Step 3: Create `src/shared/messages.ts`**

```typescript
import type { WordEntry, TranslationDetails, Settings } from './types';

export enum MessageType {
  TRANSLATE = 'TRANSLATE',
  ADD_WORD = 'ADD_WORD',
  REMOVE_WORD = 'REMOVE_WORD',
  UPDATE_WORD = 'UPDATE_WORD',
  GET_WORDS = 'GET_WORDS',
  EXPORT_WORDS = 'EXPORT_WORDS',
  IMPORT_WORDS = 'IMPORT_WORDS',
  GET_SETTINGS = 'GET_SETTINGS',
  UPDATE_SETTINGS = 'UPDATE_SETTINGS',
}

export interface MessageMap {
  [MessageType.TRANSLATE]: {
    request: { text: string; context?: string; detailed?: boolean };
    response: { translation: string; details?: TranslationDetails };
  };
  [MessageType.ADD_WORD]: {
    request: { word: string; translation: string; phonetic?: string; context?: string; sourceUrl?: string };
    response: { success: boolean; duplicate?: boolean };
  };
  [MessageType.REMOVE_WORD]: {
    request: { id: string };
    response: { success: boolean };
  };
  [MessageType.UPDATE_WORD]: {
    request: { id: string; updates: Partial<WordEntry> };
    response: { success: boolean };
  };
  [MessageType.GET_WORDS]: {
    request: { query?: string; offset?: number; limit?: number };
    response: { words: WordEntry[]; total: number };
  };
  [MessageType.EXPORT_WORDS]: {
    request: Record<string, never>;
    response: { data: WordEntry[] };
  };
  [MessageType.IMPORT_WORDS]: {
    request: { data: WordEntry[] };
    response: { imported: number; skipped: number };
  };
  [MessageType.GET_SETTINGS]: {
    request: Record<string, never>;
    response: { settings: Settings };
  };
  [MessageType.UPDATE_SETTINGS]: {
    request: { settings: Partial<Settings> };
    response: { success: boolean };
  };
}

export interface Message<T extends MessageType> {
  type: T;
  payload: MessageMap[T]['request'];
}

export interface MessageResponse<T extends MessageType> {
  success: boolean;
  data?: MessageMap[T]['response'];
  error?: string;
}

export function sendMessage<T extends MessageType>(
  type: T,
  payload: MessageMap[T]['request'],
): Promise<MessageMap[T]['response']> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ type, payload }, (response: MessageResponse<T>) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      if (response.success && response.data) {
        resolve(response.data);
      } else {
        reject(new Error(response.error || 'Unknown error'));
      }
    });
  });
}
```

- [ ] **Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 5: Commit**

```bash
git add src/shared/
git commit -m "feat: shared types, constants, and typed message bus"
```

---

### Task 3: IndexedDB Storage Layer (TDD)

**Files:**
- Create: `tests/storage/word-store.test.ts`
- Create: `src/background/storage/db.ts`
- Create: `src/background/storage/word-store.ts`

- [ ] **Step 1: Write failing tests for word store**

Create `tests/storage/word-store.test.ts`:

```typescript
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/storage/word-store.test.ts`
Expected: FAIL — modules not found.

- [ ] **Step 3: Create `src/background/storage/db.ts`**

```typescript
import { DB_NAME, DB_VERSION, STORE_NAME } from '../../shared/constants';

let dbInstance: IDBDatabase | null = null;

export function getDB(): Promise<IDBDatabase> {
  if (dbInstance) return Promise.resolve(dbInstance);

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('word', 'word', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };

    request.onsuccess = (event) => {
      dbInstance = (event.target as IDBOpenDBRequest).result;
      resolve(dbInstance);
    };

    request.onerror = () => reject(request.error);
  });
}

export function closeDB(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
```

- [ ] **Step 4: Create `src/background/storage/word-store.ts`**

```typescript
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
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run tests/storage/word-store.test.ts`
Expected: All 9 tests PASS.

- [ ] **Step 6: Commit**

```bash
git add src/background/storage/ tests/storage/
git commit -m "feat: IndexedDB storage layer with word CRUD and tests"
```

---

### Task 4: AI API Adapter (TDD)

**Files:**
- Create: `tests/api-adapter/openai-adapter.test.ts`
- Create: `src/background/api-adapter/types.ts`
- Create: `src/background/api-adapter/openai-adapter.ts`
- Create: `src/background/api-adapter/registry.ts`

- [ ] **Step 1: Write failing tests for OpenAI adapter**

Create `tests/api-adapter/openai-adapter.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OpenAICompatibleAdapter } from '../../src/background/api-adapter/openai-adapter';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

const adapter = new OpenAICompatibleAdapter({
  baseUrl: 'https://api.example.com/v1',
  apiKey: 'test-key',
  model: 'test-model',
});

describe('OpenAICompatibleAdapter', () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it('sends correct request for simple translation', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ choices: [{ message: { content: '你好' } }] }),
    });

    const result = await adapter.translate({ text: 'hello' });
    expect(result.translation).toBe('你好');
    expect(mockFetch).toHaveBeenCalledWith(
      'https://api.example.com/v1/chat/completions',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer test-key',
        }),
      }),
    );
  });

  it('includes context in user message when provided', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ choices: [{ message: { content: '你好' } }] }),
    });

    await adapter.translate({ text: 'hello', context: 'Hello, how are you?' });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.messages[1].content).toContain('Hello, how are you?');
  });

  it('parses detailed JSON response', async () => {
    const detailedResponse = {
      translation: '你好',
      phonetic: '/həˈloʊ/',
      partOfSpeech: 'interj.',
      definitions: ['你好（打招呼用语）', '喂（电话用语）'],
      examples: ['Hello, how are you?'],
      synonyms: ['hi', 'hey'],
    };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ choices: [{ message: { content: JSON.stringify(detailedResponse) } }] }),
    });

    const result = await adapter.translate({ text: 'hello', detailed: true });
    expect(result.translation).toBe('你好');
    expect(result.details?.phonetic).toBe('/həˈloʊ/');
    expect(result.details?.definitions).toHaveLength(2);
    expect(result.details?.examples).toEqual(['Hello, how are you?']);
    expect(result.details?.synonyms).toEqual(['hi', 'hey']);
  });

  it('falls back to raw text when detailed response is not valid JSON', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'just plain text' } }] }),
    });

    const result = await adapter.translate({ text: 'hello', detailed: true });
    expect(result.translation).toBe('just plain text');
    expect(result.details).toBeUndefined();
  });

  it('throws on API error', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      text: async () => 'Invalid API key',
    });

    await expect(adapter.translate({ text: 'hello' })).rejects.toThrow('API error (401)');
  });

  it('throws on empty response', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ choices: [] }),
    });

    await expect(adapter.translate({ text: 'hello' })).rejects.toThrow('Empty response from API');
  });

  it('testConnection returns true on success', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ choices: [{ message: { content: '你好' } }] }),
    });

    const result = await adapter.testConnection();
    expect(result).toBe(true);
  });

  it('testConnection returns false on failure', async () => {
    mockFetch.mockRejectedValueOnce(new Error('Network error'));

    const result = await adapter.testConnection();
    expect(result).toBe(false);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/api-adapter/openai-adapter.test.ts`
Expected: FAIL — modules not found.

- [ ] **Step 3: Create `src/background/api-adapter/types.ts`**

```typescript
export interface TranslateRequest {
  text: string;
  context?: string;
  detailed?: boolean;
}

export interface TranslateResponse {
  translation: string;
  details?: {
    phonetic?: string;
    partOfSpeech?: string;
    definitions: string[];
    examples?: string[];
    synonyms?: string[];
  };
}

export interface AIAdapter {
  name: string;
  translate(req: TranslateRequest): Promise<TranslateResponse>;
  testConnection(): Promise<boolean>;
}

export interface AdapterConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}
```

- [ ] **Step 4: Create `src/background/api-adapter/openai-adapter.ts`**

```typescript
import type { AIAdapter, AdapterConfig, TranslateRequest, TranslateResponse } from './types';

const SIMPLE_PROMPT = `You are a concise English-to-Chinese translator. Translate the given English text to Chinese.
- For single words: return the most common Chinese translation
- For sentences: return a natural Chinese translation
- If context is provided, consider it for accurate translation
Return ONLY the translation, nothing else.`;

const DETAILED_PROMPT = `You are an English-to-Chinese dictionary and translator. For the given English text, return a JSON object with this exact structure:
{
  "translation": "primary Chinese translation",
  "phonetic": "IPA phonetic notation (for words only, omit for sentences)",
  "partOfSpeech": "part of speech in English abbreviation like n./v./adj. (for words only)",
  "definitions": ["definition 1 in Chinese", "definition 2 in Chinese"],
  "examples": ["example sentence 1 in English", "example sentence 2 in English"],
  "synonyms": ["synonym 1", "synonym 2"]
}
Return ONLY valid JSON, no markdown formatting.`;

export class OpenAICompatibleAdapter implements AIAdapter {
  name = 'OpenAI Compatible';
  private config: AdapterConfig;

  constructor(config: AdapterConfig) {
    this.config = config;
  }

  async translate(req: TranslateRequest): Promise<TranslateResponse> {
    const systemPrompt = req.detailed ? DETAILED_PROMPT : SIMPLE_PROMPT;
    let userMessage = req.text;
    if (req.context) {
      userMessage += `\n\nContext: "${req.context}"`;
    }

    const response = await fetch(`${this.config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify({
        model: this.config.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userMessage },
        ],
        temperature: 0.3,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`API error (${response.status}): ${errorText}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content?.trim();

    if (!content) {
      throw new Error('Empty response from API');
    }

    if (req.detailed) {
      return this.parseDetailedResponse(content);
    }

    return { translation: content };
  }

  private parseDetailedResponse(content: string): TranslateResponse {
    try {
      const parsed = JSON.parse(content);
      return {
        translation: parsed.translation || content,
        details: {
          phonetic: parsed.phonetic,
          partOfSpeech: parsed.partOfSpeech,
          definitions: parsed.definitions || [],
          examples: parsed.examples || [],
          synonyms: parsed.synonyms || [],
        },
      };
    } catch {
      return { translation: content };
    }
  }

  async testConnection(): Promise<boolean> {
    try {
      const result = await this.translate({ text: 'hello', detailed: false });
      return !!result.translation;
    } catch {
      return false;
    }
  }
}
```

- [ ] **Step 5: Create `src/background/api-adapter/registry.ts`**

```typescript
import type { AIAdapter, AdapterConfig } from './types';
import { OpenAICompatibleAdapter } from './openai-adapter';

let currentAdapter: AIAdapter | null = null;

export function createAdapter(config: AdapterConfig): AIAdapter {
  currentAdapter = new OpenAICompatibleAdapter(config);
  return currentAdapter;
}

export function getAdapter(): AIAdapter | null {
  return currentAdapter;
}
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `npx vitest run tests/api-adapter/openai-adapter.test.ts`
Expected: All 8 tests PASS.

- [ ] **Step 7: Commit**

```bash
git add src/background/api-adapter/ tests/api-adapter/
git commit -m "feat: OpenAI-compatible API adapter with unified interface and tests"
```

---

### Task 5: Translator Module (TDD)

**Files:**
- Create: `tests/translator/index.test.ts`
- Create: `src/background/translator/index.ts`

- [ ] **Step 1: Write failing tests for translator**

Create `tests/translator/index.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../src/background/api-adapter/registry', () => ({
  getAdapter: vi.fn(),
  createAdapter: vi.fn(),
}));

import { translate, initAdapter } from '../../src/background/translator';
import { getAdapter, createAdapter } from '../../src/background/api-adapter/registry';

describe('translate', () => {
  const mockAdapter = {
    name: 'mock',
    translate: vi.fn(),
    testConnection: vi.fn(),
  };

  beforeEach(() => {
    vi.mocked(getAdapter).mockReturnValue(mockAdapter);
    mockAdapter.translate.mockReset();
  });

  it('delegates to adapter with correct params', async () => {
    mockAdapter.translate.mockResolvedValueOnce({ translation: '你好' });

    const result = await translate('hello', 'Hello world', false);

    expect(mockAdapter.translate).toHaveBeenCalledWith({
      text: 'hello',
      context: 'Hello world',
      detailed: false,
    });
    expect(result.translation).toBe('你好');
  });

  it('passes detailed flag to adapter', async () => {
    mockAdapter.translate.mockResolvedValueOnce({
      translation: '你好',
      details: { definitions: ['你好'], phonetic: '/həˈloʊ/' },
    });

    const result = await translate('hello', undefined, true);

    expect(mockAdapter.translate).toHaveBeenCalledWith({
      text: 'hello',
      context: undefined,
      detailed: true,
    });
    expect(result.details?.phonetic).toBe('/həˈloʊ/');
  });

  it('throws when adapter is not configured', async () => {
    vi.mocked(getAdapter).mockReturnValue(null);
    await expect(translate('hello')).rejects.toThrow('API not configured');
  });
});

describe('initAdapter', () => {
  it('creates adapter when settings are complete', () => {
    initAdapter({
      provider: 'OpenAI',
      apiEndpoint: 'https://api.openai.com/v1',
      apiKey: 'sk-test',
      model: 'gpt-4o-mini',
      triggerModes: ['icon'],
      shortcutKey: 'Alt+T',
    });

    expect(createAdapter).toHaveBeenCalledWith({
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-test',
      model: 'gpt-4o-mini',
    });
  });

  it('does not create adapter when settings are incomplete', () => {
    vi.mocked(createAdapter).mockClear();
    initAdapter({
      provider: '',
      apiEndpoint: '',
      apiKey: '',
      model: '',
      triggerModes: ['icon'],
      shortcutKey: 'Alt+T',
    });

    expect(createAdapter).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/translator/index.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Create `src/background/translator/index.ts`**

```typescript
import { getAdapter, createAdapter } from '../api-adapter/registry';
import type { TranslateResponse } from '../api-adapter/types';
import type { Settings } from '../../shared/types';

export async function translate(
  text: string,
  context?: string,
  detailed?: boolean,
): Promise<TranslateResponse> {
  const adapter = getAdapter();
  if (!adapter) {
    throw new Error('API not configured');
  }

  return adapter.translate({ text, context, detailed });
}

export function initAdapter(settings: Settings): void {
  if (settings.apiEndpoint && settings.apiKey && settings.model) {
    createAdapter({
      baseUrl: settings.apiEndpoint,
      apiKey: settings.apiKey,
      model: settings.model,
    });
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/translator/index.test.ts`
Expected: All 5 tests PASS.

- [ ] **Step 5: Run full test suite**

Run: `npx vitest run`
Expected: All tests PASS (storage + adapter + translator).

- [ ] **Step 6: Commit**

```bash
git add src/background/translator/ tests/translator/
git commit -m "feat: translator module with adapter delegation and tests"
```

---

### Task 6: Service Worker Message Router

**Files:**
- Create: `src/background/index.ts`

- [ ] **Step 1: Create `src/background/index.ts`**

```typescript
import type { MessageType, Message, MessageResponse } from '../shared/messages';
import type { Settings } from '../shared/types';
import { DEFAULT_SETTINGS } from '../shared/constants';
import { translate, initAdapter } from './translator';
import { addWord, removeWord, getWords, getAllWords, importWords, updateWord } from './storage/word-store';

async function init() {
  const settings = await loadSettings();
  initAdapter(settings);
  setupContextMenu(settings);
}

async function loadSettings(): Promise<Settings> {
  return new Promise((resolve) => {
    chrome.storage.local.get('settings', (result) => {
      resolve(result.settings || DEFAULT_SETTINGS);
    });
  });
}

async function saveSettings(settings: Settings): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.local.set({ settings }, resolve);
  });
}

function setupContextMenu(settings: Settings) {
  chrome.contextMenus.removeAll(() => {
    if (settings.triggerModes.includes('contextMenu')) {
      chrome.contextMenus.create({
        id: 'wordsnap-translate',
        title: 'WordSnap 翻译',
        contexts: ['selection'],
      });
    }
  });
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'wordsnap-translate' && info.selectionText && tab?.id) {
    chrome.tabs.sendMessage(tab.id, {
      type: 'CONTEXT_MENU_TRANSLATE',
      text: info.selectionText,
    });
  }
});

chrome.runtime.onMessage.addListener(
  (message: Message<MessageType>, _sender, sendResponse) => {
    handleMessage(message).then(sendResponse);
    return true;
  },
);

async function handleMessage(
  message: Message<MessageType>,
): Promise<MessageResponse<MessageType>> {
  try {
    switch (message.type) {
      case 'TRANSLATE': {
        const { text, context, detailed } = message.payload as {
          text: string;
          context?: string;
          detailed?: boolean;
        };
        const result = await translate(text, context, detailed);
        return { success: true, data: result };
      }

      case 'ADD_WORD': {
        const payload = message.payload as {
          word: string;
          translation: string;
          phonetic?: string;
          context?: string;
          sourceUrl?: string;
        };
        const result = await addWord(payload);
        return { success: true, data: result };
      }

      case 'REMOVE_WORD': {
        const { id } = message.payload as { id: string };
        const result = await removeWord(id);
        return { success: true, data: result };
      }

      case 'UPDATE_WORD': {
        const { id, updates } = message.payload as { id: string; updates: Record<string, any> };
        const result = await updateWord(id, updates);
        return { success: true, data: result };
      }

      case 'GET_WORDS': {
        const { query, offset, limit } = message.payload as {
          query?: string;
          offset?: number;
          limit?: number;
        };
        const result = await getWords(query, offset, limit);
        return { success: true, data: result };
      }

      case 'EXPORT_WORDS': {
        const data = await getAllWords();
        return { success: true, data: { data } };
      }

      case 'IMPORT_WORDS': {
        const { data } = message.payload as { data: any[] };
        const result = await importWords(data);
        return { success: true, data: result };
      }

      case 'GET_SETTINGS': {
        const settings = await loadSettings();
        return { success: true, data: { settings } };
      }

      case 'UPDATE_SETTINGS': {
        const { settings: updates } = message.payload as { settings: Partial<Settings> };
        const current = await loadSettings();
        const updated = { ...current, ...updates };
        await saveSettings(updated);
        initAdapter(updated);
        setupContextMenu(updated);
        return { success: true, data: { success: true } };
      }

      default:
        return { success: false, error: `Unknown message type: ${message.type}` };
    }
  } catch (error) {
    return { success: false, error: (error as Error).message };
  }
}

chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'translate-selection') {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      chrome.tabs.sendMessage(tab.id, { type: 'SHORTCUT_TRANSLATE' });
    }
  }
});

init();
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/background/index.ts
git commit -m "feat: service worker with message routing, context menu, and shortcuts"
```

---

### Task 7: Content Script — Selection & Trigger

**Files:**
- Create: `src/content/selection.ts`
- Create: `src/content/trigger.ts`

- [ ] **Step 1: Create `src/content/selection.ts`**

```typescript
export function getSelectedText(): string {
  return window.getSelection()?.toString().trim() || '';
}

export function getSelectionRect(): DOMRect | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  return range.getBoundingClientRect();
}

export function getSelectionContext(): string {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return '';

  const range = selection.getRangeAt(0);
  const container = range.commonAncestorContainer;
  const el =
    container.nodeType === Node.TEXT_NODE ? container.parentElement : (container as HTMLElement);

  return el?.textContent?.trim() || '';
}
```

- [ ] **Step 2: Create `src/content/trigger.ts`**

```typescript
let triggerIcon: HTMLElement | null = null;

export function createTriggerIcon(x: number, y: number, onTrigger: () => void): void {
  removeTriggerIcon();

  triggerIcon = document.createElement('div');
  triggerIcon.id = 'wordsnap-trigger';
  triggerIcon.textContent = 'W';
  triggerIcon.style.cssText = `
    position: fixed;
    left: ${x + 5}px;
    top: ${y - 5}px;
    width: 24px;
    height: 24px;
    background: #4A90D9;
    color: white;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    font-weight: bold;
    cursor: pointer;
    z-index: 2147483647;
    box-shadow: 0 2px 8px rgba(0,0,0,0.2);
    font-family: Arial, sans-serif;
    line-height: 1;
  `;

  triggerIcon.addEventListener('click', (e) => {
    e.stopPropagation();
    e.preventDefault();
    onTrigger();
    removeTriggerIcon();
  });

  document.body.appendChild(triggerIcon);
}

export function removeTriggerIcon(): void {
  if (triggerIcon) {
    triggerIcon.remove();
    triggerIcon = null;
  }
}
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add src/content/selection.ts src/content/trigger.ts
git commit -m "feat: text selection detection and trigger icon"
```

---

### Task 8: Content Script — Translation Popup & Entry Point

**Files:**
- Create: `src/content/popup.ts`
- Create: `src/content/index.ts`

- [ ] **Step 1: Create `src/content/popup.ts`**

```typescript
import { sendMessage, MessageType } from '../shared/messages';
import type { TranslationDetails } from '../shared/types';
import { MAX_TEXT_LENGTH } from '../shared/constants';
import { getSelectionContext } from './selection';

let popupContainer: HTMLElement | null = null;
let shadowRoot: ShadowRoot | null = null;
let currentText = '';
let currentTranslation = '';
let currentDetails: TranslationDetails | undefined;

const STYLES = `
  :host { all: initial; }
  .ws-popup {
    position: fixed;
    z-index: 2147483647;
    background: #fff;
    border-radius: 8px;
    box-shadow: 0 4px 20px rgba(0,0,0,0.15);
    padding: 12px 16px;
    max-width: 360px;
    min-width: 200px;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    font-size: 14px;
    color: #333;
    line-height: 1.5;
  }
  .ws-header { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
  .ws-word { font-weight: 600; font-size: 16px; color: #1a1a1a; }
  .ws-speak {
    cursor: pointer; background: none; border: none;
    font-size: 16px; padding: 2px; color: #4A90D9;
  }
  .ws-speak:hover { opacity: 0.7; }
  .ws-translation { color: #333; margin-bottom: 8px; }
  .ws-actions { display: flex; gap: 8px; margin-top: 8px; }
  .ws-btn {
    padding: 4px 12px; border: 1px solid #ddd; border-radius: 4px;
    background: #f8f8f8; cursor: pointer; font-size: 12px;
    color: #555; font-family: inherit;
  }
  .ws-btn:hover { background: #eee; }
  .ws-btn.ws-added { background: #e8f5e9; border-color: #4caf50; color: #2e7d32; }
  .ws-details { margin-top: 8px; padding-top: 8px; border-top: 1px solid #eee; }
  .ws-phonetic { color: #888; font-size: 13px; }
  .ws-pos { color: #4A90D9; font-size: 12px; margin-left: 8px; }
  .ws-section { margin-top: 6px; }
  .ws-section-title { font-size: 12px; color: #999; margin-bottom: 2px; }
  .ws-section ul { margin: 0; padding-left: 16px; }
  .ws-section li { font-size: 13px; color: #555; }
  .ws-loading { color: #999; font-style: italic; }
  .ws-error { color: #e53935; font-size: 13px; }
`;

export function showPopup(text: string, x: number, y: number): void {
  removePopup();

  if (text.length > MAX_TEXT_LENGTH) {
    createContainer(x, y);
    setContent('<div class="ws-error">文本过长，请选择不超过 500 字符</div>');
    return;
  }

  createContainer(x, y);
  setContent('<div class="ws-loading">翻译中...</div>');

  const context = getSelectionContext();

  sendMessage(MessageType.TRANSLATE, { text, context })
    .then((result) => {
      renderTranslation(text, result.translation, result.details);
    })
    .catch((error) => {
      if (error.message === 'API not configured') {
        renderConfigError();
      } else {
        setContent(`<div class="ws-error">${escapeHtml(error.message)}</div>`);
      }
    });
}

function createContainer(x: number, y: number): void {
  popupContainer = document.createElement('div');
  popupContainer.id = 'wordsnap-popup-container';
  shadowRoot = popupContainer.attachShadow({ mode: 'closed' });

  const adjustedX = Math.min(x, window.innerWidth - 380);
  const adjustedY = Math.min(y + 10, window.innerHeight - 200);

  shadowRoot.innerHTML = `
    <style>${STYLES}</style>
    <div class="ws-popup" style="left:${adjustedX}px;top:${adjustedY}px;">
      <div id="ws-content"></div>
    </div>
  `;

  document.body.appendChild(popupContainer);
}

function setContent(html: string): void {
  const el = shadowRoot?.querySelector('#ws-content');
  if (el) el.innerHTML = html;
}

function renderConfigError(): void {
  setContent(`
    <div class="ws-error">请先配置 API</div>
    <div class="ws-actions">
      <button class="ws-btn" id="ws-open-settings">打开设置</button>
    </div>
  `);

  shadowRoot?.querySelector('#ws-open-settings')?.addEventListener('click', () => {
    window.open(chrome.runtime.getURL('options.html'));
    removePopup();
  });
}

function renderTranslation(text: string, translation: string, details?: TranslationDetails): void {
  currentText = text;
  currentTranslation = translation;
  currentDetails = details;

  setContent(`
    <div class="ws-header">
      <span class="ws-word">${escapeHtml(text)}</span>
      <button class="ws-speak" id="ws-speak" title="发音">🔊</button>
    </div>
    <div class="ws-translation">${escapeHtml(translation)}</div>
    <div class="ws-actions">
      <button class="ws-btn" id="ws-add-word">+ 单词本</button>
      <button class="ws-btn" id="ws-toggle-details">▼ 详情</button>
    </div>
    <div id="ws-details-container"></div>
  `);

  shadowRoot?.querySelector('#ws-speak')?.addEventListener('click', () => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    speechSynthesis.speak(utterance);
  });

  shadowRoot?.querySelector('#ws-add-word')?.addEventListener('click', async (e) => {
    const btn = e.target as HTMLButtonElement;
    try {
      const result = await sendMessage(MessageType.ADD_WORD, {
        word: text,
        translation,
        phonetic: currentDetails?.phonetic,
        context: getSelectionContext(),
        sourceUrl: window.location.href,
      });
      btn.textContent = result.duplicate ? '已在单词本中' : '✓ 已添加';
      btn.classList.add('ws-added');
    } catch {
      btn.textContent = '添加失败';
    }
    btn.disabled = true;
  });

  let detailsShown = false;
  shadowRoot?.querySelector('#ws-toggle-details')?.addEventListener('click', async () => {
    const container = shadowRoot?.querySelector('#ws-details-container');
    const btn = shadowRoot?.querySelector('#ws-toggle-details') as HTMLButtonElement;
    if (!container || !btn) return;

    if (detailsShown) {
      container.innerHTML = '';
      btn.textContent = '▼ 详情';
      detailsShown = false;
      return;
    }

    if (currentDetails) {
      renderDetails(container, currentDetails);
    } else {
      container.innerHTML = '<div class="ws-loading">加载详情...</div>';
      try {
        const result = await sendMessage(MessageType.TRANSLATE, {
          text: currentText,
          context: getSelectionContext(),
          detailed: true,
        });
        currentDetails = result.details;
        if (result.details) {
          renderDetails(container, result.details);
        }
      } catch {
        container.innerHTML = '<div class="ws-error">加载详情失败</div>';
      }
    }
    btn.textContent = '▲ 收起';
    detailsShown = true;
  });
}

function renderDetails(container: Element, details: TranslationDetails): void {
  let html = '<div class="ws-details">';

  if (details.phonetic || details.partOfSpeech) {
    html += '<div>';
    if (details.phonetic) html += `<span class="ws-phonetic">${escapeHtml(details.phonetic)}</span>`;
    if (details.partOfSpeech) html += `<span class="ws-pos">${escapeHtml(details.partOfSpeech)}</span>`;
    html += '</div>';
  }

  if (details.definitions?.length) {
    html += '<div class="ws-section"><div class="ws-section-title">释义</div><ul>';
    details.definitions.forEach((d) => { html += `<li>${escapeHtml(d)}</li>`; });
    html += '</ul></div>';
  }

  if (details.examples?.length) {
    html += '<div class="ws-section"><div class="ws-section-title">例句</div><ul>';
    details.examples.forEach((e) => { html += `<li>${escapeHtml(e)}</li>`; });
    html += '</ul></div>';
  }

  if (details.synonyms?.length) {
    html += '<div class="ws-section"><div class="ws-section-title">近义词</div><ul>';
    details.synonyms.forEach((s) => { html += `<li>${escapeHtml(s)}</li>`; });
    html += '</ul></div>';
  }

  html += '</div>';
  container.innerHTML = html;
}

function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

export function removePopup(): void {
  if (popupContainer) {
    popupContainer.remove();
    popupContainer = null;
    shadowRoot = null;
  }
}
```

- [ ] **Step 2: Create `src/content/index.ts`**

```typescript
import { getSelectedText, getSelectionRect } from './selection';
import { createTriggerIcon, removeTriggerIcon } from './trigger';
import { showPopup, removePopup } from './popup';
import { sendMessage, MessageType } from '../shared/messages';
import type { Settings } from '../shared/types';
import { MAX_TEXT_LENGTH } from '../shared/constants';

let settings: Settings;

async function init() {
  try {
    const result = await sendMessage(MessageType.GET_SETTINGS, {} as Record<string, never>);
    settings = result.settings;
  } catch {
    settings = {
      provider: '',
      apiEndpoint: '',
      apiKey: '',
      model: '',
      triggerModes: ['icon'],
      shortcutKey: 'Alt+T',
    };
  }

  document.addEventListener('mouseup', handleMouseUp);
  document.addEventListener('mousedown', handleClickOutside);
  document.addEventListener('keydown', handleKeyDown);
  chrome.runtime.onMessage.addListener(handleBackgroundMessage);
}

function handleMouseUp(e: MouseEvent) {
  const target = e.target as HTMLElement;
  if (target.id === 'wordsnap-trigger' || target.id === 'wordsnap-popup-container') return;

  const text = getSelectedText();
  if (!text || text.length > MAX_TEXT_LENGTH) {
    removeTriggerIcon();
    return;
  }

  if (settings.triggerModes.includes('icon')) {
    const rect = getSelectionRect();
    if (rect) {
      createTriggerIcon(rect.right, rect.top, () => {
        showPopup(text, rect.left, rect.bottom);
      });
    }
  }
}

function handleClickOutside(e: MouseEvent) {
  const target = e.target as HTMLElement;
  if (target.id === 'wordsnap-trigger' || target.id === 'wordsnap-popup-container') return;
  removePopup();
  removeTriggerIcon();
}

function handleKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    removePopup();
    removeTriggerIcon();
  }
}

function handleBackgroundMessage(message: { type: string; text?: string }) {
  if (message.type === 'CONTEXT_MENU_TRANSLATE' || message.type === 'SHORTCUT_TRANSLATE') {
    const text = message.text || getSelectedText();
    if (!text) return;

    const rect = getSelectionRect();
    if (rect) {
      showPopup(text, rect.left, rect.bottom);
    }
  }
}

init();
```

- [ ] **Step 3: Build the extension**

Run: `npm run build`
Expected: `dist/` folder created with `background.js`, `content.js`, `popup.js` (will fail since popup/options don't exist yet — create stub files first).

Create stub files to make build pass:

`src/popup/index.ts`:
```typescript
// Placeholder — implemented in Task 12
export {};
```

`src/popup/index.html`:
```html
<!DOCTYPE html>
<html><head><meta charset="UTF-8"><link rel="stylesheet" href="popup.css"></head>
<body><script src="popup.js"></script></body></html>
```

`src/popup/styles.css`:
```css
/* Placeholder — implemented in Task 12 */
```

`src/options/index.ts`:
```typescript
// Placeholder — implemented in Task 9
export {};
```

`src/options/index.html`:
```html
<!DOCTYPE html>
<html><head><meta charset="UTF-8"><link rel="stylesheet" href="options.css"></head>
<body><script src="options.js"></script></body></html>
```

`src/options/styles.css`:
```css
/* Placeholder — implemented in Task 9 */
```

Run: `npm run build`
Expected: Build succeeds, `dist/` contains all files.

- [ ] **Step 4: Manual test — load extension in Chrome**

1. Open `chrome://extensions/`
2. Enable "Developer mode"
3. Click "Load unpacked" → select the `dist/` folder
4. Open any English webpage
5. Select a word → verify trigger icon appears (API not configured, so translation will show error)
6. Verify clicking outside closes the popup
7. Verify Esc key closes the popup

- [ ] **Step 5: Commit**

```bash
git add src/content/ src/popup/ src/options/
git commit -m "feat: content script with selection, trigger, popup, and stub pages"
```

---

### Task 9: Options Page — Layout & API Settings

**Files:**
- Modify: `src/options/index.html`
- Modify: `src/options/styles.css`
- Modify: `src/options/index.ts`
- Create: `src/options/api-settings.ts`

- [ ] **Step 1: Write `src/options/index.html`**

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>WordSnap 设置</title>
  <link rel="stylesheet" href="options.css">
</head>
<body>
  <div class="container">
    <h1>WordSnap</h1>
    <nav class="tabs">
      <button class="tab active" data-tab="settings">API 设置</button>
      <button class="tab" data-tab="wordbook">单词本</button>
      <button class="tab" data-tab="flashcard">闪卡复习</button>
    </nav>
    <div id="tab-settings" class="tab-content"></div>
    <div id="tab-wordbook" class="tab-content" style="display:none"></div>
    <div id="tab-flashcard" class="tab-content" style="display:none"></div>
  </div>
  <script src="options.js"></script>
</body>
</html>
```

- [ ] **Step 2: Write `src/options/styles.css`**

```css
* { margin: 0; padding: 0; box-sizing: border-box; }

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  background: #f5f5f5;
  color: #333;
  line-height: 1.6;
}

.container { max-width: 800px; margin: 0 auto; padding: 24px; }
h1 { font-size: 24px; margin-bottom: 20px; color: #1a1a1a; }

.tabs {
  display: flex;
  border-bottom: 2px solid #e0e0e0;
  margin-bottom: 24px;
}
.tab {
  padding: 10px 20px;
  background: none;
  border: none;
  border-bottom: 2px solid transparent;
  margin-bottom: -2px;
  cursor: pointer;
  font-size: 14px;
  color: #666;
  font-family: inherit;
}
.tab:hover { color: #333; }
.tab.active { color: #4A90D9; border-bottom-color: #4A90D9; }

.tab-content {
  background: #fff;
  border-radius: 8px;
  padding: 24px;
  box-shadow: 0 1px 3px rgba(0,0,0,0.1);
}

.form-group { margin-bottom: 16px; }
.form-group label {
  display: block;
  font-size: 13px;
  font-weight: 500;
  color: #555;
  margin-bottom: 4px;
}
.form-group input,
.form-group select {
  width: 100%;
  padding: 8px 12px;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 14px;
  font-family: inherit;
}
.form-group input:focus,
.form-group select:focus {
  outline: none;
  border-color: #4A90D9;
  box-shadow: 0 0 0 2px rgba(74, 144, 217, 0.2);
}

.btn {
  padding: 8px 16px;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
  font-family: inherit;
}
.btn-primary { background: #4A90D9; color: white; }
.btn-primary:hover { background: #357ABD; }
.btn-secondary { background: #f0f0f0; color: #333; border: 1px solid #ddd; }
.btn-secondary:hover { background: #e0e0e0; }
.btn-danger { background: #e53935; color: white; }
.btn-danger:hover { background: #c62828; }

.settings-section {
  margin-top: 32px;
  padding-top: 24px;
  border-top: 1px solid #e0e0e0;
}
.settings-section h3 { font-size: 16px; margin-bottom: 16px; color: #1a1a1a; }

.checkbox-group { display: flex; flex-direction: column; gap: 8px; }
.checkbox-group label {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-size: 14px;
}

.status-message {
  padding: 8px 12px;
  border-radius: 4px;
  font-size: 13px;
  margin-top: 8px;
}
.status-success { background: #e8f5e9; color: #2e7d32; }
.status-error { background: #ffebee; color: #c62828; }

.search-bar { margin-bottom: 16px; }
.search-bar input {
  width: 100%;
  padding: 8px 12px;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 14px;
}

.actions-bar { display: flex; gap: 8px; margin-bottom: 16px; }

.word-list { list-style: none; }
.word-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 0;
  border-bottom: 1px solid #f0f0f0;
}
.word-item:last-child { border-bottom: none; }
.word-info { flex: 1; }
.word-text { font-weight: 500; color: #1a1a1a; }
.word-translation { color: #666; font-size: 13px; }
.word-meta { color: #999; font-size: 12px; }
.word-actions { display: flex; gap: 8px; }

.flashcard-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 40px 0;
}
.flashcard {
  width: 400px;
  min-height: 250px;
  background: #fff;
  border: 1px solid #e0e0e0;
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 32px;
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
}
.flashcard:hover { box-shadow: 0 4px 16px rgba(0,0,0,0.15); }
.flashcard-word { font-size: 28px; font-weight: 600; color: #1a1a1a; margin-bottom: 8px; }
.flashcard-phonetic { font-size: 16px; color: #888; margin-bottom: 16px; }
.flashcard-translation { font-size: 20px; color: #333; text-align: center; margin-bottom: 8px; }
.flashcard-context { font-size: 14px; color: #888; font-style: italic; text-align: center; }
.flashcard-divider { width: 80%; height: 1px; background: #e0e0e0; margin: 16px 0; }
.flashcard-actions { display: flex; gap: 16px; margin-top: 24px; }
.flashcard-empty { text-align: center; color: #999; padding: 40px; }
.flashcard-progress { margin-top: 16px; color: #999; font-size: 13px; }
```

- [ ] **Step 3: Write `src/options/index.ts`**

```typescript
import { initApiSettings } from './api-settings';
import { initWordBook } from './word-book';
import { initFlashcard } from './flashcard';

function init() {
  setupTabs();

  const hash = window.location.hash.slice(1);
  if (hash) switchTab(hash);

  initApiSettings(document.getElementById('tab-settings')!);
  initWordBook(document.getElementById('tab-wordbook')!);
  initFlashcard(document.getElementById('tab-flashcard')!);
}

function setupTabs() {
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const tabId = (tab as HTMLElement).dataset.tab!;
      switchTab(tabId);
    });
  });
}

function switchTab(tabId: string) {
  document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach((c) => {
    (c as HTMLElement).style.display = 'none';
  });

  document.querySelector(`.tab[data-tab="${tabId}"]`)?.classList.add('active');
  const content = document.getElementById(`tab-${tabId}`);
  if (content) content.style.display = 'block';
}

init();
```

- [ ] **Step 4: Create `src/options/api-settings.ts`**

```typescript
import { sendMessage, MessageType } from '../shared/messages';
import type { Settings, TriggerMode } from '../shared/types';
import { PROVIDER_PRESETS } from '../shared/constants';

export function initApiSettings(container: HTMLElement): void {
  renderForm(container);
  loadSettings(container);
}

function renderForm(container: HTMLElement): void {
  container.innerHTML = `
    <div class="form-group">
      <label>API 厂商预设</label>
      <select id="provider-preset">
        <option value="">自定义</option>
        ${PROVIDER_PRESETS.map((p) => `<option value="${p.name}">${p.name}</option>`).join('')}
      </select>
    </div>
    <div class="form-group">
      <label>API Endpoint</label>
      <input type="text" id="api-endpoint" placeholder="https://api.openai.com/v1">
    </div>
    <div class="form-group">
      <label>API Key</label>
      <div style="position:relative">
        <input type="password" id="api-key" placeholder="sk-...">
        <button id="toggle-key" style="position:absolute;right:8px;top:50%;transform:translateY(-50%);background:none;border:none;cursor:pointer;font-size:14px">👁</button>
      </div>
    </div>
    <div class="form-group">
      <label>模型名称</label>
      <input type="text" id="model-name" placeholder="gpt-4o-mini">
    </div>
    <div style="display:flex;gap:8px">
      <button class="btn btn-primary" id="save-settings">保存设置</button>
      <button class="btn btn-secondary" id="test-connection">测试连接</button>
    </div>
    <div id="settings-status"></div>
    <div class="settings-section">
      <h3>触发方式</h3>
      <div class="checkbox-group">
        <label><input type="checkbox" id="trigger-icon" checked> 划词图标</label>
        <label><input type="checkbox" id="trigger-shortcut"> 快捷键 (Alt+T)</label>
        <label><input type="checkbox" id="trigger-contextmenu"> 右键菜单</label>
      </div>
    </div>
  `;

  setupEventListeners(container);
}

function setupEventListeners(container: HTMLElement): void {
  container.querySelector('#provider-preset')?.addEventListener('change', (e) => {
    const name = (e.target as HTMLSelectElement).value;
    const preset = PROVIDER_PRESETS.find((p) => p.name === name);
    if (preset) {
      (container.querySelector('#api-endpoint') as HTMLInputElement).value = preset.endpoint;
      (container.querySelector('#model-name') as HTMLInputElement).value = preset.model;
    }
  });

  container.querySelector('#toggle-key')?.addEventListener('click', () => {
    const input = container.querySelector('#api-key') as HTMLInputElement;
    input.type = input.type === 'password' ? 'text' : 'password';
  });

  container.querySelector('#save-settings')?.addEventListener('click', async () => {
    const settings: Partial<Settings> = {
      provider: (container.querySelector('#provider-preset') as HTMLSelectElement).value,
      apiEndpoint: (container.querySelector('#api-endpoint') as HTMLInputElement).value,
      apiKey: (container.querySelector('#api-key') as HTMLInputElement).value,
      model: (container.querySelector('#model-name') as HTMLInputElement).value,
      triggerModes: getTriggerModes(container),
    };

    try {
      await sendMessage(MessageType.UPDATE_SETTINGS, { settings });
      showStatus(container, '设置已保存', 'success');
    } catch (err) {
      showStatus(container, `保存失败: ${(err as Error).message}`, 'error');
    }
  });

  container.querySelector('#test-connection')?.addEventListener('click', async () => {
    showStatus(container, '测试中...', 'success');
    try {
      await sendMessage(MessageType.TRANSLATE, { text: 'hello' });
      showStatus(container, '连接成功！', 'success');
    } catch (err) {
      showStatus(container, `连接失败: ${(err as Error).message}`, 'error');
    }
  });
}

function getTriggerModes(container: HTMLElement): TriggerMode[] {
  const modes: TriggerMode[] = [];
  if ((container.querySelector('#trigger-icon') as HTMLInputElement).checked) modes.push('icon');
  if ((container.querySelector('#trigger-shortcut') as HTMLInputElement).checked) modes.push('shortcut');
  if ((container.querySelector('#trigger-contextmenu') as HTMLInputElement).checked) modes.push('contextMenu');
  return modes;
}

async function loadSettings(container: HTMLElement): Promise<void> {
  try {
    const result = await sendMessage(MessageType.GET_SETTINGS, {} as Record<string, never>);
    const s = result.settings;

    if (s.provider) {
      (container.querySelector('#provider-preset') as HTMLSelectElement).value = s.provider;
    }
    (container.querySelector('#api-endpoint') as HTMLInputElement).value = s.apiEndpoint;
    (container.querySelector('#api-key') as HTMLInputElement).value = s.apiKey;
    (container.querySelector('#model-name') as HTMLInputElement).value = s.model;

    (container.querySelector('#trigger-icon') as HTMLInputElement).checked = s.triggerModes.includes('icon');
    (container.querySelector('#trigger-shortcut') as HTMLInputElement).checked = s.triggerModes.includes('shortcut');
    (container.querySelector('#trigger-contextmenu') as HTMLInputElement).checked = s.triggerModes.includes('contextMenu');
  } catch {
    // Use defaults shown in the form
  }
}

function showStatus(container: HTMLElement, message: string, type: 'success' | 'error'): void {
  const el = container.querySelector('#settings-status')!;
  el.className = `status-message status-${type}`;
  el.textContent = message;
}
```

- [ ] **Step 5: Create stub files for remaining options modules**

`src/options/word-book.ts`:
```typescript
export function initWordBook(_container: HTMLElement): void {
  _container.innerHTML = '<p style="color:#999;text-align:center;padding:40px">单词本 — 下一步实现</p>';
}
```

`src/options/flashcard.ts`:
```typescript
export function initFlashcard(_container: HTMLElement): void {
  _container.innerHTML = '<p style="color:#999;text-align:center;padding:40px">闪卡复习 — 下一步实现</p>';
}
```

- [ ] **Step 6: Build and manual test**

Run: `npm run build`

1. Reload extension in `chrome://extensions/`
2. Right-click extension icon → "Options" (or click details → Extension options)
3. Verify 3 tabs display and switch correctly
4. Select a preset (e.g., DeepSeek) → verify Endpoint and Model auto-fill
5. Enter an API key → click "Save" → verify success message
6. Click "Test Connection" → verify it works with a real key (or shows error with fake key)
7. Toggle trigger mode checkboxes → save → verify settings persist on reload

- [ ] **Step 7: Commit**

```bash
git add src/options/
git commit -m "feat: options page with tab layout and API settings"
```

---

### Task 10: Options Page — Word Book

**Files:**
- Modify: `src/options/word-book.ts`

- [ ] **Step 1: Implement `src/options/word-book.ts`**

```typescript
import { sendMessage, MessageType } from '../shared/messages';
import type { WordEntry } from '../shared/types';

let currentWords: WordEntry[] = [];
let selectedIds = new Set<string>();

export function initWordBook(container: HTMLElement): void {
  render(container);
  loadWords(container);
}

function render(container: HTMLElement): void {
  container.innerHTML = `
    <div class="search-bar">
      <input type="text" id="wb-search" placeholder="搜索单词或翻译...">
    </div>
    <div class="actions-bar">
      <button class="btn btn-secondary" id="wb-export">导出 JSON</button>
      <button class="btn btn-secondary" id="wb-import-btn">导入 JSON</button>
      <input type="file" id="wb-import" accept=".json" style="display:none">
      <button class="btn btn-danger" id="wb-delete-selected" style="display:none">删除选中</button>
    </div>
    <div id="wb-list"></div>
    <div id="wb-status"></div>
  `;

  container.querySelector('#wb-search')?.addEventListener('input', (e) => {
    loadWords(container, (e.target as HTMLInputElement).value);
  });

  container.querySelector('#wb-export')?.addEventListener('click', async () => {
    try {
      const result = await sendMessage(MessageType.EXPORT_WORDS, {} as Record<string, never>);
      const blob = new Blob([JSON.stringify(result.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `wordsnap-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showStatus(container, `导出失败: ${(err as Error).message}`, 'error');
    }
  });

  container.querySelector('#wb-import-btn')?.addEventListener('click', () => {
    (container.querySelector('#wb-import') as HTMLInputElement).click();
  });

  container.querySelector('#wb-import')?.addEventListener('change', async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text) as WordEntry[];
      const result = await sendMessage(MessageType.IMPORT_WORDS, { data });
      showStatus(container, `导入完成：${result.imported} 个新词，${result.skipped} 个跳过`, 'success');
      loadWords(container);
    } catch (err) {
      showStatus(container, `导入失败: ${(err as Error).message}`, 'error');
    }
  });

  container.querySelector('#wb-delete-selected')?.addEventListener('click', async () => {
    for (const id of selectedIds) {
      await sendMessage(MessageType.REMOVE_WORD, { id });
    }
    selectedIds.clear();
    loadWords(container);
    updateDeleteButton(container);
  });
}

async function loadWords(container: HTMLElement, query?: string): Promise<void> {
  try {
    const result = await sendMessage(MessageType.GET_WORDS, { query, limit: 200 });
    currentWords = result.words;
    selectedIds.clear();
    renderList(container);
    updateDeleteButton(container);
  } catch {
    const list = container.querySelector('#wb-list');
    if (list) list.innerHTML = '<p style="color:#999;text-align:center;padding:20px">加载失败</p>';
  }
}

function renderList(container: HTMLElement): void {
  const listDiv = container.querySelector('#wb-list')!;

  if (currentWords.length === 0) {
    listDiv.innerHTML = '<p style="color:#999;text-align:center;padding:20px">暂无单词</p>';
    return;
  }

  listDiv.innerHTML = `<ul class="word-list">${currentWords
    .map(
      (w) => `
    <li class="word-item" data-id="${w.id}">
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer;flex:1">
        <input type="checkbox" class="wb-checkbox" data-id="${w.id}">
        <div class="word-info">
          <div class="word-text">${escapeHtml(w.word)}</div>
          <div class="word-translation">${escapeHtml(w.translation)}</div>
          <div class="word-meta">${w.sourceUrl ? safeHostname(w.sourceUrl) : ''} · ${new Date(w.createdAt).toLocaleDateString()}</div>
        </div>
      </label>
      <div class="word-actions">
        <button class="btn btn-danger wb-delete" data-id="${w.id}" style="padding:4px 8px;font-size:12px">删除</button>
      </div>
    </li>`,
    )
    .join('')}</ul>`;

  listDiv.querySelectorAll('.wb-checkbox').forEach((cb) => {
    cb.addEventListener('change', (e) => {
      const input = e.target as HTMLInputElement;
      if (input.checked) {
        selectedIds.add(input.dataset.id!);
      } else {
        selectedIds.delete(input.dataset.id!);
      }
      updateDeleteButton(container);
    });
  });

  listDiv.querySelectorAll('.wb-delete').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      const id = (e.target as HTMLElement).dataset.id!;
      await sendMessage(MessageType.REMOVE_WORD, { id });
      loadWords(container);
    });
  });
}

function updateDeleteButton(container: HTMLElement): void {
  const btn = container.querySelector('#wb-delete-selected') as HTMLElement;
  btn.style.display = selectedIds.size > 0 ? 'inline-block' : 'none';
  btn.textContent = `删除选中 (${selectedIds.size})`;
}

function showStatus(container: HTMLElement, message: string, type: 'success' | 'error'): void {
  const el = container.querySelector('#wb-status')!;
  el.className = `status-message status-${type}`;
  el.textContent = message;
  setTimeout(() => {
    el.textContent = '';
    el.className = '';
  }, 3000);
}

function safeHostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
```

- [ ] **Step 2: Build and manual test**

Run: `npm run build`

1. Reload extension → open Options → switch to "单词本" tab
2. Verify empty state shows "暂无单词"
3. Go to a webpage → translate a word → click "+ 单词本"
4. Return to Options → "单词本" tab → verify the word appears
5. Use search to filter → verify filtering works
6. Click "导出 JSON" → verify a JSON file downloads
7. Delete a word → verify it disappears
8. Select multiple → click "删除选中" → verify batch delete works
9. Test import: click "导入 JSON" → select the exported file → verify import count

- [ ] **Step 3: Commit**

```bash
git add src/options/word-book.ts
git commit -m "feat: word book management with search, delete, import, and export"
```

---

### Task 11: Options Page — Flashcard Review

**Files:**
- Modify: `src/options/flashcard.ts`

- [ ] **Step 1: Implement `src/options/flashcard.ts`**

```typescript
import { sendMessage, MessageType } from '../shared/messages';
import type { WordEntry } from '../shared/types';

let words: WordEntry[] = [];
let currentIndex = 0;
let isFlipped = false;

export function initFlashcard(container: HTMLElement): void {
  container.innerHTML = '<div class="flashcard-container" id="fc-container"></div>';
  loadWords(container);
}

async function loadWords(container: HTMLElement): Promise<void> {
  try {
    const result = await sendMessage(MessageType.GET_WORDS, { limit: 1000 });
    words = result.words.sort((a, b) => a.reviewCount - b.reviewCount);
    shuffleSameReviewCount(words);
    currentIndex = 0;
    showCard(container);
  } catch {
    showEmpty(container);
  }
}

function shuffleSameReviewCount(arr: WordEntry[]): void {
  let i = 0;
  while (i < arr.length) {
    let j = i;
    while (j < arr.length && arr[j].reviewCount === arr[i].reviewCount) j++;
    for (let k = j - 1; k > i; k--) {
      const r = i + Math.floor(Math.random() * (k - i + 1));
      [arr[k], arr[r]] = [arr[r], arr[k]];
    }
    i = j;
  }
}

function showCard(container: HTMLElement): void {
  const fc = container.querySelector('#fc-container')!;

  if (words.length === 0) {
    showEmpty(container);
    return;
  }

  const word = words[currentIndex];
  isFlipped = false;

  fc.innerHTML = `
    <div class="flashcard" id="fc-card">
      <div class="flashcard-word">${escapeHtml(word.word)}</div>
      ${word.phonetic ? `<div class="flashcard-phonetic">${escapeHtml(word.phonetic)}</div>` : ''}
      <div id="fc-answer" style="display:none">
        <div class="flashcard-divider"></div>
        <div class="flashcard-translation">${escapeHtml(word.translation)}</div>
        ${word.context ? `<div class="flashcard-context">"${escapeHtml(word.context)}"</div>` : ''}
      </div>
      <button class="btn btn-primary" id="fc-flip" style="margin-top:16px">翻转查看</button>
    </div>
    <div class="flashcard-actions" id="fc-actions" style="display:none">
      <button class="btn btn-secondary" id="fc-next">下一个</button>
      <button class="btn btn-primary" id="fc-known">认识了</button>
    </div>
    <div class="flashcard-progress">${currentIndex + 1} / ${words.length}</div>
  `;

  fc.querySelector('#fc-flip')?.addEventListener('click', () => flipCard(fc));
  fc.querySelector('#fc-card')?.addEventListener('click', () => {
    if (!isFlipped) flipCard(fc);
  });
  fc.querySelector('#fc-next')?.addEventListener('click', () => {
    currentIndex = (currentIndex + 1) % words.length;
    showCard(container);
  });
  fc.querySelector('#fc-known')?.addEventListener('click', async () => {
    const w = words[currentIndex];
    try {
      await sendMessage(MessageType.UPDATE_WORD, {
        id: w.id,
        updates: { reviewCount: w.reviewCount + 1, lastReviewAt: Date.now() },
      });
      w.reviewCount++;
      w.lastReviewAt = Date.now();
    } catch {
      // silently continue
    }
    currentIndex = (currentIndex + 1) % words.length;
    showCard(container);
  });
}

function flipCard(fc: Element): void {
  if (isFlipped) return;
  isFlipped = true;
  (fc.querySelector('#fc-answer') as HTMLElement).style.display = 'block';
  (fc.querySelector('#fc-flip') as HTMLElement).style.display = 'none';
  (fc.querySelector('#fc-actions') as HTMLElement).style.display = 'flex';
}

function showEmpty(container: HTMLElement): void {
  const fc = container.querySelector('#fc-container')!;
  fc.innerHTML = '<div class="flashcard-empty">单词本为空，添加单词后即可开始复习</div>';
}

function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
```

- [ ] **Step 2: Build and manual test**

Run: `npm run build`

1. Reload extension → Options → "闪卡复习" tab
2. If word book is empty → verify "单词本为空" message
3. Add a few words via translation popup, then return to flashcard tab
4. Verify a card shows with the word
5. Click "翻转查看" → verify translation and context appear
6. Click "认识了" → verify next card shows and progress updates
7. Click "下一个" → verify card cycles
8. Verify cards with lower reviewCount appear first

- [ ] **Step 3: Commit**

```bash
git add src/options/flashcard.ts
git commit -m "feat: flashcard review with flip cards and review tracking"
```

---

### Task 12: Popup Panel

**Files:**
- Modify: `src/popup/index.html`
- Modify: `src/popup/styles.css`
- Modify: `src/popup/index.ts`

- [ ] **Step 1: Write `src/popup/index.html`**

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <link rel="stylesheet" href="popup.css">
</head>
<body>
  <div class="popup-container">
    <h1 class="popup-title">WordSnap</h1>
    <div class="search-box">
      <input type="text" id="search-input" placeholder="输入单词查询...">
    </div>
    <div id="search-result" style="display:none"></div>
    <div class="recent-words">
      <h3>最近添加</h3>
      <ul id="recent-list"></ul>
    </div>
    <div class="popup-footer">
      <button id="open-wordbook">📖 单词本 (<span id="word-count">0</span>)</button>
      <button id="open-settings">⚙️ 设置</button>
    </div>
  </div>
  <script src="popup.js"></script>
</body>
</html>
```

- [ ] **Step 2: Write `src/popup/styles.css`**

```css
* { margin: 0; padding: 0; box-sizing: border-box; }

body {
  width: 300px;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  font-size: 14px;
  color: #333;
}

.popup-container { padding: 16px; }
.popup-title { font-size: 18px; font-weight: 600; margin-bottom: 12px; color: #1a1a1a; }

.search-box { margin-bottom: 12px; }
.search-box input {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 13px;
  font-family: inherit;
}
.search-box input:focus { outline: none; border-color: #4A90D9; }

#search-result {
  padding: 8px 0;
  margin-bottom: 8px;
  border-bottom: 1px solid #f0f0f0;
}

.recent-words h3 { font-size: 12px; color: #999; margin-bottom: 8px; }
.recent-words ul { list-style: none; }
.recent-words li {
  display: flex;
  justify-content: space-between;
  padding: 4px 0;
  font-size: 13px;
}
.recent-words li .word { color: #1a1a1a; font-weight: 500; }
.recent-words li .translation { color: #888; }

.popup-footer {
  display: flex;
  justify-content: space-between;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid #f0f0f0;
}
.popup-footer button {
  background: none;
  border: none;
  cursor: pointer;
  font-size: 13px;
  color: #4A90D9;
  font-family: inherit;
}
.popup-footer button:hover { text-decoration: underline; }
```

- [ ] **Step 3: Write `src/popup/index.ts`**

```typescript
import { sendMessage, MessageType } from '../shared/messages';

async function init() {
  await loadRecentWords();
  setupSearch();
  setupFooter();
}

async function loadRecentWords() {
  try {
    const result = await sendMessage(MessageType.GET_WORDS, { limit: 5 });
    const list = document.getElementById('recent-list')!;
    const count = document.getElementById('word-count')!;

    count.textContent = String(result.total);

    if (result.words.length === 0) {
      list.innerHTML = '<li style="color:#999">暂无单词</li>';
      return;
    }

    list.innerHTML = result.words
      .map(
        (w) => `
      <li>
        <span class="word">${escapeHtml(w.word)}</span>
        <span class="translation">${escapeHtml(w.translation)}</span>
      </li>`,
      )
      .join('');
  } catch {
    document.getElementById('recent-list')!.innerHTML = '<li style="color:#999">暂无单词</li>';
  }
}

function setupSearch() {
  const input = document.getElementById('search-input') as HTMLInputElement;
  const resultDiv = document.getElementById('search-result')!;

  let debounceTimer: ReturnType<typeof setTimeout>;

  input.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    const text = input.value.trim();

    if (!text) {
      resultDiv.style.display = 'none';
      return;
    }

    debounceTimer = setTimeout(async () => {
      try {
        const result = await sendMessage(MessageType.TRANSLATE, { text });
        resultDiv.style.display = 'block';
        resultDiv.innerHTML = `<div><strong>${escapeHtml(text)}</strong>: ${escapeHtml(result.translation)}</div>`;
      } catch (err) {
        resultDiv.style.display = 'block';
        resultDiv.innerHTML = `<div style="color:#e53935;font-size:12px">${escapeHtml((err as Error).message)}</div>`;
      }
    }, 500);
  });
}

function setupFooter() {
  document.getElementById('open-wordbook')?.addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('options.html#wordbook') });
  });

  document.getElementById('open-settings')?.addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('options.html#settings') });
  });
}

function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

init();
```

- [ ] **Step 4: Build and manual test**

Run: `npm run build`

1. Reload extension → click extension icon in toolbar
2. Verify popup shows with search box, recent words, and footer
3. Type a word in search box → verify translation appears after debounce
4. Click "单词本" → verify options page opens at wordbook tab
5. Click "设置" → verify options page opens at settings tab
6. Add words via translation, then reopen popup → verify recent words update

- [ ] **Step 5: Full integration test**

Complete end-to-end flow:
1. Open Options → configure API (endpoint, key, model) → save
2. Open any English webpage → select a word → trigger icon appears
3. Click trigger icon → translation popup shows with correct translation
4. Click "详情" → detailed info loads (phonetic, definitions, examples)
5. Click "+ 单词本" → shows "已添加"
6. Open Options → "单词本" tab → word is listed
7. Export → download JSON file
8. Delete word → confirm deleted
9. Import the JSON → word re-appears
10. "闪卡复习" tab → flashcard shows with the word
11. Flip → see translation → click "认识了"
12. Popup panel → recently added words visible

- [ ] **Step 6: Commit**

```bash
git add src/popup/
git commit -m "feat: popup panel with search, recent words, and navigation"
```

- [ ] **Step 7: Run all tests**

Run: `npx vitest run`
Expected: All tests pass.

