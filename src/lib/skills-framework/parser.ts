import { normalizeWorkbookRows, sheetNames } from './workbookSchema';
import JSZip from 'jszip';
import { readWithProgress, type LoadProgressListener } from './loadProgress';
import type * as XLSX from 'xlsx';

import { makeRoleKey, safeStr, toBool, uniqueBy } from './utils';
import type {
  CriticalWorkFunction,
  DatasetRawData,
  KAndAEntry,
  NormalizedDataset,
  PreloadedDatasetMetadata,
  RawRow,
  RoleSummary,
  WorkbookKind,
} from './types';

const EMPTY_DATA: DatasetRawData = {
  generatedAt: '',
  jobRoleDescriptions: [],
  jobRoleTcsCcs: [],
  tscKAndA: [],
  tscToUnique: [],
  uniqueSkillsList: [],
  jobRoleCwfKt: [],
};

export function extractWorkbooks(XLSX: typeof import('xlsx'), workbooks: Partial<Record<WorkbookKind, XLSX.WorkBook>>) {
  const rows = (book: WorkbookKind, names: string[]): RawRow[] => {
    const workbook = workbooks[book];
    const name = names.find((n) => workbook?.SheetNames.includes(n));
    return workbook && name ? XLSX.utils.sheet_to_json(workbook.Sheets[name], { defval: null }) : [];
  };
  const data = normalizeWorkbookRows({
    jobRoleDescriptions: rows('framework', sheetNames.jobRoleDescriptions),
    jobRoleTcsCcs: rows('framework', sheetNames.jobRoleTcsCcs),
    tscKAndA: rows('framework', sheetNames.tscKAndA),
    jobRoleCwfKt: rows('framework', sheetNames.jobRoleCwfKt),
    tscToUnique: rows('tscMap', sheetNames.tscToUnique),
    uniqueSkillsList: rows('unique', sheetNames.uniqueSkillsList),
  });
  if (
    !data.jobRoleDescriptions.length ||
    !data.jobRoleTcsCcs.length ||
    !data.tscKAndA.length ||
    !data.tscToUnique.some((r) => r.tsc_code && r.parent_skill_title) ||
    !data.uniqueSkillsList.some((r) => r.parent_skill_title)
  ) {
    throw new Error(
      'Select the framework, skill mapping and unique skills workbooks together. A required sheet or column is missing.',
    );
  }
  return data;
}

function detectWorkbookKind(names: string[]): WorkbookKind | null {
  const sheets = new Set(names);

  if (sheets.has('Job Role_Description') && sheetNames.jobRoleTcsCcs.some((n) => sheets.has(n))) {
    return 'framework';
  }

  if (sheetNames.tscToUnique.some((n) => sheets.has(n))) {
    return 'tscMap';
  }

  if (sheets.has('Unique Skills List')) {
    return 'unique';
  }

  return null;
}

export async function loadPreloadedDataset(
  url = 'data/skills-framework-data.json.zip',
  report?: LoadProgressListener,
): Promise<DatasetRawData | null> {
  const response = await fetch(url);

  if (!response.ok) {
    return null;
  }

  const zip = await JSZip.loadAsync(await readWithProgress(response, report));
  const jsonFileName = Object.keys(zip.files).find((name) => name.endsWith('.json'));

  if (!jsonFileName) {
    return null;
  }

  const jsonFile = zip.file(jsonFileName);
  if (!jsonFile) {
    return null;
  }

  let unpacked = -1;
  const jsonContent = await jsonFile.async('string', ({ percent }) => {
    if (Math.floor(percent / 10) === unpacked) return;
    unpacked = Math.floor(percent / 10);
    report?.({ phase: 'unpack', fraction: percent / 100 });
  });
  report?.({ phase: 'analyse', fraction: null });
  const parsed = JSON.parse(jsonContent) as Partial<DatasetRawData>;

  return {
    generatedAt: typeof parsed.generatedAt === 'string' ? parsed.generatedAt : '',
    jobRoleDescriptions: parsed.jobRoleDescriptions ?? [],
    jobRoleTcsCcs: parsed.jobRoleTcsCcs ?? [],
    tscKAndA: parsed.tscKAndA ?? [],
    tscToUnique: parsed.tscToUnique ?? [],
    uniqueSkillsList: parsed.uniqueSkillsList ?? [],
    jobRoleCwfKt: parsed.jobRoleCwfKt ?? [],
  };
}

