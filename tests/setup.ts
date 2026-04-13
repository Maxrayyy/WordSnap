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
