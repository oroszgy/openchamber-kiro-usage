/**
 * The wire contract between the local service and the guest section: the JSON
 * shapes that cross the host's `serviceRequest` bridge.
 *
 * Types only. Both sides import them with `import type`, so the bundler erases
 * the import and nothing here reaches either runtime.
 */

/** Where the figures came from: Kiro's usage API, or the `kiro-cli` fallback. */
export type UsageSource = 'api' | 'cli';

/** Credits used against the plan's included allowance. */
export type Credits = { used: number; limit: number };

/**
 * Overage state. `cap` (credits) and `rate` (USD per credit) are present only
 * when the source reported them; the CLI fallback reports the state alone.
 */
export type Overage = { enabled: boolean; cap?: number; rate?: number };

/**
 * `GET /usage`: everything the section renders, already normalised. Raw Kiro
 * JSON and CLI text never cross the wire.
 *
 * `resetDate` is the UTC calendar date (`YYYY-MM-DD`) the allowance resets;
 * `daysLeft` counts from the host's local today and is `0` on the reset day.
 * `organizationLogin` follows the login kind (IAM Identity Center is an
 * organization login, Builder ID is not); `null` means the login could not tell
 * and the CLI fallback did not say.
 */
export type UsageResponse = {
  plan: string;
  credits: Credits | null;
  resetDate: string | null;
  daysLeft: number | null;
  overage: Overage | null;
  organizationLogin: boolean | null;
  source: UsageSource;
};

/**
 * The stable error codes a non-2xx answer carries in `{ error: { code, message } }`.
 *
 * - `login_required`: no usable Kiro login (never signed in, or expired and the
 *   CLI could not refresh it).
 * - `kiro_cli_missing`: no usable login in the CLI's data, and `kiro-cli` is
 *   not on the service's PATH.
 * - `unreachable`: the Kiro API could not be reached.
 * - `unsupported_response`: Kiro answered, in a shape this extension does not
 *   recognise.
 * - `upstream_error`: anything else; details stay in the service log. This is
 *   the one code whose user-facing sentence the service chooses (a CLI timeout
 *   reads differently from a failed read) and sends as `message`.
 */
export type ErrorCode =
  | 'login_required'
  | 'kiro_cli_missing'
  | 'unreachable'
  | 'unsupported_response'
  | 'upstream_error';