export async function loadPreloadedDatasetMetadata(
  url = import.meta.env.BASE_URL + 'data/skills-framework-data.meta.json',
): Promise<PreloadedDatasetMetadata | null> {
  const response = await fetch(url);

  if (!response.ok) {
    return null;
  }

  const parsed = (await response.json()) as Partial<PreloadedDatasetMetadata>;
  if (typeof parsed.generatedAt !== 'string' || !parsed.generatedAt) {
    return null;
  }

  return {
    generatedAt: parsed.generatedAt,
    sources: Array.isArray(parsed.sources) ? parsed.sources : [],
  };
}

export async function parseWorkbookFiles(files: File[]): Promise<DatasetRawData> {
  const XLSX = await import('xlsx');
  const partial: Partial<Record<WorkbookKind, XLSX.WorkBook>> = {};

  for (const file of files) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const kind = detectWorkbookKind(workbook.SheetNames);

    if (kind) {
      partial[kind] = workbook;
    }
  }

  return extractWorkbooks(XLSX, partial);
}

function normalizeRoleCwf(rows: RawRow[]): Record<string, CriticalWorkFunction[]> {
  const grouped = new Map<string, Map<string, Set<string>>>();

  for (const row of rows) {
    const roleKey = makeRoleKey(row);
    const cwfTitle = safeStr(row['Critical Work Function'] ?? row['Job Role_Critical Work Function'] ?? row.CWF);
    const keyTask = safeStr(row['Key Tasks'] ?? row['Key Task'] ?? row.Tasks);

    if (!roleKey || (!cwfTitle && !keyTask)) {
      continue;
    }

    if (!grouped.has(roleKey)) {
      grouped.set(roleKey, new Map());
    }

    const cwfMap = grouped.get(roleKey)!;
    if (!cwfMap.has(cwfTitle)) {
      cwfMap.set(cwfTitle, new Set());
    }

    if (keyTask) {
      cwfMap.get(cwfTitle)!.add(keyTask);
    }
  }

  const result: Record<string, CriticalWorkFunction[]> = {};

  for (const [roleKey, cwfMap] of grouped.entries()) {
    result[roleKey] = Array.from(cwfMap.entries())
      .map(([title, tasks]) => ({
        title: title || 'Critical Work Function',
        tasks: Array.from(tasks).sort((left, right) => left.localeCompare(right)),
      }))
      .sort((left, right) => left.title.localeCompare(right.title));
  }

  return result;
}

