# Kiro Usage

The OpenChamber extension that contributes the signed-in Kiro account as a
native provider inside OpenChamber's **Usage section**: the plan label, credits
used of the allowance, when it resets and overage state.

Per-session or per-model credit spend, usage history and account management are
not part of the extension (v1 scope: account quota only).

## Language

**Usage section**:
OpenChamber's built-in Work Status section (and its related Usage surfaces) that
lists provider usage; Kiro Usage appears in it as a native provider group.
_Avoid_: Native usage, standard usage section (as a term for Kiro's UI)

**Quota provider**:
The host role (`service.provides: ["quota"]` with `contributes.quota`) that lets
an extension report usage as a provider group in the Usage section instead of
drawing its own Work Status section.
_Avoid_: Status section, usage plugin

**Plan**:
The Kiro subscription tier the account is on, as Kiro names it (e.g. `KIRO PRO`).
It travels as the quota answer's `planLabel`; OpenChamber shows it in Settings →
Usage, the mobile view and the all-accounts view, not as a Work Status row.
_Avoid_: Subscription, tier

**Credits**:
Kiro's unit of consumption. The provider shows credits used, never requests.
_Avoid_: Requests, invocations, tokens

**Allowance**:
The credits the plan includes per cycle (e.g. 1000). Shown as the "of" figure.
_Avoid_: Limit, quota, cap

**Credits used**:
The share of the allowance consumed in the current cycle, as a percentage; the
host's tone turns warning at 50 % and error at 80 %.
_Avoid_: Usage, burn

**Reset date**:
The UTC calendar date the allowance renews, sent as the reset instant so the host
formats its native date tag, with the whole local days left as the row's value.
_Avoid_: Renewal, expiry

**Overage**:
Credits used beyond the allowance, billed per credit. Either disabled, or enabled
with a **cap** (credits) and a **rate** (USD per credit) when the source reports
them.
_Avoid_: Overrun, extra usage

**Quota**:
The normalised account figures the service reads: plan, credits, reset date and
instant, overage and source. Distinct from the raw Kiro response.
_Avoid_: Usage response, limits

**Login**:
The Kiro CLI's signed-in session, kept in its own database. The extension reads
it and never changes it.
_Avoid_: Auth, session (a session is an OpenChamber chat)

**Access token**:
The short-lived bearer inside the login. Read-only to the extension; the CLI
refreshes it.
_Avoid_: Credential, API key

**API read**:
Fetching the quota from Kiro's `GetUsageLimits` with the access token.
_Avoid_: Fetch, direct call

**CLI fallback**:
Running `kiro-cli chat --no-interactive "/usage"` and parsing its text, used when
the API read cannot answer (no usable login, expired token, 401/403, unrecognised
body).
_Avoid_: Shell-out, scrape

**Source**:
Which read produced the quota: `api` or `cli`. The service keeps it internally;
it is not sent to the host.
_Avoid_: Origin, backend
