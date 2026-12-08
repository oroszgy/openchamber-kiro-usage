# Map: Kiro usage in OpenChamber

Label: `wayfinder:map`

## Destination

A published, installable OpenChamber extension (`openchamber-kiro-usage`) whose
**Kiro Usage** Work Status section shows the account quota reliably — including
when the login is expired or missing — with accurate install, security and
release documentation. Reaching it means every decision below is closed and v0.1.0
can be tagged and released.

**Reached 2026-12-08:** v0.1.0 is public at
<https://github.com/oroszgy/openchamber-kiro-usage/releases/tag/v0.1.0>, with the
runtime zip attached and the hero pair in `docs/images/`.

## Notes

- Domain: `GLOSSARY.md`, `docs/adr/`. Reference extension:
  `../github/openchamber-litellm-usage` (same stack and layout).
- v0.1.0 is built and passes `bun run check` (see the "Built" entries below).
  This map is about what is still foggy, not whether to build it.
- `origin` is `https://github.com/oroszgy/openchamber-kiro-usage`, created at the
  v0.1.0 release. The tracker is local markdown (`docs/agents/issue-tracker.md`).
- Research tickets are answered in their issue file; subagents do not branch the
  shared checkout.
- Never sign the user out of `kiro-cli` to test states; use docs, fakes and
  recorded output instead.

## Decisions so far

Charted with the user before the map existed (not tickets; recorded in the ADRs):

- **Scope: account quota only** — plan, credits, reset, overages, organization
  notice; no per-session credits. See [ADR-0003](../../docs/adr/0003-account-quota-only.md).
- **Data source: hybrid** — read the CLI token read-only, call `GetUsageLimits`,
  fall back to `kiro-cli chat --no-interactive "/usage"` on missing/expired token
  or 401/403; cache ~60 s; never write or refresh the token. See
  [ADR-0001](../../docs/adr/0001-hybrid-api-then-cli-fallback.md) and
  [ADR-0002](../../docs/adr/0002-read-the-cli-token-read-only.md).
- **Stack and layout: same as `openchamber-litellm-usage`** — Bun 1.4,
  `@openchamber/sdk` 2.1.1, bun:test, committed bundles, `contributes.panel`
  (identity only) + `statusSection` + host `service` with `permissions.exec:
  ["kiro-cli"]`.
- **Built: v0.1.0** — service (auth, API, CLI fallback, dates, cache), section
  (view-model + frame), wire types, 61 tests, bundles; verified against the real
  account over both the API and the CLI path.

Closed tickets:

- [Expired-login and signed-out states: wording and behaviour](issues/04-expired-and-signed-out-states.md):
  five one-row failure lines (signed-out and dead refresh share one), last figures
  plus a cause-aware line and Retry on a failed refresh, spinner-only loading, CLI
  12 s / one 5 s API budget inside the host's 20 s deadline, extended login
  pattern and `BROWSER`/`DISPLAY` scrubbed from the child.
- [Organization notice policy across the two sources](issues/05-organization-notice-policy.md):
  the notice is derived from the login kind (`start_url` → IAM Identity Center) on
  both sources, the CLI text only when the kind is unknown; a known kind beats the
  CLI line; wording “Signed in through your organization.”
- [Security wording for README, install approval and ADR-0002](issues/06-security-wording.md):
  `exec: ["kiro-cli"]` stays as the only, advisory service declaration; README
  names the database path and both Kiro hosts but not internal keys, keeps the
  `management` alternate as deliberate, and drops the email claim; a “Before you
  approve” paragraph covers install; the approval dialog is authoritative; no
  manifest change.
- [Release mechanics: remote, install URL, tags and CI](issues/07-release-mechanics.md):
  public `oroszgy/openchamber-kiro-usage`, pushed at release; 04/05 fold into
  v0.1.0; annotated `vX.Y.Z` whose first line titles a GitHub Release whose body is
  the CHANGELOG section plus an install footer; `release.yml` re-checks the tag,
  guards tag == version == CHANGELOG head and attaches a slim runtime zip; the
  README installs from the repo URL (`#v0.1.0` to pin); metadata mirrors the
  sibling; a light/dark hero pair precedes the tag; no list submission,
  announcement or branch protection yet. The tag waits on the 04/05
  implementation and the screenshots.

Cleared without a ticket:

- **Compatibility drift — revisited once the research landed.** ADR-0001 already
  makes the API canonical whenever it answers, and the CLI answers only when the
  API cannot, so one read carries one figure and it is the newest available; a
  changed response shape on either side lands in the unrecognised state from
  [Expired-login and signed-out states: wording and behaviour](issues/04-expired-and-signed-out-states.md).
  The 23.43 vs 25.52 gap was never compared at the same moment, so it is not a
  standing disagreement to arbitrate.

## Not yet specified

- **Other platforms.** macOS/Windows database locations for the CLI.
- **Per-service file and network declaration.** `apiVersion: 1` can declare only
  `exec`/`sockets` for a service; if OpenChamber adds a way to declare the files
  and hosts a service uses, revisit the README and ADR-0002.
- **README polish beyond the launch hero screenshots**, once the section is seen
  in a real OpenChamber.

## Out of scope

- Per-session or per-model credit spend ([ADR-0003](../../docs/adr/0003-account-quota-only.md)).
- Refreshing the Kiro token ourselves ([ADR-0002](../../docs/adr/0002-read-the-cli-token-read-only.md)).
