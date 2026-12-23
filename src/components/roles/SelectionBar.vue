<template>
  <section class="selection-bar" aria-label="Selected roles">
    <template v-if="store.hasSelection">
      <button class="count" title="Show selected roles" @click="showSelected">
        <b>{{ store.selectedRoleKeys.length }}</b>{{ store.selectedRoleKeys.length === 1 ? 'role' : 'roles' }}<span> selected</span>
      </button>
      <ul>
        <li v-for="role in selected.slice(0, LIMIT)" :key="role.key" :class="{ current: role.key === store.activeRoleKey }">
          <button class="name" :title="formatRoleLabel(role)" @click="openProfile(role.key)">
            {{ role.role }}<small v-if="context(role)">{{ context(role) }}</small>
          </button>
          <button class="remove" :aria-label="'Remove ' + formatRoleLabel(role) + ' from selection'" @click="store.toggleRole(data.dataset, role.key)"><X :size="13" /></button>
        </li>
        <li v-if="selected.length > LIMIT"><button class="name" @click="showSelected">+{{ selected.length - LIMIT }} more</button></li>
      </ul>
    </template>
    <p v-else>
      <template v-if="cleared.length">Cleared {{ cleared.length }} {{ cleared.length === 1 ? 'role' : 'roles' }}. <button class="link" @click="undo">Undo</button></template>
      <template v-else>No roles selected<span v-if="finding"> · tick roles to compare them</span></template>
    </p>

    <div class="tools">
      <button v-if="store.hasSelection" class="icon-btn" aria-label="Clear selected roles" title="Clear selected roles" @click="clear"><Trash2 :size="15" /></button>
      <button v-if="!finding" class="icon-btn" aria-label="Add roles" title="Add roles" @click="ui.openPicker()"><Plus :size="15" /><span class="label">Add roles</span></button>
      <WorkspaceMenu />
      <RouterLink v-if="next && next.path !== route.path" class="excel-btn" :to="next.path"><component :is="next.icon" :size="15" />{{ next.label }}</RouterLink>
    </div>
  </section>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Plus, Trash2, X } from 'lucide-vue-next';

import { views } from '../../lib/views';
import { formatRoleLabel } from '../../lib/skills-framework/utils';
import { useDatasetStore } from '../../stores/dataset';
import { useExplorerStore } from '../../stores/explorer';
import { useUiStore } from '../../stores/ui';
import WorkspaceMenu from './WorkspaceMenu.vue';

const LIMIT = 6;
const store = useExplorerStore();
const data = useDatasetStore();
const ui = useUiStore();
const route = useRoute();
const router = useRouter();

const selected = computed(() => store.selectedRoleKeys.map((key) => data.roleByKey[key]).filter(Boolean));
// The Roles page already lists every role, so it needs no picker.
const finding = computed(() => route.name === 'roles' && !store.activeRoleKey);
const next = computed(() => (store.selectedRoleKeys.length < 2 ? null : views.find((view) => view.path === '/compare')));

// Many roles share a name. Add only the detail that tells the selected ones apart.
function context(role: (typeof data.roles)[number]) {
  const same = selected.value.filter((r) => r.role === role.role);
  if (same.length < 2) return '';
  return same.filter((r) => r.sector === role.sector).length > 1 ? role.track : role.sector;
}
async function openProfile(key: string) {
  if (route.name !== 'roles') await router.push({ name: 'roles', query: { role: key } });
  else await store.openRole(data.dataset, key);
}
function showSelected() {
  if (finding.value) ui.selectedOnly = !ui.selectedOnly;
  else ui.openPicker(true);
}

const cleared = ref<string[]>([]);
function clear() {
  cleared.value = [...store.selectedRoleKeys];
  void store.selectRoles(data.dataset, []);
}
function undo() {
  void store.selectRoles(data.dataset, cleared.value);
}
watch(
  () => [store.hasSelection, data.roles] as const,
  ([has, roles], [, before]) => {
    if (has || roles !== before) cleared.value = [];
  },
);
</script>
<style scoped>
.selection-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: none;
  min-height: 52px;
  padding: 8px 24px;
  border-bottom: 1px solid var(--border-default);
  background: white;
  font-size: 12.5px;
}
.count {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 32px;
  font-weight: 550;
}
.count:hover {
  color: var(--primary-strong);
}
.count b {
  margin-right: 3px;
  min-width: 22px;
  padding: 0 6px;
  border-radius: 11px;
  background: var(--primary);
  color: white;
  font-size: 12px;
  line-height: 22px;
  text-align: center;
}
ul {
  display: flex;
  flex: 1;
  gap: 6px;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
}
li {
  flex: 0 1 auto;
  display: flex;
  align-items: center;
  min-width: 96px;
  border-radius: 8px;
  background: var(--primary-soft);
  color: var(--primary-strong);
}
li.current {
  box-shadow: inset 0 0 0 1.5px var(--primary);
}
.name {
  flex: 1;
  min-width: 0;
  height: 32px;
  padding: 0 2px 0 11px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 560;
  text-align: left;
}
.name:only-child {
  padding-right: 11px;
}
.name:hover {
  text-decoration: underline;
}
small {
  margin-left: 6px;
  font-size: 11px;
  font-weight: 400;
}
.remove {
  flex: none;
  display: grid;
  place-items: center;
  width: 28px;
  height: 32px;
  border-radius: 8px;
}
.remove:hover {
  background: #ddd6ff;
}
p {
  flex: 1;
  color: var(--text-secondary);
}
.tools {
  flex: none;
  display: flex;
  align-items: center;
  gap: 7px;
  margin-left: auto;
}
@media (min-width: 1024px) {
  .selection-bar {
    position: relative;
    z-index: 20;
    container-type: inline-size;
  }
}
/* With the skill reader docked, role names matter more than button labels. */
@container (max-width: 960px) {
  .label,
  .tools :deep(.label),
  .count span {
    display: none;
  }
}
@media (max-width: 1023px) {
  /* A basket above the tab bar, always in reach while the page scrolls. */
  .selection-bar {
    position: fixed;
    inset: auto 0 calc(64px + var(--safe-bottom));
    z-index: 39;
    gap: 8px;
    min-height: 56px;
    padding: 6px calc(10px + var(--safe-right)) 6px calc(10px + var(--safe-left));
    border-top: 1px solid var(--border-default);
    border-bottom: 0;
    box-shadow: 0 -4px 14px #1b20350d;
  }
  ul,
  .label,
  .count span,
  p span {
    display: none;
  }
  .tools :is(.icon-btn, .excel-btn),
  .tools :deep(.icon-btn),
  .count {
    min-width: 42px;
    min-height: 42px;
  }
}
@media (max-width: 350px) {
  .tools {
    gap: 5px;
  }
  .tools .excel-btn svg {
    display: none;
  }
}
</style>
