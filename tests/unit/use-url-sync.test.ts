// @vitest-environment jsdom

import { defineComponent, h, nextTick } from 'vue';
import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount, flushPromises } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';

import { useUrlSync } from '../../src/composables/useUrlSync';
import { createNormalizedDataset } from '../../src/lib/skills-framework/parser';
import type { DatasetRawData } from '../../src/lib/skills-framework/types';
import { useDatasetStore } from '../../src/stores/dataset';
import { useExplorerStore } from '../../src/stores/explorer';

const fixture: DatasetRawData = {
  jobRoleDescriptions: [
    {
      Sector: 'Technology',
      Track: 'Engineering',
      'Job Role': 'Frontend Engineer',
      'Job Role Description': 'Builds product interfaces.',
      'Performance Expectation': 'Ships reliable UI.',
    },
    {
      Sector: 'Technology',
      Track: 'Engineering',
      'Job Role': 'Staff Frontend Engineer',
      'Job Role Description': 'Leads product interfaces.',
      'Performance Expectation': 'Raises architecture quality.',
    },
  ],
  jobRoleTcsCcs: [
    {
      Sector: 'Technology',
      Track: 'Engineering',
      'Job Role': 'Frontend Engineer',
      'TSC_CCS Code': 'TSC001',
      'TSC_CCS Type': 'TSC',
      'Proficiency Level': '3',
    },
    {
      Sector: 'Technology',
      Track: 'Engineering',
      'Job Role': 'Staff Frontend Engineer',
      'TSC_CCS Code': 'TSC001',
      'TSC_CCS Type': 'TSC',
      'Proficiency Level': '5',
    },
  ],
  tscKAndA: [
    {
      Sector: 'Technology',
      'TSC_CCS Code': 'TSC001',
      'TSC_CCS Type': 'TSC',
      'TSC_CCS Title': 'Component Engineering',
      'TSC_CCS Description': 'Build reusable components.',
      'TSC_CCS Category': 'Engineering',
      'Proficiency Level': '3',
      'Proficiency Description': 'Delivers scoped components.',
      'Knowledge / Ability Items': 'Component composition',
      'Knowledge / Ability Classification': 'Knowledge',
    },
    {
      Sector: 'Technology',
      'TSC_CCS Code': 'TSC001',
      'TSC_CCS Type': 'TSC',
      'TSC_CCS Title': 'Component Engineering',
      'TSC_CCS Description': 'Build reusable components.',
      'TSC_CCS Category': 'Engineering',
      'Proficiency Level': '5',
      'Proficiency Description': 'Leads shared systems.',
      'Knowledge / Ability Items': 'System design',
      'Knowledge / Ability Classification': 'Ability',
    },
  ],
  tscToUnique: [
    {
      tsc_code: 'TSC001',
      proficiency_level: '3',
      parent_skill_title: 'Component Architecture',
      parent_skill_description: 'Reusable UI architecture.',
      skill_type: 'Technical',
      'Emerging Skills': '',
      'CASL Skills': '',
    },
    {
      tsc_code: 'TSC001',
      proficiency_level: '5',
      parent_skill_title: 'Component Architecture',
      parent_skill_description: 'Reusable UI architecture.',
      skill_type: 'Technical',
      'Emerging Skills': '',
      'CASL Skills': '',
    },
  ],
  uniqueSkillsList: [
    {
      parent_skill_title: 'Component Architecture',
      parent_skill_description: 'Reusable UI architecture.',
    },
  ],
  jobRoleCwfKt: [],
};

const roleKeys = [
  'Technology|||Engineering|||Frontend Engineer',
  'Technology|||Engineering|||Staff Frontend Engineer',
];

const SyncHarness = defineComponent({
  name: 'SyncHarness',
  setup() {
    useUrlSync();
    return () => h('div');
  },
});

async function mountHarness(initialPath: string) {
  const pinia = createPinia();
  setActivePinia(pinia);

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { name: 'roles', path: '/roles', component: SyncHarness },
      { name: 'matrix', path: '/matrix', component: SyncHarness },
      { name: 'compare', path: '/compare', component: SyncHarness },
      { name: 'skills', path: '/skills', component: SyncHarness },
    ],
  });

  await router.push(initialPath);

  const wrapper = mount(SyncHarness, {
    global: {
      plugins: [pinia, router],
    },
  });
  await router.isReady();

  return { wrapper, router };
}

async function settle() {
  await flushPromises();
  await nextTick();
  await flushPromises();
}

