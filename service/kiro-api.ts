/**
 * The `GetUsageLimits` call and its normalisation.
 *
 * The endpoint region follows the profile ARN, not the sign-in region:
 * `q.<region>.amazonaws.com` first, `management.<region>.kiro.dev` as the
 * alternate. The bearer is the CLI's access token, attached here and never
 * returned. The response is read defensively, field by field, and normalised
 * into a `Quota`; an unrecognisable body is `unsupported`.
 */
import { utcDate } from './dates.ts';
import type { Quota } from './quota.ts';

/** The slice of `fetch` the service uses, so tests can stub it without `preconnect`. */
export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * One deadline for the whole API read: the primary endpoint and the alternate
 * share it, so a slow answer cannot spend it twice and push the read past the
 * host's own 20 s deadline.
 */
const TIMEOUT_MS = 5_000;
const REGION = /^[a-z]{2}(?:-[a-z]+)+-\d{1,2}$/;

export type ApiResult =
  | { kind: 'ok'; quota: Quota }
  /** 401 or 403: the token is no longer accepted. */
  | { kind: 'unauthorized' }
  /** Answered, but not in a shape this extension reads. */
  | { kind: 'unsupported' }
  /** No answer, or a server error, from every endpoint. */
  | { kind: 'unreachable' };

/** The profile ARN's region (`arn:aws:codewhisperer:<region>:…`), or null if it is not one. */
export function arnRegion(arn: string): string | null {
  const region = arn.split(':')[3] ?? '';
  return REGION.test(region) ? region : null;
}

export function endpoints(region: string, arn: string): string[] {
  const query = new URLSearchParams({
    origin: 'KIRO_CLI',
    resourceType: 'CREDIT',
    isEmailRequired: 'false',
    profileArn: arn,
  }).toString();
  return [
    `https://q.${region}.amazonaws.com/getUsageLimits?${query}`,
    `https://management.${region}.kiro.dev/getUsageLimits?${query}`,
  ];
}

export async function readUsageLimits(
  fetchFn: Fetch,
  auth: { accessToken: string; profileArn: string },
): Promise<ApiResult> {
  const region = arnRegion(auth.profileArn);
  if (!region) return { kind: 'unsupported' };

  let result: ApiResult = { kind: 'unreachable' };
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  for (const url of endpoints(region, auth.profileArn)) {
    let response: Response;
    try {
      response = await fetchFn(url, {
        headers: { authorization: `Bearer ${auth.accessToken}`, accept: 'application/json' },
        signal,
      });
    } catch {
      continue;
    }
    if (response.status === 401 || response.status === 403) return { kind: 'unauthorized' };
    if (!response.ok) {
      if (response.status < 500) result = { kind: 'unsupported' };
      continue;
    }
    const quota = normalise(await response.json().catch(() => null));
    if (quota) return { kind: 'ok', quota };
    result = { kind: 'unsupported' };
  }
  return result;
}

/** Exported for tests: the pure half of the call. */
export function normalise(body: unknown): Quota | null {
  const root = record(body);
  const info = record(root?.subscriptionInfo);
  const plan = text(info?.subscriptionTitle);
  if (!plan) return null;

  const first = record(Array.isArray(root?.usageBreakdownList) ? root.usageBreakdownList[0] : null);
  const used = number(first?.currentUsageWithPrecision) ?? number(first?.currentUsage);
  const limit = number(first?.usageLimitWithPrecision) ?? number(first?.usageLimit);
  const reset = number(first?.nextDateReset) ?? number(root?.nextDateReset);

  const status = text(record(root?.overageConfiguration)?.overageStatus);
  let overage: Quota['overage'] = null;
  if (status) {
    const enabled = status.toUpperCase() === 'ENABLED';
    const cap = number(first?.overageCapWithPrecision) ?? number(first?.overageCap);
    const rate = number(first?.overageRate);
    overage = { enabled, ...(enabled && cap !== null ? { cap } : {}), ...(enabled && rate !== null ? { rate } : {}) };
  }

  return {
    plan,
    credits: used !== null && limit !== null ? { used, limit } : null,
    resetDate: reset !== null ? utcDate(reset) : null,
    overage,
    // No `GetUsageLimits` field reliably means "organization-managed"; the
    // reader applies the login-kind policy instead.
    organizationLogin: null,
    source: 'api',
  };
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function number(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
