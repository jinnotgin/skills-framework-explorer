import { computed, onScopeDispose, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { useDatasetStore } from '../stores/dataset';
import { useExplorerStore } from '../stores/explorer';
import { useReaderResults } from './useReaderResults';

function readStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map(String).filter(Boolean);
  }

  if (typeof value === 'string' && value) {
    return [value];
  }

  return [];
}

function uniqueValidRoleKeys(roleKeys: Array<string | null>, roleLookup: Record<string, unknown>) {
  return Array.from(new Set(roleKeys.filter((key): key is string => Boolean(key && roleLookup[key]))));
}

// One value stays a plain string, so links shared before multi-select still match.
function oneOrMany(values: string[]) {
  return values.length === 1 ? values[0] : values;
}

export function useUrlSync() {
  const router = useRouter();
  const route = useRoute();
  const datasetStore = useDatasetStore();
  const explorerStore = useExplorerStore();
  const readerResults = useReaderResults();
  let isApplyingQuery = false;
  let isSyncingRoute = false;

  const routeName = computed(() => {
    const value = route.name?.toString();
    return value === 'matrix' || value === 'roles' || value === 'compare' || value === 'skills' ? value : null;
  });

  // Empty links from the nav inherit the current state. Back/Forward restores the
  // page and its filters, but never undoes the selected roles. An address typed
  // into the same tab also pops, without a direction, and applies in full.
  let popping = false;
  let keepSelection = false;
  onScopeDispose(router.options.history.listen((_to, _from, info) => {
    popping = true;
    keepSelection = !!info.direction;
  }));

  // The same place, whichever roles were selected at the time.
  function place(path: unknown) {
    if (typeof path !== 'string') return null;
    const { path: base, query } = router.resolve(path);
    const { roles: _roles, ...rest } = query;
    return router.resolve({ path: base, query: rest }).fullPath;
  }

  const syncStoreToRoute = async (canonicalize = false) => {
    if (!routeName.value || !datasetStore.hasDataset || isApplyingQuery || isSyncingRoute) {
      return;
    }

    const query: Record<string, string | string[]> = {};
    const analyzedRoleKeys = explorerStore.analysisResults?.roleKeys ?? [];

    if (analyzedRoleKeys.length) {
      query.roles = analyzedRoleKeys;
    }

    if (routeName.value === 'roles') {
      if (explorerStore.roleSearchQuery) {
        query.q = explorerStore.roleSearchQuery;
      }
      if (explorerStore.trackFilters.length) query.track = oneOrMany(explorerStore.trackFilters);
      if (explorerStore.sectorFilters.length) query.sector = oneOrMany(explorerStore.sectorFilters);
      if (explorerStore.activeRoleKey) {
        query.role = explorerStore.activeRoleKey;
      }
    }

    if (routeName.value === 'compare') {
      if (explorerStore.compareSelection.role1) {
        query.role1 = explorerStore.compareSelection.role1;
      }
      if (explorerStore.compareSelection.role2) {
        query.role2 = explorerStore.compareSelection.role2;
      }
      if (explorerStore.compareFilter !== 'all') {
        query.filter = explorerStore.compareFilter;
      }
      if (explorerStore.compareShowDescriptions) {
        query.details = '1';
      }
    }

    if (routeName.value === 'matrix') {
      if (explorerStore.matrixSearchQuery) query.q = explorerStore.matrixSearchQuery;
      if (explorerStore.matrix.scope !== 'All variants') query.coverage = explorerStore.matrix.scope;
      if (explorerStore.matrix.reverse) query.order = 'desc';
    }

    if (routeName.value === 'skills') {
      if (explorerStore.skillSearchQuery) {
        query.q = explorerStore.skillSearchQuery;
      }
      if (explorerStore.selectedRoleKeys.length && explorerStore.skillScope === 'all') query.scope = 'all';
      if (explorerStore.browsingAllSkills && explorerStore.skillSectors.length) query.sector = oneOrMany(explorerStore.skillSectors);
    }

    const detail = explorerStore.detail;
    if (detail.open && detail.skillKey) {
      query.skill = detail.skillKey;
      if (routeName.value === 'skills' && detail.focusedRoleKey) query.role = detail.focusedRoleKey;
      if (routeName.value === 'matrix' && detail.roleKey) query.role = detail.roleKey;
    }

    const currentQuery = JSON.stringify(route.query);
    const nextQuery = JSON.stringify(query);
    if (currentQuery !== nextQuery) {
      isSyncingRoute = true;

      try {
        const destination = { name: routeName.value, query };
        const onRoles = routeName.value === 'roles';
        const opening = (query.skill && !route.query.skill) || (onRoles && query.role && query.role !== route.query.role);
        const closing = (route.query.skill && !query.skill) || (onRoles && route.query.role && !query.role);
        if (!canonicalize && opening) {
          await router.push({ ...destination, state: { readerParent: route.fullPath } });
        } else if (!canonicalize && closing &&
          place(router.options.history.state.readerParent) === place(router.resolve(destination).fullPath)) {
          router.back();
        } else {
          await router.replace(destination);
        }
      } finally {
        isSyncingRoute = false;
      }
    }
  };

  const applyQueryToStore = async () => {
    if (!routeName.value || !datasetStore.hasDataset || isSyncingRoute) {
      return;
    }

    const restore = popping;
    const keepRoles = restore && keepSelection;
    popping = false;
    const incomingRouteName = routeName.value;
    const incomingQuery = route.query;

    isApplyingQuery = true;

    try {
      const compareRole1 = typeof incomingQuery.role1 === 'string' ? incomingQuery.role1 : null;
      const compareRole2 = typeof incomingQuery.role2 === 'string' ? incomingQuery.role2 : null;
      const focusedRole = typeof incomingQuery.role === 'string' ? incomingQuery.role : null;
      const roleKeys = (() => {
        const explicitRoleKeys = uniqueValidRoleKeys(readStringArray(incomingQuery.roles), datasetStore.roleByKey);
        if (explicitRoleKeys.length > 0) {
          return explicitRoleKeys;
        }

        if (incomingRouteName === 'compare') {
          return uniqueValidRoleKeys([compareRole1, compareRole2], datasetStore.roleByKey);
        }

        if (incomingRouteName === 'skills' && focusedRole) {
          return uniqueValidRoleKeys([focusedRole], datasetStore.roleByKey);
        }

        return [];
      })();

      if (!keepRoles && (restore || roleKeys.length) && JSON.stringify(roleKeys) !== JSON.stringify(explorerStore.analyzedRoleKeys)) {
        explorerStore.setSelection(roleKeys);
        await explorerStore.runAnalysis(datasetStore.dataset, roleKeys);
      }

      if (restore || typeof incomingQuery.q === 'string') {
        const query = typeof incomingQuery.q === 'string' ? incomingQuery.q : '';
        if (incomingRouteName === 'roles') explorerStore.setRoleSearchQuery(query);
        if (incomingRouteName === 'skills') explorerStore.setSkillSearchQuery(query);
        if (incomingRouteName === 'matrix') explorerStore.matrixSearchQuery = query;
      }

      if (incomingRouteName === 'matrix') {
        if (restore) explorerStore.matrix.scope = 'All variants';
        if (incomingQuery.coverage === 'All available roles' || incomingQuery.coverage === 'Partial coverage') {
          explorerStore.matrix.scope = incomingQuery.coverage;
        }
        if (restore || incomingQuery.order) explorerStore.matrix.reverse = incomingQuery.order === 'desc';
      }
      const sectors = readStringArray(incomingQuery.sector).filter((sector) => datasetStore.sectors.includes(sector));
      if (incomingRouteName === 'roles') {
        if (restore || sectors.length) explorerStore.sectorFilters = sectors;
        const tracks = readStringArray(incomingQuery.track).filter((track) => datasetStore.roles.some((role) => role.track === track));
        if (restore || tracks.length) explorerStore.trackFilters = tracks;
        if (focusedRole && datasetStore.roleByKey[focusedRole]) await explorerStore.openRole(datasetStore.dataset, focusedRole);
        else explorerStore.closeRole();
      } else explorerStore.closeRole();

      if (incomingRouteName === 'skills') {
        if (restore || sectors.length) explorerStore.skillSectors = sectors;
        // A step that listed every skill keeps doing so after roles were selected.
        if (incomingQuery.scope === 'all' || (restore && !roleKeys.length && explorerStore.selectedRoleKeys.length)) explorerStore.skillScope = 'all';
        else if (restore || roleKeys.length) explorerStore.skillScope = 'selected';
      }

      if (incomingRouteName === 'compare') {
        const role1 = compareRole1;
        const role2 = compareRole2;
        if (role1 || role2) {
          explorerStore.setCompareSelection(role1, role2);
          explorerStore.ensureCompareSelection();
        }

        if (restore) explorerStore.setCompareFilter('all');
        if (typeof incomingQuery.filter === 'string') {
          explorerStore.setCompareFilter(incomingQuery.filter as never);
        }

        explorerStore.setCompareShowDescriptions(incomingQuery.details === '1');
      }

      if (typeof incomingQuery.skill === 'string') {
        if (incomingRouteName === 'skills' && explorerStore.browsingAllSkills) await datasetStore.ensureGlobalSkillsLoaded();

        const results = readerResults.value;
        const directMatch = results?.uniqueSkills[incomingQuery.skill] ?? null;
        const titleMatches =
          directMatch || !results
            ? []
            : results.uniqueSkillKeys
                .map((skillKey) => results.uniqueSkills[skillKey])
                .filter((skill) => skill.title === incomingQuery.skill);
        const skill = directMatch ?? (titleMatches.length === 1 ? titleMatches[0] : null);
        const roleKey = incomingRouteName === 'roles' ? explorerStore.activeRoleKey : focusedRole;
        const { role1, role2 } = explorerStore.compareSelection;
        const assigned = (role: string) => results?.roles[role]?.uniqueSkills.some(s => s.skillKey === skill?.skillKey);
        if (skill && incomingRouteName === 'compare' && role1 && role2 && (assigned(role1) || assigned(role2))) {
          explorerStore.openCompareSkillDetail(skill.skillKey, skill.title, role1, role2);
        } else if (skill && (incomingRouteName === 'roles' || incomingRouteName === 'matrix') && roleKey && assigned(roleKey)) {
          explorerStore.openRoleSkillDetail(skill.skillKey, skill.title, roleKey);
        } else if (skill && (incomingRouteName === 'skills' || (incomingRouteName === 'matrix' && !roleKey))) {
          explorerStore.openSkillCentricDetail(skill.skillKey, skill.title, focusedRole);
        } else explorerStore.closeDetail();
      } else if (explorerStore.detail.open) {
        explorerStore.closeDetail();
      }
    } finally {
      isApplyingQuery = false;
    }

    await syncStoreToRoute(true);
  };

  watch(
    () => [datasetStore.hasDataset, datasetStore.importMode, datasetStore.generatedAt],
    () => {
      void applyQueryToStore();
    },
    { immediate: true },
  );

  watch(
    () => route.fullPath,
    () => {
      void applyQueryToStore();
    },
  );

  watch(
    () => [
      routeName.value,
      ...(explorerStore.analysisResults?.roleKeys ?? []),
      explorerStore.roleSearchQuery,
      explorerStore.sectorFilters.join('|'),
      explorerStore.skillSectors.join('|'),
      explorerStore.skillScope,
      explorerStore.trackFilters.join('|'),
      explorerStore.matrix.scope,
      explorerStore.matrix.reverse,
      explorerStore.skillSearchQuery,
      explorerStore.matrixSearchQuery,
      explorerStore.detail.roleKey,
      explorerStore.activeRoleKey,
      explorerStore.compareSelection.role1,
      explorerStore.compareSelection.role2,
      explorerStore.compareFilter,
      explorerStore.compareShowDescriptions ? '1' : '0',
      explorerStore.detail.open ? '1' : '0',
      explorerStore.detail.kind,
      explorerStore.detail.skillKey,
      explorerStore.detail.focusedRoleKey,
    ],
    () => {
      void syncStoreToRoute();
    },
  );
}
