import { buildAnalysis } from './analysis';
import { createNormalizedDataset, loadPreloadedDataset } from './parser';
import type { LoadProgressListener } from './loadProgress';
import type {
  NormalizedDataset,
  PreloadedDatasetMetadata,
  RoleAnalysisRecord,
  RoleCatalogRecord,
  RoleCwfRecord,
  RoleSummary,
  SkillIndexRecord,
} from './types';

export interface PreloadedReadModels {
  generatedAt: string;
  roles: RoleCatalogRecord[];
  roleCwf: RoleCwfRecord[];
  roleAnalysis: RoleAnalysisRecord[];
  skillIndex: SkillIndexRecord[];
}

interface RoleSortFields {
  role: string;
  sector: string;
  track: string;
}

export function compareRoles(left: RoleSortFields, right: RoleSortFields): number {
  return left.sector.localeCompare(right.sector) || left.role.localeCompare(right.role) || left.track.localeCompare(right.track);
}

function createRoleCatalogRecord(role: RoleSummary): RoleCatalogRecord {
  return {
    roleKey: role.key,
    role: role.role,
    sector: role.sector,
    track: role.track,
    description: role.description,
    performance: role.performance,
    searchText: `${role.role} ${role.sector} ${role.track}`.trim().toLowerCase(),
  };
}

function buildPreloadedReadModels(dataset: NormalizedDataset): PreloadedReadModels {
  const roleKeys = dataset.roles.map((role) => role.key);
  const analysis = buildAnalysis(dataset, roleKeys);

  if (!analysis) {
    throw new Error('Failed to build preloaded analysis models');
  }

  const roles = [...dataset.roles].sort(compareRoles).map(createRoleCatalogRecord);
  const roleCwf = roles.map((role) => ({
    roleKey: role.roleKey,
    cwf: dataset.roleCwfByKey[role.roleKey] ?? [],
  }));
  const roleAnalysis = analysis.roleKeys.map((roleKey) => ({
    roleKey,
    ...analysis.roles[roleKey],
  }));
  const skillIndexRecords = analysis.uniqueSkillKeys.map((skillKey) => analysis.uniqueSkills[skillKey]);

  return {
    generatedAt: dataset.generatedAt || '',
    roles,
    roleCwf,
    roleAnalysis,
    skillIndex: skillIndexRecords,
  };
}

export async function loadModels(
  metadata: PreloadedDatasetMetadata | null,
  url?: string,
  report?: LoadProgressListener,
): Promise<PreloadedReadModels> {
  const rawData = await loadPreloadedDataset(url, report);
  if (!rawData) {
    throw new Error('Failed to load bundled dataset');
  }

  const dataset = createNormalizedDataset({
    ...rawData,
    generatedAt: rawData.generatedAt || metadata?.generatedAt || '',
  });
  if (!dataset) {
    throw new Error('Failed to parse bundled dataset');
  }

  return buildPreloadedReadModels(dataset);
}
