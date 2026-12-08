# 2. Read the CLI's token read-only; the CLI owns refresh

- **Status**: Accepted
- **Date**: 2026-12-08

## Context

The API read needs the Kiro CLI's OIDC access token, which lives in
`~/.local/share/kiro-cli/data.sqlite3` (`auth_kv` key `kirocli:odic:token`; the
selected profile is in `state` key `api.codewhisperer.profile`). That is another
application's credential, and the same file holds the refresh token and
conversation history.

## Decision

- Open the file **read-only** (`node:sqlite`, `readOnly: true`), run two
  `SELECT`s, and close it. Never write to it.
- **Never refresh.** An expired token (or one within 30 s of expiry) is not
  renewed; the service falls back to the CLI, which refreshes its own login.
  The refresh token is never read into the result.
- **Never return the token.** It is attached to one outbound request, to a host
  built from the profile ARN's validated region (`q.<region>.amazonaws.com`, then
  `management.<region>.kiro.dev`). It is not logged, cached on disk or sent
  anywhere else. The wire response carries normalised figures only.
- **Read only what the call needs.** Besides the access token and its expiry,
  the token row supplies the login's `start_url`, which becomes a login kind
  (public Builder ID or IAM Identity Center) inside the service. The URL itself
  never leaves it, and no other field of that row is read.
- Honour `XDG_DATA_HOME`; otherwise `~/.local/share`.
- **Declarations are advisory.** `permissions.exec: ["kiro-cli"]` is the only
  service declaration the manifest can carry: it names the one binary the service
  spawns and appears in the install approval dialog. The SDK states that such
  lists describe intent and do not confine the process — a service runs with the
  user's full access — and the manifest cannot declare a service's file or
  network access. The README therefore states the file, hosts and privilege level
  in words; the dialog remains authoritative for approval.

This does not widen the local trust boundary: any process running as the user can
already read that file. The service runs with the user's full access either way;
the manifest's `exec` declaration is shown at install but does not confine it.

## Consequences

- No token lifecycle code to get wrong, and no write that could corrupt the
  CLI's database.
- A database the CLI is mid-write on can briefly fail to open; that reads as
  "missing" and falls back to the CLI.
- A change in the CLI's table layout degrades to the CLI fallback, not to an
  error.
- User-facing wording lives in the README's **Install** and **Security** sections.
  The approval dialog's own text is host-owned, not part of this package.
