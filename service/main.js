import { createRequire } from "node:module";
var __require = /* @__PURE__ */ createRequire(import.meta.url);

// service/main.ts
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { homedir } from "node:os";

// service/auth.ts
import { join } from "node:path";
var TOKEN_KEY = "kirocli:odic:token";
var PROFILE_KEY = "api.codewhisperer.profile";
var EXPIRY_MARGIN_MS = 30000;
var BUILDER_ID_START_URL = "https://view.awsapps.com/start";
function loginKind(startUrl) {
  const url = typeof startUrl === "string" ? startUrl.trim().replace(/\/$/, "") : "";
  return url && url !== BUILDER_ID_START_URL ? "identity-center" : "builder-id";
}
function kiroDatabasePath(env) {
  return join(env.xdgDataHome || join(env.home, ".local", "share"), "kiro-cli", "data.sqlite3");
}
var openReadOnly = async (path) => {
  const { DatabaseSync } = await import("node:sqlite");
  return new DatabaseSync(path, { readOnly: true });
};
async function readKiroAuth(path, now, open = openReadOnly) {
  let database;
  try {
    database = await open(path);
  } catch {
    return { kind: "missing", loginKind: null };
  }
  try {
    const token = json(database.prepare("SELECT value FROM auth_kv WHERE key = ?").get(TOKEN_KEY));
    const profile = json(database.prepare("SELECT value FROM state WHERE key = ?").get(PROFILE_KEY));
    const accessToken = token?.access_token;
    const profileArn = profile?.arn;
    if (typeof accessToken !== "string" || !accessToken)
      return { kind: "missing", loginKind: null };
    if (typeof profileArn !== "string" || !profileArn)
      return { kind: "missing", loginKind: null };
    const kind = loginKind(token?.start_url);
    const expiresAt = typeof token?.expires_at === "string" ? Date.parse(token.expires_at) : Number.NaN;
    if (Number.isNaN(expiresAt) || expiresAt - now.getTime() <= EXPIRY_MARGIN_MS) {
      return { kind: "expired", loginKind: kind };
    }
    return { kind: "ok", auth: { accessToken, profileArn }, loginKind: kind };
  } catch {
    return { kind: "missing", loginKind: null };
  } finally {
    try {
      database.close();
    } catch {}
  }
}
function json(row) {
  if (!row)
    return null;
  const raw = row.value;
  const text = typeof raw === "string" ? raw : raw instanceof Uint8Array ? new TextDecoder().decode(raw) : null;
  if (text === null)
    return null;
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

// service/dates.ts
function utcDate(epochSeconds) {
  return new Date(epochSeconds * 1000).toISOString().slice(0, 10);
}
function localDate(date, timeZone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const value = (type) => parts.find((part) => part.type === type)?.value ?? "01";
  return `${value("year")}-${value("month")}-${value("day")}`;
}
function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}
function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

// service/errors.ts
class UsageError extends Error {
  code;
  status;
  constructor(code, message, status = 502) {
    super(message);
    this.name = "UsageError";
    this.code = code;
    this.status = status;
  }
}

