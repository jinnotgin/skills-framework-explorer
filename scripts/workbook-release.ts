import type { WorkbookKind } from '../src/lib/skills-framework/types';

export function workbookRelease(kind: WorkbookKind, modified?: Date, lastModified?: string | null, override?: string) {
  if (override) return { version: override, versionSource: 'publisher' };
  const workbookDate = modified && Number.isFinite(modified.getTime()) ? modified : null;
  const date = workbookDate ?? new Date(lastModified ?? '');
  if (!Number.isFinite(date.getTime())) return { version: null, versionSource: 'unavailable' };

  const month = date.getUTCMonth();
  const period = kind === 'framework'
    ? 'Q' + (Math.floor(month / 3) + 1)
    : date.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  return { version: period + ' ' + date.getUTCFullYear(), versionSource: workbookDate ? 'xlsx-modified' : 'http-last-modified' };
}
