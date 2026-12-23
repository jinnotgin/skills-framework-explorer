import { getLevelSortValue, hashString, makeRoleKey, safeStr, sortLevels, toBool } from './utils';
import type {
  AnalysisResults,
  CompareSkillRow,
  GlobalSkillAnalysis,
  NormalizedDataset,
  ProficiencyDetail,
  RawRow,
  RoleKey,
  RoleAnalysisRecord,
  SkillRoleReference,
  SkillTsc,
  UniqueSkillAnalysis,
} from './types';

const analysisCache = new WeakMap<NormalizedDataset, Map<string, AnalysisResults | null>>();
const skillDefinitionCache = new WeakMap<NormalizedDataset, Map<string, SkillDefinition>>();

interface FamilyProficiencyAggregate {
  proficiencyDescription: string;
  knowledgeItems: Set<string>;
  abilityItems: Set<string>;
}

interface FamilyAggregate {
  aggregateKey: string;
  familyKey: string;
  sector: string;
  title: string;
  description: string;
  skillType: string;
  isEmerging: boolean;
  isCasl: boolean;
  tscType: string;
  tscTitle: string;
  tscDescription: string;
  tscCategory: string;
  memberCodes: Set<string>;
  levels: Set<string>;
  proficiencies: Record<string, FamilyProficiencyAggregate>;
}

interface SkillDefinition {
  skillKey: string;
  combinedFamilies: string[];
  title: string;
  description: string;
  skillType: string;
  isEmerging: boolean;
  isCasl: boolean;
}

interface ResolvedSkillVariant {
  definition: SkillDefinition;
  tsc: SkillTsc;
}

function ensureProficiencyRecord(
  target: Record<string, ProficiencyDetail>,
  level: string,
  proficiencyDescription: string,
): ProficiencyDetail {
  if (!target[level]) {
    target[level] = {
      level,
      proficiencyDescription,
      knowledgeItems: [],
      abilityItems: [],
      tscs: [],
    };
  }

  if (proficiencyDescription && !target[level].proficiencyDescription) {
    target[level].proficiencyDescription = proficiencyDescription;
  }

  return target[level];
}

function ensureFamilyProficiencyRecord(
  target: Record<string, FamilyProficiencyAggregate>,
  level: string,
  proficiencyDescription: string,
): FamilyProficiencyAggregate {
  if (!target[level]) {
    target[level] = {
      proficiencyDescription,
      knowledgeItems: new Set(),
      abilityItems: new Set(),
    };
  }

  if (proficiencyDescription && !target[level].proficiencyDescription) {
    target[level].proficiencyDescription = proficiencyDescription;
  }

  return target[level];
}

function pushUnique(target: string[], values: string[]): void {
  for (const value of values) {
    if (value && !target.includes(value)) {
      target.push(value);
    }
  }
}

function pushUniqueTsc(target: SkillTsc[], value: SkillTsc): void {
  if (!target.find((item) => item.code === value.code && item.proficiency === value.proficiency)) {
    target.push(value);
  }
}

function pushUniqueText(target: Set<string>, values: string[]): void {
  for (const value of values) {
    if (value) {
      target.add(value);
    }
  }
}

function mergeUniqueStrings(target: string[], values: string[]): string[] {
  const output = [...target];
  for (const value of values) {
    if (value && !output.includes(value)) {
      output.push(value);
    }
  }
  return output.sort((left, right) => left.localeCompare(right));
}

function makeCacheKey(roleKeys: RoleKey[]): string {
  return roleKeys.join('\u001f');
}

function getTscTypePriority(type: string): number {
  const normalized = safeStr(type).toLowerCase();
  if (normalized === 'ccs') {
    return 0;
  }
  if (normalized === 'tsc' || normalized === 'tts') {
    return 1;
  }
  return 2;
}

export function compareTscEntries(left: SkillTsc, right: SkillTsc): number {
  const leftLevel = getLevelSortValue(left.proficiency) ?? Number.MAX_SAFE_INTEGER;
  const rightLevel = getLevelSortValue(right.proficiency) ?? Number.MAX_SAFE_INTEGER;

  return (
    getTscTypePriority(left.type) - getTscTypePriority(right.type) ||
    left.title.localeCompare(right.title) ||
    left.code.localeCompare(right.code) ||
    leftLevel - rightLevel ||
    left.proficiency.localeCompare(right.proficiency)
  );
}

