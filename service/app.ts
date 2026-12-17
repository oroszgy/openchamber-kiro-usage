/**
 * The service's routes, behind a `createService(deps)` seam so tests can drive
 * real HTTP against a fake Kiro API with an injected login, CLI and clock.
 *
 * The host's quota registry posts `usage.read` calls to `/quota` and expects
 * the `QuotaProviderResult` envelope. The service also answers `/health`.
 * `service/main.ts` is the thin bootstrap that binds loopback.
 */
import type { IncomingMessage, RequestListener, ServerResponse } from 'node:http';
import { QUOTA_PROVIDER_PATH, readQuotaProviderRequest } from '@openchamber/sdk';
import type { AuthRead } from './auth.ts';
import { daysBetween, localDate } from './dates.ts';
import { UsageError } from './errors.ts';
import type { Fetch } from './kiro-api.ts';
import type { RunCli } from './kiro-cli.ts';
import { buildQuotaData, quotaErrorData } from './provider.ts';
import { createReader } from './reader.ts';

export type ServiceDeps = {
  token: string;
  fetch: Fetch;
  readAuth: () => Promise<AuthRead>;
  runCli: RunCli;
  now: () => Date;
  timeZone?: string | undefined;
};

type Answer = { status: number; body: unknown };

const MAX_BODY_BYTES = 64 * 1024;

const error = (status: number, code: string, message: string): Answer => ({
  status,
  body: { error: { code, message } },
});

const envelopeError = (httpStatus: number, code: string, message: string, status = httpStatus): Answer => ({
  status: httpStatus,
  body: { ok: false, error: { message, status, code } },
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
        // Log locally; never hand the host an internal message. A quota answer
        // must still be a parseable envelope at HTTP 200 so the host shows its
        // own sentence instead of a malformed-response error.
        console.error('[kiro-usage] unhandled service error:', cause);
        send(
          response,
          isQuotaPath(request)
            ? envelopeError(200, 'UPSTREAM_ERROR', 'The service could not complete the request.', 502)
            : error(502, 'upstream_error', 'The service could not complete the request.'),
        );
      });
  };
}

async function handle(
  deps: ServiceDeps,
  readQuota: ReturnType<typeof createReader>,
  request: IncomingMessage,
): Promise<Answer> {
  const url = new URL(request.url ?? '/', 'http://localhost');
  const quotaPath = url.pathname === QUOTA_PROVIDER_PATH;
  if (request.headers.authorization !== `Bearer ${deps.token}`) {
    return quotaPath
      ? envelopeError(401, 'UNAUTHORIZED', 'Missing or invalid bearer token.')
      : error(401, 'unauthorized', 'Missing or invalid bearer token.');
  }
  if (request.method === 'POST' && quotaPath) return handleQuota(deps, readQuota, request);
  if (request.method === 'GET' && url.pathname === '/health') return { status: 200, body: { ok: true } };
  return error(404, 'not_found', 'Not found.');
}

async function handleQuota(
  deps: ServiceDeps,
  readQuota: ReturnType<typeof createReader>,
  request: IncomingMessage,
): Promise<Answer> {
  const raw = await readRequestBody(request);
  if (raw === null) return envelopeError(400, 'BAD_REQUEST', 'The request body could not be read.');
  if (!readQuotaProviderRequest(raw)) {
    return envelopeError(400, 'BAD_REQUEST', 'The request is not a valid usage.read call.');
  }
  try {
    const quota = await readQuota();
    const today = localDate(deps.now(), deps.timeZone ?? 'UTC');
    const daysLeft = quota.resetDate ? Math.max(0, daysBetween(today, quota.resetDate)) : null;
    return { status: 200, body: { ok: true, data: buildQuotaData(quota, daysLeft) } };
  } catch (cause) {
    if (cause instanceof UsageError) {
      // An expected Kiro failure: the call worked, the provider reports why the
      // quota is unavailable, and the host shows that sentence beside its name.
      return { status: 200, body: { ok: true, data: quotaErrorData(cause.message) } };
    }
    throw cause;
  }
}

async function readRequestBody(request: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for await (const chunk of request) {
      const buffer = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer);
      size += buffer.length;
      if (size > MAX_BODY_BYTES) return null;
      chunks.push(buffer);
    }
  } catch {
    return null;
  }
  return Buffer.concat(chunks).toString('utf8');
}

function isQuotaPath(request: IncomingMessage): boolean {
  try {
    return new URL(request.url ?? '/', 'http://localhost').pathname === QUOTA_PROVIDER_PATH;
  } catch {
    return false;
  }
}

function send(response: ServerResponse, answer: Answer): void {
  response.writeHead(answer.status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(answer.body));
}
