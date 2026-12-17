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
    return { kind: "missing" };
  }
  try {
    const token = json(database.prepare("SELECT value FROM auth_kv WHERE key = ?").get(TOKEN_KEY));
    const profile = json(database.prepare("SELECT value FROM state WHERE key = ?").get(PROFILE_KEY));
    const accessToken = token?.access_token;
    const profileArn = profile?.arn;
    if (typeof accessToken !== "string" || !accessToken)
      return { kind: "missing" };
    if (typeof profileArn !== "string" || !profileArn)
      return { kind: "missing" };
    const expiresAt = typeof token?.expires_at === "string" ? Date.parse(token.expires_at) : Number.NaN;
    if (Number.isNaN(expiresAt) || expiresAt - now.getTime() <= EXPIRY_MARGIN_MS) {
      return { kind: "expired" };
    }
    return { kind: "ok", auth: { accessToken, profileArn } };
  } catch {
    return { kind: "missing" };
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
// node_modules/@openchamber/sdk/dist/scrollbar-style.js
var GUEST_SCROLLING_ATTRIBUTE = "data-oc-scrolling";
var GUEST_SCROLLBAR_CSS = `
:root {
  /* Quiet at rest like the app's own thumbs; hover gives a clear grab target. */
  --oc-scrollbar-thumb: color-mix(in srgb, var(--oc-muted, currentColor) 18%, transparent);
  --oc-scrollbar-thumb-hover: color-mix(in srgb, var(--oc-muted, currentColor) 36%, transparent);
  scrollbar-gutter: stable;
}
* {
  scrollbar-width: thin;
  scrollbar-color: transparent transparent;
}
:hover, [${GUEST_SCROLLING_ATTRIBUTE}] {
  scrollbar-color: var(--oc-scrollbar-thumb) transparent;
}
/* Chromium's standard scrollbar properties otherwise override its pseudo-elements. */
@supports selector(::-webkit-scrollbar) {
  *, :hover, [${GUEST_SCROLLING_ATTRIBUTE}] { scrollbar-width: auto; scrollbar-color: auto; }
  ::-webkit-scrollbar { width: 6px; height: 6px; background: transparent; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb {
    background: transparent;
    border-radius: 999px;
    min-width: 24px;
    min-height: 24px;
  }
  :hover::-webkit-scrollbar-thumb, [${GUEST_SCROLLING_ATTRIBUTE}]::-webkit-scrollbar-thumb { background: var(--oc-scrollbar-thumb); }
  ::-webkit-scrollbar-thumb:hover { background: var(--oc-scrollbar-thumb-hover); }
  ::-webkit-scrollbar-corner { background: transparent; }
  ::-webkit-scrollbar-button { display: none; width: 0; height: 0; }
}
@media (forced-colors: active) {
  *, :hover, [${GUEST_SCROLLING_ATTRIBUTE}] { scrollbar-color: auto; }
  ::-webkit-scrollbar-thumb, ::-webkit-scrollbar-thumb:hover { background: CanvasText; }
}
`;
function installGuestScrollbarActivity(doc) {
  const root = doc.documentElement;
  if (root.hasAttribute("data-oc-scrollbar-activity"))
    return;
  root.setAttribute("data-oc-scrollbar-activity", "");
  const timers = new WeakMap;
  doc.addEventListener("scroll", (event) => {
    const target = event.target === doc ? root : event.target;
    if (!(target instanceof Element))
      return;
    if (!target.hasAttribute("data-oc-scrolling"))
      target.setAttribute("data-oc-scrolling", "");
    const pending = timers.get(target);
    if (pending !== undefined)
      clearTimeout(pending);
    timers.set(target, setTimeout(() => {
      timers.delete(target);
      target.removeAttribute("data-oc-scrolling");
    }, 1000));
  }, { capture: true, passive: true });
}
var GUEST_SCROLLBAR_SCRIPT = `(${installGuestScrollbarActivity.toString()})(document);`;
// node_modules/@openchamber/sdk/dist/manifest.js
var GUEST_PROVIDER_LOGO_BYTES_MAX = 1024 * 1024;
var TRACKER_URL_TOKENS = ["{id}", "{segment}", "{segments+}"];
var TRACKER_URL_TOKEN_SET = new Set(TRACKER_URL_TOKENS);
// node_modules/@openchamber/sdk/dist/session-events.js
var GUEST_SESSION_EVENT_TYPES = [
  "turn-finished",
  "turn-failed",
  "permission-asked",
  "question-asked",
  "turn-started",
  "session-created",
  "session-archived",
  "session-deleted"
];
var SESSION_EVENTS_IDLE_MS = 10 * 60000;
var EVENT_TYPES = new Set(GUEST_SESSION_EVENT_TYPES);
// node_modules/@openchamber/sdk/dist/service-host.js
var SERVICE_SCHEDULE_IDLE_MS = 10 * 60000;
var MENTIONS_IDLE_MS = 10 * 60000;
// node_modules/@openchamber/sdk/dist/file-editor.js
var patternExpressions = new Map;
// node_modules/@openchamber/sdk/dist/opencode-plugin.js
var RESERVED_OPTION_KEYS = new Set(["prototype", "constructor"]);
// node_modules/@openchamber/sdk/dist/contract.js
var GUEST_FILE_STAT_KINDS = ["file", "directory", "other", "missing"];
var GUEST_GENERATE_LATE_KEEP_MS = 60 * 60000;
var HOST_REQUEST_ERROR_CODES = [
  "HOST_UNAVAILABLE",
  "HOST_TIMEOUT",
  "HOST_REJECTED",
  "DISCONNECTED",
  "DISABLED",
  "BAD_PATH",
  "NO_INTEGRATION",
  "NO_SERVICE",
  "SERVICE_FAILED",
  "REQUEST_FAILED",
  "RESPONSE_TOO_LARGE",
  "NO_SESSION",
  "SESSION_BUSY",
  "NOT_GRANTED",
  "NO_DIRECTORY",
  "NOT_FOUND",
  "FILE_TOO_LARGE",
  "DENIED",
  "NO_MODEL",
  "MODEL_FAILED",
  "TOO_MANY_NOTIFICATIONS",
  "UNSUPPORTED"
];
var SERVICE_STATUS_VALUES = ["stopped", "starting", "ready", "failed"];
var hostRequestErrorCodeSet = new Set(HOST_REQUEST_ERROR_CODES);
var serviceStatusSet = new Set(SERVICE_STATUS_VALUES);
var fileStatKindSet = new Set(GUEST_FILE_STAT_KINDS);
var HOST_PUSH_TYPES = new Set([
  "workspace",
  "shells",
  "knowledge",
  "workflow-runs",
  "ready",
  "directory",
  "session",
  "connection",
  "settings",
  "opencode-plugin-options",
  "session-lifecycle",
  "item",
  "resolve",
  "action",
  "service-event",
  "status-control-event",
  "popover-closed",
  "file-open",
  "file-snapshot",
  "file-saved",
  "generate-late",
  "microphone-audio",
  "microphone-ended"
]);
// node_modules/@openchamber/sdk/dist/service-providers.js
var BROWSER_CONTROL_ACTIONS = [
  "browser.open",
  "browser.snapshot",
  "browser.click",
  "browser.type",
  "browser.select",
  "browser.scroll",
  "browser.back",
  "browser.forward",
  "browser.inspect",
  "browser.capture",
  "browser.resize",
  "browser.close"
];
var BROWSER_PROVIDER_IDLE_MS = 10 * 60000;
var CONTROL_ACTIONS = new Set(BROWSER_CONTROL_ACTIONS);
var SOURCE_CONTROL_PROVIDER_IDLE_MS = 10 * 60000;
var NOTIFICATIONS_PROVIDER_IDLE_MS = 10 * 60000;
var TRACKER_PROVIDER_IDLE_MS = 10 * 60000;
var QUOTA_PROVIDER_PATH = "/quota";
var QUOTA_PROVIDER_WIRE_VERSION = 1;
var QUOTA_PROVIDER_METHODS = ["usage.read"];
var QUOTA_PROVIDER_IDLE_MS = 10 * 60000;
var isQuotaProviderMethod = (value) => QUOTA_PROVIDER_METHODS.some((method) => method === value);
var readQuotaProviderRequest = (body) => {
  let wire;
  try {
    const parsed = JSON.parse(body);
    if (Object(parsed) !== parsed || parsed === null)
      return null;
    wire = parsed;
  } catch {
    return null;
  }
  const { v, requestId, method, provider, input } = wire;
  if (v !== QUOTA_PROVIDER_WIRE_VERSION)
    return null;
  if (String(requestId) !== requestId || requestId.length === 0)
    return null;
  if (String(provider) !== provider || provider.length === 0)
    return null;
  if (String(method) !== method || !isQuotaProviderMethod(method))
    return null;
  if (Object(input) !== input || input === null || input === undefined || Array.isArray(input))
    return null;
  const { credentials } = input;
  if (Object(credentials) !== credentials || credentials === null || Array.isArray(credentials))
    return null;
  if (Object.values(Object(credentials)).some((credential) => Object(credential) !== credential || credential === null || Array.isArray(credential)))
    return null;
  return { v: QUOTA_PROVIDER_WIRE_VERSION, requestId, method, provider, input: { credentials } };
};
// node_modules/@openchamber/sdk/dist/service-surface.js
var SURFACE_CONTROLLERS = ["none", "agent", "user"];
var CONTROLLERS = new Set(SURFACE_CONTROLLERS);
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
function localNoon(date) {
  if (!isCalendarDate(date))
    return null;
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  return new Date(year, month - 1, day, 12, 0, 0).getTime();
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

// service/provider.ts
function buildQuotaData(quota, daysLeft) {
  const windows = {};
  if (quota.credits) {
    windows[creditsLabel(quota.credits)] = { usedPercent: usedPercent(quota.credits) };
  }
  if (quota.resetAt !== null) {
    windows.Resets = {
      usedPercent: null,
      resetAt: quota.resetAt,
      ...daysLeft !== null ? { valueLabel: daysLeftText(daysLeft) } : {}
    };
  }
  if (quota.overage) {
    windows[overagesLabel(quota.overage)] = {
      usedPercent: null,
      valueLabel: quota.overage.enabled ? "Enabled" : "Disabled"
    };
  }
  return {
    ok: true,
    configured: true,
    planLabel: quota.plan,
    usage: { windows }
  };
}
function quotaErrorData(message) {
  return { ok: false, configured: true, error: message, usage: null };
}
function formatCredits(value) {
  return value.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}
function usedPercent(credits) {
  if (credits.limit <= 0)
    return credits.used > 0 ? 100 : 0;
  return Math.max(0, credits.used / credits.limit * 100);
}
function daysLeftText(days) {
  if (days <= 0)
    return "today";
  return days === 1 ? "in 1 day" : `in ${days} days`;
}
function creditsLabel(credits) {
  return `Credits ${formatCredits(credits.used)} of ${formatCredits(credits.limit)}`;
}
function overagesLabel(overage) {
  if (!overage.enabled)
    return "Overages";
  const parts = [];
  if (overage.cap !== undefined)
    parts.push(`cap ${formatCredits(overage.cap)}`);
  if (overage.rate !== undefined)
    parts.push(`$${overage.rate}/credit`);
  return parts.length > 0 ? `Overages · ${parts.join(" · ")}` : "Overages";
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
    resetAt: reset !== null ? reset * 1000 : null,
    overage,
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
    throw new UsageError("kiro_cli_missing", "Install kiro-cli, then sign in.");
  }
  const output = stripAnsi(`${result.stdout}
${result.stderr}`);
  if (result.timedOut)
    throw new UsageError("upstream_error", "The Kiro CLI timed out.");
  const parsed = parseUsageText(output);
  if (parsed)
    return parsed;
  if (LOGIN_HINT.test(output)) {
    throw new UsageError("login_required", "Kiro login expired — run kiro-cli login.");
  }
  if (result.code !== 0) {
    console.error("[kiro-usage] kiro-cli exited with", result.code, output.slice(0, 500));
    throw new UsageError("upstream_error", "The Kiro CLI could not report usage.");
  }
  throw new UsageError("unsupported_response", "Kiro's usage format isn't recognised.");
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
  const resetDate = date && isCalendarDate(date) ? date : null;
  const plan = parts[1] || "Kiro";
  const overageState = /Overages?:\s*(\w+)/i.exec(output)?.[1]?.toLowerCase();
  return {
    plan,
    credits: { used, limit },
    resetDate,
    resetAt: resetDate ? localNoon(resetDate) : null,
    overage: overageState ? { enabled: overageState === "enabled" } : null,
    source: "cli"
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
      return api.quota;
    if (api.kind === "unreachable") {
      throw new UsageError("unreachable", "Can't reach Kiro's usage service.");
    }
  }
  return readFromCli(deps.runCli);
}

// service/app.ts
var MAX_BODY_BYTES = 64 * 1024;
var error = (status, code, message) => ({
  status,
  body: { error: { code, message } }
});
var envelopeError = (httpStatus, code, message, status = httpStatus) => ({
  status: httpStatus,
  body: { ok: false, error: { message, status, code } }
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
      send(response, isQuotaPath(request) ? envelopeError(200, "UPSTREAM_ERROR", "The service could not complete the request.", 502) : error(502, "upstream_error", "The service could not complete the request."));
    });
  };
}
async function handle(deps, readQuota, request) {
  const url = new URL(request.url ?? "/", "http://localhost");
  const quotaPath = url.pathname === QUOTA_PROVIDER_PATH;
  if (request.headers.authorization !== `Bearer ${deps.token}`) {
    return quotaPath ? envelopeError(401, "UNAUTHORIZED", "Missing or invalid bearer token.") : error(401, "unauthorized", "Missing or invalid bearer token.");
  }
  if (request.method === "POST" && quotaPath)
    return handleQuota(deps, readQuota, request);
  if (request.method === "GET" && url.pathname === "/health")
    return { status: 200, body: { ok: true } };
  return error(404, "not_found", "Not found.");
}
async function handleQuota(deps, readQuota, request) {
  const raw = await readRequestBody(request);
  if (raw === null)
    return envelopeError(400, "BAD_REQUEST", "The request body could not be read.");
  if (!readQuotaProviderRequest(raw)) {
    return envelopeError(400, "BAD_REQUEST", "The request is not a valid usage.read call.");
  }
  try {
    const quota = await readQuota();
    const today = localDate(deps.now(), deps.timeZone ?? "UTC");
    const daysLeft = quota.resetDate ? Math.max(0, daysBetween(today, quota.resetDate)) : null;
    return { status: 200, body: { ok: true, data: buildQuotaData(quota, daysLeft) } };
  } catch (cause) {
    if (cause instanceof UsageError) {
      return { status: 200, body: { ok: true, data: quotaErrorData(cause.message) } };
    }
    throw cause;
  }
}
async function readRequestBody(request) {
  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of request) {
      const buffer = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
      size += buffer.length;
      if (size > MAX_BODY_BYTES)
        return null;
      chunks.push(buffer);
    }
  } catch {
    return null;
  }
  return Buffer.concat(chunks).toString("utf8");
}
function isQuotaPath(request) {
  try {
    return new URL(request.url ?? "/", "http://localhost").pathname === QUOTA_PROVIDER_PATH;
  } catch {
    return false;
  }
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
