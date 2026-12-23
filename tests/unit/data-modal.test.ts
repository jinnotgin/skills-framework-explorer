import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, expect, it, vi } from 'vitest';
import DataModal from '../../src/components/layout/DataModal.vue';
import { preloadedDatasetRepository as repository } from '../../src/lib/skills-framework/preloadedRepository';
import { useDatasetStore } from '../../src/stores/dataset';

afterEach(() => vi.restoreAllMocks());

it('shows the bundled releases separately from the build date and hides checksums', async () => {
  // Keep this fixture independent of future automated workbook refreshes.
  const manifest: import('../../src/lib/skills-framework/types').PreloadedDatasetMetadata = {
    generatedAt: '2026-12-23T04:15:02.415Z',
    sources: [
      { kind: 'framework', version: 'Q3 2026' },
      { kind: 'unique', version: 'Sep 2026' },
      { kind: 'tscMap', version: 'Jun 2026' },
    ],
  };
  vi.spyOn(repository, 'syncPreloadedDataset').mockResolvedValue(manifest);
  vi.spyOn(repository, 'getDatasetMeta').mockResolvedValue({ generatedAt: manifest.generatedAt, source: 'indexeddb' });
  vi.spyOn(repository, 'getRolesCatalog').mockResolvedValue([]);
  setActivePinia(createPinia());
  const store = useDatasetStore();
  await store.preload();
  const wrapper = mount(DataModal);
  expect(wrapper.text()).toContain('Built ' + manifest.generatedAt.slice(0, 10));
  expect(wrapper.text()).toContain('Skills Framework DatasetQ3 2026');
  expect(wrapper.text()).toContain('Unique Skills ListSep 2026');
  expect(wrapper.text()).toContain('TSC to Unique Skills Mapping FileJun 2026');
  expect(wrapper.find('a[href$=".meta.json"]').exists()).toBe(false);
  expect(wrapper.find('a').attributes('href')).toBe('https://jobsandskills.swda.gov.sg/skills-frameworks');

  manifest.sources = [{ kind: 'framework', version: 'Q4 2026' }];
  await store.preload();
  expect(wrapper.text()).toContain('Skills Framework DatasetQ4 2026');

  manifest.generatedAt = 'different bundle';
  await store.preload();
  expect(wrapper.text()).toContain('Skills Framework DatasetVersion unavailable');
  wrapper.unmount();
});
