import type { NextFunction, Request, Response } from 'express';
import { ZodError, z } from 'zod';
import { ApiErrorCodeSchema } from '../schemas/types.js';

export class ApiError extends Error {
  constructor(
    public code: z.infer<typeof ApiErrorCodeSchema>,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;

interface ErrorPayload {
  error: {
    code: ApiErrorCode;
    message: string;
    details?: unknown;
  };
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ApiError) {
    const payload: ErrorPayload = {
      error: { code: err.code, message: err.message, details: err.details },
    };
    res.status(statusFor(err.code)).json(payload);
    return;
  }
  if (err instanceof ZodError) {
    const payload: ErrorPayload = {
      error: {
        code: 'INVALID_CONFIG',
        message: 'Config validation failed',
        details: err.issues,
      },
    };
    res.status(400).json(payload);
    return;
  }
  const payload: ErrorPayload = {
    error: {
      code: 'INTERNAL',
      message: err instanceof Error ? err.message : String(err),
    },
  };
  res.status(500).json(payload);
}

function statusFor(code: ApiErrorCode): number {
  switch (code) {
    case 'NOT_FOUND':
      return 404;
    case 'INVALID_CONFIG':
    case 'INVALID_SPEC_PATH':
      return 400;
    case 'PORT_CONFLICT':
      return 503;
    case 'SCAN_FAILED':
      return 500;
    case 'INTERNAL':
    default:
      return 500;
  }
}
