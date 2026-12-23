import type { DatasetRawData, RawRow, WorkbookKind } from './types';

// Both the Q3 2026 workbooks and earlier releases are accepted.
export const sheetNames = {
  jobRoleDescriptions: ['Job Role_Description'],
  jobRoleTcsCcs: ['Job Role_TSC_CCS', 'Job Role_TCS_CCS'],
  tscKAndA: ['TSC_CCS_K&A'],
  jobRoleCwfKt: ['Job Role_CWF_KT'],
  tscToUnique: ['TSC to Unique Skill Mapping', 'data'],
  uniqueSkillsList: ['Unique Skills List'],
};

const text = (v: unknown) => String(v ?? '').trim();

export function normalizeWorkbookRows(data: DatasetRawData) {
  const uniqueSkillsList = data.uniqueSkillsList.map((row) =>
    'skill_title' in row
      ? {
          ...row,
          parent_skill_title: row.skill_title,
          parent_skill_description: row.skill_description,
        }
      : row,
  );
  const master = new Map(uniqueSkillsList.map((r) => [text(r.parent_skill_title), r]));
  const tscToUnique = data.tscToUnique.map((row): RawRow => {
    if (!('skills_framework_skill_code' in row)) return row;
    const title = text(row['Unique skill_updated_skill_title']);
    const skill = master.get(title);
    return {
      tsc_code: row.skills_framework_skill_code,
      proficiency_level: row.skills_framework_skill_pl,
      skill_11k_title: row.skills_framework_skill_title,
      parent_skill_title: title === 'No mapping' ? '' : title,
      parent_skill_description: skill?.parent_skill_description ?? row['Unique skill_updated_skill_desc'],
      skill_type: skill?.skill_type ?? row['Unique skill_updated_skill_type'],
      'Emerging Skills': skill?.['Emerging Skills'] ?? row['Unique skill_updated_skill_SFS_status'],
      'CASL Skills': skill?.['CASL Skills'] ?? row['Unique skill_updated_CASL_status'],
      previous_title: row['Unique skill_previous_skill_title'],
      sector_tagging: row['Unique skill_updated_sector_tagging'],
      mapping_status: title === 'No mapping' ? 'unmapped' : skill ? 'matched' : 'mapping only',
    };
  });
  return { ...data, uniqueSkillsList, tscToUnique };
}

const workbookNames: Record<WorkbookKind, string> = {
  framework: 'Skills framework dataset',
  tscMap: 'TSC to unique skills mapping',
  unique: 'Unique skills list',
};

/** Says which file was not usable and what is still needed, or '' when all three workbooks were found. */
export function uploadProblem(found: WorkbookKind[], rejected: string[]) {
  const missing = (Object.keys(workbookNames) as WorkbookKind[]).filter((kind) => !found.includes(kind));
  if (!missing.length) return '';
  const files = rejected.map((name) => `“${name}”`).join(', ');
  return [
    files && `${files} ${rejected.length === 1 ? 'is not a' : 'are not'} recognised SkillsFuture ${rejected.length === 1 ? 'workbook' : 'workbooks'}.`,
    `Upload all three together. Still needed: ${missing.map((kind) => workbookNames[kind]).join(', ')}.`,
  ]
    .filter(Boolean)
    .join(' ');
}
