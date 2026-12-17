import { expect, test } from 'bun:test';
import { buildQuotaData, daysLeftText, formatCredits, quotaErrorData, usedPercent } from '../service/provider';
import type { Quota } from '../service/quota';

const RESET_AT = 1798761600 * 1000;

const base: Quota = {
  plan: 'KIRO PRO',
  credits: { used: 17.3, limit: 1000 },
  resetDate: '2027-01-01',
  resetAt: RESET_AT,
  overage: { enabled: false },
  source: 'api',
};

test('maps Credits, Resets and Overages rows and sends planLabel', () => {
  expect(buildQuotaData(base, 24)).toEqual({
    ok: true,
    configured: true,
    planLabel: 'KIRO PRO',
    usage: {
      windows: {
        'Credits 17.3 of 1,000': { usedPercent: 1.73 },
        Resets: { usedPercent: null, resetAt: RESET_AT, valueLabel: 'in 24 days' },
        Overages: { usedPercent: null, valueLabel: 'Disabled' },
      },
    },
  });
});

test('has no Plan or organization notice row', () => {
  const data = buildQuotaData(base, 24);
  const keys = Object.keys(data.usage!.windows);
  expect(keys).toHaveLength(3);
  expect(keys.some((key) => /plan|organization/i.test(key))).toBe(false);
});

test('enabled overages carry the cap and rate in the label', () => {
  const data = buildQuotaData({ ...base, overage: { enabled: true, cap: 10000, rate: 0.04 } }, 24);
  expect(data.usage!.windows).toMatchObject({
    'Overages · cap 10,000 · $0.04/credit': { usedPercent: null, valueLabel: 'Enabled' },
  });
  expect(buildQuotaData({ ...base, overage: { enabled: true } }, 24).usage!.windows).toMatchObject({
    Overages: { usedPercent: null, valueLabel: 'Enabled' },
  });
});

test('absent parts leave their rows out', () => {
  const data = buildQuotaData(
    { ...base, credits: null, resetDate: null, resetAt: null, overage: null },
    24,
  );
  expect(data).toEqual({ ok: true, configured: true, planLabel: 'KIRO PRO', usage: { windows: {} } });
});

test('a reset without a known day count keeps the reset tag but no value', () => {
  const data = buildQuotaData({ ...base, credits: null, overage: null }, null);
  expect(data.usage!.windows).toEqual({
    Resets: { usedPercent: null, resetAt: RESET_AT },
  });
});

test('a zero allowance does not divide by zero', () => {
  expect(usedPercent({ used: 0, limit: 0 })).toBe(0);
  expect(usedPercent({ used: 3, limit: 0 })).toBe(100);
  expect(usedPercent({ used: 500, limit: 1000 })).toBe(50);
});

test('formatting helpers', () => {
  expect(formatCredits(17.3)).toBe('17.3');
  expect(formatCredits(1000)).toBe('1,000');
  expect(formatCredits(0.125)).toBe('0.13');
  expect(daysLeftText(0)).toBe('today');
  expect(daysLeftText(1)).toBe('in 1 day');
  expect(daysLeftText(15)).toBe('in 15 days');
});

test('a Kiro failure is a configured provider with its own sentence', () => {
  expect(quotaErrorData('Kiro login expired — run kiro-cli login.')).toEqual({
    ok: false,
    configured: true,
    error: 'Kiro login expired — run kiro-cli login.',
    usage: null,
  });
});
