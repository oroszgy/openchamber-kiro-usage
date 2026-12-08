import { afterEach, expect, test } from 'bun:test';
import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createService, type ServiceDeps } from '../service/app';
import type { AuthRead } from '../service/auth';
import type { CliRun } from '../service/kiro-cli';
import { apiBody } from './fixtures';

const TOKEN = 'test-token';
const auth = () => ({ authorization: `Bearer ${TOKEN}` });
const ARN = 'arn:aws:codewhisperer:eu-central-1:123456789012:profile/ABC';
const builderIdAuth: AuthRead = { kind: 'ok', auth: { accessToken: 'at-secret', profileArn: ARN }, loginKind: 'builder-id' };
const identityCenterAuth: AuthRead = {
  kind: 'ok',
  auth: { accessToken: 'at-secret', profileArn: ARN },
  loginKind: 'identity-center',
};

const CLI_TEXT = `Estimated Usage | resets on 2027-01-01 | KIRO PRO
Credits (17.30 of 1000 covered in plan), 1.7%
Overages: Disabled
Your plan is managed by your organization's administrator.
`;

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

async function usage(h: Harness): Promise<{ status: number; body: any }> {
  const response = await fetch(`${h.url}/usage`, { headers: auth() });
  return { status: response.status, body: await response.json() };
}

test('every route requires the bearer, health included', async () => {
  const h = await harness({ api: () => ok() });
  expect((await fetch(`${h.url}/health`)).status).toBe(401);
  expect((await fetch(`${h.url}/usage`, { headers: { authorization: 'Bearer nope' } })).status).toBe(401);
  expect((await fetch(`${h.url}/health`, { headers: auth() })).status).toBe(200);
  expect((await fetch(`${h.url}/other`, { headers: auth() })).status).toBe(404);
  expect((await fetch(`${h.url}/usage`, { method: 'POST', headers: auth() })).status).toBe(404);
  expect(h.fetchCalls).toHaveLength(0);
});

test('reads the API with the CLI token and answers a normalised body with days left', async () => {
  const h = await harness({ api: () => ok() });
  const { status, body } = await usage(h);
  expect(status).toBe(200);
  expect(body).toEqual({
    plan: 'KIRO PRO',
    credits: { used: 17.3, limit: 1000 },
    resetDate: '2027-01-01',
    daysLeft: 24,
    overage: { enabled: false },
    organizationLogin: false,
    source: 'api',
  });
  expect(h.fetchCalls[0]!.bearer).toBe('Bearer at-secret');
  expect(h.cliCalls).toBe(0);
  // The token and the account's identity never cross the wire.
  expect(JSON.stringify(body)).not.toContain('at-secret');
  expect(JSON.stringify(body)).not.toContain('example.com');
});

test('days left is counted from the local day and never negative', async () => {
  const h = await harness({ api: () => ok() });
  h.clock.now = new Date('2027-01-05T10:00:00Z');
  expect((await usage(h)).body.daysLeft).toBe(0);
});

test('caches a good read for about a minute, then reads again', async () => {
  const h = await harness({ api: () => ok() });
  await usage(h);
  h.clock.now = new Date(h.clock.now.getTime() + 59_000);
  await usage(h);
  expect(h.authReads).toBe(1);
  h.clock.now = new Date(h.clock.now.getTime() + 2_000);
  await usage(h);
  expect(h.authReads).toBe(2);
});

test('concurrent requests share one read', async () => {
  const h = await harness({ api: () => ok() });
  await Promise.all([usage(h), usage(h), usage(h)]);
  expect(h.authReads).toBe(1);
  expect(h.fetchCalls).toHaveLength(1);
});

test.each([
  ['an expired token', { kind: 'expired', loginKind: 'builder-id' } as AuthRead, false],
  ['no login in the database', { kind: 'missing', loginKind: null } as AuthRead, true],
])('%s falls back to the CLI without calling the API', async (_name, authRead, organizationLogin) => {
  const h = await harness({ auth: authRead, api: () => ok() });
  const { status, body } = await usage(h);
  expect(status).toBe(200);
  expect(body).toMatchObject({ source: 'cli', plan: 'KIRO PRO', organizationLogin, daysLeft: 24 });
  expect(h.fetchCalls).toHaveLength(0);
  expect(h.cliCalls).toBe(1);
});

