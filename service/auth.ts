/**
 * Read the Kiro CLI's login, read-only.
 *
 * The CLI keeps its OIDC token in `auth_kv` and the selected profile in
 * `state`, in one SQLite file. This module opens that file read-only, takes
 * what the usage call needs, and drops the handle. It never writes, never
 * refreshes the token and never returns the refresh token: the CLI owns
 * refresh, and an expired token is handed back to the caller to fall back.
 */
import { join } from 'node:path';

const TOKEN_KEY = 'kirocli:odic:token';
const PROFILE_KEY = 'api.codewhisperer.profile';
/** A token this close to expiry is treated as expired: the call would race it. */
const EXPIRY_MARGIN_MS = 30_000;
/** The public Builder ID start URL: the CLI's marker for an individual login. */
const BUILDER_ID_START_URL = 'https://view.awsapps.com/start';

export type KiroAuth = { accessToken: string; profileArn: string };

/** Kiro's login kinds: IAM Identity Center (an organization) or public Builder ID. */
export type LoginKind = 'builder-id' | 'identity-center';

/**
 * `missing`: no database, no token or no profile — never signed in, or a CLI
 * layout this extension does not know. `expired`: a token is present but past
 * its expiry. Both carry the login kind when the token can tell it.
 */
export type AuthRead =
  | { kind: 'ok'; auth: KiroAuth; loginKind: LoginKind }
  | { kind: 'expired'; loginKind: LoginKind }
  | { kind: 'missing'; loginKind: null };

/**
 * The CLI's own rule: the public Builder ID URL (or none) is an individual
 * login; anything else is IAM Identity Center. One trailing slash is dropped so
 * a cosmetic variant does not relabel an individual as organizational.
 */
export function loginKind(startUrl: unknown): LoginKind {
  const url = typeof startUrl === 'string' ? startUrl.trim().replace(/\/$/, '') : '';
  return url && url !== BUILDER_ID_START_URL ? 'identity-center' : 'builder-id';
}

export function kiroDatabasePath(env: { home: string; xdgDataHome?: string | undefined }): string {
  return join(env.xdgDataHome || join(env.home, '.local', 'share'), 'kiro-cli', 'data.sqlite3');
}

type Row = { value: unknown } | undefined;
type Statement = { get: (key: string) => Row };
type Database = { prepare: (sql: string) => Statement; close: () => void };
type OpenDatabase = (path: string) => Promise<Database>;

/** Opens with `node:sqlite`, loaded lazily so a host without it degrades to the CLI fallback. */
const openReadOnly: OpenDatabase = async (path) => {
  const { DatabaseSync } = await import('node:sqlite');
  return new DatabaseSync(path, { readOnly: true }) as unknown as Database;
};

export async function readKiroAuth(
  path: string,
  now: Date,
  open: OpenDatabase = openReadOnly,
): Promise<AuthRead> {
  let database: Database;
  try {
    database = await open(path);
  } catch {
    return { kind: 'missing', loginKind: null };
  }
  try {
    const token = json(database.prepare('SELECT value FROM auth_kv WHERE key = ?').get(TOKEN_KEY));
    const profile = json(database.prepare('SELECT value FROM state WHERE key = ?').get(PROFILE_KEY));
    const accessToken = token?.access_token;
    const profileArn = profile?.arn;
    if (typeof accessToken !== 'string' || !accessToken) return { kind: 'missing', loginKind: null };
    if (typeof profileArn !== 'string' || !profileArn) return { kind: 'missing', loginKind: null };
    const kind = loginKind(token?.start_url);
    const expiresAt = typeof token?.expires_at === 'string' ? Date.parse(token.expires_at) : Number.NaN;
    if (Number.isNaN(expiresAt) || expiresAt - now.getTime() <= EXPIRY_MARGIN_MS) {
      return { kind: 'expired', loginKind: kind };
    }
    return { kind: 'ok', auth: { accessToken, profileArn }, loginKind: kind };
  } catch {
    return { kind: 'missing', loginKind: null };
  } finally {
    try {
      database.close();
    } catch {
      // Closing a read-only handle that already failed is not worth reporting.
    }
  }
}

/** A column that holds JSON, as text or as a blob. */
function json(row: Row): Record<string, unknown> | null {
  if (!row) return null;
  const raw = row.value;
  const text = typeof raw === 'string' ? raw : raw instanceof Uint8Array ? new TextDecoder().decode(raw) : null;
  if (text === null) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
