/**
 * The pure quota-provider answer: turn a normalised `Quota` into the
 * `usage.read` data OpenChamber's quota registry renders as Kiro's rows in the
 * native Usage section. No clock, no I/O.
 *
 * Rows: Credits (used of allowance, native percentage and tones), Resets (the
 * native reset tag, with the days left as the value) and Overages. The plan
 * travels as `planLabel` because the compact provider group has no plan row;
 * planLabel renders in Settings → Usage, mobile and the all-accounts view.
 */
import type { Credits, Overage, Quota } from './quota.ts';

export type QuotaWindow = {
  usedPercent: number | null;
  resetAt?: number;
  valueLabel?: string;
};

export type QuotaProviderUsageData = {
  ok: boolean;
  configured: boolean;
  error?: string;
  planLabel?: string | null;
  usage: { windows: Record<string, QuotaWindow> } | null;
};

export function buildQuotaData(quota: Quota, daysLeft: number | null): QuotaProviderUsageData {
  const windows: Record<string, QuotaWindow> = {};

  if (quota.credits) {
    windows[creditsLabel(quota.credits)] = { usedPercent: usedPercent(quota.credits) };
  }
  if (quota.resetAt !== null) {
    windows.Resets = {
      usedPercent: null,
      resetAt: quota.resetAt,
      ...(daysLeft !== null ? { valueLabel: daysLeftText(daysLeft) } : {}),
    };
  }
  if (quota.overage) {
    windows[overagesLabel(quota.overage)] = {
      usedPercent: null,
      valueLabel: quota.overage.enabled ? 'Enabled' : 'Disabled',
    };
  }

  return {
    ok: true,
    configured: true,
    planLabel: quota.plan,
    usage: { windows },
  };
}

/** The API error result: a configured provider that could not read the quota. */
export function quotaErrorData(message: string): QuotaProviderUsageData {
  return { ok: false, configured: true, error: message, usage: null };
}

/** Up to two decimals, no trailing zeros, thousands separators: `17.3`, `1,000`. */
export function formatCredits(value: number): string {
  return value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

/** Credits used as a share of the allowance; 0 when there is no allowance. */
export function usedPercent(credits: Credits): number {
  if (credits.limit <= 0) return credits.used > 0 ? 100 : 0;
  return Math.max(0, (credits.used / credits.limit) * 100);
}

export function daysLeftText(days: number): string {
  if (days <= 0) return 'today';
  return days === 1 ? 'in 1 day' : `in ${days} days`;
}

function creditsLabel(credits: Credits): string {
  return `Credits ${formatCredits(credits.used)} of ${formatCredits(credits.limit)}`;
}

function overagesLabel(overage: Overage): string {
  if (!overage.enabled) return 'Overages';
  const parts: string[] = [];
  if (overage.cap !== undefined) parts.push(`cap ${formatCredits(overage.cap)}`);
  if (overage.rate !== undefined) parts.push(`$${overage.rate}/credit`);
  return parts.length > 0 ? `Overages · ${parts.join(' · ')}` : 'Overages';
}
