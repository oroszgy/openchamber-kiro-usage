# What `kiro-cli chat --no-interactive "/usage"` does when signed out or expired

Type: research
Status: resolved
Blocked by: —

## Question

When the Kiro CLI is signed out, its token is expired but refreshable, or the
refresh token is dead, what does `kiro-cli chat --no-interactive "/usage"` print
(stdout vs stderr), and what exit code does it return? Does it try to open a
browser or prompt (and hang) in `--no-interactive` mode? Use Kiro's documentation,
the CLI's `--help`, and public issues; do **not** sign the user out. The service
currently treats text matching `not logged in|kiro-cli login|please log in|login
required` as `login_required`, a non-zero exit with other text as `upstream_error`,
and kills the process after 20 s.

Answer with the observed or documented output, whether a hang is possible, and
whether the matching pattern should change.

## Answer

Method: kiro-cli 3.9.0. I ran the CLI with `env -i`, `HOME` and `XDG_*` pointed at an empty directory under `/tmp/opencode`, stdin from `/dev/null` and a 30 s timeout. The real `~/.local/share/kiro-cli` was not touched and nobody was signed out.

### Observed (command evidence)

1. **Signed out** (empty profile dir, no `KIRO_API_KEY`):
   `kiro-cli chat --no-interactive "/usage"` exited **1** right away.
   - stdout: empty.
   - stderr: `Not logged in. Set the KIRO_API_KEY environment variable or run \`kiro-cli login\` first.` followed by `Not logged in`.
   - It opened no browser and showed no prompt. It did not hang.
   - `kiro-cli whoami` in the same environment printed `Not logged in` and exited 1.
2. **Dead or invalid credential** (the same empty profile with `KIRO_API_KEY=ksk_invalid`):
   - Exit code **0**, not non-zero.
   - stdout: `Failed to retrieve usage information: AccessDeniedError [AccessDeniedException]: Invalid token`.
   - stderr: empty.
   - The command took **about 27.7 s** wall-clock (the harness measured the whole shell call), which is longer than the service's 20 s kill.
3. **Logged-in whoami**, for comparison: `Logged in with IAM Identity Center (...)`, exit 0.

### Documented

- Authentication precedence is: stored browser login, then `KIRO_API_KEY`, then no credentials, where "CLI prompts you to sign in". https://kiro.dev/docs/getting-started/authentication/
- Exit codes: 0 is success and 1 is "general failure (auth error, invalid args, operation failed)". Other codes are 3 (MCP startup) and 4 (agent or mode not found). https://kiro.dev/docs/reference/exit-codes/
- Headless mode runs with a stored login or `KIRO_API_KEY`. https://kiro.dev/docs/cli/headless/
- Public issues report that a headless run with no usable auth can try to open a browser. Issue #5938 (CLI 1.26.2, CI, `--no-interactive`) printed `Opening auth portal and logging in... error: OAuth error: Failed to open browser` and failed. Issue #9103 asks that an expired login "shouldn't just hang". Issue #7929 shows an auth failure in `--no-interactive` printing cursor escape codes (`25l`/`25h`) around the message. These are older versions or other platforms. https://github.com/kirodotdev/Kiro/issues/5938, /9103, /7929

### Not observed (needs a real expired login; I did not do it)

- **Expired but refreshable token.** From the CLI's design (the ADR assumes this), the CLI refreshes the token itself and `/usage` then succeeds. I could not confirm this without expiring the real login.
- **Dead refresh token.** Output and exit code are unverified. It is most likely the same "Not logged in" or an auth error as above. The #9103 report suggests it could instead try an interactive or browser login in some versions.

### Inference

- **Hang risk is low but not zero.** In 3.9.0 the signed-out path fails fast. Older versions (#5938) tried to open a browser. The service already guards this with a 20 s kill and has no TTY. The invalid-token run (observation 2) took about 28 s, so a slow upstream failure can reach or pass the 20 s limit. In that case the service kills the process and reports `upstream_error`, not `login_required`.
- **Current regex.** `not logged in|kiro-cli login|please log ?in|login required` matches the observed signed-out text (`Not logged in`, `kiro-cli login`). It is checked before the exit code, so the exit 1 case is handled correctly.
- **Gap: exit 0 with an error message.** Observation 2 returned exit 0 with `AccessDeniedError ... Invalid token`. The regex does not match it, the exit code is 0, and `parseUsageText` returns null, so it becomes `unsupported_response`. A user would see "output not recognised", not "sign in again".

### Recommendation

1. Keep the existing pattern and the "check the pattern before the exit code" order.
2. Extend `LOGIN_HINT` to also match `invalid token|AccessDenied(Exception|Error)?|expired|unauthori[sz]ed|authentication failed|KIRO_API_KEY`. Output with those words and no credits line should map to `login_required`. Keep it anchored to the absence of a parsed credits line, which is already how it works.
3. Treat a timeout (kill at 20 s) as `upstream_error` with a retryable hint. Do not map it to `login_required`. Consider raising the timeout to about 30 s, since the observed invalid-token path took about 28 s. stdin is already closed (`child.stdin?.end()` in `service/main.ts`). The child inherits `process.env`, so consider dropping `BROWSER` and `DISPLAY` from its env so no browser can open on older CLIs.
4. Add test fixtures for the three recorded outputs: signed out (exit 1, stderr), invalid token (exit 0, stdout), and a normal usage text.
5. Revisit once a real expired-token session is available. Do not sign the user out to get it; record the output when it happens naturally.
