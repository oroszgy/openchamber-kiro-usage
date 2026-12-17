# 4. Contribute Kiro Usage as a native Usage quota provider

- **Status**: Accepted
- **Date**: 2026-12-17

## Context

0.1.0 drew its own Work Status section frame (`contributes.statusSection`),
styled to look like OpenChamber's native Usage section but living below it as a
separate section. OpenChamber 2.7.0 added the quota provider role:
`contributes.quota: { providers: [] }` with `service.provides: ["quota"]` lets an
extension report usage that the host renders as a native provider group inside
the Usage section, and in the Usage settings page, mobile view and desktop tray.

The host contract has limits we had to design around:

- The provider group name is the manifest's static `panel.name`; there is no
  per-response display name override, so a dynamic `Kiro · PRO` header is not
  possible.
- `planLabel` is accepted in the quota answer but is not rendered in the compact
  Work Status provider group; OpenChamber shows it in Settings → Usage, mobile
  and the all-accounts view.
- Provider rows are quota windows whose key is a label and whose value comes from
  `usedPercent`, `valueLabel` or a formatted count/spend. There is no arbitrary
  rich row, note row, Retry button or custom loading/stale state inside a
  provider group.
- A reset date can be supplied as `resetAt`, and the host formats it as its
  native reset tag (absolute or relative per the user's Usage settings).

## Decision

- **Become a quota provider.** Declare `contributes.quota: { providers: [] }` and
  `service.provides: ["quota"]`, raise `engines.openchamber` to `>=2.7.0`
  (verified feature floor), upgrade `@openchamber/sdk` to `2.10.2` and remove
  `contributes.statusSection`, the `status/` frame and its bundle. The service
  answers `POST /quota` (`usage.read`) with the OpenChamber quota envelope; the
  old `GET /usage` route is removed.
- **Rows in Work Status:** Credits (key `Credits <used> of <allowance>`, value
  from `usedPercent`, native 50 % / 80 % tones), Resets (key `Resets`, `resetAt`
  from the API's reset instant or local noon for the CLI's calendar date, value
  `in N days` / `today`), and Overages (key `Overages`, or
  `Overages · cap <cap> · $<rate>/credit` when enabled with those figures, value
  `Disabled` or `Enabled`).
- **No Plan row in Work Status.** `planLabel` carries the plan to the native
  surfaces that render it.
- **No organization notice.** Native provider rows have no note row, so the
  notice is omitted and the service stops reading the token's `start_url`; the
  login-kind classification is removed.
- **Native errors and refresh.** Expected Kiro failures answer HTTP 200 with the
  envelope's `ok: true` and the provider result `ok: false` carrying the existing
  cause-aware one-line copy; the host renders it beside **Kiro Usage**. The Usage
  section's refresh button drives reads; the custom spinner, stale line and Retry
  button are removed. Unexpected errors log locally and return an envelope-level
  `ok: false` with a generic sentence.
- **Icon.** Use a monochrome rounded-badge Kiro mark derived from the official
  `kiro.dev/icon.svg` for `icon.svg`/`icon-dark.svg`; the host tints package SVG
  icons as masks in both themes.
- **Docs and release.** Record this in ADR-0004, update `GLOSSARY.md` (Usage
  section, quota provider; drop organization notice/login terms), README,
  AGENTS/CODING_STANDARDS and the release workflow, and land it in the 0.2.0
  release commit with regenerated `service/main.js`. README screenshots remain
  the 0.1.0 separate section until recaptured against the native provider.

## Consequences

- Kiro Usage sits inside the native Usage section and shares its collapse,
  refresh, ordering, error display and other usage surfaces; the extension no
  longer ships or serves a section frame.
- Hosts older than 2.7.0 refuse the extension as host-too-old rather than
  silently showing nothing.
- The provider group header is always **Kiro Usage**, and row labels are English
  text built by the extension (including the used/allowance and overage details),
  so they do not localise.
- The Plan row is absent from Work Status; the organization notice is gone from
  all surfaces.
- Native relative/absolute reset display applies to the Resets row; the days-left
  value repeats the relative duration when the host is set to relative reset
  display.
- The service has one host-facing route and pure window-mapping logic; README
  screenshots need recapturing after verifying the provider in OpenChamber.
