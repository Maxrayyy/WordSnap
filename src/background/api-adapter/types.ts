export interface TranslateRequest {
  text: string;
  context?: string;
  detailed?: boolean;
}

export interface TranslateResponse {
  translation: string;
  details?: {
    phonetic?: string;
    partOfSpeech?: string;
    definitions: string[];
    examples?: string[];
    synonyms?: string[];
  };
}

export interface AIAdapter {
  name: string;
  translate(req: TranslateRequest): Promise<TranslateResponse>;
  testConnection(): Promise<boolean>;
}

export interface AdapterConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}
