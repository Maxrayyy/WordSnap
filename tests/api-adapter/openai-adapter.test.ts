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
