import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { routeLocationKey } from 'vue-router';
import CompareView from '../../src/components/results/CompareView.vue';
import { useExplorerStore } from '../../src/stores/explorer';
import { normalizeWorkbookRows, uploadProblem } from '../../src/lib/skills-framework/workbookSchema';
import { describe, expect, it } from 'vitest';
import { buildAnalysis } from '../../src/lib/skills-framework/analysis';
import { createNormalizedDataset } from '../../src/lib/skills-framework/parser';
import { delimited, requirements } from '../../src/lib/skills-framework/report';
import { gapNote, incomplete, matchRank, matchesComparison, matchesSkill, findRoles, scopeSkill, skillLinks, unusable } from '../../src/lib/skills-framework/workbench';
import { formatRoleLabel, sortLevels } from '../../src/lib/skills-framework/utils';

const roles = ['A', 'B', 'C', 'D', 'E'].map((Sector) => ({ Sector, Track: 'Production', 'Job Role': 'Production Manager' }));
const data = createNormalizedDataset({
  jobRoleDescriptions: roles,
  jobRoleTcsCcs: [['4'], ['3', '4'], ['3'], [], ['5']].flatMap((levels, i) =>
    levels.map((level) => ({ ...roles[i], 'TSC_CCS Code': 'ABC', 'Proficiency Level': level, 'TSC_CCS Type': 'TSC' })),
  ),
  tscToUnique: ['3', '4'].map((proficiency_level) => ({ tsc_code: 'ABC', proficiency_level, parent_skill_title: 'Advocacy' })),
  tscKAndA: [],
  uniqueSkillsList: [],
  jobRoleCwfKt: [],
})!;
const keys = data.roles.map((role) => role.key);
const results = buildAnalysis(data, keys)!;
const compare = (...roles: number[]) => roles.map((i) => results.roles[keys[i]].uniqueSkills[0]?.proficiencyLevels);

describe('workbench accuracy', () => {
  it('keeps differences at a shared maximum', () => {
    const row = compare(0, 1);
    expect(matchesComparison(row, 'diff')).toBe(true);
    expect(matchesComparison(row, 'levels')).toBe(true);
    expect(matchesComparison(row, 'higher')).toBe(false);
    expect(matchesComparison(row, 'equal')).toBe(false);
  });
  it('compares a role with a small gap and names what is left out', () => {
    const [mapped] = results.roles[keys[0]].tscs;
    const gap = { ...mapped, title: 'Portfolio Craft', code: 'XYZ', parentSkillTitle: '' };
    const small = { ...results.roles[keys[0]], tscs: [mapped, mapped, gap] };
    expect([incomplete(small), unusable(small)]).toEqual([true, false]);
    expect(gapNote([{ label: 'Role A', role: small }])).toBe('Role A: Portfolio Craft (XYZ)');
    expect(unusable({ ...small, tscs: [mapped, gap, gap] })).toBe(true);
    expect(unusable({ ...small, tscs: [] })).toBe(true);
  });
  it('ranks an exact title above prefixes, partial titles and content', () => {
    const skill = (title: string, description = '') => ({ title, subtitle: '', description, tscs: [] });
    const list = [skill('Influence', 'negotiation'), skill('Business Negotiation'), skill('Negotiation Skills'), skill('Negotiation'), skill('Other')];
    expect(list.map((s) => matchRank(s, ' Negotiation '))).toEqual([5, 2, 1, 0, -1]);
  });
  it('narrows a skill to the levels its scoped roles require', () => {
    const skill = results.uniqueSkills[results.uniqueSkillKeys[0]];
    const scoped = scopeSkill(skill, ['C'])!;
    expect(scoped.roles.map((r) => r.sector)).toEqual(['C']);
    expect(scoped.proficiencyLevels).toEqual(['3']);
    expect(scoped.tscs.every((t) => t.proficiency === '3')).toBe(true);
    expect(scopeSkill(skill, ['E'])).toBeNull();
  });
  it('finds roles by every word and puts the closest title first', () => {
    const role = (role: string, sector: string, track = '') => ({ role, sector, track });
    const list = [role('Lead Data Engineer', 'ICT'), role('Data Engineer', 'ICT'), role('Engineer', 'Data Centres'), role('Nurse', 'Healthcare')];
    expect(findRoles(list, 'data engineer').map((r) => r.role)).toEqual(['Data Engineer', 'Lead Data Engineer', 'Engineer']);
    expect(findRoles(list, '')).toEqual(list);
  });
  it('says which upload was rejected and which workbooks are missing', () => {
    expect(uploadProblem(['framework', 'tscMap', 'unique'], ['notes.xlsx'])).toBe('');
    const message = uploadProblem(['framework'], ['notes.xlsx']);
    expect(message).toContain('“notes.xlsx”');
    expect(message).toContain('Unique skills list');
    expect(message).not.toContain('Skills framework dataset');
  });
  it('separates directional differences, equality and missing requirements', () => {
    expect(matchesComparison(compare(0, 2), 'higher')).toBe(true);
    expect(matchesComparison(compare(2, 0), 'lower')).toBe(true);
    expect(matchesComparison(compare(2, 2), 'equal')).toBe(true);
    expect(matchesComparison(compare(0, 3), 'role1')).toBe(true);
    expect(matchesComparison(compare(3, 0), 'levels')).toBe(false);
    expect(matchesComparison(compare(0, 1, 2), 'levels')).toBe(true);
    expect(matchesComparison(compare(0, 0, 3), 'partial')).toBe(true);
    expect(matchesComparison(compare(0, 0, 0), 'equal')).toBe(true);
    expect(matchesComparison(compare(0, 1, 2), 'higher')).toBe(false);
  });
  it('does not infer a missing level from another assignment with the same code', () => {
    expect(incomplete(results.roles[keys[3]])).toBe(true);
    expect(incomplete(results.roles[keys[4]])).toBe(true);
    expect(results.roles[keys[4]].uniqueSkills).toHaveLength(0);
    expect(incomplete(results.roles[keys[0]])).toBe(false);
  });
  it('distinguishes sectors and de-duplicates shared inspector levels', () => {
    expect(new Set(data.roles.map(formatRoleLabel)).size).toBe(5);
    expect(sortLevels(['4', '3', '4'])).toEqual(['3', '4']);
  });
  it('searches and exports the underlying requirements', () => {
    const skills = results.roles[keys[1]].uniqueSkills;
    expect(matchesSkill(skills[0], 'abc')).toBe(true);
    expect(
      requirements(skills)
        .slice(1)
        .map((r) => r[5]),
    ).toEqual(['3', '4']);
  });
  it('quotes CSV and protects spreadsheet cells from formula interpretation', () => {
    expect(delimited([['A,"B"', '=X']], ',')).toBe('"A,""B""","\'=X"');
    expect(delimited([['A\nB', 'C']], '\t')).toBe('A B\tC');
  });
});

