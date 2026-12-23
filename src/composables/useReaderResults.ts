import { computed } from 'vue';
import { useRoute } from 'vue-router';

import { useDatasetStore } from '../stores/dataset';
import { useExplorerStore } from '../stores/explorer';

/** The analysis behind the current page: an open role profile, the whole framework, the compared columns or the selected roles. */
export function useReaderResults() {
  const route = useRoute();
  const data = useDatasetStore();
  const store = useExplorerStore();
  return computed(() => {
    if (route.name === 'roles') return store.profileResults;
    if (route.name === 'skills' && store.browsingAllSkills) return data.globalSkillsResults;
    return route.name === 'compare' ? store.compareResults : store.analysisResults;
  });
}
