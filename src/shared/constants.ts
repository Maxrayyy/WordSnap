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
