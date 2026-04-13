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
