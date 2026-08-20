export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
  }
}

export const notFound = (entity: string) => new AppError(404, 'not_found', `${entity} bulunamadı.`);
export const forbidden = (message = 'Bu işlem için yetkiniz yok.') => new AppError(403, 'forbidden', message);
export const conflict = (message: string) => new AppError(409, 'conflict', message);
