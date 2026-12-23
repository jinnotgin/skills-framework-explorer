<template>
  <div ref="root" class="workspaces" @keydown.esc.stop="close" @focusout="leave">
    <button ref="trigger" class="icon-btn" aria-label="Workspaces" title="Saved workspaces" :aria-expanded="open" @click="open = !open">
      <Bookmark :size="15" /><span class="label">Workspaces</span>
    </button>
    <div v-if="open" class="menu">
      <form v-if="store.hasSelection" @submit.prevent="save">
        <input v-model="draftName" class="field" required maxlength="80" aria-label="Workspace name" placeholder="Name this workspace" />
        <button class="excel-btn">Save</button>
      </form>
      <p v-else-if="!saved.length">Select roles, then save them here with their filters.</p>
      <ul v-if="saved.length">
        <li v-for="(item, i) in saved" :key="item.name">
          <button class="open" @click="restore(item)">
            <span>{{ item.name }}</span><small>{{ item.keys.length }} {{ item.keys.length === 1 ? 'role' : 'roles' }}</small>
          </button>
          <button class="remove" :aria-label="'Remove ' + item.name" @click="remove(i)"><Trash2 :size="14" /></button>
        </li>
      </ul>
      <p v-if="message" role="status">{{ message }}</p>
    </div>
  </div>
</template>
<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Bookmark, Trash2 } from 'lucide-vue-next';

import type { CompareFilter } from '../../lib/skills-framework/types';
import { useDatasetStore } from '../../stores/dataset';
import { useExplorerStore } from '../../stores/explorer';

type Workspace = {
  /** Workspaces saved while the matrix was its own page also hold its coverage filter. */
  matrix: typeof store.matrix & { scope?: string };
  name: string;
  keys: string[];
  /** Saved before several sectors could be chosen. */
  sector?: string;
  sectors?: string[];
  skillSectors?: string[];
  skillScope?: typeof store.skillScope;
  /** Saved before several tracks could be chosen. */
  track?: string;
  tracks?: string[];
  query: string;
  skill: string;
  matrixSearch?: string;
  path: string;
  active: string | null;
  focus?: string[];
  /** Saved before more than two roles could be compared. */
  pair?: { role1: string | null; role2: string | null };
  filter: CompareFilter;
};

const store = useExplorerStore();
const data = useDatasetStore();
const route = useRoute();
const router = useRouter();

const open = ref(false);
const root = ref<HTMLElement>();
const trigger = ref<HTMLButtonElement>();
const draftName = ref('');
const message = ref('');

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
function save() {
  const name = draftName.value.trim();
  if (!name) return;
  if (saved.value.some((w) => w.name === name) && !window.confirm('Replace this workspace?')) return;
  draftName.value = '';
  persist([
    {
      name,
      matrix: { ...store.matrix },
      keys: [...store.selectedRoleKeys],
      sectors: [...store.sectorFilters],
      skillSectors: [...store.skillSectors],
      skillScope: store.skillScope,
      tracks: [...store.trackFilters],
      query: store.roleSearchQuery,
      skill: store.skillSearchQuery,
      matrixSearch: store.matrixSearchQuery,
      path: route.path,
      active: store.activeRoleKey,
      focus: [...store.compareFocus],
      filter: store.compareFilter,
    },
    ...saved.value.filter((w) => w.name !== name),
  ]);
}
function remove(i: number) {
  if (window.confirm('Remove this saved workspace?')) persist(saved.value.filter((_, index) => index !== i));
}
async function restore(w: Workspace) {
  const keys = w.keys.filter((key) => data.roleByKey[key]);
  message.value = keys.length === w.keys.length ? '' : 'Some roles are unavailable in this dataset.';
  if (!keys.length) return;
  if (!message.value) close();
  const wasMatrix = w.path === '/matrix';
  const path = wasMatrix ? '/compare' : w.path;
  if (route.path !== path) await router.push(path);
  await nextTick();
  store.closeRole();
  store.sectorFilters = (w.sectors ?? [w.sector ?? '']).filter((sector) => data.sectors.includes(sector));
  store.skillSectors = (w.skillSectors ?? []).filter((sector) => data.sectors.includes(sector));
  store.trackFilters = (w.tracks ?? [w.track ?? '']).filter((track) => data.roles.some((role) => role.track === track));
  store.setRoleSearchQuery(w.query);
  store.setSkillSearchQuery(w.skill);
  store.matrixSearchQuery = w.matrixSearch ?? (wasMatrix ? w.skill : '');
  const { scope, ...table } = w.matrix;
  Object.assign(store.matrix, table);
  await store.selectRoles(data.dataset, keys);
  store.skillScope = w.skillScope ?? 'selected';
  store.setCompareFocus(w.focus ?? (wasMatrix || !w.pair ? [] : [w.pair.role1 ?? '', w.pair.role2 ?? '']));
  const coverage = scope === 'All available roles' ? 'shared' : scope === 'Partial coverage' ? 'partial' : 'all';
  store.setCompareFilter(wasMatrix ? coverage : w.filter);
  if (w.path === '/roles' && w.active && data.roleByKey[w.active]) await store.openRole(data.dataset, w.active);
}

function close() {
  if (!open.value) return;
  open.value = false;
  trigger.value?.focus();
}
function leave(event: FocusEvent) {
  if (event.relatedTarget && !root.value?.contains(event.relatedTarget as Node)) open.value = false;
}
function outside(event: Event) {
  if (!root.value?.contains(event.target as Node)) open.value = false;
}
onMounted(() => document.addEventListener('pointerdown', outside));
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside));
</script>
<style scoped>
.workspaces {
  position: relative;
  flex: none;
}
.menu {
  position: absolute;
  right: 0;
  top: calc(100% + 8px);
  z-index: 44;
  display: grid;
  gap: 8px;
  width: 300px;
  max-width: calc(100vw - 20px);
  padding: 12px;
  border: 1px solid var(--border-default);
  border-radius: 11px;
  background: white;
  box-shadow: 0 8px 30px #1b20351a;
}
form,
li {
  display: flex;
  gap: 6px;
}
ul {
  max-height: 300px;
  overflow-y: auto;
}
.open {
  display: flex;
  flex: 1;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  min-width: 0;
  min-height: 34px;
  padding: 7px 8px;
  border-radius: 7px;
  text-align: left;
  font-weight: 550;
}
.open span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
small,
p {
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 400;
  white-space: nowrap;
}
p {
  white-space: normal;
}
.remove {
  min-width: 34px;
  display: grid;
  place-items: center;
  border-radius: 7px;
  color: var(--text-muted);
}
.open:hover,
.remove:hover {
  background: #f0eff9;
}
@media (max-width: 1023px) {
  .menu {
    position: fixed;
    inset: auto 10px 130px;
    width: auto;
  }
  .label {
    display: none;
  }
  .open,
  .remove {
    min-height: 42px;
    min-width: 42px;
  }
}
</style>
