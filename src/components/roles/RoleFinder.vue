<template>
  <div class="finder" :class="{ picker }">
    <div class="finder-search">
      <label class="find">
        <Search :size="17" />
        <input
          v-model="store.roleSearchQuery"
          class="field"
          type="search"
          data-search
          aria-label="Search roles"
          placeholder="Search job roles, sectors or tracks"
        />
        <kbd v-if="!store.roleSearchQuery" class="hidden lg:block">/</kbd>
      </label>
      <button class="icon-btn sector-toggle" :aria-expanded="sectorsOpen" @click="sectorsOpen = !sectorsOpen">
        <ListFilter :size="15" />Sectors<b v-if="store.sectorFilters.length">{{ store.sectorFilters.length }}</b>
      </button>
      <select v-model="store.trackFilter" class="field track" aria-label="Track">
        <option value="">All tracks</option>
        <option v-for="track in tracks" :key="track">{{ track }}</option>
      </select>
    </div>

    <div class="finder-body">
      <SectorList class="finder-sectors" :class="{ open: sectorsOpen }" v-model="store.sectorFilters" :items="sectorCounts" />

      <div class="finder-results">
        <FilterChips v-if="!ui.selectedOnly" :items="chips" @remove="removeChip" @clear="clearFilters" />
        <div class="finder-status">
          <span aria-live="polite">
            <template v-if="ui.selectedOnly">{{ rows.length }} selected {{ rows.length === 1 ? 'role' : 'roles' }}</template>
            <template v-else>{{ rows.length.toLocaleString() }} {{ rows.length === 1 ? 'role' : 'roles' }}{{ filtering ? ' match' + (rows.length === 1 ? 'es' : '') : '' }}</template>
          </span>
          <button v-if="ui.selectedOnly" class="link" @click="ui.selectedOnly = false">Show all roles</button>
          <template v-else-if="filtering && rows.length">
            <button v-if="unselected.length" class="link" @click="select([...store.selectedRoleKeys, ...unselected])">
              Select {{ unselected.length === rows.length ? 'all' : 'the other' }} {{ unselected.length.toLocaleString() }}
            </button>
            <button v-else class="link" @click="deselect">Deselect {{ rows.length === 1 ? 'it' : 'all ' + rows.length.toLocaleString() }}</button>
          </template>
        </div>

        <div class="finder-table">
          <table v-if="rows.length">
            <thead>
              <tr>
                <th><span class="sr-only">Selected</span></th>
                <th>Job role</th>
                <th>Track</th>
                <th>Sector</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="role in rows.slice(0, limit)" :key="role.key" :class="{ chosen: store.selectedRoleSet.has(role.key) }" @click="activate(role.key)">
                <td @click.stop>
                  <label><input type="checkbox" :checked="store.selectedRoleSet.has(role.key)" :aria-label="'Select ' + formatRoleLabel(role)" @change="toggle(role.key)" /></label>
                </td>
                <td>
                  <span v-if="picker" class="name">{{ role.role }}</span>
                  <button v-else class="name" @click.stop="activate(role.key)">{{ role.role }}</button>
                  <small>{{ role.track }}<br />{{ role.sector }}</small>
                </td>
                <td>{{ role.track }}</td>
                <td><span class="sector-tag" :data-color="data.sectors.indexOf(role.sector) % 5">{{ role.sector }}</span></td>
              </tr>
            </tbody>
          </table>
          <button v-if="rows.length > limit" class="link more" @click="limit += 100">Show more roles</button>
          <p v-if="!rows.length" class="none">
            <template v-if="found.length">
              No matches with these filters, but {{ found.length.toLocaleString() }} {{ found.length === 1 ? 'role matches' : 'roles match' }} your search without them.
              <button class="link" @click="clearFilters">Clear filters</button>
            </template>
            <template v-else>No roles match “{{ store.roleSearchQuery.trim() }}”. <button class="link" @click="store.roleSearchQuery = ''">Clear search</button></template>
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ListFilter, Search } from 'lucide-vue-next';

import { findRoles } from '../../lib/skills-framework/workbench';
import { formatRoleLabel } from '../../lib/skills-framework/utils';
import { useDatasetStore } from '../../stores/dataset';
import { useExplorerStore } from '../../stores/explorer';
import { useUiStore } from '../../stores/ui';
import FilterChips from './FilterChips.vue';
import SectorList from './SectorList.vue';

// On the Roles page a row opens its profile. In the picker dialog a row selects the role.
const props = defineProps<{ picker?: boolean }>();

const data = useDatasetStore();
const store = useExplorerStore();
const ui = useUiStore();

const limit = ref(100);
const sectorsOpen = ref(false);

const found = computed(() => findRoles(data.roles, store.roleSearchQuery));
const inSectors = (role: { sector: string }) => !store.sectorFilters.length || store.sectorFilters.includes(role.sector);
const inTrack = (role: { track: string }) => !store.trackFilter || role.track === store.trackFilter;
const rows = computed(() =>
  ui.selectedOnly
    ? store.selectedRoleKeys.map((key) => data.roleByKey[key]).filter(Boolean)
    : found.value.filter((role) => inSectors(role) && inTrack(role)),
);
// Counts leave out the sector choice itself, so each one says what ticking it adds.
const sectorCounts = computed(() => {
  const counts = new Map<string, number>();
  for (const role of found.value) if (inTrack(role)) counts.set(role.sector, (counts.get(role.sector) ?? 0) + 1);
  return data.sectors.map((sector) => ({ sector, count: counts.get(sector) ?? 0 }));
});
const tracks = computed(() => [...new Set(data.roles.filter(inSectors).map((role) => role.track).filter(Boolean))].sort());

