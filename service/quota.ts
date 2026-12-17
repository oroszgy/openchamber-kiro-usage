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
 * The normalised account figures the service reads. Never raw Kiro JSON or CLI
 * text.
 *
 * `resetDate` is the UTC calendar date (`YYYY-MM-DD`) the allowance resets;
 * `resetAt` is that instant in epoch milliseconds when the source knows it (the
 * API's timestamp), or local noon of that calendar date for the CLI fallback.
 */
export type Quota = {
  plan: string;
  credits: Credits | null;
  resetDate: string | null;
  resetAt: number | null;
  overage: Overage | null;
  source: UsageSource;
};
