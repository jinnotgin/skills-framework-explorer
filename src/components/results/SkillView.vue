<template>
  <div v-if="loadingState" class="empty-results" role="status">Loading skills…</div>
  <div v-else-if="!results" class="empty-results">Load a dataset to browse skills.</div>
  <section v-else class="skill-index">
    <div class="view-title">
      <div>
        <h2>Skill index</h2>
        <p>
          {{ filteredSkills.length.toLocaleString() }} {{ filteredSkills.length === 1 ? 'variant' : 'variants' }} · {{ scope }}
        </p>
      </div>
      <ReportActions name="Skills" :count="filteredSkills.length" :roles="reportRoles"
        :filter="[narrowed && explorerStore.skillSectors.join(', '), debouncedSkillQuery.trim()].filter(Boolean).join(' · ')" :rows="skillRows" :details="skillDetails" :json="copyPayload" />
    </div>
    <div class="index-tools">
      <div v-if="explorerStore.hasSelection" class="scope" role="group" aria-label="Skills to show">
        <button :aria-pressed="!showAllSkills" @click="explorerStore.skillScope = 'selected'">Selected roles</button>
        <button :aria-pressed="showAllSkills" @click="explorerStore.skillScope = 'all'">All skills</button>
      </div>
      <UiPicker v-if="showAllSkills" v-model="explorerStore.skillSectors" class="sector-filter" label="Sectors" :options="sectorOptions" />
      <label class="find"
        ><Search :size="15" /><input
          v-model="skillInput"
          class="field"
          type="search"
          data-search
          aria-label="Search skills"
          placeholder="Skill, code or content"
      /></label>
      <DensityControl class="density" />
    </div>
    <FilterChips v-if="narrowed" :items="explorerStore.skillSectors" @remove="removeSector" @clear="clearScope" />
    <UiVirtualTable
      v-if="filteredSkills.length"
      ref="table"
      class="index-scroll"
      @viewport="viewport = $event"
      table-class="skill-grid"
      :items="filteredSkills"
      :item-height="height"
      :column-count="columns.length + (uiStore.isMobile ? 0 : 1)"
      item-key="skillKey"
    >
      <template #colgroup>
        <col :style="{ width: wide ? actualSkillWidth + 'px' : undefined }" />
        <col v-if="wide" />
        <col :style="{ width: actualLevelsWidth + 'px' }" />
        <col v-if="!uiStore.isMobile" class="tools-col" />
      </template>
      <template #header>
        <tr>
          <th
            v-for="column in columns"
            :key="column.key"
            :aria-sort="sortKey === column.key ? (descending ? 'descending' : 'ascending') : 'none'"
          >
            <button @click="sort(column.key)">
              {{ column.name }}
              <component :is="sortKey !== column.key ? ArrowUpDown : descending ? ArrowDown : ArrowUp" :size="13" />
            </button>
            <ResizeGrip
              v-if="wide && column.key === 'skill'"
              label="Resize skill column"
              :min="160"
              :max="maxSkillWidth"
              :value="actualSkillWidth"
              @resize="skillWidth = $event"
              @reset="skillWidth = null"
            />
            <ResizeGrip
              v-if="wide && column.key === 'levels'"
              left
              label="Resize levels column"
              :min="102"
              :max="maxLevelsWidth"
              :value="actualLevelsWidth"
              @resize="levelsWidth = $event"
              @reset="levelsWidth = 156"
            />
          </th>
          <th v-if="!uiStore.isMobile"><span class="sr-only">Actions</span></th>
        </tr>
      </template>
      <template #row="{ item: skill, index, rowStyle }">
        <tr
          :style="rowStyle"
          :data-index="index"
          :class="{ active: current === index }"
          :tabindex="index === Math.max(0, current) ? 0 : -1"
          @click="open(skill)"
          @dblclick="open(skill, true)"
          @keydown.enter.self.prevent="open(skill, $event.shiftKey)"
          @keydown.down.self.prevent="move(index, 1)"
          @keydown.up.self.prevent="move(index, -1)"
        >
          <td>
            <button class="row-title ellipsis title-cell" tabindex="-1">{{ skill.title }}</button>
            <SkillReference v-if="!wide || !single" :text="skill.subtitle" :hint="matchHint(skill, debouncedSkillQuery)" />
          </td>
          <td v-if="wide">
            <SkillReference v-if="single" :text="skill.subtitle" :hint="matchHint(skill, debouncedSkillQuery)" />
            <div v-else class="role-cell">
              <span class="ellipsis" :title="skill.roles[0]?.name">{{ skill.roles[0]?.name }}</span>
              <small v-if="skill.roles.length > 1">+{{ skill.roles.length - 1 }} more</small>
            </div>
          </td>
          <td>
            <div class="levels" :title="formatLevelSummary(skill.proficiencyLevels)">
              <span v-for="level in skill.proficiencyLevels" :key="level">{{
                actualLevelsWidth >= 120 && skill.proficiencyLevels.length === 1
                  ? formatLevelLabel(level)
                  : formatLevelBadge(level)
              }}</span>
            </div>
          </td>
          <!-- Phones are for browsing: a tap opens the skill, and copying lives in there. -->
          <td v-if="!uiStore.isMobile" @click.stop @dblclick.stop>
            <div class="row-tools">
              <UiCopyButton
                variant="ghost"
                size="sm"
                :text="() => delimited(requirements([skill]), '\t')"
                tooltip="Copy skill requirements"
                :label="'Copy requirements for ' + skill.title"
              />
              <button title="Open full skill" :aria-label="'Expand ' + skill.title" @click="open(skill, true)">
                <Maximize2 :size="15" />
              </button>
            </div>
          </td>
        </tr>
      </template>
    </UiVirtualTable>
    <p v-else class="empty-results">No skills match{{ debouncedSkillQuery ? ` “${debouncedSkillQuery}”` : '' }} in {{ scope }}. <button v-if="debouncedSkillQuery" class="link" @click="skillInput=''">Clear search</button> <button v-if="narrowed" class="link" @click="clearScope">Show all sectors</button></p>
  </section>
