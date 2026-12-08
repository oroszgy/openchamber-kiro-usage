import { expect, test } from 'bun:test';
import type { UsageResponse } from '../shared/wire';
import { buildView, daysLeftText, formatCredits, formatPercent, ORGANIZATION_NOTICE } from '../status/view-model';

const base: UsageResponse = {
  plan: 'KIRO PRO',
  credits: { used: 17.3, limit: 1000 },
  resetDate: '2027-01-01',
  daysLeft: 24,
  overage: { enabled: false },
  organizationLogin: false,
  source: 'api',
};

test('builds Plan, Credits, Resets and Overages rows', () => {
  expect(buildView(base)).toEqual({
    rows: [
      { label: 'Plan', value: 'KIRO PRO' },
      { label: 'Credits', value: '1.7%', detail: '17.3 of 1,000' },
      { label: 'Resets', value: '2027-01-01', detail: 'in 24 days' },
      { label: 'Overages', value: 'Disabled' },
    ],
    notice: null,
  });
});

test.each([
  [499, undefined],
  [500, 'warning'],
  [799, 'warning'],
  [800, 'error'],
  [1200, 'error'],
])('credits used %d of 1000 has tone %s', (used, tone) => {
  const row = buildView({ ...base, credits: { used, limit: 1000 } }).rows[1]!;
  expect(row.tone).toBe(tone as never);
});

test('a zero allowance does not divide by zero', () => {
  expect(buildView({ ...base, credits: { used: 0, limit: 0 } }).rows[1]).toMatchObject({ value: '0%' });
  expect(buildView({ ...base, credits: { used: 3, limit: 0 } }).rows[1]).toMatchObject({ value: '100%', tone: 'error' });
});

test('enabled overages show the cap and rate', () => {
  const row = buildView({ ...base, overage: { enabled: true, cap: 10000, rate: 0.04 } }).rows[3]!;
  expect(row).toEqual({ label: 'Overages', value: 'Enabled', detail: 'cap 10,000 · $0.04/credit' });
  expect(buildView({ ...base, overage: { enabled: true } }).rows[3]).toEqual({ label: 'Overages', value: 'Enabled' });
});

test('absent parts leave their rows out; the organization notice follows the flag', () => {
  const view = buildView({ ...base, credits: null, resetDate: null, daysLeft: null, overage: null, organizationLogin: true });
  expect(view.rows).toEqual([{ label: 'Plan', value: 'KIRO PRO' }]);
  expect(view.notice).toBe(ORGANIZATION_NOTICE);
});

test('a null login kind shows no notice: the claim needs a known login', () => {
  expect(buildView({ ...base, organizationLogin: null }).notice).toBeNull();
});

test('formatting helpers', () => {
  expect(formatCredits(17.3)).toBe('17.3');
  expect(formatCredits(1000)).toBe('1,000');
  expect(formatCredits(0.125)).toBe('0.13');
  expect(formatPercent(1.74)).toBe('1.7%');
  expect(formatPercent(50)).toBe('50%');
  expect(formatPercent(83.6)).toBe('84%');
  expect(daysLeftText(0)).toBe('today');
  expect(daysLeftText(1)).toBe('in 1 day');
});
