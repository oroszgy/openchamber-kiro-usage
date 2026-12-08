# Expired-login and signed-out states: wording and behaviour

Type: grilling
Status: resolved
Blocked by: 02

## Question

With the facts from "What `kiro-cli ... /usage` does when signed out", decide the
section's states and copy: signed out, expired-but-refreshable (the fallback heals
it), dead refresh token, CLI missing, API unreachable, unrecognised response. For
each: the message, whether stale figures stay on screen when a refresh fails (the
section currently keeps them), whether Retry is offered, and whether a long CLI
fallback needs a loading hint. Also decide the CLI timeout (currently 20 s).

## Answer

Decided with the user in two rounds. The first draft copy (long sentences,
second loading line after 3 s, wrapped errors) was superseded: the final copy is
one 28 px row per state, and loading is a spinner beside the existing line.

### States

Five failure lines, plus last figures on a failed refresh, plus loading. Copy is
one row each (≤ ~40 characters, so the existing single-line ellipsis never
shows); the detail the sentence dropped is carried by the state itself, not by
wrapping.

| State (wire code) | Line | Action |
|---|---|---|
| `login_required` — never signed in, or refresh dead | `Kiro login expired — run kiro-cli login.` | Retry |
| `kiro_cli_missing` | `Install kiro-cli, then sign in.` | Retry |
| `unreachable` | `Can't reach Kiro's usage service.` | Retry |
| `unsupported_response` | `Kiro's usage format isn't recognised.` | Retry |
| `upstream_error`, CLI timeout | `The Kiro CLI timed out.` | Retry |
| `upstream_error`, other | `Kiro usage couldn't be read.` | Retry |
| refresh failure, login cause | `Not signed in — last figures.` | Retry |
| refresh failure, other cause | `Couldn't refresh — last figures.` | Retry |
| loading (first load, retry) | spinner + `Loading Kiro usage…` | — |

- **Signed out and dead refresh token are one state.** They are indistinguishable
  in the CLI's answer (exit 1 `Not logged in`, or exit 0 `Invalid token`); the
  copy covers both. No guesswork state.
- **Expired-but-refreshable is not a state.** The CLI fallback refreshes the login
  while the section is still loading, so it is the loading state for a few
  seconds, then figures.
- **Host and service failures get plain copy too**, mapped from the rejected
  request rather than shown as the SDK message:
  `NOT_GRANTED` → `Approve Kiro usage in Settings.`; `NO_SERVICE` →
  `Kiro usage service isn't running.`; `SERVICE_FAILED` →
  `Kiro usage service failed to start.`; `HOST_TIMEOUT` →
  `Kiro usage took too long.`; `REQUEST_FAILED` →
  `Kiro usage service didn't answer.` Anything else →
  `Kiro usage couldn't be read.`
- The guest owns this copy, keyed by `error.code`; the service's message stays a
  fallback for an unknown code and the local log. The wire does not change — all
  five codes already exist.

### Loading

- First load and Retry show a small CSS spinner beside `Loading Kiro usage…`.
  There is **no** second-stage text line; the spinner is the progress cue for a
  CLI fallback that takes seconds.
- The spinner is pure CSS, `aria-hidden`, and becomes static under
  `prefers-reduced-motion: reduce` (the text still says what is happening).
- A background refresh while figures are on screen stays silent: no spinner, no
  blanking. Only a failure changes what is drawn (see below).

### Failed refresh

- Figures already on screen stay; the rows are not replaced and the frame does
  not blank.
- One line is appended under them — cause-aware (`Not signed in — last figures.`
  for a login failure, `Couldn't refresh — last figures.` otherwise) — with the
  Retry control. It is never silently stale.
- Retry from that state blanks to the loading row (spinner) and re-reads, the
  same as Retry from an empty error.

### Timeouts

- **CLI: 12 s** (was 20 s). **API: one 5 s deadline shared by both endpoints**, not
  5 s each — `readUsageLimits` currently gives `q.<region>` and
  `management.<region>` 10 s apiece, which with a 12 s CLI can reach 32 s. Worst
  case must stay under the host's hard 20 s per `serviceRequest`
  (`GUEST_REQUEST_TIMEOUT_MS`), so a slow read ends in the section's own copy,
  not a bare host timeout. Do not raise the CLI back to 20 s without revisiting
  that deadline.
- The observed ~28 s invalid-token CLI run cannot fit any budget under 20 s; it
  surfaced at 20 s before, it now surfaces at 12 s as
  `The Kiro CLI timed out.` with Retry. That trade is accepted.

### CLI handling (from "What `kiro-cli ... /usage` does…")

- Keep `LOGIN_HINT` checked before the exit code, and only when no credits line
  parsed. Extend it to `invalid token|AccessDenied(Exception|Error)?|expired|
  unauthori[sz]ed|authentication failed|KIRO_API_KEY` so the exit-0
  `AccessDeniedError … Invalid token` answer maps to `login_required` instead of
  `unsupported_response`.
- Drop `BROWSER` and `DISPLAY` from the child environment (keep `NO_COLOR=1`,
  stdin closed) so an older CLI cannot open a browser during a headless
  fallback.

### When implemented

`status/app.ts` maps codes to the copy and owns the spinner; `status/index.html`
gains the spinner style; `service/kiro-api.ts` gets the shared 5 s deadline and
`service/main.ts` the 12 s CLI timeout; `service/kiro-cli.ts` gets the extended pattern. Tests cover each
code's line, the stale line on a failed refresh, Retry, and the spinner only
while loading. This is user-observable: bump the version and add a CHANGELOG
entry in the release commit, with regenerated bundles (`bun run check`).

### Implementation note

The wire carries no timeout code, so `upstream_error` is the one code whose
sentence the service chooses — “The Kiro CLI timed out.” or “The Kiro CLI could
not report usage.” — and the guest shows it; every other service code uses the
guest's table, and an unknown host code stays generic rather than showing SDK
internals. A state row is one flex row, so the message and Retry share 28 px.

No ADR: the choices are reversible and carry no surprising trade-off beyond the
host deadline, which this Answer records.
