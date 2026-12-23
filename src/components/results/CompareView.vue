<template>
  <div v-if="store.isAnalysisLoading" class="empty-results" role="status"><h2>Updating comparison</h2></div>
  <div v-else-if="!results || store.analyzedRoleKeys.length < 2" class="empty-results">
    <h2>{{ results ? 'Add another role' : 'Compare roles' }}</h2>
    <p>
      {{ results ? formatRoleLabel(results.roles[results.roleKeys[0]]) + ' is selected. Add one or more to see how they differ.' : 'Select two or more roles to see which skills they share and where their levels differ.' }}
    </p>
    <UiButton v-if="data.hasDataset" class="mt-4" variant="primary" @click="ui.openPicker()">{{ results ? 'Add roles' : 'Select roles' }}</UiButton>
  </div>
  <section v-else class="flex min-h-0 flex-1 flex-col">
    <div class="view-title">
      <div>
        <h2>Compare roles</h2>
        <p>
          {{ rows.length.toLocaleString() }} skill {{ rows.length === 1 ? 'variant' : 'variants' }} ·
          <template v-if="store.compareFocus.length">
            {{ roles.length }} of {{ store.analyzedRoleKeys.length }} roles
            <button class="link" @click="store.setCompareFocus([])">Show all</button>
          </template>
          <template v-else>{{ roles.length }} roles</template>
        </p>
      </div>
      <ReportActions
        name="Comparison"
        :count="rows.length"
        :roles="roles.map((r) => r.label)"
        :filter="[store.compareFilter !== 'all' && filterLabel(store.compareFilter), store.matrixSearchQuery.trim()].filter(Boolean).join(' · ')"
        :note="gaps"
        :visible="() => exportRows(true)"
        :rows="exportRows"
        :details="requirementRows"
      />
    </div>
    <div class="page-panel flex min-h-0 flex-1 flex-col">
      <div class="tools">
        <div class="quick-filters" role="group" aria-label="Common comparisons">
          <button v-for="value in QUICK" :key="value" :aria-pressed="store.compareFilter === value" @click="store.setCompareFilter(value)">
            {{ filterLabel(value) }} <b>{{ counts[value].toLocaleString() }}</b>
          </button>
        </div>
        <UiPicker
          :model-value="store.compareFilter"
          class="more"
          label="Filter comparison"
          :options="filterOptions"
          @update:model-value="store.setCompareFilter($event)"
        >
          <template #trigger>
            <span class="filter-choice" :class="{ refined }">
              <ListFilter :size="15" /><span>{{ refined ? filterLabel(store.compareFilter) : 'More' }}</span><ChevronDown :size="14" />
            </span>
          </template>
        </UiPicker>
        <UiPicker
          v-if="store.analyzedRoleKeys.length > 2"
          :model-value="store.compareFocus"
          class="focus"
          label="Focus on roles"
          :options="focusOptions"
          @update:model-value="setFocus"
        />
        <label class="find">
          <Search :size="15" />
          <input v-model="store.matrixSearchQuery" class="field" type="search" data-search placeholder="Skill, code or content" aria-label="Search comparison" />
        </label>
        <label v-if="visibleRoles.length > 3" class="width">Column width <input v-model.number="width" type="range" min="120" max="360" /></label>
        <DensityControl class="ml-auto hidden lg:block" />
      </div>
      <p v-if="roles.some((r) => !r.available)" role="status" class="bg-amber-50 p-3">
        Roles with most or all of their data missing are marked N/A and left out of the comparison.
      </p>
      <p v-if="gaps" role="status" class="bg-amber-50 p-3">
        Left out because they have no published skill mapping: {{ gaps }}. “—” may not be final for those roles.
      </p>
      <p v-if="!rows.length" class="p-4">
        No skills match these roles and filters.
        <button v-if="store.matrixSearchQuery || store.compareFilter !== 'all'" class="link" @click="clearFilters">Clear filters</button>
      </p>
      <div v-else class="matrix-scroll overflow-auto">
        <table class="dense-table matrix" :class="{ compact: compact && !ui.isMobile }" :style="{ minWidth: firstWidth + visibleRoles.length * columnWidth + 'px' }">
          <colgroup>
            <col :style="{ width: firstWidth + 'px' }" />
            <col v-for="r in visibleRoles" :key="r.key" />
          </colgroup>
          <thead>
            <tr>
              <th :aria-sort="reverse ? 'descending' : 'ascending'">
                <button @click="reverse = !reverse">Skill <component :is="reverse ? ArrowDown : ArrowUp" :size="13" /></button>
              </th>
              <th v-for="r in visibleRoles" :key="r.key" :title="r.label"><b>{{ r.name }}</b><small>{{ r.context }}</small></th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in pageRows"
              :key="row.skill.skillKey"
              tabindex="0"
              :data-reader-key="row.skill.skillKey"
              data-reader-role="title"
              :class="{ active: store.detail.skillKey === row.skill.skillKey }"
              @click="open(row.skill.skillKey, row.skill.title)"
              @keydown.enter.self="open(row.skill.skillKey, row.skill.title)"
              @keydown.self="moveRow($event, row.skill.skillKey, open)"
            >
              <td>
                <button class="row-title link" tabindex="-1">{{ row.skill.title }}</button>
                <SkillReference :text="subtitles.get(row.skill.skillKey) ?? ''" :hint="matchHint(row.skill, store.matrixSearchQuery)" />
              </td>
              <td v-for="r in visibleRoles" :key="r.key" :class="{ open: store.detail.skillKey === row.skill.skillKey && store.detail.roleKey === r.key }">
                <button
                  v-if="row.levels.has(r.key)"
                  class="matrix-levels"
                  :data-reader-key="row.skill.skillKey"
                  :data-reader-role="r.key"
                  @click.stop="store.openRoleSkillDetail(row.skill.skillKey, row.skill.title, r.key)"
                >
                  <LevelMark v-for="level in row.levels.get(r.key)" :key="level" :level="level" />
                </button>
                <span v-else>{{ r.available ? '—' : 'N/A' }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="pages">
        <template v-if="rows.length > PAGE">
          <button class="action" :disabled="!page" @click="page--">Previous</button>
          {{ page + 1 }} / {{ Math.ceil(rows.length / PAGE) }}
          <button class="action" :disabled="(page + 1) * PAGE >= rows.length" @click="page++">Next</button>
        </template>
        <template v-if="roles.length > COLUMNS">
          <button class="action" :disabled="!start" @click="start -= COLUMNS">Earlier roles</button>
          Roles {{ start + 1 }}–{{ start + visibleRoles.length }} of {{ roles.length }}
          <button class="action" :disabled="start + COLUMNS >= roles.length" @click="start += COLUMNS">More roles</button>
        </template>
        <span class="ml-auto">— No assignment{{ roles.some((r) => !r.available) ? ' · N/A Incomplete data' : '' }}</span>
      </div>
    </div>
  </section>
</template>
<script setup lang="ts">
import { computed, ref, toRefs, watch } from 'vue';
import { ArrowDown, ArrowUp, ChevronDown, ListFilter, Search } from 'lucide-vue-next';

import { useReaderRows } from '../../composables/useReaderRows';
import { variantSubtitles } from '../../lib/skills-framework/analysis';
import { roleRequirements, skillCodes } from '../../lib/skills-framework/report';
import type { CompareFilter } from '../../lib/skills-framework/types';
import { formatRoleLabel } from '../../lib/skills-framework/utils';
import { COMPARE_FILTERS, gapNote, matchHint, matchesComparison, matchesSkill, PAIR_FILTERS, unusable } from '../../lib/skills-framework/workbench';
import { useDatasetStore } from '../../stores/dataset';
import { useExplorerStore } from '../../stores/explorer';
import { useUiStore } from '../../stores/ui';
import DensityControl from '../ui/DensityControl.vue';
import LevelMark from '../ui/LevelMark.vue';
import ReportActions from '../ui/ReportActions.vue';
import SkillReference from '../ui/SkillReference.vue';
import UiButton from '../ui/UiButton.vue';
import UiPicker from '../ui/UiPicker.vue';

const PAGE = 50;
const COLUMNS = 20;
const QUICK = ['all', 'diff', 'equal'] as const;

const data = useDatasetStore();
const store = useExplorerStore();
const ui = useUiStore();
const { width, compact, reverse } = toRefs(store.matrix);
const page = ref(0);
const start = ref(0);

// Only the columns in focus, so codes and statements never come from a hidden role.
const results = computed(() => store.compareResults);
const roles = computed(
  () =>
    results.value?.roleKeys.map((key) => {
      const role = results.value!.roles[key];
      return {
        key,
        name: role.role,
        context: [role.track, role.sector].filter(Boolean).join(' · '),
        label: formatRoleLabel(role),
        available: !unusable(role),
      };
    }) ?? [],
);
const comparable = computed(() => roles.value.filter((r) => r.available));
const visibleRoles = computed(() => roles.value.slice(start.value, start.value + COLUMNS));
const firstWidth = computed(() => (ui.isMobile ? 130 : 300));
const columnWidth = computed(() => {
  if (!ui.isMobile) return width.value;
  // Fit a pair within a 320px phone, keeping wider columns for scrollable comparisons.
  return visibleRoles.value.length === 2 ? 78 : 112;
});
const gaps = computed(() => gapNote(roles.value.map((r) => ({ label: r.label, role: results.value!.roles[r.key] }))));

const focusOptions = computed(() =>
  (store.analysisResults?.roleKeys ?? []).map((key) => {
    const role = store.analysisResults!.roles[key];
    return { value: key, label: role.role, hint: [role.track, role.sector].filter(Boolean).join(' · ') };
  }),
);
function setFocus(keys: string[]) {
  // Columns keep the order of the selection, not the order of ticking.
  store.setCompareFocus(store.analyzedRoleKeys.filter((key) => keys.includes(key)));
}

function filterLabel(filter: CompareFilter) {
  const [a, b] = comparable.value;
  const sameName = a?.name === b?.name;
  const first = sameName ? a?.label : a?.name;
  const second = sameName ? b?.label : b?.name;
  return {
    all: 'All',
    diff: 'Differences',
    equal: 'Same',
    shared: comparable.value.length === 2 ? 'In both roles' : 'In every role',
    partial: comparable.value.length === 2 ? 'In only one role' : 'Missing from some roles',
    levels: comparable.value.length === 2 ? 'In both, at different levels' : 'In every role, at different levels',
    higher: 'Higher in ' + first,
    lower: 'Higher in ' + second,
    role1: 'Only in ' + first,
    role2: 'Only in ' + second,
  }[filter];
}
const refined = computed(() => !(QUICK as readonly string[]).includes(store.compareFilter));

const searched = computed(() => {
  const available = new Set(comparable.value.map((r) => r.key));
  return (results.value?.uniqueSkillKeys ?? [])
    .map((key) => results.value!.uniqueSkills[key])
    .filter((skill) => matchesSkill(skill, store.matrixSearchQuery))
    .map((skill) => ({ skill, levels: new Map(skill.roles.filter((r) => available.has(r.key)).map((r) => [r.key, r.proficiencies])) }))
    .filter((row) => row.levels.size);
});
type Row = (typeof searched.value)[number];
const matches = (row: Row, filter: CompareFilter) => matchesComparison(comparable.value.map((r) => row.levels.get(r.key)), filter);
const counts = computed(
  () => Object.fromEntries(COMPARE_FILTERS.map((filter) => [filter, searched.value.filter((row) => matches(row, filter)).length])) as Record<CompareFilter, number>,
);
const filterOptions = computed(() =>
  COMPARE_FILTERS.filter((filter) => comparable.value.length === 2 || !PAIR_FILTERS.includes(filter)).map((value) => ({
    value,
    label: filterLabel(value),
    count: counts.value[value],
  })),
);
const rows = computed(() => {
  const list = searched.value.filter((row) => matches(row, store.compareFilter));
  return reverse.value ? list.reverse() : list;
});
const subtitles = computed(() => variantSubtitles(searched.value.map((row) => row.skill)));
const pageRows = computed(() => rows.value.slice(page.value * PAGE, (page.value + 1) * PAGE));
function clearFilters() {
  store.matrixSearchQuery = '';
  store.setCompareFilter('all');
}

const moveRow = useReaderRows(() => rows.value.map((row) => row.skill.skillKey));
function open(skillKey: string, title: string) {
  store.openSkillCentricDetail(skillKey, title);
}

watch(rows, () => {
  page.value = 0;
});
watch(roles, () => {
  start.value = 0;
});
watch(
  () => [store.detail, rows.value] as const,
  ([detail, list]) => {
    if (!detail.open) return;
    const index = list.findIndex((row) => row.skill.skillKey === detail.skillKey);
    if (index < 0 || (detail.roleKey && !list[index].levels.has(detail.roleKey))) return store.closeDetail();
    page.value = Math.floor(index / PAGE);
    if (detail.roleKey) start.value = Math.floor(roles.value.findIndex((role) => role.key === detail.roleKey) / COLUMNS) * COLUMNS;
  },
  { immediate: true },
);

function exportRows(visible = false) {
  const columns = visible ? visibleRoles.value : roles.value;
  return [
    ['Skill', 'Codes', ...columns.map((r) => r.label)],
    ...(visible ? pageRows.value : rows.value).map((row) => [
      row.skill.title,
      skillCodes(row.skill),
      ...columns.map((r) => (r.available ? (row.levels.get(r.key)?.join(', ') ?? '') : 'N/A')),
    ]),
  ];
}
function requirementRows() {
  const keys = new Set(rows.value.map((row) => row.skill.skillKey));
  return roleRequirements(
    comparable.value.map((role) => ({
      label: role.label,
      skills: results.value!.roles[role.key].uniqueSkills.filter((skill) => keys.has(skill.skillKey)),
    })),
  );
}
</script>
<style scoped>
.tools,
.pages {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--border-default);
}
.pages {
  padding-block: 8px;
  border-width: 1px 0 0;
  color: var(--text-muted);
  font-size: 12px;
}
.quick-filters {
  display: flex;
  gap: 2px;
  padding: 3px;
  border-radius: 8px;
  background: var(--surface-track);
}
.quick-filters button,
.filter-choice {
  min-height: 29px;
  padding: 4px 9px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 550;
  white-space: nowrap;
}
.quick-filters b {
  margin-left: 3px;
  font-variant-numeric: tabular-nums;
}
.quick-filters button[aria-pressed='true'] {
  background: white;
  color: var(--primary-strong);
  box-shadow: 0 1px 3px #23234425;
}
.filter-choice {
  display: flex;
  align-items: center;
  gap: 6px;
  max-width: 270px;
  min-height: 35px;
  color: var(--text-primary);
}
.filter-choice span {
  overflow: hidden;
  text-overflow: ellipsis;
}
.filter-choice svg {
  flex: none;
}
.filter-choice:hover {
  background: var(--hover);
}
.filter-choice.refined {
  background: var(--primary-soft);
  color: var(--primary-strong);
}
.focus {
  width: 160px;
}
.find {
  flex: 1 1 170px;
  max-width: 300px;
}
.width {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text-secondary);
  font-size: 12px;
}
.width input {
  width: 100px;
}
th button {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
@media (max-width: 1023px) {
  .find {
    flex: 1 1 60%;
    max-width: none;
  }
  .width {
    display: none;
  }
  .quick-filters button {
    min-height: 36px;
  }
  .filter-choice {
    min-height: 42px;
  }
}
</style>