function getSkillTscTypePriority(skill: { tscs?: SkillTsc[] }): number {
  if (!skill.tscs?.length) {
    return 2;
  }

  return Math.min(...skill.tscs.map((tsc) => getTscTypePriority(tsc.type)));
}

export function compareSkillEntries<T extends { title: string; subtitle: string; skillKey: string; tscs?: SkillTsc[] }>(
  left: T,
  right: T,
): number {
  return (
    getSkillTscTypePriority(left) - getSkillTscTypePriority(right) ||
    left.title.localeCompare(right.title) ||
    left.subtitle.localeCompare(right.subtitle) ||
    left.skillKey.localeCompare(right.skillKey)
  );
}

function buildSkillSubtitle(tscs: SkillTsc[], combinedFamilies: string[], listCodes = false): string {
  const sectors = Array.from(new Set(tscs.map((tsc) => tsc.sector).filter(Boolean))).sort((left, right) =>
    left.localeCompare(right),
  );
  const codes = [...tscs]
    .sort(compareTscEntries)
    .map((tsc) => tsc.code)
    .filter((code, index, items) => code && items.indexOf(code) === index);

  const sectorLabel =
    sectors.length === 0
      ? ''
      : sectors.length <= 2
        ? sectors.join(', ')
        : `${sectors.slice(0, 2).join(', ')} +${sectors.length - 2} more`;
  const familyLabel = combinedFamilies.length > 1 ? `${combinedFamilies.length} families` : '';
  const codeType = tscs.every((t) => t.type.toLowerCase() === 'ccs')
    ? 'CCS codes'
    : tscs.every((t) => t.type.toLowerCase() === 'tsc')
      ? 'TSCs'
      : 'codes';
  const codeLabel = listCodes || codes.length <= 1 ? codes.join(', ') : `${codes.length} ${codeType}`;
  const parts = [sectorLabel, familyLabel, codeLabel, tscs.some((t) => t.mappingOnly) ? 'Mapping only' : ''].filter(Boolean);

  return parts.join(' · ');
}

function makeSkillKey(title: string, fingerprint: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  return `${slug || 'skill'}-${hashString(fingerprint)}`;
}

function deriveTscFamilyKey(code: string, proficiencyLevel: string): string | null {
  // Named tiers use either a single CCS letter or a three-letter code segment.
  // Keep the competency number and revision, and verify the tier before grouping.
  const tier = { Basic: 'BAS', Intermediate: 'INT', Advanced: 'ADV' }[safeStr(proficiencyLevel)];
  if (tier) {
    const ccs = code.match(/^(CCS-[A-Z]+-)([BIA])(\d{3}-[\d.]+)$/);
    if (ccs && ccs[2] === tier[0]) return ccs[1] + '*' + ccs[3];
    const named = code.match(/^([A-Z]+-)(BAS|INT|ADV)(-\d{4}-[\d.]+)$/);
    if (named && named[2] === tier) return named[1] + '*' + named[3];
    return null;
  }
  const match = safeStr(code).match(/^([A-Z]+-[A-Z]+-)(\d)(\d{3}.*)$/);
  if (!match || safeStr(proficiencyLevel) !== match[2]) {
    return null;
  }

  return `${match[1]}*${match[3]}`;
}

function makeFamilyAggregateKey(sector: string, title: string, familyKey: string): string {
  return `${sector}\u001f${title}\u001f${familyKey}`;
}

function buildFamilySignature(family: FamilyAggregate): string {
  const levels = sortLevels(family.levels);

  return JSON.stringify({
    title: family.title,
    description: family.description,
    skillType: family.skillType,
    isEmerging: family.isEmerging,
    isCasl: family.isCasl,
    tscType: family.tscType,
    tscTitle: family.tscTitle,
    tscDescription: family.tscDescription,
    tscCategory: family.tscCategory,
    levels: levels.map((level) => ({
      level,
      proficiencyDescription: family.proficiencies[level]?.proficiencyDescription ?? '',
      knowledgeItems: [...(family.proficiencies[level]?.knowledgeItems ?? [])].sort((left, right) => left.localeCompare(right)),
      abilityItems: [...(family.proficiencies[level]?.abilityItems ?? [])].sort((left, right) => left.localeCompare(right)),
    })),
  });
}

