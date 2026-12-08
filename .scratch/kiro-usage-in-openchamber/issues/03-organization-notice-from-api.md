# Can the API read tell that an organization manages the plan?

Type: research
Status: resolved
Blocked by: —

## Question

The CLI text says "Your plan is managed by your organization's administrator."
The `GetUsageLimits` response has `subscriptionInfo.subscriptionManagementTarget`
(`"MANAGE"` on the verified org-managed account), `type`
(`Q_DEVELOPER_STANDALONE_PRO`), `upgradeCapability` (`UPGRADE_INCAPABLE`),
`overageCapability` and `userInfo`. Does any documented or inferable field
reliably mean "managed by an organization", versus an individual subscription
(`subscriptionManagementTarget` values, `upgradeCapability`, the subscription
`type`)? Use Kiro/Amazon Q Developer docs and the AWS API model for
`GetUsageLimits`. Do not guess from the one account.

Answer with the field(s) and values that mean it, how sure that is, or "no".


## Answer

**No. No `GetUsageLimits` field documented or inferable reliably means "managed by an organization". Keep the notice CLI-only.**

### Documented fact

- The generated Smithy client in `aws/amazon-q-developer-cli` (`crates/amzn-codewhisperer-client/src/types/`, https://github.com/aws/amazon-q-developer-cli) enumerates the `SubscriptionInfo` members:
  - `subscriptionManagementTarget`: `MANAGE` | `PURCHASE`. The member doc says only "Where should the user be redirected for subscription management".
  - `upgradeCapability`: `UPGRADE_CAPABLE` | `UPGRADE_INCAPABLE`. Doc: "Is this subscription upgradeable".
  - `overageCapability`: `OVERAGE_CAPABLE` | `OVERAGE_INCAPABLE`. Doc: "Does this subscription support overages".
  - `type`: `Q_DEVELOPER_STANDALONE` | `_FREE` | `_PRO` | `_PRO_PLUS` | `_POWER`. Doc: "Granted subscription type".
  - The enums are `non_exhaustive`, so new values can appear. None of the docs mention organizations or administrators.
- The `type` values encode the tier only. They do not say who pays or manages the plan. Kiro's enterprise docs sell the same Pro, Pro+ and Power tiers to individuals and to organizations (https://kiro.dev/docs/enterprise/subscription-management, https://builder.aws.com/content/3Bp1OxoS9OIhpKmZwrjRrpiVvrE/authenticating-kiro-with-iam-identity-center). `type` is therefore not a discriminator.
- Kiro's docs define an organization-managed account by sign-in method. "If your Kiro account is managed by an admin, choose Your organization", which means IAM Identity Center or an external IdP. Social logins and Builder ID are "individual subscribers" (https://kiro.dev/docs/getting-started/authentication). That is a property of the login, not of the usage response.
- The CLI separates the two login kinds locally. `TokenType::from(start_url)` returns `BuilderId` when the start URL is the Builder ID one or is absent, and `IamIdentityCenter` otherwise (`crates/chat-cli/src/auth/builder_id.rs`, `cli/user.rs`).
- `userInfo` carries only `email` and `userId`. The sample responses I found have no organization or admin field (https://github.com/1070920013wh/kiro-gateway/blob/main/docs/kiro-gate/quota-api.md).

### Observed in public captures

- A personal KIRO FREE response shows `subscriptionManagementTarget: "PURCHASE"`, `upgradeCapability: "UPGRADE_CAPABLE"` and `overageCapability: "OVERAGE_INCAPABLE"` (kiro-gateway doc above). This is one data point, and it is not an organization account.
- The text "Your plan is managed by your organization's administrator." appears on IAM Identity Center Pro accounts (https://github.com/pingdotgg/t3code/discussions/27111, a CLI 3.8.1 comment). Older CLIs printed "Your plan is managed by admin" (https://github.com/steipete/CodexBar/issues/287).
- An individual reported seeing that same line on a Q Developer Pro account they believed was personal (https://www.reddit.com/r/kiroIDE/comments/1po7p5u/view_credit_usage_as_an_individual/). The CLI's trigger therefore appears to be broader than "an org admin is visibly involved", and its exact condition is undocumented.

### Inference (not documented)

- `MANAGE` plausibly means "the user manages this subscription in a console or portal rather than buying it", which would include org-managed plans. I found nothing showing it is exclusive to them. Individual paid subscribers also use a "Manage Subscription" portal (https://kiro.dev/docs/cli/billing/subscription-portal/), and I found no capture of an individual Pro account to compare.
- `UPGRADE_INCAPABLE` likely means "the user cannot upgrade it themselves". It would fit an admin-controlled plan, but it could also describe the top tier or other states. It is a weak signal.
- The verified org account (`MANAGE` + `UPGRADE_INCAPABLE` + `Q_DEVELOPER_STANDALONE_PRO`) is consistent with these readings. The ticket told us not to generalise from one account, and I found no source that makes the combination definitive. I did not verify it against an individual paid account, so false positives on individual Pro or Pro+ accounts cannot be ruled out.

### Confidence

- Low (below 50%) that `MANAGE` or `UPGRADE_INCAPABLE` alone, or both together, mean "organization-managed".
- High that the documented signal is the sign-in method (IAM Identity Center or external IdP versus Builder ID or social), and that it is not in the API response.

### Recommendation

1. Do not derive the organization notice from `subscriptionInfo.*`. A wrong "managed by your organization" banner on an individual account is worse than showing none. Keep it CLI-fallback-only, as the README's Limitations section already says.
2. Optional later improvement: show the notice when the login is IAM Identity Center. `auth.ts` already reads the CLI database read-only. `auth_kv` holds the token's `start_url`, and the CLI treats "not the Builder ID start URL" as Identity Center. This is a login-kind signal, not a "managed" signal. Identity Center would be a proxy, and an Identity Center user could still hold a self-purchased plan, though Kiro's docs say subscriptions there are assigned by admins. If used, label it accordingly (e.g. "Signed in through your organization") rather than copying the CLI wording. It needs a fixture-based test of the `start_url` logic and a check of where the start URL is stored. I did not verify the storage key.
3. If a future CLI/API diff or a second captured account (an individual Pro, or an org account on a different tier) shows `MANAGE` is org-only, revisit. Until then, log nothing and assume nothing.
