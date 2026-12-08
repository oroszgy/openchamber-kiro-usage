# <picture><source media="(prefers-color-scheme: dark)" srcset="icon-dark.svg"><img src="icon.svg" alt="" width="32" height="32"></picture> Kiro Usage for OpenChamber

An [OpenChamber](https://openchamber.dev) extension that shows your
[Kiro](https://kiro.dev) plan's credit quota inside the chat's **Work Status**
panel. One section, no rail panel, no toolbar icon.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/kiro-usage-dark.png">
  <img src="docs/images/kiro-usage-light.png" alt="The Kiro Usage section in the Work Status panel, showing the plan, credits used of the allowance, the reset date, the overage state and the organization notice." width="340">
</picture>

## Features

- **Plan** — the Kiro tier you are on, e.g. `KIRO PRO`.
- **Credits** — used of the plan's allowance and the percentage, e.g.
  `Credits 17.3 of 1,000  1.7%`. The value turns warning at 50 % and error at 80 %,
  like OpenChamber's own Usage section.
- **Resets** — the date the allowance renews and the days left.
- **Overages** — `Disabled`, or `Enabled` with the cap and per-credit rate.
- **Organization notice** — shown when you sign in through your organization
  (IAM Identity Center).
- **Zero configuration** — it uses the login the Kiro CLI already holds.
- **Read-only** — it never writes to Kiro or to the CLI's data.

> **Account quota only.** The section shows the account's quota. Per-session or
> per-model credit spend is not shown ([ADR-0003](docs/adr/0003-account-quota-only.md)).

## Requirements

- OpenChamber **2.0 or newer**.
- The [Kiro CLI](https://kiro.dev/cli/) installed and signed in (`kiro-cli login`).

## Install

In OpenChamber, open **Settings → Extensions**, paste this repository's URL into
**Folder, ZIP, or URL**, and choose **Add**:

```
https://github.com/oroszgy/openchamber-kiro-usage
```

Approve the extension and **allow its local service**. A **Kiro Usage** section
then joins Work Status. Installed from a git URL, the extension updates itself:
when the version bumps, the card offers **Update**. Add a release tag to the URL
to pin one, for example `#v0.1.0`, or install the zip attached to a
[release](https://github.com/oroszgy/openchamber-kiro-usage/releases).

**Before you approve.** Approval grants the extension's local service. The dialog
lists `kiro-cli` and warns that the list is advisory; the service runs with your
user's access. It will run `kiro-cli` only for the fallback, read
`~/.local/share/kiro-cli/data.sqlite3` read-only, and send the CLI's access token
to Kiro's usage endpoints only. See [Security](#security).

The built bundles (`status/main.js`, `service/main.js`) ship in the repository,
because OpenChamber never compiles an extension.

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
4. A good read is cached for about 60 seconds.

See [ADR-0001](docs/adr/0001-hybrid-api-then-cli-fallback.md).

If you are signed out, the section says so and tells you to run `kiro-cli login`.

## Security

- **One process, your login.** The local service reads the Kiro CLI's login
  database (`~/.local/share/kiro-cli/data.sqlite3`) read-only, uses the access
  token and profile for one usage request, and closes it. It never writes the
  file and never refreshes the token — the CLI owns refresh
  ([ADR-0002](docs/adr/0002-read-the-cli-token-read-only.md)).
- **The token stays with the service, not the page.** The sandboxed section never
  receives it; the response carries normalised figures only.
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
  on every route.

## Limitations

- **Account-wide.** The same figures show in every project.
- **Linux/macOS path.** The CLI database is looked up under `~/.local/share`. OpenChamber
  does not pass `XDG_DATA_HOME` to the service, so a relocated database falls back to the
  CLI. `kiro-cli` must be on the PATH OpenChamber was launched with.
- **Organization notice from the login kind.** The API read has no field the
  extension trusts for it, so the notice follows the login: IAM Identity Center
  shows it, Builder ID does not. With no login in the CLI's database (for example
  `KIRO_API_KEY` only), the CLI's own line decides.
- **Read on demand.** The section reads when shown and refreshes when the
  session or theme changes; there is no timer.

## Development

Requires **[Bun](https://bun.sh) ≥ 1.4**, pinned in `packageManager` because the
committed bundles come from Bun's bundler.

```sh
bun install
bun run build    # regenerates the committed status/main.js and service/main.js
bun run check    # typecheck + build + tests
bun test
```

The local service is a **long-lived process**: after a change under `service/`,
rebuild and disable and re-enable the extension (or restart OpenChamber).

## License

[MIT](LICENSE) © 2026 György Orosz.