</template>

<script setup lang="ts">
import ReportActions from '../ui/ReportActions.vue';
import { buildAnalysis } from '../../lib/skills-framework/analysis';
import { preloadedDatasetRepository } from '../../lib/skills-framework/preloadedRepository';
import { delimited, requirements, roleRequirements, skillCodes } from '../../lib/skills-framework/report';
import FilterChips from '../roles/FilterChips.vue';
import UiPicker from '../ui/UiPicker.vue';
import SkillReference from '../ui/SkillReference.vue';
import { matchHint, matchRank, scopeSkill } from '../../lib/skills-framework/workbench';
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';

import { ArrowDown, ArrowUp, ArrowUpDown, Maximize2, Search } from 'lucide-vue-next';
import DensityControl from '../ui/DensityControl.vue';
import ResizeGrip from '../ui/ResizeGrip.vue';
import type { GlobalSkillAnalysis } from '../../lib/skills-framework/types';
import UiCopyButton from '../ui/UiCopyButton.vue';

import UiVirtualTable from '../ui/UiVirtualTable.vue';
import {
  formatLevelBadge,
  formatLevelLabel,
  formatLevelSummary,
  formatRoleLabel,
  getLevelSortValue,
} from '../../lib/skills-framework/utils';
import { useDatasetStore } from '../../stores/dataset';
import { useExplorerStore } from '../../stores/explorer';
import { useUiStore } from '../../stores/ui';

const datasetStore = useDatasetStore();
const explorerStore = useExplorerStore();
const uiStore = useUiStore();

const skillInput = ref(explorerStore.skillSearchQuery);
const debouncedSkillQuery = ref(explorerStore.skillSearchQuery);
let debounceTimer: number | undefined;

