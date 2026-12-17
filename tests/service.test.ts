import { afterEach, expect, test } from 'bun:test';
import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { quotaProviderSchemasV1 } from '@openchamber/sdk/schemas';
import { createService, type ServiceDeps } from '../service/app';
import type { AuthRead } from '../service/auth';
import type { CliRun } from '../service/kiro-cli';
import { apiBody } from './fixtures';

const TOKEN = 'test-token';
const auth = () => ({ authorization: `Bearer ${TOKEN}` });
const ARN = 'arn:aws:codewhisperer:eu-central-1:123456789012:profile/ABC';
const builderIdAuth: AuthRead = { kind: 'ok', auth: { accessToken: 'at-secret', profileArn: ARN } };

const CLI_TEXT = `Estimated Usage | resets on 2027-01-01 | KIRO PRO
Credits (17.30 of 1000 covered in plan), 1.7%
Overages: Disabled
Your plan is managed by your organization's administrator.
`;

const QUOTA_CALL = JSON.stringify({
  v: 1,
  requestId: 'req-1',
  method: 'usage.read',
  provider: 'ext-kiro-usage',
  input: { credentials: {} },
});

const cleaners: Array<() => Promise<void>> = [];
afterEach(async () => {
  while (cleaners.length > 0) await cleaners.pop()!();
});

type Harness = {
  url: string;
  fetchCalls: Array<{ url: string; bearer: string | null }>;
  cliCalls: number;
  authReads: number;
  clock: { now: Date };
};

async function harness(seed: {
  auth?: AuthRead;
  api?: (url: string) => Response | Promise<Response>;
  cli?: CliRun | (() => CliRun);
}): Promise<Harness> {
  const h: Harness = {
    url: '',
    fetchCalls: [],
    cliCalls: 0,
    authReads: 0,
    clock: { now: new Date('2026-12-08T10:00:00Z') },
  };
  const deps: ServiceDeps = {
    token: TOKEN,
    timeZone: 'UTC',
    now: () => h.clock.now,
    fetch: async (input, init) => {
      h.fetchCalls.push({ url: String(input), bearer: new Headers(init?.headers).get('authorization') });
      if (!seed.api) throw new TypeError('offline');
      return seed.api(String(input));
    },
    readAuth: async () => {
      h.authReads += 1;
      return seed.auth ?? builderIdAuth;
    },
    runCli: async () => {
      h.cliCalls += 1;
      if (typeof seed.cli === 'function') return seed.cli();
      return 'cli' in seed ? seed.cli! ?? null : { code: 0, stdout: CLI_TEXT, stderr: '' };
    },
  };
  const server: Server = createServer(createService(deps));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  h.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  cleaners.push(() => new Promise((resolve) => server.close(() => resolve())));
  return h;
}

const ok = (body: unknown = apiBody) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

async function quota(h: Harness, body = QUOTA_CALL): Promise<{ status: number; body: any }> {
  const response = await fetch(`${h.url}/quota`, {
    method: 'POST',
    headers: { ...auth(), 'content-type': 'application/json' },
    body,
  });
  return { status: response.status, body: await response.json() };
}

async function windows(h: Harness): Promise<Record<string, any>> {
  const { status, body } = await quota(h);
  expect(status).toBe(200);
  expect(body.ok).toBe(true);
  expect(body.data.ok).toBe(true);
  return body.data.usage.windows;
}

test('every route requires the bearer, health included', async () => {
  const h = await harness({ api: () => ok() });
  expect((await fetch(`${h.url}/health`)).status).toBe(401);
  expect((await fetch(`${h.url}/quota`, { method: 'POST', body: QUOTA_CALL })).status).toBe(401);
  expect((await fetch(`${h.url}/health`, { headers: { authorization: 'Bearer nope' } })).status).toBe(401);
  expect((await fetch(`${h.url}/health`, { headers: auth() })).status).toBe(200);
  expect((await fetch(`${h.url}/other`, { headers: auth() })).status).toBe(404);
  expect((await fetch(`${h.url}/usage`, { headers: auth() })).status).toBe(404);
  expect((await fetch(`${h.url}/quota`, { headers: auth() })).status).toBe(404);
  expect(h.fetchCalls).toHaveLength(0);
});

test('a malformed quota body is a 400 envelope error and reads nothing', async () => {
  const h = await harness({ api: () => ok() });
  for (const body of ['', 'not json', '{"v":2}', JSON.stringify({ ...JSON.parse(QUOTA_CALL), method: 'other' })]) {
    const answer = await quota(h, body);
    expect(answer.status).toBe(400);
    expect(answer.body).toMatchObject({ ok: false, error: { status: 400, code: 'BAD_REQUEST' } });
  }
  expect(h.fetchCalls).toHaveLength(0);
});

test('reads the API with the CLI token and answers native quota windows and planLabel', async () => {
  const h = await harness({ api: () => ok() });
  const { status, body } = await quota(h);
  expect(status).toBe(200);
  expect(body).toEqual({
    ok: true,
    data: {
      ok: true,
      configured: true,
      planLabel: 'KIRO PRO',
      usage: {
        windows: {
          'Credits 17.3 of 1,000': { usedPercent: 1.73 },
          Resets: { usedPercent: null, resetAt: 1798761600 * 1000, valueLabel: 'in 24 days' },
          Overages: { usedPercent: null, valueLabel: 'Disabled' },
        },
      },
    },
  });
  expect(Object.keys(body.data.usage.windows)).toHaveLength(3);
  expect(h.fetchCalls[0]!.bearer).toBe('Bearer at-secret');
  expect(h.cliCalls).toBe(0);
  // The token and the account's identity never cross the wire.
  expect(JSON.stringify(body)).not.toContain('at-secret');
  expect(JSON.stringify(body)).not.toContain('example.com');
});

