// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { expect, it } from 'vitest';

import RoleFinder from '../../src/components/roles/RoleFinder.vue';
import { createNormalizedDataset } from '../../src/lib/skills-framework/parser';
import { useDatasetStore } from '../../src/stores/dataset';
import { useExplorerStore } from '../../src/stores/explorer';

function setup(picker = false) {
  const pinia = createPinia();
  const role = (role: string, sector: string, track: string) => ({ 'Job Role': role, Sector: sector, Track: track });
  useDatasetStore(pinia).setDataset(
    createNormalizedDataset({
      jobRoleDescriptions: [role('Baker', 'Food', 'Kitchen'), role('Chef', 'Food', 'Kitchen'), role('Nurse', 'Health', 'Care'), role('Pilot', 'Air', 'Flight')],
      jobRoleTcsCcs: [], tscToUnique: [], tscKAndA: [], uniqueSkillsList: [], jobRoleCwfKt: [],
    }),
    'upload',
  );
  return { view: mount(RoleFinder, { props: { picker }, global: { plugins: [pinia] } }), store: useExplorerStore(pinia) };
}
const names = (view: ReturnType<typeof setup>['view']) => view.findAll('tbody .name').map((el) => el.text());

it('combines several sectors, clears them at once and selects every match', async () => {
  const { view, store } = setup();
  const sectors = () => view.findAll('.sectors [type=checkbox]');
  await sectors()[1].setValue(true);
  await sectors()[2].setValue(true);
  expect(names(view)).toEqual(['Baker', 'Chef', 'Nurse']);
  await view.findAll('.finder-status button')[0].trigger('click');
  await flushPromises();
  expect(store.selectedRoleKeys).toHaveLength(3);
  expect(view.get('.finder-status button').text()).toBe('Deselect all 3');
  await view.get('.sectors-head button').trigger('click');
  expect(names(view)).toHaveLength(4);
  expect(store.selectedRoleKeys).toHaveLength(3);
});

it('combines tracks, and drops one that the chosen sectors do not have', async () => {
  const { view, store } = setup();
  await view.get('[aria-label="Tracks"]').trigger('click');
  const option = (name: string) => view.findAll('[role=option]').find((el) => el.text().includes(name))!;
  await option('Kitchen').trigger('click');
  expect(names(view)).toEqual(['Baker', 'Chef']);
  await option('Care').trigger('click');
  expect(names(view)).toEqual(['Baker', 'Chef', 'Nurse']);
  store.sectorFilters = ['Health'];
  await flushPromises();
  expect(store.trackFilters).toEqual(['Care']);
  expect(names(view)).toEqual(['Nurse']);
});

it('opens a profile from a row on the page, and selects from a row in the picker', async () => {
  const page = setup();
  await page.view.get('tbody tr').trigger('click');
  expect(page.store.activeRoleKey).toContain('Pilot');
  expect(page.store.selectedRoleKeys).toEqual([]);
  const picker = setup(true);
  await picker.view.get('tbody tr').trigger('click');
  expect(picker.store.activeRoleKey).toBeNull();
  expect(picker.store.selectedRoleKeys).toHaveLength(1);
});
