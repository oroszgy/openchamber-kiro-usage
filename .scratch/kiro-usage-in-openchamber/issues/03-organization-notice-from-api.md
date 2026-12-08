# Can the API read tell that an organization manages the plan?

Type: research
Status: open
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
