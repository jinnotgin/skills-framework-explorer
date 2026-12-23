<template>
  <div v-if="explorerStore.isAnalysisLoading" class="empty-results">
    <h2>Loading comparison</h2>
    <p>Fetching the selected role analysis.</p>
  </div>

  <div v-else-if="!results" class="empty-results">
    <h2>Compare roles</h2>
    <p>Select at least two roles to compare shared skills and proficiency differences.</p>
    <UiButton v-if="datasetStore.hasDataset" class="mt-4" variant="primary" @click="uiStore.setSidebarOpen(true)">
      Select roles
    </UiButton>
  </div>

  <div v-else-if="results.roleKeys.length < 2" class="empty-results">
    <h2>Select at least two roles</h2>
    <p>Compare becomes available once the analysis includes two or more roles.</p>
  </div>

  <div v-else class="space-y-2">
    <div class="view-title">
      <div>
        <h2>Compare roles</h2>
        <p v-if="!unavailable">
          {{ compareRows.length }} variants · {{ compareRows.filter((row) => matchesComparison(row, 'diff')).length }} differences
        </p>
      </div>
      <ReportActions
        v-if="!unavailable"
        name="Comparison"
        :enabled="!!filteredRows.length"
        :rows="comparisonRows"
        :details="comparisonDetails"
      />
    </div>
    <section class="page-panel p-3">
      <div class="pair">
        <span>1</span>
        <UiSelect aria-label="Role 1" v-model="role1Value">
          <option v-for="role in roleOptions" :key="role.key" :value="role.key">{{ role.label }}</option>
        </UiSelect>
        <button
          class="icon-btn"
          title="Swap roles"
          aria-label="Swap roles"
          @click="explorerStore.setCompareSelection(role2, role1)"
        >
          <ArrowLeftRight :size="16" />
        </button>
        <span>2</span>
        <UiSelect aria-label="Role 2" v-model="role2Value">
          <option v-for="role in roleOptions" :key="role.key" :value="role.key">{{ role.label }}</option>
        </UiSelect>
      </div>
      <div class="mt-3 flex flex-wrap items-center gap-2" v-if="!unavailable">
        <div class="filter-tabs">
          <button
            v-for="filter in filters.slice(0, 3)"
            :key="filter.value"
            :aria-pressed="explorerStore.compareFilter === filter.value"
            @click="explorerStore.setCompareFilter(filter.value)"
          >
            {{ filter.label }}
          </button>
        </div>
        <select
          aria-label="More comparisons"
          class="field max-w-48"
          :value="filters.slice(0, 3).some((f) => f.value === explorerStore.compareFilter) ? '' : explorerStore.compareFilter"
          @change="explorerStore.setCompareFilter(($event.target as HTMLSelectElement).value as CompareFilter)"
        >
          <option disabled value="">More filters</option>
          <option v-for="f in filters.slice(3)" :key="f.value" :value="f.value">{{ f.label }}</option>
        </select>
        <span class="mr-auto text-xs">{{ filteredRows.length }} shown</span>
        <UiButton
          size="sm"
          variant="secondary"
          :title="explorerStore.compareShowDescriptions ? 'Hide details' : 'Show details'"
          @click="explorerStore.setCompareShowDescriptions(!explorerStore.compareShowDescriptions)"
        >
          <FileText class="mr-2 h-4 w-4" />
          <span>{{ explorerStore.compareShowDescriptions ? 'Hide details' : 'Show details' }}</span>
        </UiButton>
      </div>
    </section>

    <p v-if="unavailable" class="bg-amber-50 p-3" role="status">
      Comparison unavailable. Missing requirements or mappings for {{ unavailable }}.
    </p>
    <section v-else class="table-shell overflow-visible">
      <table class="compare-table comparison">
        <thead>
          <tr>
            <th>Skill</th>
            <th>{{ uiStore.isMobile && role1 ? results.roles[role1].role : role1Label }}</th>
            <th>{{ uiStore.isMobile && role2 ? results.roles[role2].role : role2Label }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="!filteredRows.length">
            <td colspan="3">No variants match this comparison.</td>
          </tr>
          <tr
            v-for="row in filteredRows"
            :key="row.skillKey"
            :class="{ active: isActiveRow(row.skillKey) }"
            tabindex="0"
            @keydown.enter.self="openCompareDetail(row.skillKey, row.title)"
            @click="openCompareDetail(row.skillKey, row.title)"
          >
            <td>
              <div class="font-medium text-[var(--text-primary)]">{{ row.title }}</div>
              <div v-if="row.subtitle" class="mt-1 text-xs text-[var(--text-muted)]">{{ row.subtitle }}</div>
            </td>
            <td>
              <div v-if="row.skill1" class="space-y-2">
                <div class="flex flex-wrap gap-2">
                  <LevelMark v-for="level in row.skill1.proficiencyLevels" :key="level" :level="level" />
                </div>
                <div v-if="explorerStore.compareShowDescriptions" class="space-y-1 text-xs text-[var(--text-muted)]">
                  <div v-for="level in row.skill1.proficiencyLevels.slice().reverse()" :key="`left-${row.title}-${level}`">
                    <span class="font-medium text-[var(--text-secondary)]">{{ formatLevelHeading(level) }}:</span>
                    {{ levelDescription(row.skill1, level) || 'No description available.' }}
                  </div>
                </div>
              </div>
              <span v-else class="text-sm text-[var(--text-muted)]">No assignment</span>
            </td>
            <td>
              <div v-if="row.skill2" class="space-y-2">
                <div class="flex flex-wrap gap-2">
                  <LevelMark v-for="level in row.skill2.proficiencyLevels" :key="level" :level="level" />
                </div>
                <div v-if="explorerStore.compareShowDescriptions" class="space-y-1 text-xs text-[var(--text-muted)]">
                  <div v-for="level in row.skill2.proficiencyLevels.slice().reverse()" :key="`right-${row.title}-${level}`">
                    <span class="font-medium text-[var(--text-secondary)]">{{ formatLevelHeading(level) }}:</span>
                    {{ levelDescription(row.skill2, level) || 'No description available.' }}
                  </div>
                </div>
              </div>
              <span v-else class="text-sm text-[var(--text-muted)]">No assignment</span>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>

<script setup lang="ts">
import ReportActions from '../ui/ReportActions.vue';
import { requirements } from '../../lib/skills-framework/report';
import { incomplete, matchesComparison } from '../../lib/skills-framework/workbench';
import { computed, watch } from 'vue';
import LevelMark from '../ui/LevelMark.vue';
import type { CompareFilter } from '../../lib/skills-framework/types';
import { FileText, ArrowLeftRight } from 'lucide-vue-next';

import UiButton from '../ui/UiButton.vue';
import UiSelect from '../ui/UiSelect.vue';
import { buildCompareRows } from '../../lib/skills-framework/analysis';
import { formatLevelHeading, formatRoleLabel } from '../../lib/skills-framework/utils';
import { useDatasetStore } from '../../stores/dataset';
import { useExplorerStore } from '../../stores/explorer';
import { useUiStore } from '../../stores/ui';

const datasetStore = useDatasetStore();
const explorerStore = useExplorerStore();
const uiStore = useUiStore();

const filters = [
  { value: 'all', label: 'All' },
  { value: 'shared', label: 'Shared skills' },
  { value: 'diff', label: 'Differences' },
  { value: 'levels', label: 'Different levels' },
  { value: 'higher', label: 'Higher max in 1' },
  { value: 'lower', label: 'Higher max in 2' },
  { value: 'equal', label: 'Same levels' },
  { value: 'role1', label: 'Only in role 1' },
  { value: 'role2', label: 'Only in role 2' },
] as const;

const results = computed(() => explorerStore.analysisResults);

const roleOptions = computed(() =>
  (
    results.value?.roleKeys.map((roleKey) => ({
      key: roleKey,
      label: formatRoleLabel(results.value!.roles[roleKey]),
    })) ?? []
  ).sort((left, right) => left.label.localeCompare(right.label)),
);

const role1 = computed({
  get: () => explorerStore.compareSelection.role1,
  set: (value: string | null) => {
    const currentRole2 = explorerStore.compareSelection.role2;
    if (value && value === currentRole2) {
      explorerStore.setCompareSelection(currentRole2, explorerStore.compareSelection.role1);
      return;
    }

    explorerStore.setCompareSelection(value, currentRole2);
  },
});

const role2 = computed({
  get: () => explorerStore.compareSelection.role2,
  set: (value: string | null) => {
    const currentRole1 = explorerStore.compareSelection.role1;
    if (value && value === currentRole1) {
      explorerStore.setCompareSelection(explorerStore.compareSelection.role2, currentRole1);
      return;
    }

    explorerStore.setCompareSelection(currentRole1, value);
  },
});

const role1Value = computed({
  get: () => role1.value ?? '',
  set: (value: string) => {
    role1.value = value || null;
  },
});

const role2Value = computed({
  get: () => role2.value ?? '',
  set: (value: string) => {
    role2.value = value || null;
  },
});

watch(
  () => explorerStore.compareSelection,
  () => {
    if (explorerStore.detail.kind === 'compare-skill') explorerStore.closeDetail();
  },
);
const role1Label = computed(() => (role1.value && results.value ? formatRoleLabel(results.value.roles[role1.value]) : 'Role 1'));
const role2Label = computed(() => (role2.value && results.value ? formatRoleLabel(results.value.roles[role2.value]) : 'Role 2'));

const compareRows = computed(() => buildCompareRows(results.value, role1.value, role2.value));

const unavailable = computed(() =>
  [role1.value, role2.value]
    .flatMap((key) => {
      const role = key && results.value?.roles[key];
      return role && incomplete(role) ? [formatRoleLabel(role)] : [];
    })
    .join(', '),
);
const filteredRows = computed(() => compareRows.value.filter((row) => matchesComparison(row, explorerStore.compareFilter)));
function comparisonRows() {
  return [
    ['Skill', 'Variant', role1Label.value, role2Label.value],
    ...filteredRows.value.map((r) => [
      r.title,
      r.subtitle,
      r.skill1?.proficiencyLevels.join(', ') ?? '',
      r.skill2?.proficiencyLevels.join(', ') ?? '',
    ]),
  ];
}
function comparisonDetails() {
  const first = requirements(filteredRows.value.flatMap((r) => r.skill1 ?? []));
  const second = requirements(filteredRows.value.flatMap((r) => r.skill2 ?? []));
  return [
    ...first.map((row, i) => [i ? role1Label.value : 'Role', ...row]),
    ...second.slice(1).map((row) => [role2Label.value, ...row]),
  ];
}

function levelDescription(skill: NonNullable<(typeof compareRows.value)[number]['skill1']>, level: string) {
  return skill.proficiencies[level]?.proficiencyDescription ?? '';
}

function isActiveRow(skillKey: string) {
  return explorerStore.detail.kind === 'compare-skill' && explorerStore.detail.skillKey === skillKey;
}

function openCompareDetail(skillKey: string, skillTitle: string) {
  if (!role1.value || !role2.value) {
    return;
  }

  explorerStore.openCompareSkillDetail(skillKey, skillTitle, role1.value, role2.value);
}
</script>
