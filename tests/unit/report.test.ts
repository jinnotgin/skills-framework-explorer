import { flushPromises, mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, expect, it, vi } from 'vitest';
import ReportActions from '../../src/components/ui/ReportActions.vue';
import { csvRows, delimited, reportFilename, roleRequirements, skillCodes } from '../../src/lib/skills-framework/report';
import { buildAnalysis } from '../../src/lib/skills-framework/analysis';
import { createNormalizedDataset } from '../../src/lib/skills-framework/parser';

const scope = {
  name: 'Comparison',
  roles: ['Product Manager', 'Design Facilitator'],
  filter: 'Different levels / negotiation',
  date: '2026-12-23',
  source: 'Q3',
};

afterEach(() => vi.unstubAllGlobals());

it('keeps CSV rectangular with filter and source, and creates contextual filenames', () => {
  const rows = csvRows([['Skill'], ['Collaboration']], scope);
  expect(rows[0]).toEqual(['Skill', 'Selection', 'Filter', 'Export date (UTC)', 'Dataset']);
  expect(rows[1]).toEqual(['Collaboration', 'Product Manager / Design Facilitator', scope.filter, scope.date, scope.source]);
  expect(reportFilename(scope, 'Requirements')).toBe(
    'Comparison_Product-Manager_Design-Facilitator_Different-levels-negotiation_2026-12-23_Requirements.csv',
  );
  expect(delimited(csvRows([['Skill'], ['Data']], { ...scope, filter: '=1+2' }), ',')).toContain("'=1+2");
});

it('exports codes and levels associated with their original roles, never a cross product', () => {
  const roles = scope.roles.map((role) => ({ Sector: 'Design', Track: 'Business', 'Job Role': role }));
  const assignments = roles.map((role, i) => ({
    ...role,
    'TSC_CCS Code': 'ABC-DEF-' + (3 + i) + '011-1.1',
    'Proficiency Level': String(i + 3),
  }));
  const data = createNormalizedDataset({
    jobRoleDescriptions: roles,
    jobRoleTcsCcs: assignments,
    tscToUnique: assignments.map((row) => ({
      tsc_code: row['TSC_CCS Code'],
      proficiency_level: row['Proficiency Level'],
      parent_skill_title: 'Negotiation',
    })),
    tscKAndA: [],
    uniqueSkillsList: [],
    jobRoleCwfKt: [],
  })!;
  const results = buildAnalysis(
    data,
    data.roles.map((r) => r.key),
  )!;
  const rows = roleRequirements(Object.values(results.roles).map((r) => ({ label: r.role, skills: r.uniqueSkills })));
  expect(rows.slice(1).map((r) => [r[0], r[3], r[6]])).toEqual(
    expect.arrayContaining([
      ['Product Manager', 'ABC-DEF-3011-1.1', '3'],
      ['Design Facilitator', 'ABC-DEF-4011-1.1', '4'],
    ]),
  );
  expect(rows).toHaveLength(3);
  expect(skillCodes({ tscs: Object.values(results.roles).flatMap((role) => role.tscs) })).toContain('ABC-DEF-4011-1.1');
});

it('separates copying the current page from copying all detailed results', async () => {
  const writeText = vi.fn();
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  const details = vi.fn(async () => [['Code'], ['XYZ']]);
  const view = mount(ReportActions, {
    props: {
      ...scope,
      name: 'Matrix',
      count: 71,
      rows: () => [['Entire summary']],
      visible: () => [['Page 2']],
      details,
    },
    global: { plugins: [createPinia()] },
  });
  async function copy(label: string) {
    await view.get('.excel-btn').trigger('click');
    expect(view.text()).toContain('71 results · 2 roles');
    await view
      .findAll('button')
      .find((b) => b.text() === label)!
      .trigger('click');
    await flushPromises();
  }
  await copy('Copy visible page');
  expect(writeText).toHaveBeenCalledWith('Page 2');
  expect(details).not.toHaveBeenCalled();
  await copy('Copy full requirements');
  expect(writeText).toHaveBeenCalledWith('Code\r\nXYZ');
  await view.setProps({ count: 0 });
  expect(view.get('button').attributes('disabled')).toBeDefined();
  view.unmount();
});