const chips = computed(() => [...store.sectorFilters, ...(store.trackFilter ? [store.trackFilter] : [])]);
const filtering = computed(() => chips.value.length > 0 || store.roleSearchQuery.trim() !== '');
const unselected = computed(() => rows.value.map((role) => role.key).filter((key) => !store.selectedRoleSet.has(key)));

function removeChip(item: string) {
  if (item === store.trackFilter) store.trackFilter = '';
  else store.sectorFilters = store.sectorFilters.filter((sector) => sector !== item);
}
function clearFilters() {
  store.sectorFilters = [];
  store.trackFilter = '';
}
function select(keys: string[]) {
  void store.selectRoles(data.dataset, keys);
}
function deselect() {
  const shown = new Set(rows.value.map((role) => role.key));
  select(store.selectedRoleKeys.filter((key) => !shown.has(key)));
}
function toggle(key: string) {
  void store.toggleRole(data.dataset, key);
}
function activate(key: string) {
  if (props.picker) toggle(key);
  else void store.openRole(data.dataset, key);
}

watch(
  () => [store.roleSearchQuery, store.sectorFilters, store.trackFilter],
  () => {
    ui.selectedOnly = false;
    limit.value = 100;
  },
);
watch(tracks, (list) => {
  if (list.length && store.trackFilter && !list.includes(store.trackFilter)) store.trackFilter = '';
});
watch(
  () => store.hasSelection,
  (value) => {
    if (!value) ui.selectedOnly = false;
  },
);
</script>
<style scoped>
.finder {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 14px;
  min-height: 0;
  container-type: inline-size;
}
.finder-search {
  display: flex;
  gap: 10px;
}
.find {
  flex: 1;
  min-width: 0;
}
.find input.field {
  height: 42px;
  padding-left: 38px;
  font-size: 14px;
}
.find svg {
  left: 12px;
}
.track {
  width: 240px;
  height: 42px;
}
.sector-toggle {
  display: none;
}
.finder-body {
  display: flex;
  flex: 1;
  min-height: 0;
  border: 1px solid var(--border-default);
  border-radius: 11px;
  background: white;
  overflow: hidden;
}
.finder-sectors {
  flex: none;
  width: 264px;
  padding: 6px;
  overflow-y: auto;
  border-right: 1px solid var(--border-default);
}
.finder-results {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
.filter-chips {
  padding: 10px 14px 0;
}
.finder-status {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 44px;
  padding: 0 16px;
  color: var(--text-secondary);
  font-size: 12.5px;
}
.finder-table {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  border-top: 1px solid #ebebf1;
}
table {
  width: 100%;
  table-layout: fixed;
  border-collapse: separate;
  border-spacing: 0;
}
th {
  position: sticky;
  top: 0;
  z-index: 2;
  height: 36px;
  background: #f5f5f9;
  color: #585c73;
  font-size: 12px;
  font-weight: 570;
}
th,
td {
  padding: 0 14px 0 0;
  text-align: left;
  border-bottom: 1px solid #ebebf1;
}
th:first-child,
td:first-child {
  width: 48px;
  padding: 0;
}
td {
  height: 44px;
  color: var(--text-secondary);
  font-size: 12.5px;
  line-height: 1.35;
}
td label {
  display: grid;
  place-items: center;
  height: 100%;
  min-height: 43px;
  cursor: pointer;
}
input[type='checkbox'] {
  width: 17px;
  height: 17px;
}
tbody tr {
  cursor: pointer;
}
tbody tr:hover {
  background: #f8f7fc;
}
tr.chosen {
  background: var(--primary-soft);
}
tr.chosen td:first-child {
  box-shadow: inset 3px 0 var(--primary);
}
.name {
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 560;
  text-align: left;
}
tr:hover button.name {
  color: var(--primary-strong);
  text-decoration: underline;
}
small {
  display: none;
  color: var(--text-muted);
  font-size: 11.5px;
}
.more {
  width: 100%;
  min-height: 44px;
}
.none {
  padding: 48px 16px;
  text-align: center;
  color: var(--text-secondary);
}
@container (max-width: 760px) {
  .finder-search {
    flex-wrap: wrap;
  }
  .find {
    flex-basis: 100%;
  }
  .sector-toggle {
    display: inline-flex;
    height: 42px;
  }
  .sector-toggle b {
    min-width: 18px;
    padding: 0 5px;
    border-radius: 9px;
    background: var(--primary);
    color: white;
    font-size: 11px;
    line-height: 18px;
  }
  .track {
    flex: 1;
    width: auto;
  }
  .finder-body {
    flex-direction: column;
  }
  .finder-sectors {
    display: none;
    width: auto;
    max-height: 45dvh;
    border-right: 0;
    border-bottom: 1px solid var(--border-default);
  }
  .finder-sectors.open {
    display: block;
  }
  th:nth-child(n + 3),
  td:nth-child(n + 3) {
    display: none;
  }
  td {
    padding-block: 8px;
  }
  small {
    display: block;
    margin-top: 2px;
  }
}
@media (max-width: 1023px) {
  /* The page itself scrolls on a phone. The picker dialog keeps its own scroll. */
  .finder:not(.picker),
  .finder:not(.picker) :is(.finder-body, .finder-results, .finder-table) {
    flex: none;
    overflow: visible;
  }
  .finder:not(.picker) thead {
    display: none;
  }
}
</style>
