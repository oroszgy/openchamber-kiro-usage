# Release mechanics: remote, install URL, tags and CI

Type: grilling
Status: resolved
Blocked by: 01

## Question

Decide how v0.1.0 gets released: the GitHub repository name and owner, when to add
the remote (and move the tracker to GitHub Issues), the install URL form and tag
pinning (`#v0.1.0`), whether CI's `check:bundles` (Bun-version-sensitive) is
enough, release-commit and tag conventions per `AGENTS.md`, `repository`/`homepage`
/`bugs` fields in `package.json` (absent today), screenshots for the README, and
whether to announce or submit the extension anywhere.

## Answer

Decided with the user in three rounds. Facts checked rather than asked: the SDK's
`DOCUMENTATION.md:75,81–85` (git install takes an https/ssh URL, only git installs
update, by comparing `package.json` `version`; `#tag`/`#branch` pins a channel;
the zip allowlist and `{dataDir}/extensions/{id}`) and `API.md:20–47` (ship
checklist; skip `node_modules` and TypeScript sources), `openchamber.dev/extensions`
(a curated list with "Send your extension", not a marketplace), the sibling's
remote, tags, Releases and metadata, and this repo's `check.yml` (Bun pinned via
`packageManager`; a tag push runs no workflow).

### Decisions

1. **Repository: `oroszgy/openchamber-kiro-usage`, public, personal account.**
   `package.json` `name` stays `kiro-usage`: the repo is `openchamber-<name>`,
   as with `openchamber-litellm-usage`.
2. **The remote appears at release.** Creating the repo and pushing `main` plus
   `v0.1.0` is one deliberate act. `.scratch` stays committed as the decision
   record; GitHub Issues is not adopted now (after this ticket there are no open
   tickets) and is revisited when a live backlog exists.
3. **Tickets 04 and 05 fold into v0.1.0.** 0.1.0 was never published, so its
   one-row failure copy, 12 s CLI / shared 5 s API budget and login-kind notice
   belong in it. No further bump: the existing 0.1.0 CHANGELOG entry is amended in
   the release commit. The `AGENTS.md` bump rule exists to make OpenChamber reload
   a changed manifest and has nothing to trigger before the first tag.
4. **`check.yml` stays the drift gate; a new `release.yml` handles publishing.**
   `check.yml` already pins Bun from `packageManager`, so `check:bundles` is
   byte-exact. `release.yml` runs on `v*` tag pushes (and `workflow_dispatch` with
   a tag input), re-checks the tagged tree, fails unless the tag is `v` +
   `package.json` `version` and the CHANGELOG has that version's section, builds
   the zip, then creates or updates the GitHub Release.
5. **Annotated `vX.Y.Z` tag; its first line `vX.Y.Z — <title>` is the Release
   title.** The Release body is that version's CHANGELOG section followed by a
   fixed install footer (repo URL, `#vX.Y.Z` pin, zip asset name). The procedure
   is written down in `AGENTS.md` under "Releasing".
6. **The asset is a slim runtime zip**, `openchamber-kiro-usage-X.Y.Z.zip`:
   `package.json`, `status/index.html`, `status/main.js`, `service/main.js`,
   `icon.svg`, `icon-dark.svg`, `README.md`, `LICENSE`. No sources, tests,
   ADRs, `.scratch` or `node_modules`.
7. **The README's install URL is the repository URL** (git install, so the card
   offers Update), one sentence on pinning with `#v0.1.0`, and one clause
   pointing at the Release zip as the fixed alternative.
8. **Metadata mirrors the sibling.** `repository`
   (`git+https://github.com/oroszgy/openchamber-kiro-usage.git`), `homepage`
   (`…#readme`) and `bugs` (issues) in `package.json`; the repo description equals
   the package description; topics `openchamber`, `openchamber-extension`,
   `openchamber-ui`, `kiro`, `kiro-cli`, `opencode`.
9. **Commit shape: prep commits, then one release commit.** A `docs:` commit for
   the pending ticket 04–06 answers, map, `GLOSSARY.md`, ADR-0001/0002 and the
   README edits (with the screenshots); a `chore:` commit for the manifest
   metadata, `release.yml` and the `AGENTS.md` Releasing section; then
   `release: 0.1.0 — first public release` carrying the 04/05 code, the amended
   CHANGELOG entry and regenerated bundles. Only the last is user-visible.
10. **Screenshots: a light/dark hero pair before the tag.** `docs/images/`
    gains `kiro-usage-{light,dark}.png`, drawn in a real OpenChamber after the
    04/05 copy lands, and the README gets the sibling's `<picture>` hero at about
    340 px wide.
11. **No listing and no announcement at v0.1.0.** `openchamber.dev/extensions`
    is the only channel that exists and can be submitted later by email without
    any repo change.
12. **Recovery: re-run the workflow for the tag; never move a published tag.**
13. **No branch or tag protection at v0.1.0.** Single maintainer, `main` is
    checked on every push; revisit with a second contributor or a PR flow.

### Applied now (no version bump, no bundle change)

- `package.json` — `repository`, `homepage`, `bugs`.
- `README.md` — Install now gives the repository URL, the Update behaviour, the
  `#v0.1.0` pin and the Release zip; the "Before you approve" paragraph and the
  committed-bundles note are unchanged.
- `.github/workflows/release.yml` — tag guard, slim zip, Release create/update;
  verified locally that the YAML parses, the tag/CHANGELOG guard matches 0.1.0,
  the release-body extraction yields the 0.1.0 section and the zip holds exactly
  the ten runtime files.
- `AGENTS.md` — a "Releasing" section with the remote, the four release steps and
  the workflow's contract.

`bun run check` passes (61 tests) and the committed bundles are unchanged.

### What still gates the tag

1. Implement tickets 04 and 05 in code (still `managedByOrganization: boolean`,
   the old `LOGIN_HINT`, 20 s CLI budget).
2. Capture the hero screenshots from the new copy.
3. Land the three commits above, create the repo, `git push origin main
   --follow-tags`, and check the Release page and a fresh install from the URL.

### Released

Done 2026-12-08: both gates closed, the repo was created, `main` and the
annotated `v0.1.0` were pushed, and `release.yml` published
<https://github.com/oroszgy/openchamber-kiro-usage/releases/tag/v0.1.0> with
`openchamber-kiro-usage-0.1.0.zip`. The hero pair came from the running app
(light and dark), and both CI workflows passed.
