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
