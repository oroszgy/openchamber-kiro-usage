# 1. Read the quota from Kiro's API, fall back to the CLI's `/usage`

- **Status**: Accepted
- **Date**: 2026-12-08

## Context

Kiro has no documented public usage API. Two ways to get the account's plan and
credits were verified on a real account:

- `GetUsageLimits` — `GET https://q.<region>.amazonaws.com/getUsageLimits?origin=KIRO_CLI&resourceType=CREDIT&profileArn=<arn>`
  with `Authorization: Bearer <access_token>`. Structured JSON; the alternate
  host `management.<region>.kiro.dev` answers too. The region comes from the
  profile ARN, not the sign-in region.
- `kiro-cli chat --no-interactive "/usage"` — text the CLI prints. It needs no
  token handling by us, and running it lets the CLI refresh its own login, but it
  spawns a process and its format is not a contract.

## Decision

**Hybrid.** Read the CLI's access token and profile ARN read-only from its
database, call `GetUsageLimits`, and normalise the answer. Fall back to the CLI
when the API path cannot answer: no readable login, an expired token, a 401/403,
or a body in a shape we do not recognise. A network failure does not fall back —
the CLI needs the same network. A good read is cached for about 60 seconds; a
failure for 5, so a fixed login shows up quickly without spawning the CLI on
every host push.

The manifest declares `permissions.exec: ["kiro-cli"]`; the command line is
fixed. `isEmailRequired` is sent as `false`: the extension has no use for the
account's email, and the response's identity fields are dropped in
normalisation.

## Consequences

- The common case is one HTTPS call and no process. A signed-out or expired
  login is healed by the CLI on the fallback, after which the API path works
  again.
- Two parsers to keep in step with Kiro. Both are pure and table-tested.
- The sources do not report the same things: only the API reports the overage cap
  and rate. The organization notice no longer depends on the source: no API field
  reliably means "managed by an organization", so the section derives it from the
  login kind — the CLI token's `start_url`, where anything but the public Builder
  ID URL is an IAM Identity Center login — and uses the CLI text only when there
  is no token to tell. A known login kind beats the CLI's own line, whose trigger
  is undocumented.

**Update (0.2.0, ADR-0004).** The organization notice is no longer shown: Kiro
Usage is a native quota provider inside the Usage section and the login kind is
not read. The hybrid API-then-CLI decision is unchanged.
