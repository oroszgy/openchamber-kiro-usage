# Expired-login and signed-out states: wording and behaviour

Type: grilling
Status: open
Blocked by: 02

## Question

With the facts from "What `kiro-cli ... /usage` does when signed out", decide the
section's states and copy: signed out, expired-but-refreshable (the fallback heals
it), dead refresh token, CLI missing, API unreachable, unrecognised response. For
each: the message, whether stale figures stay on screen when a refresh fails (the
section currently keeps them), whether Retry is offered, and whether a long CLI
fallback needs a loading hint. Also decide the CLI timeout (currently 20 s).