describe('useUrlSync', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('hydrates compare view params on initial load', async () => {
    const { wrapper } = await mountHarness(
      `/compare?roles=${encodeURIComponent(roleKeys[0])}&roles=${encodeURIComponent(roleKeys[1])}&role1=${encodeURIComponent(roleKeys[1])}&role2=${encodeURIComponent(roleKeys[0])}&filter=diff&details=1`,
    );

    const datasetStore = useDatasetStore();
    const explorerStore = useExplorerStore();
    datasetStore.setDataset(createNormalizedDataset(fixture), 'upload');

    await settle();

    expect(explorerStore.analysisResults?.roleKeys).toEqual(roleKeys);
    expect(explorerStore.compareSelection).toEqual({
      role1: roleKeys[1],
      role2: roleKeys[0],
    });
    expect(explorerStore.compareFilter).toBe('diff');
    expect(explorerStore.compareShowDescriptions).toBe(true);

    wrapper.unmount();
  });

  it('derives compare analysis roles from role1 and role2 when roles are absent', async () => {
    const { wrapper } = await mountHarness(
      `/compare?role1=${encodeURIComponent(roleKeys[1])}&role2=${encodeURIComponent(roleKeys[0])}&filter=diff&details=1`,
    );

    const datasetStore = useDatasetStore();
    const explorerStore = useExplorerStore();
    datasetStore.setDataset(createNormalizedDataset(fixture), 'upload');

    await settle();

    expect(explorerStore.analysisResults?.roleKeys).toEqual([roleKeys[1], roleKeys[0]]);
    expect(explorerStore.compareSelection).toEqual({
      role1: roleKeys[1],
      role2: roleKeys[0],
    });
    expect(explorerStore.compareFilter).toBe('diff');
    expect(explorerStore.compareShowDescriptions).toBe(true);

    wrapper.unmount();
  });

  it('hydrates skills detail params on initial load', async () => {
    const { wrapper } = await mountHarness(
      `/skills?roles=${encodeURIComponent(roleKeys[0])}&skill=${encodeURIComponent('Component Architecture')}&role=${encodeURIComponent(roleKeys[0])}&q=${encodeURIComponent('component')}`,
    );

    const datasetStore = useDatasetStore();
    const explorerStore = useExplorerStore();
    datasetStore.setDataset(createNormalizedDataset(fixture), 'upload');

    await settle();

    expect(explorerStore.analysisResults?.roleKeys).toEqual([roleKeys[0]]);
    expect(explorerStore.skillSearchQuery).toBe('component');
    expect(explorerStore.detail.open).toBe(true);
    expect(explorerStore.detail.kind).toBe('skill-centric');
    expect(explorerStore.detail.skillTitle).toBe('Component Architecture');
    expect(explorerStore.detail.focusedRoleKey).toBe(roleKeys[0]);

    wrapper.unmount();
  });

  it('opens global skills detail from URL without roles selection', async () => {
    const { wrapper } = await mountHarness(
      `/skills?skill=${encodeURIComponent('Component Architecture')}&role=${encodeURIComponent(roleKeys[0])}&q=${encodeURIComponent('component')}`,
    );

    const datasetStore = useDatasetStore();
    const explorerStore = useExplorerStore();
    datasetStore.setDataset(createNormalizedDataset(fixture), 'upload');

    await settle();

    expect(explorerStore.analysisResults?.roleKeys).toEqual([roleKeys[0]]);
    expect(explorerStore.skillSearchQuery).toBe('component');
    expect(explorerStore.detail.open).toBe(true);
    expect(explorerStore.detail.kind).toBe('skill-centric');
    expect(explorerStore.detail.skillTitle).toBe('Component Architecture');
    expect(explorerStore.detail.focusedRoleKey).toBe(roleKeys[0]);

    wrapper.unmount();
  });
  it('restores matrix scope and search from a shared link', async () => {
    const {wrapper} = await mountHarness('/matrix?roles=' + encodeURIComponent(roleKeys[0]) + '&q=design&coverage=Partial+coverage&order=desc');
    useDatasetStore().setDataset(createNormalizedDataset(fixture),'upload');
    await settle();
    const store = useExplorerStore();
    expect(store.selectedRoleKeys).toEqual([roleKeys[0]]);
    expect(store.matrixSearchQuery).toBe('design');
    expect(store.skillSearchQuery).toBe('');
    expect(store.matrix.scope).toBe('Partial coverage');
    expect(store.matrix.reverse).toBe(true);
    wrapper.unmount();
  });
  it('steps back through the reader, role and directory, and restores on Forward', async () => {
    const { wrapper, router } = await mountHarness('/roles?q=developer');
    const data = createNormalizedDataset(fixture);
    useDatasetStore().setDataset(data, 'upload');
    await settle();
    const store = useExplorerStore();
    store.setSelection([roleKeys[0]]);
    await store.runAnalysis(data);
    await settle();
    const skill = store.analysisResults!.roles[roleKeys[0]].uniqueSkills[0];
    store.openRoleSkillDetail(skill.skillKey, skill.title, roleKeys[0]);
    await settle();
    expect(router.currentRoute.value.query.skill).toBe(skill.skillKey);
    router.back();
    await settle();
    expect(store.detail.open).toBe(false);
    expect(store.activeRoleKey).toBe(roleKeys[0]);
    router.back();
    await settle();
    expect(store.activeRoleKey).toBeNull();
    expect(store.roleSearchQuery).toBe('developer');
    router.forward();
    await settle();
    router.forward();
    await settle();
    expect(store.detail.kind).toBe('role-skill');
    expect(store.detail.skillKey).toBe(skill.skillKey);
    store.closeDetail();
    await settle();
    router.back();
    await settle();
    expect(store.activeRoleKey).toBeNull();
    wrapper.unmount();
  });
  it.each(['matrix', 'compare'])('restores the reader on a %s deep link', async (view) => {
    const roles = roleKeys.slice(0, 2).map(key => 'roles=' + encodeURIComponent(key)).join('&');
    const { wrapper } = await mountHarness('/'+view+'?'+roles+'&skill=Component+Architecture&role='+encodeURIComponent(roleKeys[0]));
    useDatasetStore().setDataset(createNormalizedDataset(fixture), 'upload');
    await settle();
    expect(useExplorerStore().detail.kind).toBe(view === 'matrix' ? 'role-skill' : 'compare-skill');
    wrapper.unmount();
  });
});
