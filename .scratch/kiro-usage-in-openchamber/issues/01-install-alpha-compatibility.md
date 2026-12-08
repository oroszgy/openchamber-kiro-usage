# Install and alpha compatibility with OpenChamber 2.x

Type: research
Status: resolved
Blocked by: —

## Question

Will the extension install and run on the OpenChamber the user actually has (a
2.x alpha)? Check, from `node_modules/@openchamber/sdk` docs and the installed
OpenChamber, and report facts:

1. Does `engines.openchamber: ">=2.0.0"` accept an alpha/prerelease host version
   (semver prerelease `2.0.0-alpha.N` is *lower* than `2.0.0`)? What does the SDK
   say about the accepted forms, and what is the installed host's version string?
2. Does the host's Node (24.x) expose `node:sqlite` `DatabaseSync` with
   `readOnly`, without a flag, for the service runtime? Is the `ExperimentalWarning`
   harmful?
3. Is `contributes.statusSection` with `height` and `setHeight` supported as used?
   Is `permissions.exec` for a service honoured/displayed as documented?
4. What is the service's environment (PATH, HOME, `XDG_DATA_HOME`)? Does
   `kiro-cli` resolve on that PATH when the user installed it to `~/.local/bin`?

Answer with the facts and a recommendation (e.g. lower the engines floor), not a
patch.

## Answer

Premise check: the installed host is **not an alpha**. It is OpenChamber **2.9.0**
(desktop AppImage, Electron 45.2.1), from the running process's crashpad
annotation `_version=2.9.0` (`ps`); `/tmp/.mount_*/` is the AppImage mount.

1. **Engines.** `node_modules/@openchamber/sdk/dist/host-version.js`:
   `OPENCHAMBER_ENGINE_PATTERN = /^(>=)?\d+\.\d+\.\d+$/` — only `X.Y.Z` or `>=X.Y.Z`
   (API.md:472, GUEST_SERVICES.md:86). `parseOpenChamberVersion` strips a leading
   `v` and everything after the first `-` or `+` (`split(/[-+]/)[0]`), so a host
   `2.0.0-alpha.N` is compared as `2.0.0` and **meets `>=2.0.0`**. No semver
   prerelease ordering is applied. A host version that does not parse fails
   closed. `>=2.0.0` is valid and accepted; 2.9.0 passes.
2. **node:sqlite.** The service runs under the app runtime
   (`process.execPath` + `ELECTRON_RUN_AS_NODE=1`; GUEST_SERVICES.md:27; confirmed in
   `~/.config/openchamber/guest-services/*.json` and `/proc/<pid>/environ`).
   That runtime reports Node **v24.22.1**. Run with it and no flags
   (`process.execArgv` empty): `require('node:sqlite').DatabaseSync` is a function,
   and `new DatabaseSync(<kiro data.sqlite3>, { readOnly: true })` opened and
   queried `sqlite_master` (16 objects). No ExperimentalWarning appeared on
   stderr in that run. If one does appear on another build it goes to the
   service's stderr only and is harmless. (Only the schema count was read; no
   token or login row was touched.)
3. **statusSection.** API.md:235 documents the object form
   `{ entry, title?, height?, defaultExpanded?, requiresProject? }`: `height` 24–320
   (default 120) is the pre-`setHeight` frame height; no `panel.entry` is needed;
   `capabilities`/`service` are allowed on a status-only package. `host.setHeight`
   (API.md:163) clamps to 24–320 and the section sizes to it. `status/app.ts` clamps
   the same way and tolerates a refusal. `permissions.exec` is "shown to the user
   in the approval dialog" but "does not confine the process" (GUEST_SERVICES.md:93);
   the README already says this. Service capability must be approved once or the
   first call gets `NO_SERVICE`. Not verified: the rendered approval dialog itself
   (no UI run).
4. **Service env.** GUEST_SERVICES.md:28: only PATH, HOME, temp, locale (+Windows
   system vars) are copied; `XDG_DATA_HOME` is **not** passed, so the service always
   sees it unset and falls back to `~/.local/share` (harmless on this machine; a
   user who relocated XDG_DATA_HOME would hit the CLI fallback). Observed live
   service env: `HOME=/home/gorosz`, and `PATH` includes `/home/gorosz/.local/bin`
   (where `which kiro-cli` resolves, `/home/gorosz/.local/bin/kiro-cli`). So
   `kiro-cli` resolves for the service. Caveat: PATH is inherited from however the
   AppImage was launched (here from the user's login shell); a launcher/autostart
   with a minimal PATH would lack `~/.local/bin`.

### Recommendation

- Keep `engines.openchamber: ">=2.0.0"`; no change needed for alpha/prerelease
  hosts, since prerelease tags are stripped. (Optionally lower to the SDK's own
  floor only if older hosts matter; the sibling litellm extension and SDK 2.1.1
  both target the 2.x line.)
- README: say `XDG_DATA_HOME` is not visible to the service, so a relocated data
  dir falls back to the CLI; and note `kiro-cli` must be on the PATH of the
  process that launched OpenChamber (not just an interactive shell).
- Optional hardening: have the service also try `$HOME/.local/bin/kiro-cli` when
  `kiro-cli` is not found on PATH.
