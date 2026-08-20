import type { ZodType } from 'zod';
import { AppError } from './errors.js';

export function parse<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new AppError(400, 'validation_error', 'Gönderilen veri geçersiz.', result.error.flatten());
  }
  return result.data;
}
