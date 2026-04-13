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
