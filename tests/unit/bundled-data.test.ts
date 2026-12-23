// @vitest-environment node
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { expect, it } from 'vitest';
import { createNormalizedDataset } from '../../src/lib/skills-framework/parser';
import { buildAnalysis, buildAnalysisFromRoleAnalyses } from '../../src/lib/skills-framework/analysis';
import type { DatasetRawData } from '../../src/lib/skills-framework/types';

it('preserves assignment counts and distinct parent links in the shipped archive and cached analysis', async () => {
  const archive = await JSZip.loadAsync(await readFile('public/data/skills-framework-data.json.zip'));
  const raw: DatasetRawData = JSON.parse(await archive.file('skills-framework-data.json')!.async('string'));
  const data = createNormalizedDataset(raw)!;
  const start = performance.now();
  const results = buildAnalysis(
    data,
    data.roles.map((r) => r.key),
  )!;
  console.info('Full analysis (ms)', Math.round(performance.now() - start), 'variants', results.totalUniqueSkills);
  expect(results.totalRoles).toBe(raw.jobRoleDescriptions.length);
  expect(results.totalTscs).toBe(raw.jobRoleTcsCcs.length);
  let expected = 0,
    actual = 0;
  for (const row of data.jobRoleTcsCcs) {
    const code = String(row['TSC_CCS Code']).trim(),
      level = String(row['Proficiency Level']).trim();
    expected += data.tscMappingsByCodeProf[code + '|' + level]?.length ?? 0;
  }
  for (const role of Object.values(results.roles)) {
    for (const skill of role.uniqueSkills) {
      actual += skill.tscs.length;
      if (!skill.title || skill.title === 'No mapping') throw Error('Unexpected placeholder skill');
    }
  }
  expect(actual).toBe(expected);
  const pair = ['Design|||Business|||Product Manager', 'Design|||Business|||Design Facilitator'];
  const design = buildAnalysis(data, pair)!;
  const titled = (title: string) => design.uniqueSkillKeys.map((key) => design.uniqueSkills[key]).filter((skill) => skill.title === title);
  const levels = (title: string) => pair.map((key) => design.roles[key].uniqueSkills.find((skill) => skill.title === title));
  expect(titled('Collaboration')).toHaveLength(1);
  expect(titled('Collaboration')[0].subtitle).toContain('2 CCS codes');
  expect(levels('Collaboration').map((skill) => skill?.proficiencyLevels)).toEqual([['Intermediate'], ['Advanced']]);
  expect(titled('Emerging Technology Synthesis')).toHaveLength(1);
  expect(levels('Emerging Technology Synthesis').map((skill) => skill?.proficiencyLevels)).toEqual([['4'], ['3']]);
  expect(levels('Emerging Technology Synthesis').map((skill) => skill?.tscs.map((t) => t.code))).toEqual([['DSN-SNA-4011-1.1-1'], ['DSN-SNA-3011-1.1']]);
  const keys = results.roleKeys.slice(0, 10);
  const cached = buildAnalysisFromRoleAnalyses(keys.map((roleKey) => ({ roleKey, ...results.roles[roleKey] })))!;
  const direct = buildAnalysis(data, keys)!;
  expect(cached.uniqueSkillKeys).toEqual(direct.uniqueSkillKeys);
  expect(cached.totalTscs).toBe(direct.totalTscs);
}, 60000);
