# AGENTS.md

## What this repo is

`openchamber-kiro-usage` — an OpenChamber extension that contributes Kiro as a
**native quota provider** inside OpenChamber's Usage section: in the chat's Work
Status panel, and in the Usage settings page, desktop tray and phone view. It
shows the account's plan label, credits used of the plan's allowance, reset date
and days left, and overage state. It has no rail panel and no separate Work
Status section: the `contributes.panel` block in `package.json` is the manifest's
required identity block (id, name, icon) and carries no `entry`;
`contributes.quota: { providers: [] }` with `service.provides: ["quota"]` makes
the service a quota provider, so the host draws a native **Kiro Usage** provider
group.

The 0.1.0 extension drew its own Work Status section frame; 0.2.0 replaced that
with the native quota provider. See [ADR-0004](docs/adr/0004-native-usage-quota-provider.md).

Modelled on [`openchamber-litellm-usage`](../github/openchamber-litellm-usage) —
same stack and repository conventions. That sibling is still a status-section
frame, so this repo intentionally diverges from its section code; when a
convention here is unclear, look there.

## Repo map

- `service/` — the local service (`main.ts` → built `main.js`). `main.ts` is the
  thin loopback bootstrap and the two real I/O adapters; `app.ts` is
  `createService(deps)` with the `/quota` and `/health` routes; `provider.ts` is
  the pure quota-window mapping that turns a normalised quota into the host's
  `usage.read` data; `auth.ts` reads the CLI's login read-only; `kiro-api.ts`
  makes and normalises the `GetUsageLimits` call; `kiro-cli.ts` runs and parses
  the `/usage` fallback; `reader.ts` is the hybrid read with its short cache;
  `dates.ts` is the pure calendar maths; `quota.ts` holds the internal quota
  types; `errors.ts` holds the failure codes and `UsageError`.
- `docs/adr/` — accepted decisions; `GLOSSARY.md` — domain vocabulary;
  `docs/images/` — README screenshots (still the 0.1.0 separate section, pending
  recapture against the native provider).
- `.scratch/` — the local issue tracker (see below): the wayfinder map and its
  tickets.
- `CODING_STANDARDS.md` — the review-time conventions (read before reviewing).
- `package.json` — the `openchamber` manifest block is the source of truth for the
  extension's id, native quota provider role and required capabilities
  (`permissions.exec: ["kiro-cli"]`). `engines.openchamber` is `>=2.7.0`, the
  first host with `service.provides: ["quota"]`.
- **The built bundle** (`service/main.js`) is committed so the repo installs
  directly from a URL. Regenerate with `bun run build`; never hand-edit it, and
  never commit a source change without it. CI's `check:bundles` fails on drift.
- **Before committing** — `bun run check` (typecheck + build + tests).

## Commits

[Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`,
`docs:`, `chore:`, `test:`, `style:`, `release:`. Do not add a git remote or push
unless the user asks.

## Versioning

A user-observable change gets a version bump and a `CHANGELOG.md` entry, landed in
one **release commit** on its feature branch, e.g.
`release: 0.2.0 — native Usage provider`. Bump the minor for a feature, the patch
for a fix: OpenChamber reloads an extension when its `version` changes, so the
bump is what makes a new manifest take effect. The release commit must carry
regenerated bundles. Docs- and chore-only changes leave the version alone.

## Releasing

The remote is `origin` → `https://github.com/oroszgy/openchamber-kiro-usage`. Create
it, push and tag only to release, on the user's instruction.

1. `bun run check` on a clean tree. The release commit carries the version bump,
   the `CHANGELOG.md` entry and regenerated bundles.
2. Commit `release: X.Y.Z — <title>`.
3. Annotated tag `vX.Y.Z` with the message `vX.Y.Z — <title>`: the tag's first
   line becomes the GitHub Release's title, so write it to be read there.
4. `git push origin main --follow-tags`.

The tag push runs `.github/workflows/release.yml`. It re-checks the tagged tree,
fails unless the tag equals `v` + `package.json` `version` and the CHANGELOG has
that version's section, then attaches the slim
`openchamber-kiro-usage-X.Y.Z.zip` (manifest, built service, icons, README,
licence) to a GitHub Release whose body is that CHANGELOG section plus an install
footer. If a step fails after the tag exists, re-run the workflow by hand with
the tag name; never move a published tag.

The published install URL is the repository URL; `#vX.Y.Z` pins one release, and
the Release zip is the fixed offline alternative.

## Security posture

The service reads another application's credential (the Kiro CLI's access token)
**read-only**: it opens the SQLite file read-only, never writes, never refreshes
and never returns the token; the CLI owns refresh. See
[ADR-0002](docs/adr/0002-read-the-cli-token-read-only.md). Do not add a code path
that writes `data.sqlite3`, logs a token, or sends the token anywhere but Kiro's
usage endpoints. The extension requests no OpenCode provider credentials:
`contributes.quota.providers` stays `[]`.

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
