import { expect, test } from 'bun:test';
import { CLI_ARGS, CLI_COMMAND, parseUsageText, readFromCli } from '../service/kiro-cli';

const sample = `Estimated Usage | resets on 2027-01-01 | KIRO PRO
Credits (17.30 of 1000 covered in plan), 1.7%
Overages: Disabled
Your plan is managed by your organization's administrator.
`;

test('parses the verified /usage text', () => {
  expect(parseUsageText(sample)).toEqual({
    quota: {
      plan: 'KIRO PRO',
      credits: { used: 17.3, limit: 1000 },
      resetDate: '2027-01-01',
      overage: { enabled: false },
      organizationLogin: null,
      source: 'cli',
    },
    organizationClaim: true,
  });
});

test('the organization notice is a claim beside the quota, absent when not printed', () => {
  expect(parseUsageText(sample)?.organizationClaim).toBe(true);
  expect(parseUsageText(sample.replace(/Your plan.*\n/, ''))?.organizationClaim).toBe(false);
});

test('tolerates ANSI-free variations: thousands separators, enabled overages, no header', () => {
  expect(parseUsageText('Credits (1,250.5 of 10,000 covered in plan), 12%\nOverages: Enabled')?.quota).toMatchObject({
    plan: 'Kiro',
    credits: { used: 1250.5, limit: 10000 },
    resetDate: null,
    overage: { enabled: true },
  });
});

test('an impossible reset date is dropped, not shown', () => {
  expect(parseUsageText(sample.replace('2027-01-01', '2027-13-45'))?.quota.resetDate).toBeNull();
});

test('text without a credits line is not recognised', () => {
  expect(parseUsageText('hello')).toBeNull();
  expect(parseUsageText('')).toBeNull();
});

test('readFromCli runs the fixed command and strips ANSI escapes', async () => {
  const calls: Array<[string, string[]]> = [];
  const quota = await readFromCli(async (file, args) => {
    calls.push([file, args]);
    return { code: 0, stdout: `\u001b[1m${sample}\u001b[0m`, stderr: '' };
  });
  expect(calls).toEqual([[CLI_COMMAND, CLI_ARGS]]);
  expect(CLI_ARGS).toEqual(['chat', '--no-interactive', '/usage']);
  expect(quota.quota.credits).toEqual({ used: 17.3, limit: 1000 });
});

test('a missing binary, a login problem and odd output are told apart', async () => {
  const original = console.error;
  console.error = () => {};
  try {
    await told();
  } finally {
    console.error = original;
  }
});

async function told(): Promise<void> {
  await expect(readFromCli(async () => null)).rejects.toMatchObject({ code: 'kiro_cli_missing' });
  await expect(
    readFromCli(async () => ({ code: 1, stdout: '', stderr: 'Not logged in. Run kiro-cli login' })),
  ).rejects.toMatchObject({ code: 'login_required' });
  await expect(readFromCli(async () => ({ code: 1, stdout: '', stderr: 'boom' }))).rejects.toMatchObject({
    code: 'upstream_error',
  });
  await expect(
    readFromCli(async () => ({ code: 0, stdout: 'something new', stderr: '' })),
  ).rejects.toMatchObject({ code: 'unsupported_response' });
}

test('a login failure the CLI reports with exit 0 is still login_required', async () => {
  const outputs = [
    'Failed to retrieve usage information: AccessDeniedError [AccessDeniedException]: Invalid token',
    'Not logged in. Set the KIRO_API_KEY environment variable first.',
    'your session has expired',
    'Unauthorized',
    'Authentication failed',
  ];
  for (const stdout of outputs) {
    await expect(readFromCli(async () => ({ code: 0, stdout, stderr: '' }))).rejects.toMatchObject({
      code: 'login_required',
    });
  }
});

test('the non-timeout failure keeps its own sentence', async () => {
  const original = console.error;
  console.error = () => {};
  try {
    await expect(
      readFromCli(async () => ({ code: 2, stdout: 'something odd', stderr: '' })),
    ).rejects.toMatchObject({ code: 'upstream_error', message: 'The Kiro CLI could not report usage.' });
  } finally {
    console.error = original;
  }
});

test('a killed CLI is reported as a timeout, not a login problem', async () => {
  await expect(
    readFromCli(async () => ({ code: 1, stdout: 'Not logged in', stderr: '', timedOut: true })),
  ).rejects.toMatchObject({ code: 'upstream_error', message: 'The Kiro CLI timed out.' });
});

test('a timeout beats whatever a half-finished run printed', async () => {
  await expect(
    readFromCli(async () => ({ code: 1, stdout: sample, stderr: '', timedOut: true })),
  ).rejects.toMatchObject({ code: 'upstream_error', message: 'The Kiro CLI timed out.' });
});
