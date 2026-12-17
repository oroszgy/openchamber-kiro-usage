# Changelog

All notable, user-observable changes to this extension are recorded here. The
format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the
version follows [Semantic Versioning](https://semver.org/) — minor for a feature,
patch for a fix. The bump and the entry land in the same commit as the change; see
the Versioning section of `AGENTS.md`.

## 0.2.1 — 2026-12-17

### Fixed

- **Provider group name.** The provider is now labelled **Kiro** instead of
  **Kiro Usage** inside the Usage section, matching the built-in providers.

## 0.2.0 — 2026-12-17

### Changed

- **Kiro Usage is now a native provider inside OpenChamber's Usage section.** It
  appears as a collapsible **Kiro Usage** provider group in the chat's Work
  Status Usage section, and in the Usage settings page, mobile view and desktop
  tray, through OpenChamber's quota provider role. Requires **OpenChamber 2.7 or
  newer**; the separate Work Status section is gone.
- **Native rows and tones.** Rows are `Credits 709.6 of 1,000` with the host's
  rounded percentage and warning/error tones, `Resets` with the host's native
  reset date tag and days left as the value, and `Overages` (`Disabled`, or
  `Enabled` with the cap and rate in the label). The plan travels as `planLabel`
  and shows where OpenChamber renders it (Settings → Usage, mobile, all-accounts).
- **Native refresh and errors.** The Usage section's refresh button re-reads the
  quota, and Kiro's cause-aware one-line errors show inline beside the provider
  name. The custom loading spinner, stale line and Retry button are removed.
- **Kiro icon.** The panel/provider icon is Kiro's rounded-badge mark in black
  and white, derived from the official `kiro.dev` icon.

### Removed

- The separate **Kiro Usage** Work Status section (iframe HTML, section script and
  its bundle); the extension now ships only its local service.
- The organization notice row: native quota provider rows have no note row, and
  the service no longer reads the login's start URL.
- The Plan row in Work Status: the compact provider row has no plan slot.

## 0.1.0 — 2026-12-08

### Added

- **Kiro Usage section** in the chat's Work Status panel, showing the account's
  plan, credits used of the plan's allowance (percentage, with the 50 % / 80 %
  warning and error tones), the reset date with days left, the overage state (or
  cap and rate) and an organization notice when you sign in through your
  organization (IAM Identity Center).
- **Clear states and Retry.** A spinner beside `Loading Kiro usage…`; one plain
  line per failure with **Retry**; a failed refresh keeps the last figures and
  adds a cause-aware line (“last figures”) rather than silently going stale.
- A local service that reads the Kiro CLI's login **read-only**, calls Kiro's
  `GetUsageLimits`, and falls back to `kiro-cli chat --no-interactive "/usage"`
  when the login is missing or expired or the API refuses the token. Reads are
  cached for about a minute. The CLI fallback is capped at 12 s and the API read
  at one 5 s deadline, so a slow read ends in the section's own copy.
