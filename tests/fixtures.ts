/** A `GetUsageLimits` body as the verified account returns it, plus fields the extension must drop. */
export const apiBody = {
  nextDateReset: 1798761600,
  overageConfiguration: { overageLimit: null, overageStatus: 'DISABLED' },
  subscriptionInfo: { subscriptionTitle: 'KIRO PRO', type: 'Q_DEVELOPER_STANDALONE_PRO' },
  usageBreakdownList: [
    {
      currentUsage: 17,
      currentUsageWithPrecision: 17.3,
      usageLimit: 1000,
      usageLimitWithPrecision: 1000,
      nextDateReset: 1798761600,
      overageCap: 10000,
      overageRate: 0.04,
    },
  ],
  userInfo: { email: 'someone@example.com', userId: 'u-1' },
};
