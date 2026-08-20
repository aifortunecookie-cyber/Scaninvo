import type { Config } from '../../config.js';
import { AppError } from '../../lib/errors.js';
import { GeminiOcrProvider } from './gemini.js';
import type { OcrProvider } from './types.js';

export function createOcrProvider(config: Config): OcrProvider {
  if (config.OCR_PROVIDER === 'gemini') {
    if (!config.GEMINI_API_KEY) throw new AppError(503, 'ocr_not_configured', 'Gemini API anahtarı yapılandırılmamış.');
    return new GeminiOcrProvider(config.GEMINI_API_KEY, config.OCR_MODEL);
  }
  throw new AppError(503, 'ocr_provider_unknown', 'OCR sağlayıcısı desteklenmiyor.');
}
