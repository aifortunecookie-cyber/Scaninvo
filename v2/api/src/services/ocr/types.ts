import type { ReceiptInput } from '../../domain/receipt.js';

export interface OcrInput {
  imageBase64: string;
  mimeType: string;
  language?: string;
  prompt?: string;
}

export interface OcrResult {
  receipt: ReceiptInput;
  provider: string;
  model: string;
  durationMs: number;
  usage?: unknown;
  confidence?: number;
}

export interface OcrProvider {
  readonly name: string;
  analyze(input: OcrInput): Promise<OcrResult>;
}