describe('quarterly release schema', () => {
  it('retains multiple current parents without counting the same requirement twice', () => {
    const normalized = normalizeWorkbookRows({
      ...data,
      jobRoleDescriptions: [roles[0]],
      jobRoleTcsCcs: [data.jobRoleTcsCcs[0]],
      uniqueSkillsList: [{ skill_title: 'First', skill_description: 'Current description', 'CASL Skills': true }],
      tscToUnique: ['First', 'Second', 'First', 'No mapping'].map((title) => ({
        skills_framework_skill_code: 'ABC',
        skills_framework_skill_pl: '4',
        'Unique skill_updated_skill_title': title,
        'Unique skill_previous_skill_title': 'Old',
      })),
    });
    const result = buildAnalysis(createNormalizedDataset(normalized), [keys[0]])!;
    expect(result.totalTscs).toBe(1);
    expect(skillLinks(Object.values(result.roles))).toBe(2);
    const skills = result.roles[keys[0]].uniqueSkills;
    expect(skills.map((s) => s.title)).toEqual(['First', 'Second']);
    expect(skills[0].isCasl).toBe(true);
    expect(skills[0].description).toBe('Current description');
    expect(skills[1].subtitle).toContain('Mapping only');
  });

  it('keeps explicit unmapped requirements visible without manufacturing a parent', () => {
    const raw = normalizeWorkbookRows({
      ...data,
      tscToUnique: [
        {
          skills_framework_skill_code: 'ABC',
          skills_framework_skill_pl: '4',
          'Unique skill_updated_skill_title': 'No mapping',
          'Unique skill_previous_skill_title': 'Old',
        },
      ],
    });
    const result = buildAnalysis(createNormalizedDataset(raw), [keys[0]])!;
    expect(result.totalTscs).toBe(1);
    expect(result.totalUniqueSkills).toBe(0);
    expect(incomplete(result.roles[keys[0]])).toBe(true);
  });
});

it('filters any number of roles, and offers the directional filters only for two', async () => {
  const pinia = createPinia();
  const store = useExplorerStore(pinia);
  await store.runAnalysis(data, keys.slice(0, 3));
  const view = mount(CompareView, { global: { plugins: [pinia], provide: { [routeLocationKey]: { name: 'compare' } } } });
  const options = () => view.findAll('[role=option]').map((el) => el.text());
  expect(view.get('.quick-filters').text()).toMatch(/All\s*1.*Differences\s*1.*Same\s*0/);
  await view.get('[aria-label^="Filter comparison"]').trigger('click');
  expect(options()).toHaveLength(6);
  document.dispatchEvent(new Event('pointerdown'));
  await view.get('[aria-label^="Focus on roles"]').trigger('click');
  await view.findAll('[role=option]').find((el) => el.text().includes('· A'))!.trigger('click');
  await view.findAll('[role=option]').find((el) => el.text().includes('· C'))!.trigger('click');
  expect(store.compareFocus).toEqual([keys[0], keys[2]]);
  expect(view.findAll('thead th')).toHaveLength(3);
  document.dispatchEvent(new Event('pointerdown'));
  await view.get('[aria-label^="Filter comparison"]').trigger('click');
  await view.findAll('[role=option]').find((el) => el.text().includes('Higher in Production Manager · Production · A'))!.trigger('click');
  expect(store.compareFilter).toBe('higher');
  expect(view.findAll('tbody tr')).toHaveLength(1);
  await view.get('.view-title .link').trigger('click');
  expect(store.compareFilter).toBe('all');
  expect(view.findAll('thead th')).toHaveLength(4);
  view.unmount();
});