function getFamilyAggregates(dataset: NormalizedDataset): Map<string, FamilyAggregate> {
  const aggregates = new Map<string, FamilyAggregate>();

  for (const row of dataset.tscToUnique) {
    const code = safeStr(row.tsc_code);
    const proficiency = safeStr(row.proficiency_level);
    const title = safeStr(row.parent_skill_title);
    if (!code || !title) {
      continue;
    }

    const info = dataset.tscInfoByCode[code];
    const sector = safeStr(row.sector_title) || info?.sector || '';
    const familyKey = deriveTscFamilyKey(code, proficiency) ?? code;
    const aggregateKey = makeFamilyAggregateKey(sector, title, familyKey);
    const skillRow = dataset.uniqueSkillByTitle[title];
    const kAndA = dataset.kAndAByCodeProf[`${code}|${proficiency}`];

    if (!aggregates.has(aggregateKey)) {
      aggregates.set(aggregateKey, {
        aggregateKey,
        familyKey,
        sector,
        title,
        description: safeStr(skillRow?.parent_skill_description ?? row.parent_skill_description),
        skillType: safeStr(row.skill_type ?? skillRow?.skill_type),
        isEmerging: toBool(row['Emerging Skills'] ?? skillRow?.['Emerging Skills']),
        isCasl: toBool(row['CASL Skills'] ?? skillRow?.['CASL Skills']),
        tscType: info?.type ?? '',
        tscTitle: info?.title || code,
        tscDescription: info?.description ?? '',
        tscCategory: info?.category ?? '',
        memberCodes: new Set(),
        levels: new Set(),
        proficiencies: {},
      });
    }

    const aggregate = aggregates.get(aggregateKey)!;
    aggregate.memberCodes.add(code);
    if (proficiency) {
      aggregate.levels.add(proficiency);
    }

    const proficiencyRecord = ensureFamilyProficiencyRecord(
      aggregate.proficiencies,
      proficiency,
      kAndA?.proficiencyDescription ?? '',
    );
    pushUniqueText(proficiencyRecord.knowledgeItems, kAndA?.knowledgeItems ?? []);
    pushUniqueText(proficiencyRecord.abilityItems, kAndA?.abilityItems ?? []);
  }

  return aggregates;
}

function makeFallbackSkillDefinition(
  dataset: NormalizedDataset,
  code: string,
  sector: string,
  title: string,
  proficiency: string,
  type: string,
  skillType: string,
  isEmerging: boolean,
  isCasl: boolean,
): SkillDefinition {
  const info = dataset.tscInfoByCode[code];
  const skillRow = dataset.uniqueSkillByTitle[title];
  const description = safeStr(skillRow?.parent_skill_description);
  const kAndA = dataset.kAndAByCodeProf[`${code}|${proficiency}`];
  const familyKey = deriveTscFamilyKey(code, proficiency) ?? code;
  const aggregateKey = makeFamilyAggregateKey(sector, title, familyKey);
  const fingerprint = JSON.stringify({
    title,
    description,
    skillType,
    isEmerging,
    isCasl,
    tscType: info?.type || type,
    tscTitle: info?.title || code,
    tscDescription: info?.description ?? '',
    tscCategory: info?.category ?? '',
    levels: [
      {
        level: proficiency,
        proficiencyDescription: kAndA?.proficiencyDescription ?? '',
        knowledgeItems: [...(kAndA?.knowledgeItems ?? [])].sort((left, right) => left.localeCompare(right)),
        abilityItems: [...(kAndA?.abilityItems ?? [])].sort((left, right) => left.localeCompare(right)),
      },
    ],
  });

  return {
    skillKey: makeSkillKey(title, fingerprint),
    combinedFamilies: [aggregateKey],
    title,
    description,
    skillType,
    isEmerging,
    isCasl,
  };
}

