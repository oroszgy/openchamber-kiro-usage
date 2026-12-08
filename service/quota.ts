import type { UsageResponse } from '../shared/wire.ts';

/** The account quota before the per-request day count is added. */
export type Quota = Omit<UsageResponse, 'daysLeft'>;
