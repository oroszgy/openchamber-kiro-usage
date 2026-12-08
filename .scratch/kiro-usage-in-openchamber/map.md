# Map: Kiro usage in OpenChamber

Label: `wayfinder:map`

## Destination

A published, installable OpenChamber extension (`openchamber-kiro-usage`) whose
**Kiro Usage** Work Status section shows the account quota reliably — including
when the login is expired or missing — with accurate install, security and
release documentation. Reaching it means every decision below is closed and v0.1.0
can be tagged and released.

## Notes

- Domain: `GLOSSARY.md`, `docs/adr/`. Reference extension:
  `../github/openchamber-litellm-usage` (same stack and layout).
- v0.1.0 is built and passes `bun run check` (see the "Built" entries below).
  This map is about what is still foggy, not whether to build it.
- No git remote yet. The tracker is local markdown (`docs/agents/issue-tracker.md`).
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

## Not yet specified

- **Compatibility drift.** How the extension behaves as Kiro's usage response and
  the CLI's `/usage` text change, and which of the two is the canonical
  source if they disagree (the CLI showed 23.43 credits while the API had just
  shown 25.52 — likely just time, unconfirmed). Revisit after the research
  tickets land.
- **Other platforms.** macOS/Windows database locations for the CLI.
- **Screenshots and README polish** once the section is seen in a real
  OpenChamber.

## Out of scope

- Per-session or per-model credit spend ([ADR-0003](../../docs/adr/0003-account-quota-only.md)).
- Refreshing the Kiro token ourselves ([ADR-0002](../../docs/adr/0002-read-the-cli-token-read-only.md)).
