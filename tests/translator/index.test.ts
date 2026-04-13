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
