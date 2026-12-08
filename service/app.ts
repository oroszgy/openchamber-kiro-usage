/**
 * The service's routes, behind a `createService(deps)` seam so tests can drive
 * real HTTP against a fake Kiro API with an injected login, CLI and clock.
 *
 * `service/main.ts` is the thin bootstrap that binds loopback.
 */
import type { IncomingMessage, RequestListener, ServerResponse } from 'node:http';
import type { AuthRead } from './auth.ts';
import { daysBetween, localDate } from './dates.ts';
import { UsageError } from './errors.ts';
import type { Fetch } from './kiro-api.ts';
import type { RunCli } from './kiro-cli.ts';
import { createReader } from './reader.ts';
import type { UsageResponse } from '../shared/wire.ts';

export type ServiceDeps = {
  token: string;
  fetch: Fetch;
  readAuth: () => Promise<AuthRead>;
  runCli: RunCli;
  now: () => Date;
  timeZone?: string | undefined;
};

type Answer = { status: number; body: unknown };

const error = (status: number, code: string, message: string): Answer => ({
  status,
  body: { error: { code, message } },
});

export function createService(deps: ServiceDeps): RequestListener {
  const readQuota = createReader({
    fetch: deps.fetch,
    readAuth: deps.readAuth,
    runCli: deps.runCli,
    now: () => deps.now().getTime(),
  });
  return (request, response) => {
    void handle(deps, readQuota, request)
      .then((answer) => send(response, answer))
      .catch((cause: unknown) => {
        // Log locally; never hand the guest an internal message.
        console.error('[kiro-usage] unhandled service error:', cause);
        send(response, error(502, 'upstream_error', 'The service could not complete the request.'));
      });
  };
}

async function handle(
  deps: ServiceDeps,
  readQuota: ReturnType<typeof createReader>,
  request: IncomingMessage,
): Promise<Answer> {
  if (request.headers.authorization !== `Bearer ${deps.token}`) {
    return error(401, 'unauthorized', 'Missing or invalid bearer token.');
  }
  const url = new URL(request.url ?? '/', 'http://localhost');
  if (request.method !== 'GET') return error(404, 'not_found', 'Not found.');

  if (url.pathname === '/health') return { status: 200, body: { ok: true } };
  if (url.pathname === '/usage') {
    try {
      const quota = await readQuota();
      const today = localDate(deps.now(), deps.timeZone ?? 'UTC');
      const body: UsageResponse = {
        ...quota,
        daysLeft: quota.resetDate ? Math.max(0, daysBetween(today, quota.resetDate)) : null,
      };
      return { status: 200, body };
    } catch (cause) {
      if (cause instanceof UsageError) return error(cause.status, cause.code, cause.message);
      throw cause;
    }
  }
  return error(404, 'not_found', 'Not found.');
}

function send(response: ServerResponse, answer: Answer): void {
  response.writeHead(answer.status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(answer.body));
}
