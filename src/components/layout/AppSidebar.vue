<template>
  <aside v-show="ui.sidebarOpen" class="catalog" aria-label="Role selection" :role="ui.isMobile ? 'dialog' : undefined" :aria-modal="ui.isMobile || undefined">
    <div class="grid grid-cols-[minmax(0,1fr)] gap-2 border-b p-3">
      <div class="flex items-center justify-between">
        <strong class="flex items-center gap-2"><ListFilter :size="16" />Role filters</strong>
        <button ref="closeButton" class="icon-btn close" aria-label="Close role panel" @click="ui.setSidebarOpen(false)"><X :size="16" /></button>
      </div>
      <label class="find"
        ><Search :size="15" /><input
          ref="search"
          v-model="store.roleSearchQuery"
          class="field"
          type="search"
          aria-label="Find roles"
          placeholder="Search roles"
        /><kbd class="hidden lg:block">/</kbd></label
      >
      <select v-model="store.sectorFilter" class="field" aria-label="Sector" @change="track = ''">
        <option value="">All sectors</option>
        <option v-for="s in data.sectors" :key="s">{{ s }}</option>
      </select>
      <select v-model="track" class="field" aria-label="Track">
        <option value="">All tracks</option>
        <option v-for="t in tracks" :key="t">{{ t }}</option>
      </select>
      <div class="flex justify-between">
        <button class="link" :disabled="!store.hasSelection" :aria-pressed="selectedOnly" @click="selectedOnly = !selectedOnly">
          {{ selectedOnly ? 'Show all' : 'Selected' }} ({{ store.selectedRoleKeys.length }})
        </button>
        <button v-if="store.hasSelection || !cleared.length" class="link" :disabled="!store.hasSelection" @click="clear">Clear selection</button>
        <button v-else class="link" @click="apply(cleared)">Undo clear ({{ cleared.length }})</button>
      </div>
      <ul v-if="store.hasSelection && !selectedOnly" class="chips" aria-label="Selected roles">
        <li v-for="role in selected.slice(0, 4)" :key="role.key" :title="formatRoleLabel(role)">
          <span>{{ role.role }}</span>
          <small v-if="chipContext(role)">{{ chipContext(role) }}</small>
          <button :aria-label="'Remove ' + formatRoleLabel(role) + ' from selection'" @click="toggle(role.key)"><X :size="13" /></button>
        </li>
        <li v-if="selected.length > 4"><button class="more" @click="selectedOnly = true">+{{ selected.length - 4 }} more</button></li>
      </ul>
    </div>
    <div class="flex justify-between bg-slate-100 px-3 py-2 text-xs">
      <span v-if="data.isPreloading">Loading roles</span>
      <span v-else>{{ matches.length.toLocaleString() }} {{ matches.length === 1 ? 'role' : 'roles' }}</span>
      <button
        v-if="!selectedOnly"
        class="link"
        :disabled="!matches.length"
        @click="apply([...store.selectedRoleKeys, ...matches.map((r) => r.key)])"
      >
        Select all results
      </button>
    </div>
    <div v-if="!data.isPreloading && !store.hasSelection && route.name === 'roles' && !ui.isMobile" class="min-h-0 flex-1 overflow-y-auto px-3">
      <div class="subhead"><ChartNoAxesColumn :size="14" />Roles by sector</div>
      <button
        class="sector-row"
        v-for="item in breakdown"
        :key="item.sector"
        :aria-pressed="store.sectorFilter === item.sector"
        @click="
          store.sectorFilter = store.sectorFilter === item.sector ? '' : item.sector;
          track = '';
        "
      >
        <span>{{ item.sector }}</span><b>{{ item.count }}</b>
        <i :style="{ width: (100 * item.count) / breakdown[0].count + '%' }"></i>
      </button>
    </div>
    <div v-else class="min-h-0 flex-1 overflow-y-auto">
      <label
        v-for="role in matches.slice(0, limit)"
        :key="role.key"
        class="pick"
        :class="{ chosen: store.selectedRoleSet.has(role.key) }"
      >
        <input type="checkbox" :checked="store.selectedRoleSet.has(role.key)" @change="toggle(role.key)" />
        <span
          ><b>{{ role.role }}</b
          ><small>{{ role.sector }} · {{ role.track }}</small></span
        >
      </label>
      <button v-if="matches.length > limit" class="link p-3" @click="limit += 100">Show more roles</button>
      <p v-if="!matches.length && !data.isPreloading" class="p-3">No matching roles</p>
    </div>
    <div class="grid gap-2 border-t p-3">
      <div class="flex items-center justify-between">
        <strong class="flex items-center gap-2"><Bookmark :size="15" />Workspaces</strong>
        <button class="link" :disabled="!store.hasSelection" @click="startSaving"><Plus class="inline" :size="14" /> Save</button>
      </div>
      <form v-if="saving" class="flex gap-1" @submit.prevent="save">
        <input
          ref="nameField"
          class="field"
          required
          maxlength="80"
          aria-label="Workspace name"
          placeholder="Workspace name"
          v-model="draftName"
          @keydown.esc.stop="saving = false"
        />
        <button class="icon-btn" aria-label="Confirm save"><Check :size="14" /></button>
        <button type="button" class="icon-btn" aria-label="Cancel save" @click="saving = false"><X :size="14" /></button>
      </form>
      <div v-for="(item, i) in saved" :key="item.name" class="flex justify-between">
        <button class="link truncate" @click="restore(item)">{{ item.name }} ({{ item.keys.length }})</button>
        <button :aria-label="'Remove ' + item.name" @click="remove(i)"><Trash2 :size="14" /></button>
      </div>
      <span v-if="message" role="status">{{ message }}</span>
      <button class="action lg:hidden" @click="ui.setSidebarOpen(false)">View results</button>
    </div>
  </aside>
