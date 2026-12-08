# Changelog

All notable, user-observable changes to this extension are recorded here. The
format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the
version follows [Semantic Versioning](https://semver.org/) — minor for a feature,
patch for a fix. The bump and the entry land in the same commit as the change; see
the Versioning section of `AGENTS.md`.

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
