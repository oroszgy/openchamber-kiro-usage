# <picture><source media="(prefers-color-scheme: dark)" srcset="icon-dark.svg"><img src="icon.svg" alt="" width="32" height="32"></picture> Kiro Usage for OpenChamber

An [OpenChamber](https://openchamber.dev) extension that adds your
[Kiro](https://kiro.dev) plan's credit quota to OpenChamber's native **Usage**
section inside the chat's **Work Status** panel — and to the Usage settings
page, desktop tray and phone view. It is a native quota provider, not a
separate section: one provider group called **Kiro Usage**, no rail panel, no
toolbar icon.

<!-- Screenshots in docs/images show the pre-0.2 separate section. Recapture them
against the native Usage provider after verifying the new build in OpenChamber. -->

## Features

- **Credits** — used of the plan's allowance and the percentage, e.g.
  `Credits 709.6 of 1,000  71%`. The value turns warning at 50 % and error at
  80 %, matching OpenChamber's built-in Usage rows.
- **Resets** — the native reset date tag beside the label and the days left as
  the value.
- **Overages** — `Disabled`, or `Enabled` with the cap and per-credit rate in
  the row label.
- **Plan** — sent as the provider's plan label; OpenChamber shows it in
  Settings → Usage, the mobile view and the all-accounts view. The compact
  Work Status provider row has no plan slot, so it is not shown there.
- **Zero configuration** — it uses the login the Kiro CLI already holds.
- **Read-only** — it never writes to Kiro or to the CLI's data.

> **Account quota only.** The provider shows the account's quota. Per-session or
> per-model credit spend is not shown ([ADR-0003](docs/adr/0003-account-quota-only.md)).
> The organization notice from 0.1.0 is omitted: native quota provider rows have
> no note row ([ADR-0004](docs/adr/0004-native-usage-quota-provider.md)).

## Requirements

- OpenChamber **2.7 or newer** (the quota provider role; 0.1.0 required 2.0).
- The [Kiro CLI](https://kiro.dev/cli/) installed and signed in (`kiro-cli login`).

## Install

In OpenChamber, open **Settings → Extensions**, paste this repository's URL into
**Folder, ZIP, or URL**, and choose **Add**:

```
https://github.com/oroszgy/openchamber-kiro-usage
```

Approve the extension and **allow its local service**. **Kiro Usage** then
appears as a provider inside the native **Usage** section of Work Status, and in
the other native usage surfaces. Installed from a git URL, the extension updates
itself: when the version bumps, the card offers **Update**. Add a release tag to
the URL to pin one, for example `#v0.2.0`, or install the zip attached to a
[release](https://github.com/oroszgy/openchamber-kiro-usage/releases).

**Before you approve.** Approval grants the extension's local service. The dialog
lists `kiro-cli` and warns that the list is advisory; the service runs with your
user's access. It will run `kiro-cli` only for the fallback, read
`~/.local/share/kiro-cli/data.sqlite3` read-only, and send the CLI's access token
to Kiro's usage endpoints only. The manifest requests no OpenCode provider
credentials (`contributes.quota.providers` is empty). See [Security](#security).

The built service (`service/main.js`) ships in the repository, because
OpenChamber never compiles an extension.

## How it reads your quota

1. The service opens the Kiro CLI's database
   (`~/.local/share/kiro-cli/data.sqlite3`)
   **read-only** and takes the access token and the selected profile.
2. It calls Kiro's `GetUsageLimits` for that profile. The endpoint region comes
   from the profile ARN: `q.<region>.amazonaws.com`, then
   `management.<region>.kiro.dev`.
3. If there is no usable login, the token is expired, or Kiro answers 401/403 (or
   in a shape the extension does not recognise), it runs
   `kiro-cli chat --no-interactive "/usage"` and parses the text instead. The CLI
   refreshes its own login when it runs.
4. A good read is cached for about 60 seconds; a failure for 5.

OpenChamber asks the service for usage (`POST /quota`, the quota provider
contract) whenever it refreshes the Usage section or page. The service answers
with the native window rows and `planLabel`. Errors are reported on the
provider with the same one-line copy, and the Usage section's own refresh button
re-reads.

See [ADR-0001](docs/adr/0001-hybrid-api-then-cli-fallback.md) and
[ADR-0004](docs/adr/0004-native-usage-quota-provider.md).

If you are signed out, the provider line says so and tells you to run
`kiro-cli login`.

## Security

- **One process, your login.** The local service reads the Kiro CLI's login
  database (`~/.local/share/kiro-cli/data.sqlite3`) read-only, uses the access
  token and profile for one usage request, and closes it. It never writes the
  file and never refreshes the token — the CLI owns refresh
  ([ADR-0002](docs/adr/0002-read-the-cli-token-read-only.md)).
- **The token stays with the service, not the host UI.** The local service never
  returns the token; the quota answer carries normalised figures only.
- **Network.** The service sends the token only to Kiro's usage endpoints:
  `q.<region>.amazonaws.com`, then `management.<region>.kiro.dev` as the
  alternate. The region comes from the profile ARN. The CLI fallback makes its
  own requests when the extension runs it.
- **The approval dialog is authoritative.** It lists the one command the service
  may run, `kiro-cli`, and says that permission lists are advisory: an approved
  service runs with your user's access and is not confined by them. The manifest
  cannot declare a service's file or network access, so the points above state
  those in words.
- **It reads another application's credential at rest.** Any process running as
  you can already read that file, so this does not widen the local trust
  boundary — but it does mean a second program now reads it.
- **The service is local.** It binds loopback and requires the host-issued bearer
  on every route, including `/health` and `/quota`.

## Limitations

- **Account-wide.** The same figures show in every project.
- **Work Status row labels.** The provider group is always headed **Kiro Usage**
  (the manifest name), and the Credits and Overages labels are English text
  built for the row (for example `Credits 709.6 of 1,000` and
  `Overages · cap 10,000 · $0.04/credit`); they are not translated.
- **No plan row in Work Status.** The compact provider row has no plan slot;
  plan shows where OpenChamber renders `planLabel` (Settings → Usage, mobile,
  all-accounts).
- **No organization notice.** Native quota provider groups have no note row.
- **Linux/macOS path.** The CLI database is looked up under `~/.local/share`. OpenChamber
  does not pass `XDG_DATA_HOME` to the service, so a relocated database falls back to the
  CLI. `kiro-cli` must be on the PATH OpenChamber was launched with.
- **Read on demand.** The host refreshes Usage while it is shown (the Usage page
  every three minutes); the extension keeps no timer.

## Development

Requires **[Bun](https://bun.sh) ≥ 1.4**, pinned in `packageManager` because the
committed bundle comes from Bun's bundler.

```sh
bun install
bun run build    # regenerates the committed service/main.js
bun run check    # typecheck + build + tests
bun test
```

The local service is a **long-lived process**: after a change under `service/`,
rebuild and disable and re-enable the extension (or restart OpenChamber).

## License

[MIT](LICENSE) © 2026 György Orosz.