</template>
<script setup lang="ts">
import { computed, ref, nextTick, onMounted, onBeforeUnmount, watch } from 'vue';
import { X, Check, Search, Bookmark, ListFilter, Plus, Trash2, ChartNoAxesColumn } from 'lucide-vue-next';
import { useRouter, useRoute } from 'vue-router';
import { useDatasetStore } from '../../stores/dataset';
import { useExplorerStore } from '../../stores/explorer';
import { useUiStore } from '../../stores/ui';
import { formatRoleLabel } from '../../lib/skills-framework/utils';
import type { CompareFilter } from '../../lib/skills-framework/types';
const ui = useUiStore(),
  store = useExplorerStore(),
  data = useDatasetStore();
const router = useRouter(),
  route = useRoute();
const search = ref<HTMLInputElement>();
const closeButton = ref<HTMLButtonElement>();
let opener: HTMLElement | null = null;
// On a phone the panel is a drawer over the page, so focus moves in and back out.
watch(
  () => ui.sidebarOpen,
  async (open) => {
    if (!ui.isMobile) return;
    if (open) opener = document.activeElement as HTMLElement | null;
    await nextTick();
    if (open) closeButton.value?.focus();
    else opener?.focus();
  },
  { flush: 'sync' },
);
const track = computed({
  get: () => store.trackFilter,
  set: (v) => {
    store.trackFilter = v;
  },
});
const selectedOnly = ref(false),
  limit = ref(100),
  message = ref('');
const selected = computed(() => store.selectedRoleKeys.map((k) => data.roleByKey[k]).filter(Boolean));
// Many roles share a name. Add only the detail that tells the selected ones apart.
function chipContext(role: (typeof data.roles)[number]) {
  const same = selected.value.filter((r) => r.role === role.role);
  if (same.length < 2) return '';
  return same.filter((r) => r.sector === role.sector).length > 1 ? role.track : role.sector;
}
const cleared = ref<string[]>([]);
function clear() {
  cleared.value = [...store.selectedRoleKeys];
  void apply([]);
}
const breakdown = computed(() => {
  const counts = new Map<string, number>();
  const q = store.roleSearchQuery.trim().toLowerCase();
  // Ignore the sector filter itself so another sector stays one click away.
  for (const role of data.roles) if ([role.role, role.sector, role.track].join(' ').toLowerCase().includes(q)) counts.set(role.sector, (counts.get(role.sector) ?? 0) + 1);
  return Array.from(counts, ([sector, count]) => ({ sector, count })).sort((a, b) => b.count - a.count);
});
const sectorRoles = computed(() => data.roles.filter((r) => !store.sectorFilter || store.sectorFilter === r.sector));
const tracks = computed(() => [...new Set(sectorRoles.value.map((r) => r.track).filter(Boolean))].sort());
const matches = computed(() => {
  const q = store.roleSearchQuery.trim().toLowerCase();
  if (selectedOnly.value && store.hasSelection) return selected.value;
  return sectorRoles.value.filter(
    (r) => (!track.value || r.track === track.value) && [r.role, r.sector, r.track].join(' ').toLowerCase().includes(q),
  );
});
watch(
  () => [store.roleSearchQuery, store.sectorFilter, track.value],
  () => {
    selectedOnly.value = false;
    limit.value = 100;
  },
);
watch(
  () => store.hasSelection,
  (value) => {
    if (!value) selectedOnly.value = false;
  },
);
watch(
  () => data.roles,
  () => {
    cleared.value = [];
    selectedOnly.value = false;
  },
);
async function apply(keys: string[]) {
  store.setSelection(keys);
  if (!keys.length) selectedOnly.value = false;
  await store.runAnalysis(data.dataset);
}
function toggle(key: string) {
  store.toggleRole(key);
  void apply(store.selectedRoleKeys);
}
type Workspace = {
  matrix: typeof store.matrix;
  name: string;
  keys: string[];
  sector: string;
  track: string;
  query: string;
  skill: string;
  matrixSearch?: string;
  path: string;
  active: string | null;
  pair: typeof store.compareSelection;
  filter: CompareFilter;
  descriptions: boolean;
};
const storageKey = 'sfe.workspaces.v1';
const saved = ref<Workspace[]>([]);
try {
  saved.value = JSON.parse(localStorage.getItem(storageKey) || '[]');
} catch {
  message.value = 'Local storage unavailable';
}
function persist(items: Workspace[]) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(items));
    saved.value = items;
    message.value = '';
  } catch {
    message.value = 'Could not save locally';
  }
}
const nameField = ref<HTMLInputElement>(),
  saving = ref(false),
  draftName = ref('');