// Q3 workbooks sometimes append "-1" to only some levels of one numeric
// competency. Treat it as an alias only when both sets are complementary
// and every underlying source record identifies the same competency.
function reconcileLevelSuffixes(dataset: NormalizedDataset, aggregates: Map<string, FamilyAggregate>) {
  const aliases = new Map<string, string>();
  for (const [key, extra] of aggregates) {
    if (!/^[A-Z]+-[A-Z]+-\*\d{3}-\d+\.\d+-1$/.test(extra.familyKey)) continue;
    const base = aggregates.get(key.slice(0, -2));
    if (!base || [...extra.levels].some((level) => base.levels.has(level))) continue;
    if (
      base.description !== extra.description ||
      base.skillType !== extra.skillType ||
      base.isEmerging !== extra.isEmerging ||
      base.isCasl !== extra.isCasl
    )
      continue;
    const codes = [...base.memberCodes, ...extra.memberCodes];
    if (
      !base.sector ||
      !base.tscTitle ||
      !base.tscDescription ||
      !base.tscCategory ||
      !codes.every((code) => {
        const info = dataset.tscInfoByCode[code];
        return (
          info?.sector === base.sector &&
          info.type === base.tscType &&
          info.title === base.tscTitle &&
          info.description === base.tscDescription &&
          info.category === base.tscCategory
        );
      })
    )
      continue;
    for (const level of extra.levels) base.levels.add(level);
    for (const code of extra.memberCodes) base.memberCodes.add(code);
    Object.assign(base.proficiencies, extra.proficiencies);
    aliases.set(key, base.aggregateKey);
    aggregates.delete(key);
  }
  return aliases;
}

function getSkillDefinitions(dataset: NormalizedDataset): Map<string, SkillDefinition> {
  const cached = skillDefinitionCache.get(dataset);
  if (cached) {
    return cached;
  }

  const familyAggregates = getFamilyAggregates(dataset);
  const aliases = reconcileLevelSuffixes(dataset, familyAggregates);
  const grouped = new Map<string, { aggregate: FamilyAggregate; combinedFamilies: Set<string> }>();

  for (const aggregate of familyAggregates.values()) {
    const fingerprint = buildFamilySignature(aggregate);
    const skillKey = makeSkillKey(aggregate.title, fingerprint);
    const existing = grouped.get(skillKey);
    if (!existing) {
      grouped.set(skillKey, {
        aggregate,
        combinedFamilies: new Set([aggregate.aggregateKey]),
      });
      continue;
    }

    existing.combinedFamilies.add(aggregate.aggregateKey);
  }

  const definitions = new Map<string, SkillDefinition>();
  for (const { aggregate, combinedFamilies } of grouped.values()) {
    const combinedFamilyList = [...combinedFamilies].sort((left, right) => left.localeCompare(right));
    const fingerprint = buildFamilySignature(aggregate);
    const skillKey = makeSkillKey(aggregate.title, fingerprint);
    const definition: SkillDefinition = {
      skillKey,
      combinedFamilies: combinedFamilyList,
      title: aggregate.title,
      description: aggregate.description,
      skillType: aggregate.skillType,
      isEmerging: aggregate.isEmerging,
      isCasl: aggregate.isCasl,
    };

    for (const familyKey of combinedFamilyList) {
      definitions.set(familyKey, definition);
    }
  }

  for (const [alias, base] of aliases) definitions.set(alias, definitions.get(base)!);
  skillDefinitionCache.set(dataset, definitions);
  return definitions;
}

function resolveSkillVariant(
  dataset: NormalizedDataset,
  code: string,
  proficiency: string,
  type: string,
  mapping: RawRow,
): ResolvedSkillVariant | null {
  const info = dataset.tscInfoByCode[code];
  const title = safeStr(mapping?.parent_skill_title);
  if (!title) {
    return null;
  }

  const sector = info?.sector || safeStr(mapping?.sector_title);
  const familyKey = deriveTscFamilyKey(code, proficiency) ?? code;
  const aggregateKey = makeFamilyAggregateKey(sector, title, familyKey);
  const definition =
    getSkillDefinitions(dataset).get(aggregateKey) ??
    makeFallbackSkillDefinition(
      dataset,
      code,
      sector,
      title,
      proficiency,
      type,
      safeStr(mapping?.skill_type),
      toBool(mapping?.['Emerging Skills']),
      toBool(mapping?.['CASL Skills']),
    );

  const kAndA = dataset.kAndAByCodeProf[`${code}|${proficiency}`];
  return {
    definition,
    tsc: {
      code,
      sector,
      title: info?.title || code,
      type: info?.type || type,
      proficiency,
      proficiencyDescription: kAndA?.proficiencyDescription ?? '',
      knowledgeItems: [...(kAndA?.knowledgeItems ?? [])],
      abilityItems: [...(kAndA?.abilityItems ?? [])],
      category: info?.category ?? '',
      parentSkillTitle: definition.title,
      mappingOnly: mapping.mapping_status === 'mapping only',
      skillType: definition.skillType,
      isEmerging: definition.isEmerging,
      isCasl: definition.isCasl,
    },
  };
}

