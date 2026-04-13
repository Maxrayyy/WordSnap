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
