/**
 * The local service's loopback shell.
 *
 * It reads the host-issued port and bearer, binds `127.0.0.1`, and hands every
 * request to `createService`. Route logic lives in `app.ts`; this file is only
 * the process bootstrap and the two real I/O adapters (the CLI's database and
 * the `kiro-cli` binary).
 *
 * Contract: `@openchamber/sdk/GUEST_SERVICES.md`.
 */
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { kiroDatabasePath, readKiroAuth } from './auth.ts';
import { createService } from './app.ts';
import type { RunCli } from './kiro-cli.ts';

const PORT = Number(process.env.OPENCHAMBER_SERVICE_PORT ?? '');
const TOKEN = process.env.OPENCHAMBER_SERVICE_TOKEN ?? '';

if (!Number.isInteger(PORT) || PORT <= 0) {
  process.stderr.write('OPENCHAMBER_SERVICE_PORT is missing or invalid\n');
  process.exit(1);
}
if (!TOKEN) {
  process.stderr.write('OPENCHAMBER_SERVICE_TOKEN is missing\n');
  process.exit(1);
}

/**
 * The CLI's budget. The API read can spend 5 s of the host's 20 s
 * `serviceRequest` deadline, so the fallback must end well inside it — a slow
 * read then lands on the section's own "timed out" line, not a bare host timeout.
 */
const CLI_TIMEOUT_MS = 12_000;

const runCli: RunCli = (file, args) =>
  new Promise((resolve) => {
    const env: NodeJS.ProcessEnv = { ...process.env, NO_COLOR: '1' };
    // An older CLI can try to open a browser on a login problem, which would
    // hang a headless fallback; the child never gets a display to open one on.
    delete env.BROWSER;
    delete env.DISPLAY;
    const child = execFile(
      file,
      args,
      { timeout: CLI_TIMEOUT_MS, maxBuffer: 1_000_000, env },
      (failure, stdout, stderr) => {
        if (failure && (failure as NodeJS.ErrnoException).code === 'ENOENT') return resolve(null);
        const code = failure ? (typeof failure.code === 'number' ? failure.code : 1) : 0;
        // `execFile` sets `killed` when its timeout killed the child.
        resolve({ code, stdout: String(stdout), stderr: String(stderr), timedOut: failure?.killed === true });
      },
    );
    // The CLI must never wait on a prompt.
    child.stdin?.end();
  });

const databasePath = kiroDatabasePath({ home: homedir(), xdgDataHome: process.env.XDG_DATA_HOME });

const server = createServer(
  createService({
    token: TOKEN,
    fetch,
    now: () => new Date(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    readAuth: () => readKiroAuth(databasePath, new Date()),
    runCli,
  }),
);

server.listen(PORT, '127.0.0.1');