function sortRoles(roles: SkillRoleReference[]): SkillRoleReference[] {
  return roles
    .map((role) => ({
      ...role,
      proficiencies: sortLevels(role.proficiencies),
      proficiency: sortLevels(role.proficiencies).join(', '),
    }))
    .sort(
      (left, right) =>
        left.name.localeCompare(right.name) || left.track.localeCompare(right.track) || left.sector.localeCompare(right.sector),
    );
}

function finalizeLocalSkill(skill: UniqueSkillAnalysis): UniqueSkillAnalysis {
  const combinedFamilies = [...skill.combinedFamilies].sort((left, right) => left.localeCompare(right));
  const proficiencies = Object.fromEntries(
    Object.entries(skill.proficiencies).map(([level, detail]) => [
      level,
      { ...detail, tscs: [...detail.tscs].sort(compareTscEntries) },
    ]),
  );

  return {
    ...skill,
    combinedFamilies,
    subtitle: buildSkillSubtitle(skill.tscs, combinedFamilies),
    proficiencies,
    proficiencyLevels: sortLevels(Object.keys(skill.proficiencies)),
    tscs: [...skill.tscs].sort(compareTscEntries),
  };
}

function finalizeGlobalSkill(skill: GlobalSkillAnalysis): GlobalSkillAnalysis {
  const combinedFamilies = [...skill.combinedFamilies].sort((left, right) => left.localeCompare(right));
  const proficiencies = Object.fromEntries(
    Object.entries(skill.proficiencies).map(([level, detail]) => [
      level,
      { ...detail, tscs: [...detail.tscs].sort(compareTscEntries) },
    ]),
  );

  return {
    ...skill,
    combinedFamilies,
    subtitle: buildSkillSubtitle(skill.tscs, combinedFamilies),
    proficiencies,
    roles: sortRoles(skill.roles),
    proficiencyLevels: sortLevels(Object.keys(skill.proficiencies)),
    tscs: [...skill.tscs].sort(compareTscEntries),
  };
}

