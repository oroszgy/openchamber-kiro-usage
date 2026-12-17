/**
 * The stable failure codes a Kiro read can report. The service keeps the
 * user-facing sentence beside them; unknown errors stay internal.
 */
export type ErrorCode =
  | 'login_required'
  | 'kiro_cli_missing'
  | 'unreachable'
  | 'unsupported_response'
  | 'upstream_error';

/**
 * A failure whose message the code chose to show the user. Anything else that
 * escapes is logged locally and reaches the host only as a generic message.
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
