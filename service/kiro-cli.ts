/**
 * The `kiro-cli chat --no-interactive "/usage"` fallback and its text parser.
 *
 * Used only when the API path cannot: no readable login, an expired token, or a
 * 401/403. Running the CLI also lets the CLI refresh its own token, which the
 * extension never does. The command line is fixed — no user input reaches it.
 */
import { isCalendarDate } from './dates.ts';
import { UsageError } from './errors.ts';
import type { Quota } from './quota.ts';

export const CLI_COMMAND = 'kiro-cli';
export const CLI_ARGS = ['chat', '--no-interactive', '/usage'];

/** `null` when the binary is not on PATH. */
export type CliRun = { code: number; stdout: string; stderr: string } | null;
export type RunCli = (file: string, args: string[]) => Promise<CliRun>;

export async function readFromCli(run: RunCli): Promise<Quota> {
  const result = await run(CLI_COMMAND, CLI_ARGS);
  if (!result) {
    throw new UsageError(
      'kiro_cli_missing',
      'Kiro CLI was not found. Install kiro-cli and sign in with `kiro-cli login`.',
    );
  }
  const output = stripAnsi(`${result.stdout}\n${result.stderr}`);
  const quota = parseUsageText(output);
  if (quota) return quota;
  if (LOGIN_HINT.test(output)) {
    throw new UsageError('login_required', 'Kiro login is missing or expired. Run `kiro-cli login`.');
  }
  if (result.code !== 0) {
    console.error('[kiro-usage] kiro-cli exited with', result.code, output.slice(0, 500));
    throw new UsageError('upstream_error', 'The Kiro CLI could not report usage.');
  }
  throw new UsageError('unsupported_response', 'The Kiro CLI’s /usage output was not recognised.');
}

const LOGIN_HINT = /not logged in|kiro-cli login|please log ?in|login required/i;

/**
 * Parse the `/usage` text:
 *
 *     Estimated Usage | resets on 2027-01-01 | KIRO PRO
 *     Credits (17.30 of 1000 covered in plan), 1.7%
 *     Overages: Disabled
 *     Your plan is managed by your organization's administrator.
 *
 * Only the credits line is required; the other lines degrade to absent.
 */
export function parseUsageText(output: string): Quota | null {
  const credits = /Credits\s*\(\s*([\d,]*\.?\d+)\s+of\s+([\d,]*\.?\d+)/i.exec(output);
  if (!credits) return null;
  const used = Number((credits[1] ?? '').replaceAll(',', ''));
  const limit = Number((credits[2] ?? '').replaceAll(',', ''));
  if (!Number.isFinite(used) || !Number.isFinite(limit)) return null;

  const header = /Estimated Usage\s*\|([^\n]*)/i.exec(output)?.[1] ?? '';
  const parts = header.split('|').map((part) => part.trim());
  const date = /resets on\s+(\d{4}-\d{2}-\d{2})/i.exec(parts[0] ?? '')?.[1] ?? null;
  const plan = parts[1] || 'Kiro';

  const overageState = /Overages?:\s*(\w+)/i.exec(output)?.[1]?.toLowerCase();

  return {
    plan,
    credits: { used, limit },
    resetDate: date && isCalendarDate(date) ? date : null,
    overage: overageState ? { enabled: overageState === 'enabled' } : null,
    managedByOrganization: /managed by your organi[sz]ation/i.test(output),
    source: 'cli',
  };
}

function stripAnsi(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '');
}