export function buildAnalysis(dataset: NormalizedDataset | null, roleKeys: RoleKey[]): AnalysisResults | null {
  if (!dataset || roleKeys.length === 0) {
    return null;
  }

  const cacheKey = makeCacheKey(roleKeys);
  let datasetCache = analysisCache.get(dataset);
  if (!datasetCache) {
    datasetCache = new Map();
    analysisCache.set(dataset, datasetCache);
  }

  const cached = datasetCache.get(cacheKey);
  if (cached !== undefined) {
    return cached;
  }

  const byRole = new Map<RoleKey, NormalizedDataset['jobRoleTcsCcs']>();
  for (const key of roleKeys) byRole.set(key, []);
  for (const row of dataset.jobRoleTcsCcs) byRole.get(makeRoleKey(row))?.push(row);
  const roleResults: AnalysisResults['roles'] = {};
  const globalSkills: AnalysisResults['uniqueSkills'] = {};
  let totalTscs = 0;

  for (const roleKey of roleKeys) {
    const roleMeta = dataset.roleByKey[roleKey];
    if (!roleMeta) {
      continue;
    }

    const roleTscs = byRole.get(roleKey) ?? [];
    const uniqueSkillsMap = new Map<string, UniqueSkillAnalysis>();
    const tscList: SkillTsc[] = [];

    for (const row of roleTscs) {
      const code = safeStr(row['TSC_CCS Code']);
      const proficiency = safeStr(row['Proficiency Level']);
      const type = safeStr(row['TSC_CCS Type']);
      const info = dataset.tscInfoByCode[code];
      const mappings = dataset.tscMappingsByCodeProf[`${code}|${proficiency}`] ?? [];
      const mapping = mappings[0];
      const kAndA = dataset.kAndAByCodeProf[`${code}|${proficiency}`];
      const baseTsc: SkillTsc = {
        code,
        sector: info?.sector || safeStr(mapping?.sector_title) || safeStr(row.Sector),
        title: info?.title || safeStr(row['TSC_CCS Title']) || code,
        type: info?.type || type,
        proficiency,
        proficiencyDescription: kAndA?.proficiencyDescription ?? '',
        knowledgeItems: [...(kAndA?.knowledgeItems ?? [])],
        abilityItems: [...(kAndA?.abilityItems ?? [])],
        category: info?.category ?? '',
        parentSkillTitle: mappings.map((m) => safeStr(m.parent_skill_title)).join(' / '),
        mappingOnly: mappings.some((m) => m.mapping_status === 'mapping only'),
        skillType: safeStr(mapping?.skill_type),
        isEmerging: toBool(mapping?.['Emerging Skills']),
        isCasl: toBool(mapping?.['CASL Skills']),
      };

      tscList.push(baseTsc);
      totalTscs += 1;

      for (const target of mappings) {
        const resolved = resolveSkillVariant(dataset, code, proficiency, type, target);
        if (!resolved) {
          continue;
        }

        const { definition, tsc } = resolved;

        if (!uniqueSkillsMap.has(definition.skillKey)) {
          uniqueSkillsMap.set(definition.skillKey, {
            skillKey: definition.skillKey,
            combinedFamilies: [...definition.combinedFamilies],
            title: definition.title,
            subtitle: '',
            description: definition.description,
            skillType: definition.skillType,
            isEmerging: definition.isEmerging,
            isCasl: definition.isCasl,
            proficiencies: {},
            proficiencyLevels: [],
            tscs: [],
          });
        }

        const localSkill = uniqueSkillsMap.get(definition.skillKey)!;
        localSkill.combinedFamilies = mergeUniqueStrings(localSkill.combinedFamilies, definition.combinedFamilies);
        const localProficiency = ensureProficiencyRecord(localSkill.proficiencies, proficiency, tsc.proficiencyDescription);
        pushUnique(localProficiency.knowledgeItems, tsc.knowledgeItems);
        pushUnique(localProficiency.abilityItems, tsc.abilityItems);
        pushUniqueTsc(localProficiency.tscs, tsc);
        pushUniqueTsc(localSkill.tscs, tsc);

        if (!globalSkills[definition.skillKey]) {
          globalSkills[definition.skillKey] = {
            skillKey: definition.skillKey,
            combinedFamilies: [...definition.combinedFamilies],
            title: definition.title,
            subtitle: '',
            description: definition.description,
            roles: [],
            proficiencies: {},
            proficiencyLevels: [],
            tscs: [],
          };
        }

        const globalSkill = globalSkills[definition.skillKey];
        globalSkill.combinedFamilies = mergeUniqueStrings(globalSkill.combinedFamilies, definition.combinedFamilies);
        const roleRef = globalSkill.roles.find((item) => item.key === roleKey);
        if (!roleRef) {
          globalSkill.roles.push({
            key: roleKey,
            name: roleMeta.role,
            sector: roleMeta.sector,
            track: roleMeta.track,
            proficiency,
            proficiencies: [proficiency],
          });
        } else if (!roleRef.proficiencies.includes(proficiency)) {
          roleRef.proficiencies.push(proficiency);
        }

        const globalProficiency = ensureProficiencyRecord(globalSkill.proficiencies, proficiency, tsc.proficiencyDescription);
        pushUnique(globalProficiency.knowledgeItems, tsc.knowledgeItems);
        pushUnique(globalProficiency.abilityItems, tsc.abilityItems);
        pushUniqueTsc(globalProficiency.tscs, tsc);
        pushUniqueTsc(globalSkill.tscs, tsc);
      }
    }

    const uniqueSkills = Array.from(uniqueSkillsMap.values()).map(finalizeLocalSkill).sort(compareSkillEntries);

    roleResults[roleKey] = {
      role: roleMeta.role,
      sector: roleMeta.sector,
      track: roleMeta.track,
      description: roleMeta.description,
      performance: roleMeta.performance,
      cwf: dataset.roleCwfByKey[roleKey] ?? [],
      uniqueSkills,
      tscs: [...tscList].sort(compareTscEntries),
    };
  }

  const finalizedGlobalSkills = Object.values(globalSkills).map(finalizeGlobalSkill).sort(compareSkillEntries);
  const uniqueSkillKeys = finalizedGlobalSkills.map((skill) => skill.skillKey);
  const uniqueSkills = finalizedGlobalSkills.reduce<AnalysisResults['uniqueSkills']>((acc, skill) => {
    acc[skill.skillKey] = skill;
    return acc;
  }, {});
  const filteredRoleKeys = roleKeys.filter((key) => key in roleResults);

  const result = {
    roles: roleResults,
    roleKeys: filteredRoleKeys,
    uniqueSkills,
    uniqueSkillKeys,
    totalRoles: filteredRoleKeys.length,
    totalUniqueSkills: uniqueSkillKeys.length,
    totalTscs,
  };

  if (datasetCache.size >= 4) datasetCache.delete(datasetCache.keys().next().value!);
  datasetCache.set(cacheKey, result);
  return result;
}

