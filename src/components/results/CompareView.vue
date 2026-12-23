<template>
  <div v-if="explorerStore.isAnalysisLoading" class="empty-results">
    <h2>Loading comparison</h2>
    <p>Fetching the selected role analysis.</p>
  </div>

  <div v-else-if="!results" class="empty-results">
    <h2>Compare roles</h2>
    <p>Select at least two roles to compare shared skills and proficiency differences.</p>
    <UiButton v-if="datasetStore.hasDataset" class="mt-4" variant="primary" @click="uiStore.openPicker()">
      Select roles
    </UiButton>
  </div>

  <div v-else-if="results.roleKeys.length < 2" class="empty-results">
    <h2>Select at least two roles</h2>
    <p>{{ formatRoleLabel(results.roles[results.roleKeys[0]]) }} is selected. Add another to see what differs.</p>
    <UiButton class="mt-4" variant="primary" @click="uiStore.openPicker()">Add roles</UiButton>
  </div>

  <div v-else class="space-y-2 compare-page" :class="{comfortable: !explorerStore.matrix.compact}">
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
        :count="filteredRows.length"
        :roles="[role1Label, role2Label]"
        :filter="[filters.find(f => f.value === explorerStore.compareFilter)?.label, query.trim(), explorerStore.compareShowDescriptions && 'Descriptions'].filter(Boolean).join(' · ')"
        :note="gaps"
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
        <div class="quick-filters" role="group" aria-label="Common comparisons">
          <button v-for="f in quickFilters" :key="f.value" :aria-pressed="explorerStore.compareFilter === f.value" @click="explorerStore.setCompareFilter(f.value)">{{ f.label }} <b>{{ countFor(f.value) }}</b></button>
        </div>
        <label class="filter-choice" :class="{refined: !quickFilters.some(f=>f.value === explorerStore.compareFilter)}">
          <span>{{ quickFilters.some(f=>f.value === explorerStore.compareFilter) ? 'More' : filters.find(f=>f.value === explorerStore.compareFilter)?.label }}</span>
          <ListFilter :size="15" />
          <select
            aria-label="Filter comparison"
            :value="explorerStore.compareFilter"
            @change="explorerStore.setCompareFilter(($event.target as HTMLSelectElement).value as CompareFilter)"
          >
            <option v-for="filter in filters" :key="filter.value" :value="filter.value">{{ filter.label }} ({{ countFor(filter.value) }})</option>
          </select>
          <ChevronDown :size="14" />
        </label>
        <input
          v-model="query"
          type="search" data-search
          class="field compare-search"
          placeholder="Skill, code or content"
          aria-label="Search comparison"
        />
        <DensityControl class="hidden xl:block" /><span class="sr-only" aria-live="polite">{{ filteredRows.length }} of {{ compareRows.length }} shown</span>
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
      Comparison unavailable. Most or all published requirements are missing or unmatched for {{ unavailable }}.
    </p>
    <p v-if="!unavailable && gaps" class="gap-note" role="status">
      <strong>Some requirements have no published skill mapping and are left out.</strong> {{ gaps }}. “No assignment” may not be
      final for that role.
    </p>
    <section v-if="!unavailable" class="table-shell overflow-visible">
      <table class="compare-table comparison">
        <thead>
          <tr>
            <th>Skill</th>
            <th :title="role1Label"><span class="role-head">{{ uiStore.isMobile && role1 ? results.roles[role1].role : role1Label }}</span></th>
            <th :title="role2Label"><span class="role-head">{{ uiStore.isMobile && role2 ? results.roles[role2].role : role2Label }}</span></th>
            <th class="gap-col">Difference</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="!filteredRows.length">
            <td colspan="4">No variants match this comparison. <button class="link" @click="query=''; explorerStore.setCompareFilter('all')">Clear filters</button></td>
          </tr>
          <tr
            v-for="row in filteredRows"
            :key="row.skillKey"
            :data-reader-key="row.skillKey"
            @keydown.self="moveRow($event, row.skillKey, openCompareDetail)"
            :class="{ active: isActiveRow(row.skillKey), equal: matchesComparison(row, 'equal') }"
            tabindex="0"
            @keydown.enter.self="openCompareDetail(row.skillKey, row.title)"
            @click="openCompareDetail(row.skillKey, row.title)"
          >
            <td>
              <button class="row-title font-medium text-[var(--text-primary)]" tabindex="-1">{{ row.title }}</button><small class="mobile-gap">{{ differenceLabel(row) }}</small>
              <SkillReference v-if="row.subtitle" class="row-ref" :text="row.subtitle" :hint="searchHint(row) || undefined" />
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
            <td class="gap-col"><span class="gap-label">{{ differenceLabel(row) }}</span></td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>

<script setup lang="ts">
import { useReaderRows } from '../../composables/useReaderRows';
import ReportActions from '../ui/ReportActions.vue';
import { roleRequirements, skillCodes } from '../../lib/skills-framework/report';
import SkillReference from '../ui/SkillReference.vue';
import { differenceLabel, gapNote, matchHint, unusable, matchesComparison, matchesSkill } from '../../lib/skills-framework/workbench';
import { computed, ref, watch } from 'vue';
import DensityControl from '../ui/DensityControl.vue';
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
    const detail = explorerStore.detail;
    if (detail.kind === 'compare-skill' && (detail.role1Key !== role1.value || detail.role2Key !== role2.value)) explorerStore.closeDetail();
  },
);
const role1Label = computed(() => (role1.value && results.value ? formatRoleLabel(results.value.roles[role1.value]) : 'Role 1'));
const role2Label = computed(() => (role2.value && results.value ? formatRoleLabel(results.value.roles[role2.value]) : 'Role 2'));

