# What `kiro-cli chat --no-interactive "/usage"` does when signed out or expired

Type: research
Status: open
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
