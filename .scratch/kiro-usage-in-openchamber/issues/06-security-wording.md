# Security wording for README, install approval and ADR-0002

Type: grilling
Status: open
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
