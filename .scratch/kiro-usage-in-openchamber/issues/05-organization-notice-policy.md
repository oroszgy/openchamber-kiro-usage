# Organization notice policy across the two sources

Type: grilling
Status: resolved
Blocked by: 03

## Question

Only the CLI text reports the organization notice today, so it can appear and
disappear as the source switches between API and CLI. Given what the research
finds, decide: use a trusted API field, remember the flag for the process
lifetime once the CLI has said so, always show a neutral state, or drop the
notice. Update ADR-0001's consequence and the README's limitation accordingly.

## Answer

**The login kind drives the notice, with a fallback to the CLI text when the kind is unknown. The wording becomes a login claim: “Signed in through your organization.”**

### Why not the API

The research (ticket 03) found no `GetUsageLimits` field that reliably means
"organization-managed"; `subscriptionManagementTarget`, `upgradeCapability` and
`type` are all ambiguous, and `type` only encodes the tier. A false banner on an
individual account is worse than none, so no API field is used.

### The signal

The CLI's own definition, from its source (`crates/chat-cli/src/auth/consts.rs`
and `builder_id.rs`): the token's `start_url` is the public Builder ID URL
`https://view.awsapps.com/start` (or absent) → **Builder ID**, individual;
anything else → **IAM Identity Center**, the login kind Kiro's docs call
"managed by an admin". The verified account's token carries
`https://ec-broker-sso.awsapps.com/start`, so it is Identity Center. The internal
Amazon start URL (`amzn.awsapps.com`) is Identity Center too, as it should be.

The same token JSON is already read read-only; `start_url` sits beside
`access_token`, so no extra file or query is needed.

### Resolution

- `auth.ts` gains `loginKind: 'builder-id' | 'identity-center' | null` on
  `AuthRead`, read from the token's `start_url` for `ok` **and** `expired` (the
  token is still there when expired); `missing` is `null`. The raw URL never
  leaves the service.
- The comparison trims whitespace and one trailing slash, so
  `https://view.awsapps.com/start/` is still Builder ID. This deliberately
  sharpens the CLI's exact comparison: a cosmetic variant must not label an
  individual as organizational. Absent or empty `start_url` is Builder ID, as in
  the CLI.
- The reader resolves the policy for **both** sources:
  `identity-center` → true, `builder-id` → false, `null` → the CLI fallback's
  parsed line when the CLI ran, otherwise `null`.
- A known login kind **beats** the CLI text. The CLI's trigger is undocumented
  and broader (an individual reportedly saw the line), so a Builder ID login
  never shows the notice even if the CLI printed it.
- The wire field `managedByOrganization: boolean` becomes
  `organizationLogin: boolean | null` (`null` = unknown). The view shows the
  notice only when `true`, as the hint row after the figures, exactly where it is
  today.
- `kiro-api.ts` no longer writes a hardcoded `false`; the reader applies the
  policy to the API quota and to the CLI quota alike. `readFromCli` keeps its
  parsed claim beside the quota for the unknown case.

### Consequences

- The notice now appears on every read for an Identity Center login, whatever
  the source — it no longer vanishes on a healthy API read.
- An Identity Center user with a self-purchased plan would see it; the docs say
  subscriptions there are assigned by admins, and the wording ("signed in
  through your organization") stays true regardless.
- Docs updated: ADR-0001's consequence, the README's feature bullet and
  limitation, and the glossary's **Organization notice** (with a new
  **Organization login** term). The API's overage cap/rate asymmetry in ADR-0001
  is unchanged.
- Tests: `start_url` exact, trailing slash, absent, empty, custom portal and
  `amzn`; expired carries the kind, missing is unknown; the reader's precedence
  (known kind beats the CLI line); the view renders the new sentence.
- User-observable: version bump, CHANGELOG entry and regenerated bundles in the
  release commit. No new ADR — ADR-0001 owns the source policy.