const compareRows = computed(() => buildCompareRows(results.value, role1.value, role2.value));

const unavailable = computed(() =>
  [role1.value, role2.value]
    .flatMap((key) => {
      const role = key && results.value?.roles[key];
      return role && unusable(role) ? [formatRoleLabel(role)] : [];
    })
    .join(', '),
);
const gaps = computed(() =>
  gapNote(
    [role1.value, role2.value].flatMap((key) => {
      const role = key && results.value?.roles[key];
      return role ? [{ label: formatRoleLabel(role), role }] : [];
    }),
  ),
);
const query = ref('');
const searchedRows = computed(() => compareRows.value.filter(row => !query.value.trim() ||
  (row.skill1 && matchesSkill(row.skill1,query.value)) || (row.skill2 && matchesSkill(row.skill2,query.value))));
const filteredRows = computed(() => searchedRows.value.filter(row => matchesComparison(row, explorerStore.compareFilter)));
const quickFilters = [
  {value:'all',label:'All'}, {value:'diff',label:'Differences'}, {value:'equal',label:'Same'}
] as const;
function countFor(filter: CompareFilter) {
  return searchedRows.value.filter(row=>matchesComparison(row,filter)).length;
}
function searchHint(row: (typeof compareRows.value)[number]) {
  return (row.skill1 && matchHint(row.skill1,query.value)) || (row.skill2 && matchHint(row.skill2,query.value));
}
watch(filteredRows, (rows) => {
  if (explorerStore.detail.kind === 'compare-skill' && !rows.some((r) => r.skillKey === explorerStore.detail.skillKey))
    explorerStore.closeDetail();
});
function comparisonRows() {
  function levels(skill: (typeof compareRows.value)[number]['skill1']) {
    if (!skill) return 'No assignment';
    return skill.proficiencyLevels.map(level =>
      explorerStore.compareShowDescriptions ? [level, levelDescription(skill, level)].filter(Boolean).join(' — ') : level
    ).join(', ');
  }
  return [
    ['Skill', 'Role 1 codes', 'Role 2 codes', role1Label.value, role2Label.value, 'Difference'],
    ...filteredRows.value.map((r) => [
      r.title, skillCodes(r.skill1), skillCodes(r.skill2), levels(r.skill1), levels(r.skill2), differenceLabel(r),
    ]),
  ];
}
function comparisonDetails() {
  return roleRequirements([
    {label: role1Label.value, skills: filteredRows.value.flatMap((r) => r.skill1 ?? [])},
    {label: role2Label.value, skills: filteredRows.value.flatMap((r) => r.skill2 ?? [])},
  ]);
}

function levelDescription(skill: NonNullable<(typeof compareRows.value)[number]['skill1']>, level: string) {
  return skill.proficiencies[level]?.proficiencyDescription ?? '';
}

function isActiveRow(skillKey: string) {
  return explorerStore.detail.kind === 'compare-skill' && explorerStore.detail.skillKey === skillKey;
}

const moveRow = useReaderRows(() => filteredRows.value.map(row => row.skillKey));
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
.quick-filters {display:flex; background:#f1f2f7;padding:3px;border-radius:8px; gap:2px;}
.quick-filters button,.filter-choice {padding:5px 9px; border-radius:6px;font-weight:550;white-space:nowrap;}
.quick-filters b {margin-left:3px;font-variant-numeric:tabular-nums}
.quick-filters button[aria-pressed=true] {background:white;color:var(--primary-strong);box-shadow:0 1px 3px #23234425}
.filter-choice {display:flex;gap:5px;align-items:center;position:relative;color:var(--text-primary);min-height:32px;}
.filter-choice.refined {background:var(--primary-soft);color:var(--primary-strong)}
.filter-choice select {position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;}
.filter-choice:focus-within {outline:2px solid var(--primary)}
.filter-choice svg:first-of-type {order:-1}
.gap-label,.mobile-gap {font-weight:600;color:var(--primary-strong);font-size:12px;}
.equal :is(.gap-label,.mobile-gap) {color:var(--text-muted);font-weight:400}
.mobile-gap {display:none}
.gap-note {
  padding: 10px 14px;
  border-radius: 9px;
  background: #fff8e6;
  color: #6b4a00;
  line-height: 1.5;
}
.comparison th:first-child {width:36%}
.gap-col {width:145px}
.role-head {display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;line-height:1.35}
@container (max-width:740px) {
  .gap-col {display:none}
  .mobile-gap {display:block;font-size:11px}
  .row-ref {display:none}
  .comparison th:first-child {width:40%}
}
.details-toggle {
  margin-left: auto;
}
.details-toggle[aria-pressed='true'] {
  background: var(--primary-soft);
  color: var(--primary-strong);
  border-color: var(--primary);
}
@container (max-width: 540px) {
  .pair {gap:4px;padding:6px}
  .role-choice {display:flex;gap:4px;padding:4px;min-height:42px;}
  .role-choice strong {font-size:11px;line-height:1.2}
  .role-choice small,.details-toggle span,.role-choice svg,.filter-choice svg:first-of-type {display:none}
  .role-number {width:18px;height:22px;flex:none}
  .comparison-tools {padding:6px;gap:5px}
  .role-choice strong,.comparison th {overflow:hidden}
  .role-choice strong {display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}
  .quick-filters button,.filter-choice {padding:5px;font-size:11px;}
  .compare-search {flex:1 1 72%; max-width:none;}
}
</style>
