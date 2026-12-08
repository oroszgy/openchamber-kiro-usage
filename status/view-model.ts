/**
 * The pure view-model: normalise a `/usage` body into the rows the section
 * shows. No DOM, no ambient clock.
 *
 * Rows: Plan, Credits (used of limit, percentage, tone), Resets (date and days
 * left), Overages (state, or cap and rate), then an organization notice.
 */
import type { Credits, Overage, UsageResponse } from '../shared/wire.ts';

export type ViewTone = 'warning' | 'error';

export type ViewRow = {
  label: string;
  value: string;
  /** The small text beside the label. */
  detail?: string;
  tone?: ViewTone;
};

export type View = {
  rows: ViewRow[];
  notice: string | null;
};

export const ORGANIZATION_NOTICE = 'Your plan is managed by your organization.';

export function buildView(usage: UsageResponse): View {
  const rows: ViewRow[] = [{ label: 'Plan', value: usage.plan }];
  if (usage.credits) rows.push(creditsRow(usage.credits));
  if (usage.resetDate) rows.push(resetRow(usage.resetDate, usage.daysLeft));
  if (usage.overage) rows.push(overageRow(usage.overage));
  return { rows, notice: usage.managedByOrganization ? ORGANIZATION_NOTICE : null };
}

/** Credits used as a share of the allowance; 0 when there is no allowance. */
export function usedPercent(credits: Credits): number {
  if (credits.limit <= 0) return credits.used > 0 ? 100 : 0;
  return Math.max(0, (credits.used / credits.limit) * 100);
}

/** Up to two decimals, no trailing zeros, thousands separators: `17.3`, `1,000`. */
export function formatCredits(value: number): string {
  return value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

/** One decimal under 10 %, whole above, as the CLI prints it: `1.7%`, `50%`. */
export function formatPercent(percent: number): string {
  const rounded = percent < 10 ? Math.round(percent * 10) / 10 : Math.round(percent);
  return `${rounded.toLocaleString('en-US', { maximumFractionDigits: 1 })}%`;
}

function creditsRow(credits: Credits): ViewRow {
  const percent = usedPercent(credits);
  const tone: ViewTone | undefined = percent >= 80 ? 'error' : percent >= 50 ? 'warning' : undefined;
  return {
    label: 'Credits',
    value: formatPercent(percent),
    detail: `${formatCredits(credits.used)} of ${formatCredits(credits.limit)}`,
    ...(tone ? { tone } : {}),
  };
}

function resetRow(date: string, daysLeft: number | null): ViewRow {
  return {
    label: 'Resets',
    value: date,
    ...(daysLeft !== null ? { detail: daysLeftText(daysLeft) } : {}),
  };
}

export function daysLeftText(days: number): string {
  if (days <= 0) return 'today';
  return days === 1 ? 'in 1 day' : `in ${days} days`;
}

function overageRow(overage: Overage): ViewRow {
  if (!overage.enabled) return { label: 'Overages', value: 'Disabled' };
  const parts: string[] = [];
  if (overage.cap !== undefined) parts.push(`cap ${formatCredits(overage.cap)}`);
  if (overage.rate !== undefined) parts.push(`$${overage.rate}/credit`);
  return { label: 'Overages', value: 'Enabled', ...(parts.length > 0 ? { detail: parts.join(' · ') } : {}) };
}