test('success and failure answers validate against the host quota schemas', async () => {
  const success = await quota(await harness({ api: () => ok() }));
  expect(quotaProviderSchemasV1.envelope.safeParse(success.body).success).toBe(true);
  expect(quotaProviderSchemasV1.data['usage.read'].safeParse(success.body.data).success).toBe(true);

  const failure = await quota(
    await harness({
      auth: { kind: 'expired' },
      cli: { code: 1, stdout: '', stderr: 'Not logged in. Run kiro-cli login' },
    }),
  );
  expect(failure.status).toBe(200);
  expect(quotaProviderSchemasV1.envelope.safeParse(failure.body).success).toBe(true);
  expect(quotaProviderSchemasV1.data['usage.read'].safeParse(failure.body.data).success).toBe(true);
});

test('enabled overages carry the cap and rate in the row label', async () => {
  const h = await harness({
    api: () => ok({ ...apiBody, overageConfiguration: { overageStatus: 'ENABLED' } }),
  });
  expect(await windows(h)).toMatchObject({
    'Overages · cap 10,000 · $0.04/credit': { usedPercent: null, valueLabel: 'Enabled' },
  });
});

test('days left is counted from the local day and never negative', async () => {
  const h = await harness({ api: () => ok() });
  h.clock.now = new Date('2027-01-05T10:00:00Z');
  expect((await windows(h)).Resets.valueLabel).toBe('today');
});

test('caches a good read for about a minute, then reads again', async () => {
  const h = await harness({ api: () => ok() });
  await quota(h);
  h.clock.now = new Date(h.clock.now.getTime() + 59_000);
  await quota(h);
  expect(h.authReads).toBe(1);
  h.clock.now = new Date(h.clock.now.getTime() + 2_000);
  await quota(h);
  expect(h.authReads).toBe(2);
});

test('concurrent requests share one read', async () => {
  const h = await harness({ api: () => ok() });
  await Promise.all([quota(h), quota(h), quota(h)]);
  expect(h.authReads).toBe(1);
  expect(h.fetchCalls).toHaveLength(1);
});

test.each([
  ['an expired token', { kind: 'expired' } as AuthRead],
  ['no login in the database', { kind: 'missing' } as AuthRead],
])('%s falls back to the CLI without calling the API', async (_name, authRead) => {
  const h = await harness({ auth: authRead, api: () => ok() });
  const { status, body } = await quota(h);
  expect(status).toBe(200);
  expect(body.data.planLabel).toBe('KIRO PRO');
  expect(body.data.usage.windows.Resets).toEqual({
    usedPercent: null,
    resetAt: Date.UTC(2027, 0, 1, 12),
    valueLabel: 'in 24 days',
  });
  expect(h.fetchCalls).toHaveLength(0);
  expect(h.cliCalls).toBe(1);
});

test.each([401, 403])('a %d from the API falls back to the CLI', async (code) => {
  const h = await harness({ api: () => new Response('{}', { status: code }) });
  await windows(h);
  expect(h.cliCalls).toBe(1);
});

test('an unrecognised API body falls back to the CLI', async () => {
  const h = await harness({ api: () => ok({ surprise: true }) });
  await windows(h);
  expect(h.cliCalls).toBe(1);
});

test('an unreachable API is an error in the provider result, not a CLI fallback', async () => {
  const h = await harness({});
  const { status, body } = await quota(h);
  expect(status).toBe(200);
  expect(body).toEqual({
    ok: true,
    data: {
      ok: false,
      configured: true,
      error: "Can't reach Kiro's usage service.",
      usage: null,
    },
  });
  expect(h.cliCalls).toBe(0);
});

test('an expired login the CLI cannot refresh is login_required, with the one-line copy', async () => {
  const h = await harness({
    auth: { kind: 'expired' },
    cli: { code: 1, stdout: '', stderr: 'Not logged in. Run kiro-cli login' },
  });
  const { status, body } = await quota(h);
  expect(status).toBe(200);
  expect(body).toEqual({
    ok: true,
    data: {
      ok: false,
      configured: true,
      error: 'Kiro login expired — run kiro-cli login.',
      usage: null,
    },
  });
});

test('no database and no CLI is kiro_cli_missing', async () => {
  const h = await harness({ auth: { kind: 'missing' }, cli: null });
  expect((await quota(h)).body.data.error).toBe('Install kiro-cli, then sign in.');
});

test('a failure is cached only briefly, so a login fixed in the CLI shows up quickly', async () => {
  let signedIn = false;
  const h = await harness({
    auth: { kind: 'missing' },
    cli: () => (signedIn ? { code: 0, stdout: CLI_TEXT, stderr: '' } : { code: 1, stdout: '', stderr: 'Not logged in' }),
  });
  expect((await quota(h)).body.data.ok).toBe(false);
  await quota(h);
  expect(h.cliCalls).toBe(1);
  signedIn = true;
  h.clock.now = new Date(h.clock.now.getTime() + 6_000);
  expect((await quota(h)).body.data.ok).toBe(true);
});

test('an unexpected error becomes a generic provider error with no internals', async () => {
  const h = await harness({ auth: { kind: 'missing' }, cli: () => { throw new Error('secret path /home/x'); } });
  const original = console.error;
  console.error = () => {};
  try {
    const { status, body } = await quota(h);
    expect(status).toBe(200);
    expect(body).toEqual({
      ok: false,
      error: {
        message: 'The service could not complete the request.',
        status: 502,
        code: 'UPSTREAM_ERROR',
      },
    });
    expect(JSON.stringify(body)).not.toContain('/home/x');
  } finally {
    console.error = original;
  }
});
