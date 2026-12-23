import { expect, it } from 'vitest';
import { workbookRelease } from '../../scripts/workbook-release';

it('derives the framework quarter and skill months using UTC', () => {
  const date = new Date('2026-09-30T23:59:59Z');
  expect(workbookRelease('framework', date).version).toBe('Q3 2026');
  expect(workbookRelease('framework', new Date('2026-10-01')).version).toBe('Q4 2026');
  expect(workbookRelease('unique', date).version).toBe('Sep 2026');
  expect(workbookRelease('tscMap', new Date('2027-01-01')).version).toBe('Jan 2027');
});

it('prefers publisher labels and falls back to HTTP dates only for missing or invalid workbook dates', () => {
  const header = 'Wed, 30 Sep 2026 09:48:30 GMT';
  const modified = new Date('2026-06-02');
  expect(workbookRelease('unique', modified, header, 'May 2026').version).toBe('May 2026');
  expect(workbookRelease('unique', modified, header).version).toBe('Jun 2026');
  expect(workbookRelease('unique', new Date('invalid'), header).version).toBe('Sep 2026');
  expect(workbookRelease('framework').version).toBeNull();
});