export function createNormalizedDataset(rawData: DatasetRawData | null): NormalizedDataset | null {
  if (!rawData) {
    return null;
  }

  const data = {
    ...EMPTY_DATA,
    ...rawData,
  };

  const uniqueRoles = uniqueBy(data.jobRoleDescriptions, (row) => makeRoleKey(row)).filter((row) => makeRoleKey(row));
  const roles: RoleSummary[] = uniqueRoles
    .map((row) => ({
      key: makeRoleKey(row),
      role: safeStr(row['Job Role']),
      sector: safeStr(row.Sector) || 'Unknown Sector',
      track: safeStr(row.Track),
      description: safeStr(row['Job Role Description']),
      performance: safeStr(row['Performance Expectation']),
    }))
    .sort((left, right) => {
      const sectorCompare = left.sector.localeCompare(right.sector);
      if (sectorCompare !== 0) {
        return sectorCompare;
      }
      const roleCompare = left.role.localeCompare(right.role);
      if (roleCompare !== 0) {
        return roleCompare;
      }
      return left.track.localeCompare(right.track);
    });

  const roleByKey: Record<string, RoleSummary> = {};
  for (const role of roles) {
    roleByKey[role.key] = role;
  }

  const sectors = Array.from(new Set(roles.map((role) => role.sector))).sort((left, right) => left.localeCompare(right));

  const tscInfoByCode: NormalizedDataset['tscInfoByCode'] = {};
  const kAndAByCodeProf: Record<string, KAndAEntry> = {};

  for (const row of data.tscKAndA) {
    const code = safeStr(row['TSC_CCS Code']);
    const type = safeStr(row['TSC_CCS Type']).toLowerCase();
    if (!code) {
      continue;
    }

    if (!tscInfoByCode[code] && type) {
      tscInfoByCode[code] = {
        type,
        title: safeStr(row['TSC_CCS Title']),
        description: safeStr(row['TSC_CCS Description']),
        category: safeStr(row['TSC_CCS Category']),
        sector: safeStr(row.Sector),
      };
    }

    const proficiency = safeStr(row['Proficiency Level']);
    if (!proficiency) {
      continue;
    }

    const key = `${code}|${proficiency}`;
    if (!kAndAByCodeProf[key]) {
      kAndAByCodeProf[key] = {
        code,
        proficiencyLevel: proficiency,
        proficiencyDescription: '',
        knowledgeItems: [],
        abilityItems: [],
      };
    }

    const entry = kAndAByCodeProf[key];
    const proficiencyDescription = safeStr(row['Proficiency Description']);
    if (proficiencyDescription && !entry.proficiencyDescription) {
      entry.proficiencyDescription = proficiencyDescription;
    }

    const item = safeStr(row['Knowledge / Ability Items']);
    const classification = safeStr(row['Knowledge / Ability Classification']).toLowerCase();
    if (!item) {
      continue;
    }

    if (classification.includes('ability')) {
      entry.abilityItems.push(item);
    } else {
      entry.knowledgeItems.push(item);
    }
  }

  const uniqueSkillByTitle: Record<string, RawRow> = {};
  for (const row of data.uniqueSkillsList) {
    const title = safeStr(row.parent_skill_title);
    if (title && !uniqueSkillByTitle[title]) {
      uniqueSkillByTitle[title] = row;
    }
  }

  const tscMappingsByCodeProf: Record<string, RawRow[]> = {};
  for (const row of data.tscToUnique) {
    const code = safeStr(row.tsc_code);
    const proficiency = safeStr(row.proficiency_level);
    if (!code) {
      continue;
    }

    const title = safeStr(row.parent_skill_title);
    if (!proficiency || !title || title === 'No mapping') continue;
    const entries = (tscMappingsByCodeProf[`${code}|${proficiency}`] ??= []);
    if (!entries.some((r) => safeStr(r.parent_skill_title) === title)) entries.push(row);
  }

  return {
    ...data,
    roles,
    roleByKey,
    sectors,
    tscInfoByCode,
    tscMappingsByCodeProf,
    uniqueSkillByTitle,
    kAndAByCodeProf,
    roleCwfByKey: normalizeRoleCwf(data.jobRoleCwfKt),
  };
}

export function createPreloadedDatasetJson(data: DatasetRawData | null): DatasetRawData | null {
  if (!data) {
    return null;
  }

  return {
    generatedAt: data.generatedAt ?? '',
    jobRoleDescriptions: data.jobRoleDescriptions ?? [],
    jobRoleTcsCcs: data.jobRoleTcsCcs ?? [],
    tscKAndA: data.tscKAndA ?? [],
    tscToUnique: data.tscToUnique ?? [],
    uniqueSkillsList: data.uniqueSkillsList ?? [],
    jobRoleCwfKt: data.jobRoleCwfKt ?? [],
  };
}

export function buildWorkbookStatus(files: File[]): Record<WorkbookKind, { loaded: boolean; filename: string }> {
  const status = {
    framework: { loaded: false, filename: '' },
    tscMap: { loaded: false, filename: '' },
    unique: { loaded: false, filename: '' },
  };

  for (const file of files) {
    const extension = file.name.toLowerCase();
    if (!extension.endsWith('.xlsx')) {
      continue;
    }
  }

  return status;
}

export function deriveWorkbookStatusFromRawData(
  data: DatasetRawData | null,
): Record<WorkbookKind, { loaded: boolean; filename: string }> {
  if (!data) {
    return {
      framework: { loaded: false, filename: '' },
      tscMap: { loaded: false, filename: '' },
      unique: { loaded: false, filename: '' },
    };
  }

  return {
    framework: {
      loaded: data.jobRoleDescriptions.length > 0 && data.jobRoleTcsCcs.length > 0,
      filename: '',
    },
    tscMap: {
      loaded: data.tscToUnique.length > 0,
      filename: '',
    },
    unique: {
      loaded: data.uniqueSkillsList.length > 0,
      filename: '',
    },
  };
}

export function detectWorkbookTypeFromWorkbook(workbook: XLSX.WorkBook): WorkbookKind | null {
  return detectWorkbookKind(workbook.SheetNames);
}

export function valueAsBoolean(value: unknown): boolean {
  return toBool(value);
}
