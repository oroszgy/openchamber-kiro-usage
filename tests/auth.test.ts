import { afterEach, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { kiroDatabasePath, loginKind, readKiroAuth } from '../service/auth';

const NOW = new Date('2026-12-08T10:00:00Z');
const ARN = 'arn:aws:codewhisperer:eu-central-1:123456789012:profile/ABC';
const BUILDER_ID = 'https://view.awsapps.com/start';
const IDENTITY_CENTER = 'https://ec-broker-sso.awsapps.com/start';

const dirs: string[] = [];
afterEach(() => {
  while (dirs.length > 0) rmSync(dirs.pop()!, { recursive: true, force: true });
});

function database(seed: { token?: unknown; profile?: unknown; blobProfile?: boolean }): string {
  const dir = mkdtempSync(join(tmpdir(), 'kiro-usage-'));
  dirs.push(dir);
  const path = join(dir, 'data.sqlite3');
  const db = new DatabaseSync(path);
  db.exec('CREATE TABLE auth_kv (key TEXT PRIMARY KEY, value TEXT)');
  db.exec('CREATE TABLE state (key TEXT PRIMARY KEY, value BLOB)');
  if (seed.token !== undefined) {
    db.prepare('INSERT INTO auth_kv VALUES (?, ?)').run('kirocli:odic:token', JSON.stringify(seed.token));
  }
  if (seed.profile !== undefined) {
    const json = JSON.stringify(seed.profile);
    db.prepare('INSERT INTO state VALUES (?, ?)').run(
      'api.codewhisperer.profile',
      seed.blobProfile ? new TextEncoder().encode(json) : json,
    );
  }
  db.close();
  return path;
}

const validToken = { access_token: 'at', refresh_token: 'rt', expires_at: '2026-12-08T10:20:46.162413032Z' };

test('reads the access token and profile ARN, and nothing else', async () => {
  const path = database({ token: validToken, profile: { arn: ARN, profile_name: 'p' } });
  const read = await readKiroAuth(path, NOW);
  expect(read).toEqual({ kind: 'ok', auth: { accessToken: 'at', profileArn: ARN }, loginKind: 'builder-id' });
  expect(JSON.stringify(read)).not.toContain('rt');
});

test('the token start URL gives the login kind, tolerating cosmetic variants', async () => {
  expect(loginKind(BUILDER_ID)).toBe('builder-id');
  expect(loginKind(`${BUILDER_ID}/`)).toBe('builder-id');
  expect(loginKind(`  ${BUILDER_ID}  `)).toBe('builder-id');
  expect(loginKind(undefined)).toBe('builder-id');
  expect(loginKind('')).toBe('builder-id');
  expect(loginKind(IDENTITY_CENTER)).toBe('identity-center');
  expect(loginKind('https://amzn.awsapps.com/start')).toBe('identity-center');
  expect(loginKind('https://portal.example.com/start')).toBe('identity-center');

  const path = database({
    token: { ...validToken, start_url: IDENTITY_CENTER },
    profile: { arn: ARN },
  });
  const read = await readKiroAuth(path, NOW);
  expect(read).toMatchObject({ kind: 'ok', loginKind: 'identity-center' });
  // The login kind crosses over; the URL and the token itself do not.
  expect(JSON.stringify(read)).not.toContain(IDENTITY_CENTER);
});

test('an expired token still says which login it is; a missing one cannot', async () => {
  const expired = database({
    token: { ...validToken, expires_at: '2026-12-08T09:00:00Z', start_url: IDENTITY_CENTER },
    profile: { arn: ARN },
  });
  expect(await readKiroAuth(expired, NOW)).toEqual({ kind: 'expired', loginKind: 'identity-center' });
  expect(await readKiroAuth('/nonexistent/data.sqlite3', NOW)).toEqual({ kind: 'missing', loginKind: null });
});

test('accepts the profile stored as a blob', async () => {
  const path = database({ token: validToken, profile: { arn: ARN }, blobProfile: true });
  expect((await readKiroAuth(path, NOW)).kind).toBe('ok');
});

test('a token past its expiry, or within the margin, is expired', async () => {
  const profile = { arn: ARN };
  const past = database({ token: { ...validToken, expires_at: '2026-12-08T09:59:00Z' }, profile });
  expect(await readKiroAuth(past, NOW)).toEqual({ kind: 'expired', loginKind: 'builder-id' });
  const soon = database({ token: { ...validToken, expires_at: '2026-12-08T10:00:10Z' }, profile });
  expect(await readKiroAuth(soon, NOW)).toEqual({ kind: 'expired', loginKind: 'builder-id' });
});

test('an unreadable expiry counts as expired', async () => {
  const path = database({ token: { access_token: 'at' }, profile: { arn: ARN } });
  expect(await readKiroAuth(path, NOW)).toEqual({ kind: 'expired', loginKind: 'builder-id' });
});

test('missing database, token or profile is missing, not an error', async () => {
  const missing = { kind: 'missing', loginKind: null } as const;
  expect(await readKiroAuth('/nonexistent/data.sqlite3', NOW)).toEqual(missing);
  expect(await readKiroAuth(database({ profile: { arn: ARN } }), NOW)).toEqual(missing);
  expect(await readKiroAuth(database({ token: validToken }), NOW)).toEqual(missing);
  expect(await readKiroAuth(database({ token: validToken, profile: { name: 'x' } }), NOW)).toEqual(missing);
});

test('the database is opened read-only: the file is never written', async () => {
  const path = database({ token: validToken, profile: { arn: ARN } });
  const opened: Array<'ro'> = [];
  const read = await readKiroAuth(path, NOW, async (file) => {
    opened.push('ro');
    const db = new DatabaseSync(file, { readOnly: true });
    // A write through the handle the reader was given must fail.
    expect(() => db.exec("DELETE FROM auth_kv")).toThrow();
    return db as never;
  });
  expect(opened).toHaveLength(1);
  expect(read.kind).toBe('ok');
});

test('kiroDatabasePath honours XDG_DATA_HOME', () => {
  expect(kiroDatabasePath({ home: '/home/u' })).toBe('/home/u/.local/share/kiro-cli/data.sqlite3');
  expect(kiroDatabasePath({ home: '/home/u', xdgDataHome: '/x' })).toBe('/x/kiro-cli/data.sqlite3');
});
