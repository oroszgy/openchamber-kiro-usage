/**
 * The hybrid read: Kiro's usage API with the CLI's own token, then the CLI's
 * `/usage` text when the API path cannot answer.
 *
 * The fallback runs for a missing or expired login, a 401/403, and an
 * unrecognised API body — the cases where the CLI can still help. A network
 * failure does not fall back (the CLI would need the same network). A good
 * quota is cached briefly so the host's burst of `ready` pushes costs one read;
 * a failure is cached for a few seconds so a broken login does not spawn the
 * CLI on every push.
 */
import type { AuthRead } from './auth.ts';
import { UsageError } from './errors.ts';
import { readUsageLimits, type Fetch } from './kiro-api.ts';
import { readFromCli, type RunCli } from './kiro-cli.ts';
import type { Quota } from './quota.ts';

export const CACHE_MS = 60_000;
export const FAILURE_CACHE_MS = 5_000;

export type ReaderDeps = {
  fetch: Fetch;
  readAuth: () => Promise<AuthRead>;
  runCli: RunCli;
  now: () => number;
};

export function createReader(deps: ReaderDeps): () => Promise<Quota> {
  let cached: { at: number; ttl: number; outcome: Promise<Quota> } | null = null;

  return () => {
    const now = deps.now();
    if (cached && now - cached.at < cached.ttl) return cached.outcome;
    const outcome = read(deps);
    const entry = { at: now, ttl: CACHE_MS, outcome };
    cached = entry;
    // Shorten the lifetime of a failure; an in-flight read is shared either way.
    outcome.catch(() => {
      entry.ttl = FAILURE_CACHE_MS;
    });
    return outcome;
  };
}

async function read(deps: ReaderDeps): Promise<Quota> {
  const auth = await deps.readAuth();
  if (auth.kind === 'ok') {
    const api = await readUsageLimits(deps.fetch, auth.auth);
    if (api.kind === 'ok') return api.quota;
    if (api.kind === 'unreachable') {
      throw new UsageError('unreachable', 'Kiro’s usage service could not be reached.');
    }
    // unauthorized or unsupported: let the CLI try.
  }
  return readFromCli(deps.runCli);
}