export function buildSkillsIndex(dataset: NormalizedDataset | null, roleKeys?: RoleKey[]): AnalysisResults | null {
  if (!dataset) {
    return null;
  }

  const effectiveRoleKeys = roleKeys?.length ? roleKeys : dataset.roles.map((role) => role.key);
  return buildAnalysis(dataset, effectiveRoleKeys);
}

export function comparisonSubtitle(left: UniqueSkillAnalysis | null, right: UniqueSkillAnalysis | null) {
  if (!left || !right) return left?.subtitle ?? right?.subtitle ?? '';
  return buildSkillSubtitle([...left.tscs, ...right.tscs], [...new Set([...left.combinedFamilies, ...right.combinedFamilies])]);
}

export function buildCompareRows(
  results: AnalysisResults | null,
  role1Key: RoleKey | null,
  role2Key: RoleKey | null,
): CompareSkillRow[] {
  if (!results || !role1Key || !role2Key) {
    return [];
  }

  const role1 = results.roles[role1Key];
  const role2 = results.roles[role2Key];
  if (!role1 || !role2) {
    return [];
  }

  const skills1 = new Map(role1.uniqueSkills.map((skill) => [skill.skillKey, skill]));
  const skills2 = new Map(role2.uniqueSkills.map((skill) => [skill.skillKey, skill]));
  const skillKeys = Array.from(new Set([...skills1.keys(), ...skills2.keys()])).sort((leftKey, rightKey) => {
    const left = skills1.get(leftKey) ?? skills2.get(leftKey)!;
    const right = skills1.get(rightKey) ?? skills2.get(rightKey)!;
    return compareSkillEntries(left, right);
  });

  const seenTitles = new Set<string>();
  const distinctVariants = new Set<string>();
  for (const key of skillKeys) {
    const { title } = skills1.get(key) ?? skills2.get(key)!;
    if (seenTitles.has(title)) distinctVariants.add(title);
    seenTitles.add(title);
  }

  return skillKeys.map((skillKey) => {
    const skill1 = skills1.get(skillKey) ?? null;
    const skill2 = skills2.get(skillKey) ?? null;
    const display = skill1 ?? skill2!;

    return {
      skillKey,
      title: display.title,
      subtitle: distinctVariants.has(display.title)
        ? 'Variant · ' + buildSkillSubtitle([...(skill1?.tscs ?? []), ...(skill2?.tscs ?? [])], display.combinedFamilies, true)
        : comparisonSubtitle(skill1, skill2),
      skill1,
      skill2,
      prof1: skill1
        ? skill1.proficiencyLevels.map((level) => getLevelSortValue(level)).filter((level): level is number => level !== null)
        : [],
      prof2: skill2
        ? skill2.proficiencyLevels.map((level) => getLevelSortValue(level)).filter((level): level is number => level !== null)
        : [],
    };
  });
}

