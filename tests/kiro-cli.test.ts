import { expect, test } from 'bun:test';
import { CLI_ARGS, CLI_COMMAND, parseUsageText, readFromCli } from '../service/kiro-cli';

const sample = `Estimated Usage | resets on 2027-01-01 | KIRO PRO
Credits (17.30 of 1000 covered in plan), 1.7%
Overages: Disabled
Your plan is managed by your organization's administrator.
`;

test('parses the verified /usage text', () => {
  expect(parseUsageText(sample)).toEqual({
    plan: 'KIRO PRO',
    credits: { used: 17.3, limit: 1000 },
    resetDate: '2027-01-01',
    overage: { enabled: false },
    managedByOrganization: true,
    source: 'cli',
  });
});

test('the organization notice is absent when the CLI does not print it', () => {
  const quota = parseUsageText(sample.replace(/Your plan.*\n/, ''));
  expect(quota?.managedByOrganization).toBe(false);
});

test('tolerates ANSI-free variations: thousands separators, enabled overages, no header', () => {
  const quota = parseUsageText('Credits (1,250.5 of 10,000 covered in plan), 12%\nOverages: Enabled');
  expect(quota).toMatchObject({
    plan: 'Kiro',
    credits: { used: 1250.5, limit: 10000 },
    resetDate: null,
    overage: { enabled: true },
  });
});

test('an impossible reset date is dropped, not shown', () => {
  expect(parseUsageText(sample.replace('2027-01-01', '2027-13-45'))?.resetDate).toBeNull();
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
  expect(quota.credits).toEqual({ used: 17.3, limit: 1000 });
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
