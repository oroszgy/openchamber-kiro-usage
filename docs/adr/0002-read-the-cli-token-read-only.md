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
- Honour `XDG_DATA_HOME`; otherwise `~/.local/share`.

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
- User-facing security wording (README, install approval) is an open map item.