test('the login kind decides the notice on the API read too', async () => {
  for (const [authRead, organizationLogin] of [
    [builderIdAuth, false],
    [identityCenterAuth, true],
  ] as const) {
    const h = await harness({ auth: authRead, api: () => ok() });
    expect((await usage(h)).body.organizationLogin).toBe(organizationLogin);
  }
});

test('a known login kind beats the CLI text; an unknown kind trusts it', async () => {
  const withNotice = { code: 0, stdout: CLI_TEXT, stderr: '' };
  const withoutNotice = { code: 0, stdout: CLI_TEXT.replace(/Your plan.*\n/, ''), stderr: '' };
  const cases: Array<[AuthRead, typeof withNotice, boolean]> = [
    [{ kind: 'expired', loginKind: 'builder-id' }, withNotice, false],
    [{ kind: 'expired', loginKind: 'identity-center' }, withoutNotice, true],
    [{ kind: 'missing', loginKind: null }, withNotice, true],
    [{ kind: 'missing', loginKind: null }, withoutNotice, false],
  ];
  for (const [authRead, cli, organizationLogin] of cases) {
    const h = await harness({ auth: authRead, cli });
    expect((await usage(h)).body.organizationLogin).toBe(organizationLogin);
  }
});

test.each([401, 403])('a %d from the API falls back to the CLI', async (code) => {
  const h = await harness({ api: () => new Response('{}', { status: code }) });
  const { body } = await usage(h);
  expect(body.source).toBe('cli');
  expect(h.cliCalls).toBe(1);
});

test('an unrecognised API body falls back to the CLI', async () => {
  const h = await harness({ api: () => ok({ surprise: true }) });
  expect((await usage(h)).body.source).toBe('cli');
});

test('an unreachable API is an error, not a CLI fallback', async () => {
  const h = await harness({});
  const { status, body } = await usage(h);
  expect(status).toBe(502);
  expect(body.error.code).toBe('unreachable');
  expect(h.cliCalls).toBe(0);
});

test('an expired login the CLI cannot refresh is login_required, with an actionable message', async () => {
  const h = await harness({
    auth: { kind: 'expired', loginKind: 'builder-id' },
    cli: { code: 1, stdout: '', stderr: 'Not logged in. Run kiro-cli login' },
  });
  const { status, body } = await usage(h);
  expect(status).toBe(502);
  expect(body.error).toEqual({
    code: 'login_required',
    message: 'Kiro login is missing or expired. Run `kiro-cli login`.',
  });
});

test('no database and no CLI is kiro_cli_missing', async () => {
  const h = await harness({ auth: { kind: 'missing', loginKind: null }, cli: null });
  expect((await usage(h)).body.error.code).toBe('kiro_cli_missing');
});

test('a failure is cached only briefly, so a login fixed in the CLI shows up quickly', async () => {
  let signedIn = false;
  const h = await harness({
    auth: { kind: 'missing', loginKind: null },
    cli: () => (signedIn ? { code: 0, stdout: CLI_TEXT, stderr: '' } : { code: 1, stdout: '', stderr: 'Not logged in' }),
  });
  expect((await usage(h)).status).toBe(502);
  await usage(h);
  expect(h.cliCalls).toBe(1);
  signedIn = true;
  h.clock.now = new Date(h.clock.now.getTime() + 6_000);
  expect((await usage(h)).status).toBe(200);
});

test('an unexpected error becomes a generic upstream_error with no internals', async () => {
  const h = await harness({ auth: { kind: 'missing', loginKind: null }, cli: () => { throw new Error('secret path /home/x'); } });
  const original = console.error;
  console.error = () => {};
  try {
    const { status, body } = await usage(h);
    expect(status).toBe(502);
    expect(body.error.code).toBe('upstream_error');
    expect(JSON.stringify(body)).not.toContain('/home/x');
  } finally {
    console.error = original;
  }
});