function startSaving() {
  saving.value = true;
  draftName.value = '';
  void nextTick(() => nameField.value?.focus());
}
function save() {
  const name = draftName.value.trim();
  if (!name || !store.hasSelection) return;
  if (saved.value.some((w) => w.name === name) && !window.confirm('Replace this workspace?')) return;
  saving.value = false;
  persist([
    {
      name,
      matrix: { ...store.matrix },
      keys: [...store.selectedRoleKeys],
      sector: store.sectorFilter,
      track: track.value,
      query: store.roleSearchQuery,
      skill: store.skillSearchQuery,
      matrixSearch: store.matrixSearchQuery,
      path: route.path,
      active: store.activeRoleKey,
      pair: { ...store.compareSelection },
      filter: store.compareFilter,
      descriptions: store.compareShowDescriptions,
    },
    ...saved.value.filter((w) => w.name !== name),
  ]);
}
function remove(i: number) {
  if (window.confirm('Remove this saved workspace?')) persist(saved.value.filter((_, index) => index !== i));
}
async function restore(w: Workspace) {
  const keys = w.keys.filter((k) => data.roleByKey[k]);
  message.value = keys.length === w.keys.length ? '' : 'Some roles are unavailable in this dataset.';
  if (!keys.length) return;
  if (route.path !== w.path) await router.push(w.path);
  await apply(keys);
  Object.assign(store.matrix, w.matrix);
  store.setActiveRole(w.active);
  store.setCompareSelection(w.pair.role1, w.pair.role2);
  store.setCompareFilter(w.filter);
  store.setCompareShowDescriptions(w.descriptions);
  store.setRoleSearchQuery(w.query);
  store.setSkillSearchQuery(w.skill);
  store.matrixSearchQuery = w.matrixSearch ?? (w.path === '/matrix' ? w.skill : '');
  store.setSectorFilter(w.sector);
  track.value = w.track;
  selectedOnly.value = false;
}
function shortcut(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (ui.dataModalOpen) ui.setDataModalOpen(false);
    else if (ui.readerExpanded) ui.setReaderExpanded(false);
    else if (store.detail.open) store.closeDetail();
    else if (ui.isMobile) ui.setSidebarOpen(false);
  }
  if (e.key !== '/' || ui.readerExpanded || ui.dataModalOpen || (e.target as HTMLElement).closest('input,select,textarea,[contenteditable]')) return;
  e.preventDefault();
  ui.setSidebarOpen(true);
  void nextTick(() => search.value?.focus());
}
onMounted(() => window.addEventListener('keydown', shortcut));
onBeforeUnmount(() => window.removeEventListener('keydown', shortcut));
</script>
<style scoped>
.close {
  min-width: 32px;
  padding: 0;
  border-color: transparent;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.chips li {
  display: flex;
  align-items: center;
  max-width: 100%;
  min-height: 28px;
  border-radius: 6px;
  background: var(--primary-soft);
  color: var(--primary-strong);
  font-weight: 550;
}
.chips span,
.chips small {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chips span {
  padding-left: 9px;
}
.chips small {
  flex: 0 1 auto;
  max-width: 55%;
  padding-left: 6px;
  font-size: 11px;
  font-weight: 400;
}
.chips button {
  flex: none;
  display: grid;
  place-items: center;
  min-width: 28px;
  height: 28px;
  border-radius: 6px;
}
.chips button:hover {
  background: #ddd6ff;
}
.chips .more {
  padding: 0 9px;
}
@media (max-width: 1023px) {
  .chips li,
  .chips button {
    min-width: 36px;
    height: 36px;
  }
}
</style>
