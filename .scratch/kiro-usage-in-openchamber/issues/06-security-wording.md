# Security wording for README, install approval and ADR-0002

Type: grilling
Status: resolved
Blocked by: 01

## Question

The extension reads another application's credential at rest, sends it to Kiro's
usage endpoints, and its declared `exec: ["kiro-cli"]` does not confine the
service. Decide: how this is worded for a user at install time and in the README;
whether the manifest `exec` declaration is accurate or misleading (the service runs
`kiro-cli` and reads a file and calls HTTPS); whether to state the exact files read
and hosts called; whether `isEmailRequired=false` should be called out; and what
the stance is on running with a token for `management.<region>.kiro.dev` as an
alternate host. Finish with the final text for README "Security" and ADR-0002
amendments.

## Answer

Decided with the user in two rounds. Facts checked rather than asked:
`GUEST_SERVICES.md:93,165` (the permission lists appear in the approval dialog,
describe intent, and do not confine the process; a service has the user's full
access and the dialog says so), `API.md:567` (a service is outside the page's
filesystem/origin limits; the manifest has no key for a service's file or network
access), and `service/auth.ts` / `service/kiro-api.ts` (file, keys, host order).

### Decisions

1. **`exec: ["kiro-cli"]` stays.** It is accurate about the one binary the
   service spawns and is the only truthful service declaration the dialog can
   show; it is not broadened (no shell is spawned) and not dropped (that would
   remove the only real disclosure). It is documented as intent, not
   confinement.
2. **README stays high-level.** It names the database path and both host
   patterns; it does **not** name the SQLite keys. They are an implementation
   detail, may drift (drift degrades to the CLI fallback), and ADR-0002 already
   records them.
3. **The `management.<region>.kiro.dev` alternate stays** and is documented as
   deliberate: Kiro-owned, region-scoped from the ARN, tried only after
   `q.<region>.amazonaws.com`, useful behind proxies. The token reaches two
   Kiro hosts, not a third party.
4. **`isEmailRequired=false` is dropped from user-facing text** and stays in
   ADR-0001 as an implementation fact. The README no longer claims "the
   account's email is not requested"; dropping identity fields already makes
   the flag's effect invisible to users.
5. **Install gains a "Before you approve" paragraph** stating what approval
   permits: run `kiro-cli` for the fallback, read the login DB read-only, send
   the access token to Kiro's usage endpoints only, run with the user's access.
6. **The approval dialog is authoritative.** Its copy is host-owned and already
   says permission lists are advisory; the README points at it rather than
   pretending to set it.
7. **No manifest change and no upstream request.** Only `exec` is declarable;
   a per-service file/network declaration does not exist in `apiVersion: 1`.

### Applied (docs-only)

`README.md` — new Install paragraph and a rewritten Security section; the email
claim is gone, the management alternate and dialog authority are explicit.
`docs/adr/0002-read-the-cli-token-read-only.md` — a new Decision bullet on
advisory declarations, and the "open map item" consequence replaced by the
host-owned-dialog consequence. No change to ADR-0001 beyond keeping its
`isEmailRequired` sentence. No code, version bump or bundle change: docs-only, as
`AGENTS.md` requires.

### Final README "Security"

> - **One process, your login.** The local service reads the Kiro CLI's login
>   database (`~/.local/share/kiro-cli/data.sqlite3`) read-only, uses the access
>   token and profile for one usage request, and closes it. It never writes the
>   file and never refreshes the token — the CLI owns refresh
>   ([ADR-0002](docs/adr/0002-read-the-cli-token-read-only.md)).
> - **The token stays with the service, not the page.** The sandboxed section never
>   receives it; the response carries normalised figures only.
> - **Network.** The service sends the token only to Kiro's usage endpoints:
>   `q.<region>.amazonaws.com`, then `management.<region>.kiro.dev` as the
>   alternate. The region comes from the profile ARN. The CLI fallback makes its
>   own requests when the extension runs it.
> - **The approval dialog is authoritative.** It lists the one command the service
>   may run, `kiro-cli`, and says that permission lists are advisory: an approved
>   service runs with your user's access and is not confined by them. The manifest
>   cannot declare a service's file or network access, so the points above state
>   those in words.
> - **It reads another application's credential at rest.** Any process running as
>   you can already read that file, so this does not widen the local trust
>   boundary — but it does mean a second program now reads it.
> - **The service is local.** It binds loopback and requires the host-issued bearer
>   on every route.

### Not done

- A per-service file/network declaration upstream: no key exists, so nothing to
  implement here. Raise it with OpenChamber only if the manifest gains one.