const showAllSkills = computed(() => datasetStore.hasDataset && explorerStore.browsingAllSkills);
const results = computed(() => (showAllSkills.value ? datasetStore.globalSkillsResults : explorerStore.analysisResults));
const loadingState = computed(
  () => (showAllSkills.value ? datasetStore.isGlobalSkillsLoading : explorerStore.isAnalysisLoading),
);
// Sectors narrow the whole framework. Selected roles are already a scope of their own.
const narrowed = computed(() => showAllSkills.value && explorerStore.skillSectors.length > 0);
const allSkills = computed(() => {
  const list = results.value?.uniqueSkillKeys.map((skillKey) => results.value!.uniqueSkills[skillKey]) ?? [];
  if (!narrowed.value) return list;
  return list.flatMap((skill) => scopeSkill(skill, explorerStore.skillSectors) ?? []);
});
function clearScope() {
  explorerStore.skillSectors = [];
}
function removeSector(sector: string) {
  explorerStore.skillSectors = explorerStore.skillSectors.filter((s) => s !== sector);
}
const sectorOptions = computed(() => {
  const counts = new Map<string, number>();
  const all = showAllSkills.value ? results.value : null;
  for (const key of all?.uniqueSkillKeys ?? []) {
    for (const sector of new Set(all!.uniqueSkills[key].roles.map((role) => role.sector))) counts.set(sector, (counts.get(sector) ?? 0) + 1);
  }
  return datasetStore.sectors.map((sector) => ({ value: sector, count: counts.get(sector) ?? 0 }));
});

const table = ref<InstanceType<typeof UiVirtualTable>>();
const height = computed(() => (explorerStore.matrix.compact && !uiStore.isMobile ? 46 : 64));
const single = computed(() => !showAllSkills.value && explorerStore.selectedRoleKeys.length === 1);
const scope = computed(() => {
  const role = single.value && datasetStore.roleByKey[explorerStore.selectedRoleKeys[0]];
  return role
    ? formatRoleLabel(role)
    : narrowed.value
      ? explorerStore.skillSectors.length > 2 ? explorerStore.skillSectors.length + ' sectors' : explorerStore.skillSectors.join(' and ')
    : showAllSkills.value
      ? 'All roles'
      : explorerStore.selectedRoleKeys.length + ' selected roles';
});
const viewport = ref(900);
const wide = computed(() => !uiStore.isMobile && viewport.value >= (single.value ? 730 : 560));
const skillWidth = ref<number | null>(null);
const levelsWidth = ref(156);
// Leave room for the reference or roles column when the inspector takes space.
const maxLevelsWidth = computed(() => Math.max(102, Math.min(260, viewport.value - 426)));
const actualLevelsWidth = computed(() => (viewport.value >= 560 ? Math.min(maxLevelsWidth.value, levelsWidth.value) : uiStore.isMobile ? 102 : 84));
const maxSkillWidth = computed(() => Math.max(160, viewport.value - actualLevelsWidth.value - 86 - 176));
const actualSkillWidth = computed(() =>
  Math.min(maxSkillWidth.value, skillWidth.value ?? Math.round((viewport.value - actualLevelsWidth.value - 86) / 2)),
);
type Key = 'skill' | 'reference' | 'roles' | 'levels';
const columns = computed(() => {
  const list: { key: Key; name: string }[] = [{ key: 'skill', name: 'Skill' }];
  if (wide.value) list.push(single.value ? { key: 'reference', name: 'Framework reference' } : { key: 'roles', name: 'Roles' });
  list.push({ key: 'levels', name: 'Levels' });
  return list;
});
const sortKey = ref<Key | null>(null);
const descending = ref(false);
function sort(key: Key) {
  descending.value = sortKey.value === key && !descending.value;
  sortKey.value = key;
  void nextTick(() => table.value?.reveal(0));
}
watch(columns, (list) => {
  if (!list.some((c) => c.key === sortKey.value)) sortKey.value = null;
});
function highest(skill: GlobalSkillAnalysis) {
  return Math.max(0, ...skill.proficiencyLevels.map((l) => getLevelSortValue(l) ?? 0));
}
const filteredSkills = computed(() => {
  const query = debouncedSkillQuery.value.trim().toLowerCase();

  const ranked = allSkills.value.map((skill) => ({ skill, rank: matchRank(skill, query) })).filter((r) => r.rank >= 0);
  const key = sortKey.value;
  // Closest match first, keeping the framework order within each rank.
  if (!key) return (query ? ranked.sort((a, b) => a.rank - b.rank) : ranked).map((r) => r.skill);
  const list = ranked.map((r) => r.skill);
  const direction = descending.value ? -1 : 1;
  return list.sort((a, b) => {
    const diff =
      key === 'roles'
        ? a.roles.length - b.roles.length
        : key === 'levels'
          ? highest(a) - highest(b)
          : key === 'reference'
            ? a.subtitle.localeCompare(b.subtitle)
            : a.title.localeCompare(b.title);
    return direction * diff || a.title.localeCompare(b.title);
  });
});

