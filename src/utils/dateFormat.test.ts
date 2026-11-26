import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDisplayDate,
  formatNumericDate,
  formatMonthYear,
  parseUserDateInput,
  getCalendarGrid,
} from './dateFormat';

test('formatDisplayDate converts ISO dates to D Month YYYY without leading zero on day', () => {
  assert.equal(formatDisplayDate('2026-01-01'), '1 January 2026');
  assert.equal(formatDisplayDate('2026-11-26'), '26 November 2026');
  assert.equal(formatDisplayDate('2026-03-09'), '9 March 2026');
  assert.equal(formatDisplayDate(''), 'Not set');
  assert.equal(formatDisplayDate('', 'Date Not Set'), 'Date Not Set');
});

test('formatNumericDate converts ISO dates to DD-MM-YYYY', () => {
  assert.equal(formatNumericDate('2026-01-01'), '01-01-2026');
  assert.equal(formatNumericDate('2026-11-26'), '26-11-2026');
  assert.equal(formatNumericDate(null), 'Not set');
});

test('formatMonthYear converts YYYY-MM to Month YYYY', () => {
  assert.equal(formatMonthYear('2026-01'), 'January 2026');
  assert.equal(formatMonthYear('2026-11'), 'November 2026');
});

test('parseUserDateInput parses DD-MM-YYYY, DD/MM/YYYY, long form, and rejects invalid dates', () => {
  assert.equal(parseUserDateInput('01-01-2026'), '2026-01-01');
  assert.equal(parseUserDateInput('1-1-2026'), '2026-01-01');
  assert.equal(parseUserDateInput('26/11/2026'), '2026-11-26');
  assert.equal(parseUserDateInput('1 January 2026'), '2026-01-01');
  assert.equal(parseUserDateInput('15 Feb 2026'), '2026-02-15');
  assert.equal(parseUserDateInput('2026-12-05'), '2026-12-05');
  assert.equal(parseUserDateInput('31-02-2026'), null);
  assert.equal(parseUserDateInput('not a date'), null);
});

test('getCalendarGrid produces 42 cells with accurate month boundaries', () => {
  const jan2026 = getCalendarGrid(2026, 0);
  assert.equal(jan2026.length, 42);
  const inMonth = jan2026.filter((c) => c.inCurrentMonth);
  assert.equal(inMonth.length, 31);
  assert.equal(inMonth[0].iso, '2026-01-01');
  assert.equal(inMonth[30].iso, '2026-01-31');
});
