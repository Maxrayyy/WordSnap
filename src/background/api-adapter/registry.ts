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
