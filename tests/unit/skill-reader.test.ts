import { mount, flushPromises } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import { describe, expect, it } from 'vitest';
import { createNormalizedDataset } from '../../src/lib/skills-framework/parser';
import RoleView from '../../src/components/results/RoleView.vue';
import CompareView from '../../src/components/results/CompareView.vue';
import SkillView from '../../src/components/results/SkillView.vue';
import DetailPanel from '../../src/components/detail/DetailPanel.vue';
import { useDatasetStore } from '../../src/stores/dataset';
import { useExplorerStore } from '../../src/stores/explorer';

async function setup(count = 1, page: 'roles' | 'skills' | 'compare' = 'skills') {
  const Results = { roles: RoleView, skills: SkillView, compare: CompareView }[page];
  const pinia = createPinia();
  const store = useExplorerStore(pinia);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/' + page, name: page, component: Results }],
  });
  await router.push('/' + page);
  const roles = ['Product Manager', 'Designer'].map((role) => ({ Sector: 'Design', Track: 'Business', 'Job Role': role }));
  const names = ['Communication', 'Facilitation', 'Collaboration'];
  const data = createNormalizedDataset({
    jobRoleDescriptions: roles,
    jobRoleTcsCcs: roles.flatMap((r) =>
      names.map((name, i) => ({ ...r, 'TSC_CCS Code': name, 'Proficiency Level': String(i + 1) })),
    ),
    tscToUnique: names.map((name, i) => ({ tsc_code: name, proficiency_level: String(i + 1), parent_skill_title: name })),
    tscKAndA: names.map((name, i) => ({
      'TSC_CCS Code': name,
      'Proficiency Level': String(i + 1),
      'Knowledge / Ability Items': 'Learn ' + name,
    })),
    uniqueSkillsList: [],
    jobRoleCwfKt: [],
  })!;
  useDatasetStore(pinia).setDataset(data, 'upload');
  store.setSelection(data.roles.slice(0, count).map((r) => r.key));
  await store.runAnalysis(data);
  if (page === 'roles') await store.openRole(data, data.roles[0].key);
  const view = mount(
    { components: { Results, DetailPanel }, template: '<Results /><DetailPanel />' },
    { attachTo: document.body, global: { plugins: [pinia, router] } },
  );
  await flushPromises();
  return { view, store };
}

describe('skill index and reader', () => {
  it('uses a compact reference column for one role and follows the chosen order in full view', async () => {
    const { view, store } = await setup();
    expect(view.get('thead').text()).toContain('Framework reference');
    expect(view.get('tr[data-index="0"]').attributes('style')).toContain('46px');
    await view.get('[aria-label="Comfortable"]').trigger('click');
    expect(view.get('tr[data-index="0"]').attributes('style')).toContain('64px');
    await view.get('th:nth-child(3) button').trigger('click');
    await view.get('tr[data-index="0"]').trigger('dblclick');
    expect(view.get('.reader.expanded h2').text()).toBe('Communication');
    await view.get('[aria-label="Next skill"]').trigger('click');
    expect(view.get('.reader.expanded h2').text()).toBe('Facilitation');
    expect(view.get('.statements').text()).toContain('Learn Facilitation');
    await view.get('[aria-label="Dock inspector"]').trigger('click');
    expect(view.find('.reader.expanded').exists()).toBe(false);
    await view.get('[aria-label="Close details"]').trigger('click');
    expect(store.detail.open).toBe(false);
    view.unmount();
  });
  it('keeps roles when comparing and supports keyboard navigation through filtered results', async () => {
    const { view, store } = await setup(2);
    expect(view.get('thead').text()).toContain('Roles');
    store.setSkillSearchQuery('co');
    await flushPromises();
    expect(view.findAll('tr[data-index]')).toHaveLength(2);
    await view.get('tr[data-index="0"]').trigger('keydown', { key: 'Enter' });
    expect(view.get('.reader h2').text()).toBe('Collaboration');
    await view.get('.reader').trigger('keydown', { key: 'ArrowDown' });
    expect(view.get('.reader h2').text()).toBe('Communication');
    expect(view.get('.reader').text()).toContain('Required by 2 roles');
    view.unmount();
  });
  it.each(['roles', 'compare', 'compare cell'] as const)('retains %s reader context and restores focus', async page => {
    const { view, store } = await setup(2, page === 'roles' ? 'roles' : 'compare');
    const selector = page === 'compare cell' ? '.matrix-levels' : '[data-reader-key]';
    await view.get(selector).trigger('click');
    const before = store.detail;
    expect(before.open).toBe(true);
    await view.get('[aria-label="Next skill"]').trigger('click');
    expect(store.detail.kind).toBe(before.kind);
    expect(store.detail.roleKey).toBe(before.roleKey);
    expect(store.detail.skillKey).not.toBe(before.skillKey);
    const key = store.detail.skillKey;
    await view.get('[aria-label="Close details"]').trigger('click');
    await flushPromises();
    expect(document.activeElement?.getAttribute('data-reader-key')).toBe(key);
    view.unmount();
  });
  it('shows every compared role in the reader and narrows to one on request', async () => {
    const { view, store } = await setup(2, 'compare');
    await view.get('tbody tr').trigger('click');
    const columns = () => view.findAll('.reader .columns button');
    expect(columns().map((el) => el.text())).toEqual(['DesignerBusiness · DesignLevel 3', 'Product ManagerBusiness · DesignLevel 3']);
    await columns()[1].trigger('click');
    expect(store.detail.roleKey).toBe(store.analyzedRoleKeys[1]);
    await columns()[1].trigger('click');
    expect(store.detail.roleKey).toBeNull();
    view.unmount();
  });
});