const current = computed(() => filteredSkills.value.findIndex((s) => s.skillKey === explorerStore.detail.skillKey));
watch(
  filteredSkills,
  (list) => {
    uiStore.skillOrder = list.map((s) => s.skillKey);
  },
  { immediate: true },
);
function open(skill: GlobalSkillAnalysis, expand = false) {
  explorerStore.openSkillCentricDetail(skill.skillKey, skill.title);
  if (expand && !uiStore.isMobile) uiStore.setReaderExpanded(true);
}
function move(index: number, offset: number) {
  const skill = filteredSkills.value[index + offset];
  if (!skill) return;
  open(skill);
  table.value?.reveal(index + offset, true);
}
watch([debouncedSkillQuery, narrowed, scope], () => {
  if (current.value === -1 && explorerStore.detail.kind === 'skill-centric') explorerStore.closeDetail();
  void nextTick(() => table.value?.reveal(0));
});
watch(
  current,
  (index, previous) => {
    if (index >= 0) table.value?.reveal(index);
    else if (!explorerStore.detail.open && previous >= 0) table.value?.reveal(previous, true);
  },
  { flush: 'post' },
);
watch(height, (next, prev) => {
  const element = table.value?.$el;
  if (element) {
    const top = element.scrollTop;
    void nextTick(() => {
      element.scrollTop = Math.round((top * next) / prev);
    });
  }
});

const reportRoles = computed(() => results.value?.roleKeys.map(key => results.value!.roles[key] ?? datasetStore.roleByKey[key])
  .filter(role => !narrowed.value || explorerStore.skillSectors.includes(role.sector))
  .map(formatRoleLabel) ?? []);
function skillRows() {
  return [
    ['Skill', 'Codes', 'Roles', 'Levels'],
    ...filteredSkills.value.map(skill => [
      skill.title, skillCodes(skill),
      skill.roles.length > 100 ? skill.roles.length + ' roles (see full requirements)' :
        skill.roles.map(role => formatRoleLabel({role: role.name, track: role.track, sector: role.sector})).join(' / '),
      skill.proficiencyLevels.join(', '),
    ]),
  ];
}
async function skillDetails() {
  // The global index aggregates codes and levels. Read original role assignments for exact attribution.
  const skills = filteredSkills.value;
  const keys = new Set(skills.map(skill => skill.skillKey));
  const roleKeys = [...new Set(skills.flatMap(skill => skill.roles.map(role => role.key)))];
  const roles = !showAllSkills.value ? roleKeys.map(key => results.value!.roles[key])
    : datasetStore.dataset ? Object.values(buildAnalysis(datasetStore.dataset, roleKeys)!.roles)
    : await preloadedDatasetRepository.getRoleAnalyses(roleKeys);
  return roleRequirements(roles.map(role => ({
    label: formatRoleLabel(role), skills: role.uniqueSkills.filter(skill => keys.has(skill.skillKey)),
  })));
}
const copyPayload = () => {
  if (!results.value || !filteredSkills.value.length) {
    return '';
  }

  return JSON.stringify(
    {
      copiedAt: new Date().toISOString(),
      query: debouncedSkillQuery.value,
      analysedRoleKeys: results.value.roleKeys,
      skillCount: filteredSkills.value.length,
      skills: filteredSkills.value,
    },
    null,
    2,
  );
};

watch(
  skillInput,
  (value) => {
    window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      explorerStore.setSkillSearchQuery(value);
      debouncedSkillQuery.value = value;
    }, 160);
  },
  { immediate: true },
);

watch(
  () => explorerStore.skillSearchQuery,
  (value) => {
    if (value !== skillInput.value) {
      skillInput.value = value;
    }
    debouncedSkillQuery.value = value;
  },
);

