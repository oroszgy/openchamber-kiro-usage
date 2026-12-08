# Kiro Usage

The OpenChamber extension that shows the signed-in Kiro account's plan and credit
quota inside the chat's Work Status panel: the plan, credits used of the plan's
allowance, when it resets, overage state, and whether an organization manages the
plan.

Per-session or per-model credit spend, usage history and account management are
not part of the extension (v1 scope: account quota only).

## Language

**Plan**:
The Kiro subscription tier the account is on, as Kiro names it (e.g. `KIRO PRO`).
_Avoid_: Subscription, tier

**Credits**:
Kiro's unit of consumption. The section shows credits used, never requests.
_Avoid_: Requests, invocations, tokens

**Allowance**:
The credits the plan includes per cycle (e.g. 1000). Shown as the "of" figure.
_Avoid_: Limit, quota, cap

**Credits used**:
The share of the allowance consumed in the current cycle, as a percentage; tone
turns warning at 50 % and error at 80 %.
_Avoid_: Usage, burn

**Reset date**:
The UTC calendar date the allowance renews, with the whole local days left.
_Avoid_: Renewal, expiry

**Overage**:
Credits used beyond the allowance, billed per credit. Either disabled, or enabled
with a **cap** (credits) and a **rate** (USD per credit) when the source reports
them.
_Avoid_: Overrun, extra usage

**Organization login**:
A Kiro login whose start URL is not the public Builder ID one — Kiro's IAM Identity
Center (or external IdP) sign-in, which its documentation calls "managed by an
admin". A Builder ID login is an individual login. Read from the CLI token, not
from the quota.
_Avoid_: Enterprise account, SSO (SSO is the mechanism, not the login kind)

**Organization notice**:
The line shown when the login is an **organization login**: “Signed in through your
organization.” A statement about the login, not about who pays for the plan.
_Avoid_: Managed warning, admin plan

**Quota**:
The normalised account figures the service answers with: plan, credits, reset
date, overage, organization flag and source. Distinct from the raw Kiro response.
_Avoid_: Usage response, limits

**Last figures**:
The rows from the most recent successful read, kept on screen when a refresh fails
and marked by a one-line notice plus Retry. Never silently stale.
_Avoid_: Stale data, cached figures (the cache is the service's short-lived read, not what is on screen)

**Login**:
The Kiro CLI's signed-in session, kept in its own database. The extension reads it
and never changes it.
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
Which read produced the quota: `api` or `cli`.
_Avoid_: Origin, backend
