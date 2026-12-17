import { expect, test } from 'bun:test';
import { daysBetween, isCalendarDate, localDate, localNoon, utcDate } from '../service/dates';

test('utcDate reads the reset instant as a UTC calendar date', () => {
  expect(utcDate(1798761600)).toBe('2027-01-01');
  expect(utcDate(1798761599)).toBe('2026-12-31');
});

test('localDate follows the zone across local midnight', () => {
  const instant = new Date('2026-12-31T23:30:00Z');
  expect(localDate(instant, 'UTC')).toBe('2026-12-31');
  expect(localDate(instant, 'Europe/Budapest')).toBe('2027-01-01');
  expect(localDate(instant, 'America/Los_Angeles')).toBe('2026-12-31');
});

test.each([
  ['2026-12-08', '2027-01-01', 24],
  ['2027-01-01', '2027-01-01', 0],
  ['2027-01-02', '2027-01-01', -1],
  ['2026-03-28', '2026-03-30', 2], // a DST change is still whole calendar days
  ['2028-02-28', '2028-03-01', 2], // leap year
])('daysBetween(%s, %s) is %d', (from, to, expected) => {
  expect(daysBetween(from, to)).toBe(expected);
});

test('isCalendarDate rejects impossible dates', () => {
  expect(isCalendarDate('2027-01-01')).toBe(true);
  expect(isCalendarDate('2027-02-30')).toBe(false);
  expect(isCalendarDate('Jan 1')).toBe(false);
});

test('localNoon gives local noon of a real calendar date only', () => {
  expect(localNoon('2027-01-01')).toBe(new Date(2027, 0, 1, 12, 0, 0).getTime());
  expect(localNoon('2027-02-30')).toBeNull();
  expect(localNoon('Jan 1')).toBeNull();
});