watch(
  () => [showAllSkills.value, datasetStore.importMode, datasetStore.generatedAt, datasetStore.dataset] as const,
  ([value]) => {
    if (value) {
      void datasetStore.ensureGlobalSkillsLoaded();
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  uiStore.skillOrder = [];
  window.clearTimeout(debounceTimer);
});
</script>
<style scoped>
.skill-index {
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
  gap: 12px;
}
.view-title {
  padding-bottom: 0;
}
.index-tools,
.role-cell,
.levels,
.row-tools {
  display: flex;
  align-items: center;
  gap: 8px;
}
.find {
  flex: 0 1 480px;
}
.sector-filter {
  flex: none;
  width: 130px;
}
.density {
  margin-left: auto;
}
.scope {
  display: flex;
  flex: none;
  padding: 3px;
  border-radius: 9px;
  background: var(--surface-track);
}
.scope button {
  min-height: 29px;
  padding: 0 11px;
  border-radius: 7px;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 550;
}
.scope button[aria-pressed='true'] {
  background: white;
  color: var(--primary-strong);
  box-shadow: 0 1px 2px #1b203520;
}
.index-scroll {
  flex: 1;
  min-height: 0;
  border: 1px solid var(--border-default);
  border-radius: 10px;
  background: white;
  overflow-anchor: none;
}
:deep(.skill-grid) {
  width: 100%;
  min-width: 0;
  table-layout: fixed;
  border-spacing: 0;
  border-collapse: separate;
  color: var(--text-secondary);
}
.tools-col {
  width: 86px;
}
th {
  position: sticky;
  top: 0;
  background: var(--surface-head);
  z-index: 2;
  height: 37px;
  font-size: 12px;
  font-weight: 570;
}
th button {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 100%;
  width: 100%;
}
th[aria-sort='none'] svg {
  opacity: 0.45;
}
td,
th {
  padding: 0 12px;
  border-bottom: 1px solid var(--line);
  text-align: left;
}
tr[data-index] {
  cursor: pointer;
}
tr[data-index]:hover,
tr:focus-within {
  background: var(--row-hover);
}
tr.active {
  background: var(--primary-soft);
}
tr.active td:first-child {
  box-shadow: inset 3px 0 var(--primary);
}
.ellipsis {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 18px;
}
.title-cell {
  color: var(--text-primary);
  font-weight: 550;
}
small {
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
}
.levels {
  gap: 1px 3px;
  flex-wrap: wrap;
}
.levels span {
  min-width: 19px;
  padding-inline: 4px;
  height: 21px;
  line-height: 21px;
  font-weight: 600;
  color: var(--primary-strong);
  background: var(--primary-soft);
  text-align: center;
  border-radius: 5px;
  font-size: 12px;
}
.active .levels span {
  background: white;
}
.row-tools {
  opacity: 0;
  gap: 2px;
  justify-content: end;
}
tr:hover .row-tools,
tr:focus-within .row-tools,
.active .row-tools {
  opacity: 1;
}
.row-tools button {
  padding: 7px;
  border-radius: 5px;
}
.row-tools button:hover {
  background: white;
  color: var(--primary);
}
@media (hover: none) {
  .row-tools {
    opacity: 1;
  }
}
@media (max-width: 1023px) {
  .skill-index {
    /* On its side a phone has too little height left, so there the page scrolls too. */
    height: max(420px, calc(100dvh - 220px - var(--safe-top) - var(--safe-bottom)));
    flex: none;
    gap: 16px;
  }
  .title-cell {
    font-size: 15px;
    line-height: 21px;
  }
  :deep(.skill-reference) {
    font-size: 12.5px;
    line-height: 20px;
  }
  .index-tools {
    flex-wrap: wrap;
  }
  .find {
    flex: 1 1 60%;
  }
  /* Rows are already sized for touch. */
  .density {
    display: none;
  }
  :deep(.skill-grid) {
    min-width: 0;
  }
  th,
  td {
    padding: 0 6px 0 16px;
  }
  th:last-child,
  td:last-child {
    padding: 0 14px 0 8px;
  }
  .scope button {
    min-height: 36px;
  }
}
</style>