// service/kiro-api.ts
var TIMEOUT_MS = 5000;
var REGION = /^[a-z]{2}(?:-[a-z]+)+-\d{1,2}$/;
function arnRegion(arn) {
  const region = arn.split(":")[3] ?? "";
  return REGION.test(region) ? region : null;
}
function endpoints(region, arn) {
  const query = new URLSearchParams({
    origin: "KIRO_CLI",
    resourceType: "CREDIT",
    isEmailRequired: "false",
    profileArn: arn
  }).toString();
  return [
    `https://q.${region}.amazonaws.com/getUsageLimits?${query}`,
    `https://management.${region}.kiro.dev/getUsageLimits?${query}`
  ];
}
async function readUsageLimits(fetchFn, auth) {
  const region = arnRegion(auth.profileArn);
  if (!region)
    return { kind: "unsupported" };
  let result = { kind: "unreachable" };
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  for (const url of endpoints(region, auth.profileArn)) {
    let response;
    try {
      response = await fetchFn(url, {
        headers: { authorization: `Bearer ${auth.accessToken}`, accept: "application/json" },
        signal
      });
    } catch {
      continue;
    }
    if (response.status === 401 || response.status === 403)
      return { kind: "unauthorized" };
    if (!response.ok) {
      if (response.status < 500)
        result = { kind: "unsupported" };
      continue;
    }
    const quota = normalise(await response.json().catch(() => null));
    if (quota)
      return { kind: "ok", quota };
    result = { kind: "unsupported" };
  }
  return result;
}
function normalise(body) {
  const root = record(body);
  const info = record(root?.subscriptionInfo);
  const plan = text(info?.subscriptionTitle);
  if (!plan)
    return null;
  const first = record(Array.isArray(root?.usageBreakdownList) ? root.usageBreakdownList[0] : null);
  const used = number(first?.currentUsageWithPrecision) ?? number(first?.currentUsage);
  const limit = number(first?.usageLimitWithPrecision) ?? number(first?.usageLimit);
  const reset = number(first?.nextDateReset) ?? number(root?.nextDateReset);
  const status = text(record(root?.overageConfiguration)?.overageStatus);
  let overage = null;
  if (status) {
    const enabled = status.toUpperCase() === "ENABLED";
    const cap = number(first?.overageCapWithPrecision) ?? number(first?.overageCap);
    const rate = number(first?.overageRate);
    overage = { enabled, ...enabled && cap !== null ? { cap } : {}, ...enabled && rate !== null ? { rate } : {} };
  }
  return {
    plan,
    credits: used !== null && limit !== null ? { used, limit } : null,
    resetDate: reset !== null ? utcDate(reset) : null,
    overage,
    organizationLogin: null,
    source: "api"
  };
}
function record(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}
function text(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}
function number(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

// service/kiro-cli.ts
var CLI_COMMAND = "kiro-cli";
var CLI_ARGS = ["chat", "--no-interactive", "/usage"];
async function readFromCli(run) {
  const result = await run(CLI_COMMAND, CLI_ARGS);
  if (!result) {
    throw new UsageError("kiro_cli_missing", "Kiro CLI was not found. Install kiro-cli and sign in with `kiro-cli login`.");
  }
  const output = stripAnsi(`${result.stdout}
${result.stderr}`);
  if (result.timedOut)
    throw new UsageError("upstream_error", "The Kiro CLI timed out.");
  const parsed = parseUsageText(output);
  if (parsed)
    return parsed;
  if (LOGIN_HINT.test(output)) {
    throw new UsageError("login_required", "Kiro login is missing or expired. Run `kiro-cli login`.");
  }
  if (result.code !== 0) {
    console.error("[kiro-usage] kiro-cli exited with", result.code, output.slice(0, 500));
    throw new UsageError("upstream_error", "The Kiro CLI could not report usage.");
  }
  throw new UsageError("unsupported_response", "The Kiro CLI’s /usage output was not recognised.");
}
var LOGIN_HINT = /not logged in|kiro-cli login|please log ?in|login required|invalid token|AccessDenied(?:Exception|Error)?|expired|unauthori[sz]ed|authentication failed|KIRO_API_KEY/i;
function parseUsageText(output) {
  const credits = /Credits\s*\(\s*([\d,]*\.?\d+)\s+of\s+([\d,]*\.?\d+)/i.exec(output);
  if (!credits)
    return null;
  const used = Number((credits[1] ?? "").replaceAll(",", ""));
  const limit = Number((credits[2] ?? "").replaceAll(",", ""));
  if (!Number.isFinite(used) || !Number.isFinite(limit))
    return null;
  const header = /Estimated Usage\s*\|([^\n]*)/i.exec(output)?.[1] ?? "";
  const parts = header.split("|").map((part) => part.trim());
  const date = /resets on\s+(\d{4}-\d{2}-\d{2})/i.exec(parts[0] ?? "")?.[1] ?? null;
  const plan = parts[1] || "Kiro";
  const overageState = /Overages?:\s*(\w+)/i.exec(output)?.[1]?.toLowerCase();
  return {
    quota: {
      plan,
      credits: { used, limit },
      resetDate: date && isCalendarDate(date) ? date : null,
      overage: overageState ? { enabled: overageState === "enabled" } : null,
      organizationLogin: null,
      source: "cli"
    },
    organizationClaim: /managed by your organi[sz]ation/i.test(output)
  };
}
function stripAnsi(value) {
  return value.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, "");
}

// service/reader.ts
var CACHE_MS = 60000;
var FAILURE_CACHE_MS = 5000;
function createReader(deps) {
  let cached = null;
  return () => {
    const now = deps.now();
    if (cached && now - cached.at < cached.ttl)
      return cached.outcome;
    const outcome = read(deps);
    const entry = { at: now, ttl: CACHE_MS, outcome };
    cached = entry;
    outcome.catch(() => {
      entry.ttl = FAILURE_CACHE_MS;
    });
    return outcome;
  };
}
async function read(deps) {
  const auth = await deps.readAuth();
  if (auth.kind === "ok") {
    const api = await readUsageLimits(deps.fetch, auth.auth);
    if (api.kind === "ok")
      return withLoginKind(api.quota, auth.loginKind, null);
    if (api.kind === "unreachable") {
      throw new UsageError("unreachable", "Kiro’s usage service could not be reached.");
    }
  }
  const cli = await readFromCli(deps.runCli);
  return withLoginKind(cli.quota, auth.loginKind, cli.organizationClaim);
}
function withLoginKind(quota, kind, cliClaim) {
  const organizationLogin = kind === "identity-center" ? true : kind === "builder-id" ? false : cliClaim;
  return { ...quota, organizationLogin };
}

// service/app.ts
var error = (status, code, message) => ({
  status,
  body: { error: { code, message } }
});
function createService(deps) {
  const readQuota = createReader({
    fetch: deps.fetch,
    readAuth: deps.readAuth,
    runCli: deps.runCli,
    now: () => deps.now().getTime()
  });
  return (request, response) => {
    handle(deps, readQuota, request).then((answer) => send(response, answer)).catch((cause) => {
      console.error("[kiro-usage] unhandled service error:", cause);
      send(response, error(502, "upstream_error", "The service could not complete the request."));
    });
  };
}
async function handle(deps, readQuota, request) {
  if (request.headers.authorization !== `Bearer ${deps.token}`) {
    return error(401, "unauthorized", "Missing or invalid bearer token.");
  }
  const url = new URL(request.url ?? "/", "http://localhost");
  if (request.method !== "GET")
    return error(404, "not_found", "Not found.");
  if (url.pathname === "/health")
    return { status: 200, body: { ok: true } };
  if (url.pathname === "/usage") {
    try {
      const quota = await readQuota();
      const today = localDate(deps.now(), deps.timeZone ?? "UTC");
      const body = {
        ...quota,
        daysLeft: quota.resetDate ? Math.max(0, daysBetween(today, quota.resetDate)) : null
      };
      return { status: 200, body };
    } catch (cause) {
      if (cause instanceof UsageError)
        return error(cause.status, cause.code, cause.message);
      throw cause;
    }
  }
  return error(404, "not_found", "Not found.");
}
function send(response, answer) {
  response.writeHead(answer.status, { "content-type": "application/json" });
  response.end(JSON.stringify(answer.body));
}

// service/main.ts
var PORT = Number(process.env.OPENCHAMBER_SERVICE_PORT ?? "");
var TOKEN = process.env.OPENCHAMBER_SERVICE_TOKEN ?? "";
if (!Number.isInteger(PORT) || PORT <= 0) {
  process.stderr.write(`OPENCHAMBER_SERVICE_PORT is missing or invalid
`);
  process.exit(1);
}
if (!TOKEN) {
  process.stderr.write(`OPENCHAMBER_SERVICE_TOKEN is missing
`);
  process.exit(1);
}
var CLI_TIMEOUT_MS = 12000;
var runCli = (file, args) => new Promise((resolve) => {
  const env = { ...process.env, NO_COLOR: "1" };
  delete env.BROWSER;
  delete env.DISPLAY;
  const child = execFile(file, args, { timeout: CLI_TIMEOUT_MS, maxBuffer: 1e6, env }, (failure, stdout, stderr) => {
    if (failure && failure.code === "ENOENT")
      return resolve(null);
    const code = failure ? typeof failure.code === "number" ? failure.code : 1 : 0;
    resolve({ code, stdout: String(stdout), stderr: String(stderr), timedOut: failure?.killed === true });
  });
  child.stdin?.end();
});
var databasePath = kiroDatabasePath({ home: homedir(), xdgDataHome: process.env.XDG_DATA_HOME });
var server = createServer(createService({
  token: TOKEN,
  fetch,
  now: () => new Date,
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  readAuth: () => readKiroAuth(databasePath, new Date),
  runCli
}));
server.listen(PORT, "127.0.0.1");
