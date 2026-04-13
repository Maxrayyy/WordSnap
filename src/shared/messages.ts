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
