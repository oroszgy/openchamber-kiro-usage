import { expect, test } from 'bun:test';
import { apiBody } from './fixtures';
import { arnRegion, normalise, readUsageLimits } from '../service/kiro-api';

const ARN = 'arn:aws:codewhisperer:eu-central-1:123456789012:profile/ABC';
const auth = { accessToken: 'at-secret', profileArn: ARN };


const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

test('normalises the verified response and drops everything else', () => {
  const quota = normalise(apiBody);
  expect(quota).toEqual({
    plan: 'KIRO PRO',
    credits: { used: 17.3, limit: 1000 },
    resetDate: '2027-01-01',
    overage: { enabled: false },
    organizationLogin: null,
    source: 'api',
  });
  expect(JSON.stringify(quota)).not.toContain('example.com');
});

test('the API cannot say whether the login is organizational', () => {
  const quota = normalise(apiBody);
  expect(quota?.organizationLogin).toBeNull();
});

test('enabled overages carry the cap and rate', () => {
  const quota = normalise({ ...apiBody, overageConfiguration: { overageStatus: 'ENABLED' } });
  expect(quota?.overage).toEqual({ enabled: true, cap: 10000, rate: 0.04 });
});

test('a missing breakdown degrades to a plan-only quota; a missing plan is unsupported', () => {
  const quota = normalise({ subscriptionInfo: { subscriptionTitle: 'KIRO FREE' } });
  expect(quota).toMatchObject({ plan: 'KIRO FREE', credits: null, resetDate: null, overage: null });
  expect(normalise({ usageBreakdownList: [] })).toBeNull();
  expect(normalise('nope')).toBeNull();
  expect(normalise(null)).toBeNull();
});

test('arnRegion accepts only a well-formed region', () => {
  expect(arnRegion(ARN)).toBe('eu-central-1');
  expect(arnRegion('arn:aws:codewhisperer:evil.com/x:1:profile/A')).toBeNull();
  expect(arnRegion('garbage')).toBeNull();
});

test('calls the q endpoint with the bearer, the CREDIT resource and no email request', async () => {
  const calls: Array<{ url: string; auth: string | null }> = [];
  const result = await readUsageLimits(async (input, init) => {
    calls.push({ url: String(input), auth: new Headers(init?.headers).get('authorization') });
    return json(apiBody);
  }, auth);
  expect(result.kind).toBe('ok');
  expect(calls).toHaveLength(1);
  const url = new URL(calls[0]!.url);
  expect(url.origin).toBe('https://q.eu-central-1.amazonaws.com');
  expect(url.pathname).toBe('/getUsageLimits');
  expect(url.searchParams.get('resourceType')).toBe('CREDIT');
  expect(url.searchParams.get('isEmailRequired')).toBe('false');
  expect(url.searchParams.get('profileArn')).toBe(ARN);
  expect(calls[0]!.auth).toBe('Bearer at-secret');
});

test('falls back to the management endpoint on a network error or a 5xx', async () => {
  const hosts: string[] = [];
  const result = await readUsageLimits(async (input) => {
    const url = new URL(String(input));
    hosts.push(url.host);
    if (url.host.startsWith('q.')) throw new TypeError('fetch failed');
    return json(apiBody);
  }, auth);
  expect(result.kind).toBe('ok');
  expect(hosts).toEqual(['q.eu-central-1.amazonaws.com', 'management.eu-central-1.kiro.dev']);

  const unavailable = await readUsageLimits(async () => json({}, 503), auth);
  expect(unavailable.kind).toBe('unreachable');
});

test('both endpoints share one 5 s deadline, so the worst case stays inside the host budget', async () => {
  const signals: AbortSignal[] = [];
  const result = await readUsageLimits(async (_input, init) => {
    signals.push(init?.signal as AbortSignal);
    throw new TypeError('fetch failed');
  }, auth);
  expect(result.kind).toBe('unreachable');
  expect(signals).toHaveLength(2);
  expect(signals[0]).toBe(signals[1]);
});

test('401 and 403 stop at once as unauthorized, without trying the other endpoint', async () => {
  for (const status of [401, 403]) {
    let calls = 0;
    const result = await readUsageLimits(async () => {
      calls += 1;
      return json({ message: 'expired' }, status);
    }, auth);
    expect(result.kind).toBe('unauthorized');
    expect(calls).toBe(1);
  }
});

test('an unrecognisable body or a bad ARN is unsupported', async () => {
  expect((await readUsageLimits(async () => json({ hello: 1 }), auth)).kind).toBe('unsupported');
  expect((await readUsageLimits(async () => json({}, 400), auth)).kind).toBe('unsupported');
  const never = async () => {
    throw new Error('must not be called');
  };
  expect((await readUsageLimits(never, { ...auth, profileArn: 'garbage' })).kind).toBe('unsupported');
});
