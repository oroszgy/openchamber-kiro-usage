# 3. Show the account quota only

- **Status**: Accepted
- **Date**: 2026-12-08

## Context

Kiro reports account-level quota: plan, credits used of an allowance, a reset
date and overage settings. Per-session or per-model credit spend is a different
data source and a different feature.

## Decision

v1 shows the **account quota** only: Plan, Credits (used of allowance, percentage,
tone warning ≥ 50 % and error ≥ 80 %), Resets (date and days left), Overages
(Disabled, or cap and rate), and an organization notice. The section reads the
account, not the project, so it ignores the directory. There is no provider
picker, history or per-session figure.

## Consequences

- One small service route (`/usage`) and one wire type.
- Anything per-session needs its own source and ADR.

**Update (0.2.0, ADR-0004).** The quota remains account-only. In the native
Usage provider the Plan row and organization notice are not shown in Work Status
(Plan travels as `planLabel`); the provider rows are Credits, Resets and
Overages, and the service route is `POST /quota`.