export function buildAnalysisFromRoleAnalyses(roleAnalyses: RoleAnalysisRecord[]): AnalysisResults | null {
  if (!roleAnalyses.length) {
    return null;
  }

  const roles: AnalysisResults['roles'] = {};
  const globalSkills: AnalysisResults['uniqueSkills'] = {};
  let totalTscs = 0;

  for (const roleAnalysis of roleAnalyses) {
    const uniqueSkills = [...roleAnalysis.uniqueSkills].map(finalizeLocalSkill).sort(compareSkillEntries);
    roles[roleAnalysis.roleKey] = {
      role: roleAnalysis.role,
      sector: roleAnalysis.sector,
      track: roleAnalysis.track,
      description: roleAnalysis.description,
      performance: roleAnalysis.performance,
      cwf: roleAnalysis.cwf,
      uniqueSkills,
      tscs: [...roleAnalysis.tscs].sort(compareTscEntries),
    };
    totalTscs += roleAnalysis.tscs.length;

    for (const skill of uniqueSkills) {
      if (!globalSkills[skill.skillKey]) {
        globalSkills[skill.skillKey] = {
          skillKey: skill.skillKey,
          combinedFamilies: [...skill.combinedFamilies],
          title: skill.title,
          subtitle: '',
          description: skill.description,
          roles: [],
          proficiencies: {},
          proficiencyLevels: [],
          tscs: [],
        };
      }

      const globalSkill = globalSkills[skill.skillKey];
      globalSkill.combinedFamilies = mergeUniqueStrings(globalSkill.combinedFamilies, skill.combinedFamilies);
      globalSkill.roles.push({
        key: roleAnalysis.roleKey,
        name: roleAnalysis.role,
        sector: roleAnalysis.sector,
        track: roleAnalysis.track,
        proficiency: skill.proficiencyLevels.join(', '),
        proficiencies: [...skill.proficiencyLevels],
      });

      for (const level of skill.proficiencyLevels) {
        const localLevel = skill.proficiencies[level];
        if (!localLevel) {
          continue;
        }

        const globalLevel = ensureProficiencyRecord(globalSkill.proficiencies, level, localLevel.proficiencyDescription);
        pushUnique(globalLevel.knowledgeItems, localLevel.knowledgeItems);
        pushUnique(globalLevel.abilityItems, localLevel.abilityItems);
        for (const tsc of localLevel.tscs) {
          pushUniqueTsc(globalLevel.tscs, tsc);
          pushUniqueTsc(globalSkill.tscs, tsc);
        }
      }
    }
  }

  const finalizedGlobalSkills = Object.values(globalSkills).map(finalizeGlobalSkill).sort(compareSkillEntries);
  const uniqueSkillKeys = finalizedGlobalSkills.map((skill) => skill.skillKey);

  return {
    roles,
    roleKeys: roleAnalyses.map((roleAnalysis) => roleAnalysis.roleKey),
    uniqueSkills: finalizedGlobalSkills.reduce<AnalysisResults['uniqueSkills']>((acc, skill) => {
      acc[skill.skillKey] = skill;
      return acc;
    }, {}),
    uniqueSkillKeys,
    totalRoles: roleAnalyses.length,
    totalUniqueSkills: uniqueSkillKeys.length,
    totalTscs,
  };
}

export function buildAnalysisResultsFromSkillIndex(
  skillIndex: GlobalSkillAnalysis[],
  roleKeys: RoleKey[],
): AnalysisResults | null {
  if (!skillIndex.length) {
    return null;
  }

  const sortedSkills = [...skillIndex].sort(compareSkillEntries);
  const uniqueSkills = sortedSkills.reduce<AnalysisResults['uniqueSkills']>((acc, skill) => {
    acc[skill.skillKey] = skill;
    return acc;
  }, {});
  const uniqueSkillKeys = sortedSkills.map((skill) => skill.skillKey);
  let totalTscs = 0;

  for (const skill of sortedSkills) {
    for (const level of skill.proficiencyLevels) {
      totalTscs += skill.proficiencies[level]?.tscs.length ?? 0;
    }
  }

  return {
    roles: {},
    roleKeys,
    uniqueSkills,
    uniqueSkillKeys,
    totalRoles: roleKeys.length,
    totalUniqueSkills: uniqueSkillKeys.length,
    totalTscs,
  };
}
