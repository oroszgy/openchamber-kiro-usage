# AGENTS.md

## What this repo is

`openchamber-kiro-usage` — an OpenChamber extension that adds a **Kiro Usage**
section to the chat's Work Status panel: the account's plan, credits used of the
plan's allowance, reset date, overage state and an organization notice. It has no
rail panel: the only surface is a status section, backed by a local service that
reads the Kiro CLI's login and asks Kiro for the account quota. The
`contributes.panel` block in `package.json` is the manifest's required identity
block (id, name, icon); it carries no `entry`, so no rail page appears.

Modelled on [`openchamber-litellm-usage`](../github/openchamber-litellm-usage) —
same stack, layout and conventions. When a convention here is unclear, look
there.

## Repo map

- `status/` — the Work Status section frame (`index.html` + `main.ts` → built
  `main.js`). Runs only while the panel is shown and the section is expanded.
  `view-model.ts` is the pure, DOM-free layer the tests drive; `app.ts` is the
  wiring + DOM.
- `service/` — the local service (`main.ts` → built `main.js`). `main.ts` is the
  thin loopback bootstrap and the two real I/O adapters; `app.ts` is
  `createService(deps)`, the seam the tests use. `auth.ts` reads the CLI's login
  read-only, `kiro-api.ts` makes and normalises the `GetUsageLimits` call,
  `kiro-cli.ts` runs and parses the `/usage` fallback, `reader.ts` is the hybrid
  read with its short cache, `dates.ts` is the pure calendar maths.
- `shared/wire.ts` — the types-only wire contract both sides import with
  `import type`, so the bundler erases it from both bundles.
- `docs/adr/` — accepted decisions; `GLOSSARY.md` — domain vocabulary;
  `docs/images/` — README screenshots.
- `.scratch/` — the local issue tracker (see below): the wayfinder map and its
  tickets.
- `CODING_STANDARDS.md` — the review-time conventions (read before reviewing).
- `package.json` — the `openchamber` manifest block is the source of truth for the
  extension's id, section, service and required capabilities (`permissions.exec:
  ["kiro-cli"]`).
- **Built bundles** (`status/main.js`, `service/main.js`) are committed so the repo
  installs directly from a URL. Regenerate with `bun run build`; never hand-edit
  them, and never commit a source change without them. CI's `check:bundles` fails
  on drift.
- **Before committing** — `bun run check` (typecheck + build + tests).

## Commits

[Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`,
`docs:`, `chore:`, `test:`, `style:`, `release:`. Do not add a git remote or push
unless the user asks.

## Versioning

A user-observable change gets a version bump and a `CHANGELOG.md` entry, landed in
one **release commit** on its feature branch, e.g.
`release: 0.2.0 — expired-login states`. Bump the minor for a feature, the patch
for a fix: OpenChamber reloads an extension when its `version` changes, so the
bump is what makes a new manifest take effect. The release commit must carry
regenerated bundles. Docs- and chore-only changes leave the version alone.

## Security posture

The service reads another application's credential (the Kiro CLI's access token)
**read-only**: it opens the SQLite file read-only, never writes, never refreshes
and never returns the token; the CLI owns refresh. See
[ADR-0002](docs/adr/0002-read-the-cli-token-read-only.md). Do not add a code path
that writes `data.sqlite3`, logs a token, or sends the token anywhere but Kiro's
usage endpoints.

## Agent skills

Skills come from <https://github.com/mattpocock/skills>. They are vendored into
`.agents/skills/` and pinned by `skills-lock.json` (both gitignored, since they
regenerate). Reinstall with:

```sh
npx skills experimental_install      # from skills-lock.json
npx skills@latest add mattpocock/skills --skill '*' -a opencode -y   # first time
```

If a skill is not discovered by the host, read `.agents/skills/<name>/SKILL.md`
and follow it directly.

### Issue tracker

Issues and specs live as local markdown files under `.scratch/` (no remote yet). See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical roles, label string equal to name: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.
