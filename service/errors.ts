import type { ErrorCode } from '../shared/wire.ts';

/**
 * A failure whose message the code chose to show the user. Anything else that
 * escapes is logged locally and reaches the guest only as a generic
 * `upstream_error`.
 */
export class UsageError extends Error {
  readonly code: ErrorCode;
  readonly status: number;

  constructor(code: ErrorCode, message: string, status = 502) {
    super(message);
    this.name = 'UsageError';
    this.code = code;
    this.status = status;
  }
}
