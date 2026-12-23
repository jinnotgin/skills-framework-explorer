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
    <section class="page-panel comparison-controls" aria-label="Comparison controls">
      <div class="pair">
        <template v-for="(key, index) in [role1, role2]" :key="index">
          <button
            v-if="index === 1"
            class="icon-btn swap"
            title="Swap roles"
            aria-label="Swap roles"
            @click="explorerStore.setCompareSelection(role2, role1)"
          >
            <ArrowLeftRight :size="16" />
          </button>
          <label v-if="key" class="role-choice">
            <span class="role-number">{{ index + 1 }}</span>
            <span class="min-w-0">
              <strong>{{ results.roles[key].role }}</strong>
              <small>{{ [results.roles[key].track, results.roles[key].sector].filter(Boolean).join(' · ') }}</small>
            </span>
            <ChevronDown :size="15" />
            <select
              :aria-label="'Role ' + (index + 1)"
              :value="key"
              @change="chooseRole(index, ($event.target as HTMLSelectElement).value)"
            >
              <option v-for="role in roleOptions" :key="role.key" :value="role.key">{{ role.label }}</option>
            </select>
          </label>
        </template>
      </div>
      <div v-if="!unavailable" class="comparison-tools">
        <label class="filter-choice">
          <ListFilter :size="15" />
          <select
            aria-label="Filter comparison"
            :value="explorerStore.compareFilter"
            @change="explorerStore.setCompareFilter(($event.target as HTMLSelectElement).value as CompareFilter)"
          >
            <option v-for="filter in filters" :key="filter.value" :value="filter.value">{{ filter.label }}</option>
          </select>
          <ChevronDown :size="14" />
        </label>
        <input
          v-model="query"
          type="search"
          class="field compare-search"
          placeholder="Skill, code or content"
          aria-label="Search comparison"
        />
        <span aria-live="polite">{{ filteredRows.length }} of {{ compareRows.length }} shown</span>
        <button
          class="icon-btn details-toggle"
          :aria-pressed="explorerStore.compareShowDescriptions"
          aria-label="Show proficiency descriptions"
          :title="explorerStore.compareShowDescriptions ? 'Hide descriptions' : 'Show descriptions'"
          @click="explorerStore.setCompareShowDescriptions(!explorerStore.compareShowDescriptions)"
        >
          <FileText :size="15" /><span>Descriptions</span>
        </button>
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
import { incomplete, matchesComparison, matchesSkill } from '../../lib/skills-framework/workbench';
import { computed, ref, watch } from 'vue';
import LevelMark from '../ui/LevelMark.vue';
import type { CompareFilter } from '../../lib/skills-framework/types';
import { ChevronDown, FileText, ArrowLeftRight, ListFilter } from 'lucide-vue-next';

import UiButton from '../ui/UiButton.vue';
import { buildCompareRows } from '../../lib/skills-framework/analysis';
import { formatLevelHeading, formatRoleLabel } from '../../lib/skills-framework/utils';
import { useDatasetStore } from '../../stores/dataset';
import { useExplorerStore } from '../../stores/explorer';
import { useUiStore } from '../../stores/ui';

const datasetStore = useDatasetStore();
const explorerStore = useExplorerStore();
const uiStore = useUiStore();

const filters = [
  { value: 'all', label: 'All skills' },
  { value: 'shared', label: 'Shared skills' },
  { value: 'diff', label: 'Differences' },
  { value: 'levels', label: 'Different levels' },
  { value: 'higher', label: 'Higher maximum in role 1' },
  { value: 'lower', label: 'Higher maximum in role 2' },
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

const role1 = computed(() => explorerStore.compareSelection.role1);
const role2 = computed(() => explorerStore.compareSelection.role2);

function chooseRole(index: number, key: string) {
  const other = index === 0 ? role2.value : role1.value;
  if (key === other) explorerStore.setCompareSelection(role2.value, role1.value);
  else if (index === 0) explorerStore.setCompareSelection(key, role2.value);
  else explorerStore.setCompareSelection(role1.value, key);
}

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
const query = ref('');
const filteredRows = computed(() => {
  const q = query.value.trim().toLowerCase();
  return compareRows.value.filter(
    (row) =>
      matchesComparison(row, explorerStore.compareFilter) &&
      (!q || (row.skill1 && matchesSkill(row.skill1, q)) || (row.skill2 && matchesSkill(row.skill2, q))),
  );
});
watch(filteredRows, (rows) => {
  if (explorerStore.detail.kind === 'compare-skill' && !rows.some((r) => r.skillKey === explorerStore.detail.skillKey))
    explorerStore.closeDetail();
});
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

<style scoped>
.comparison-controls {
  container-type: inline-size;
  font-size: 12px;
}
.pair {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 10px;
  padding: 12px;
}
.role-choice {
  position: relative;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 9px 11px;
  border: 1px solid var(--border-default);
  border-radius: 8px;
  overflow-wrap: anywhere;
}
.role-choice strong {
  font-size: 13px;
  font-weight: 620;
}
.role-choice small {
  display: block;
  color: var(--text-muted);
  font-size: 11px;
}
.role-number {
  display: grid;
  place-items: center;
  width: 24px;
  height: 26px;
  border-radius: 6px;
  background: var(--primary-soft);
  color: var(--primary-strong);
  font-weight: 650;
}
.role-choice:last-child .role-number {
  background: #e1eaff;
  color: #3654a4;
}
.role-choice select {
  position: absolute;
  inset: 0;
  height: 100%;
  width: 100%;
  opacity: 0;
  cursor: pointer;
}
.role-choice:hover,
.role-choice:focus-within {
  border-color: var(--primary);
  background: #faf9ff;
}
.role-choice:focus-within {
  box-shadow: 0 0 0 2px var(--primary-soft);
}
.comparison-tools {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 8px 12px;
  border-top: 1px solid var(--border-default);
  color: var(--text-muted);
}
.compare-search {
  flex: 1 1 150px;
  max-width: 340px;
}
.filter-choice {
  display: flex;
  align-items: center;
  position: relative;
  color: var(--primary-strong);
}
.filter-choice svg {
  position: absolute;
  left: 9px;
  pointer-events: none;
}
.filter-choice svg:last-child {
  right: 8px;
  left: auto;
}
.filter-choice select {
  appearance: none;
  field-sizing: content;
  padding: 0 28px 0 31px;
  background: var(--primary-soft);
  border-radius: 7px;
  min-height: 32px;
  font-weight: 570;
  cursor: pointer;
}
.details-toggle {
  margin-left: auto;
}
.details-toggle[aria-pressed='true'] {
  background: var(--primary-soft);
  color: var(--primary-strong);
  border-color: var(--primary);
}
@container (max-width: 510px) {
  .pair {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 7px;
  }
  .swap {
    grid-column: 2;
    grid-row: 1 / 3;
  }
  .swap svg {
    transform: rotate(90deg);
  }
  .details-toggle span {
    display: none;
  }
  .comparison-tools {
    gap: 6px;
  }
}
</style>
