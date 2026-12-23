<template>
  <div v-if="explorerStore.isAnalysisLoading" class="empty-results">
    <h2>Loading analysis</h2>
    <p>Fetching the selected role analysis.</p>
  </div>

  <section v-else-if="!results && datasetStore.hasDataset" class="flex min-h-0 flex-1 flex-col">
    <div class="view-title">
      <div>
        <h2>Role directory</h2>
        <p>{{ directory.length.toLocaleString() }} {{ directory.length === 1 ? 'role' : 'roles' }} across {{ directorySectors }} {{ directorySectors === 1 ? 'sector' : 'sectors' }}</p>
      </div>
      <input
        v-if="!uiStore.sidebarOpen"
        class="field max-w-xs"
        type="search"
        aria-label="Search directory"
        placeholder="Search roles"
        v-model="explorerStore.roleSearchQuery"
      />
    </div>
    <div class="page-panel overflow-auto">
      <table class="dense-table directory">
        <thead>
          <tr>
            <th>Job role</th>
            <th>Sector</th>
            <th>Track</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in directory.slice(0, shown)" :key="r.key" @click="inspect(r.key)">
            <td>
              <button class="link text-left">{{ r.role }}</button><small class="mobile-context">{{ r.sector }} · {{ r.track }}</small>
            </td>
            <td>
              <span class="sector-tag" :data-color="datasetStore.sectors.indexOf(r.sector) % 5">{{ r.sector }}</span>
            </td>
            <td>{{ r.track }}</td>
          </tr>
        </tbody>
      </table>
      <button v-if="directory.length > shown" class="link p-3" @click="shown += 100">Show more roles</button>
      <p v-if="!directory.length" class="p-3">No roles match the current filters. <button class="link" @click="explorerStore.roleSearchQuery='';explorerStore.sectorFilter='';explorerStore.trackFilter=''">Clear filters</button></p>
    </div>
  </section>
  <div v-else-if="!results" class="empty-results"><h2>Load a dataset to browse roles</h2></div>

  <div v-else-if="!activeRole" class="empty-results">
    <h2>No analysed role is selected</h2>
    <p>Choose one of the analysed roles to inspect it.</p>
  </div>

  <div v-else class="space-y-2">
    <div class="view-title">
      <div>
        <h2>{{ activeRole.role }}</h2>
        <p>{{ activeRole.sector }} · {{ activeRole.track }} · {{ activeRole.tscs.length }} requirements{{ links === activeRole.tscs.length - unmatched(activeRole).length ? '' : ` · ${links} skill links` }}</p>
      </div>
      <ReportActions name="Role" :count="filteredSkills.length + unmapped.length"
        :roles="[formatRoleLabel(activeRole)]" :filter="skillQuery.trim()" :rows="roleRows" :details="roleDetails" />
    </div>
    <section class="page-panel role-profile">
      <div v-if="analyzedRoleOptions.length > 1" class="p-2 border-b">
        <UiSelect aria-label="Active role" v-model="rolePickerValue">
          <option v-for="role in analyzedRoleOptions" :key="role.key" :value="role.key">{{ role.label }}</option>
        </UiSelect>
      </div>
      <div :key="activeRoleKey" class="profile-sections">
        <details>
          <summary>Role overview</summary>
          <p>{{ activeRole.description || 'No role description available.' }}</p>
          <template v-if="activeRole.performance && activeRole.performance !== 'None'">
            <h3>Performance expectations</h3>
            <p>{{ activeRole.performance }}</p>
          </template>
        </details>
        <details v-if="activeRole.cwf.length">
          <summary>Work functions ({{ activeRole.cwf.length }})</summary>
          <section v-for="cwf in activeRole.cwf" :key="cwf.title">
            <h3>{{ cwf.title }}</h3>
            <ul class="list-disc pl-4">
              <li v-for="task in cwf.tasks" :key="task">{{ task }}</li>
            </ul>
          </section>
        </details>
      </div>
    </section>

    <section class="table-shell overflow-visible">
      <div class="border-b border-[var(--border-default)] px-4 py-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-semibold text-[var(--text-primary)]">
              Skill variants ({{ filteredSkills.length
              }}{{ filteredSkills.length === activeRole.uniqueSkills.length ? '' : ' of ' + activeRole.uniqueSkills.length }})
            </h3>
          </div>

          <DensityControl class="hidden lg:block" /><div class="min-w-36 max-w-xs flex-1">
            <UiInput v-model="skillQuery" aria-label="Filter role skills" placeholder="Skill, code or content" />
          </div>
        </div>
      </div>

      <p v-if="!activeRole.tscs.length" role="status" class="bg-amber-50 p-3">
        Data unavailable. No requirements were published for this role.
      </p>
      <details v-else-if="incomplete(activeRole)" class="bg-amber-50 p-3">
        <summary class="cursor-pointer">Incomplete mapping · {{ unmapped.length }} unmatched requirements in this filter</summary>
        <ul>
          <li v-for="t in unmapped" :key="t.code + t.proficiency">{{ t.title }} · {{ t.code }} · {{ t.proficiency }}</li>
        </ul>
      </details>
      <UiVirtualTable
        v-if="filteredSkills.length"
        :contained="false"
        table-class="dense-table role-skills-table"
        :items="filteredSkills"
        :item-height="explorerStore.matrix.compact ? 46 : 64"
        :column-count="4"
        item-key="skillKey"
      >
        <template #colgroup>
          <col class="role-skills-table-skill-column" />
          <col class="role-skills-table-type-column" />
          <col class="role-skills-table-levels-column" />
          <col class="role-skills-table-flags-column" />
        </template>

        <template #header>
          <tr>
            <th>Skill</th>
            <th>Type</th>
            <th>Levels</th>
            <th>Flags</th>
          </tr>
        </template>

        <template #row="{ item: skill, rowStyle }">
          <tr
            :style="rowStyle"
            :data-reader-key="skill.skillKey"
            @keydown.self="moveRow($event, skill.skillKey, openActiveSkill)"
            :class="{ active: isActiveSkill(skill.skillKey, activeRoleKey) }"
            tabindex="0"
            @keydown.enter.self="openDetail(skill.skillKey, skill.title, activeRoleKey)"
            @click="openDetail(skill.skillKey, skill.title, activeRoleKey)"
          >
            <td>
              <button class="row-title font-medium text-[var(--text-primary)]" tabindex="-1">{{ skill.title }}</button>
              <small class="mobile-context" v-if="skill.isEmerging || skill.isCasl">{{ [skill.isEmerging ? 'Emerging' : '',skill.isCasl ? 'CASL' : ''].filter(Boolean).join(' · ') }}</small>
              <SkillReference v-if="skill.subtitle" :text="skill.subtitle" :hint="matchHint(skill, skillQuery)" />
            </td>
            <td>
              <span class="inline-flex items-center gap-1.5">
                <span>{{ skillTypeLabel(skill) }}</span>
                <UiTooltip v-if="isGenericSkill(skill)" text="Also known as Critical Core Skills">
                  <span
                    class="inline-flex h-4 w-4 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                    tabindex="0"
                    aria-label="Generic Skills and Competencies information"
                  >
                    <Info class="h-3.5 w-3.5" />
                  </span>
                </UiTooltip>
              </span>
            </td>
            <td>
              <div class="flex flex-wrap gap-2">
                <LevelMark v-for="level in skill.proficiencyLevels" :key="level" :level="level" />
              </div>
            </td>
            <td>
              <div class="flex flex-wrap gap-2">
                <span v-if="skill.isEmerging" class="badge badge-warning">Emerging</span>
                <span v-if="skill.isCasl" class="badge badge-success">CASL</span>

              </div>
            </td>
          </tr>
        </template>
      </UiVirtualTable>

      <div
        v-if="!filteredSkills.length && !unmapped.length && activeRole.tscs.length"
        class="border-t border-[var(--border-default)] px-4 py-8 text-center text-sm text-[var(--text-secondary)]"
      >
        No skills match this filter. <button class="link" @click="skillQuery=''">Clear search</button>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { useReaderRows } from '../../composables/useReaderRows';
import DensityControl from '../ui/DensityControl.vue';
import LevelMark from '../ui/LevelMark.vue';
import ReportActions from '../ui/ReportActions.vue';
import { roleRequirements, skillCodes } from '../../lib/skills-framework/report';
import SkillReference from '../ui/SkillReference.vue';
import { matchHint, matchesSkill, incomplete, skillLinks, unmatched } from '../../lib/skills-framework/workbench';
import { computed, ref, watch } from 'vue';
import { Info } from 'lucide-vue-next';

import UiInput from '../ui/UiInput.vue';
import UiSelect from '../ui/UiSelect.vue';
import UiTooltip from '../ui/UiTooltip.vue';
import UiVirtualTable from '../ui/UiVirtualTable.vue';
import { formatRoleLabel, formatTscCcsTypeLabel, isGenericSkillType } from '../../lib/skills-framework/utils';
import { useDatasetStore } from '../../stores/dataset';
import { useExplorerStore } from '../../stores/explorer';
import { useUiStore } from '../../stores/ui';
import type { UniqueSkillAnalysis } from '../../lib/skills-framework/types';

const datasetStore = useDatasetStore();
const explorerStore = useExplorerStore();
const uiStore = useUiStore();

const skillQuery = ref('');

const results = computed(() => explorerStore.analysisResults);
const activeRoleKey = computed(() => explorerStore.activeRoleKey ?? '');
const rolePickerValue = computed({
  get: () => explorerStore.activeRoleKey ?? '',
  set: (value: string) => explorerStore.setActiveRole(value || null),
});
const activeRole = computed(() => {
  if (!results.value || !explorerStore.activeRoleKey) {
    return null;
  }

  return results.value.roles[explorerStore.activeRoleKey] ?? null;
});
const links = computed(() => (activeRole.value ? skillLinks([activeRole.value]) : 0));
const analyzedRoleOptions = computed(() =>
  (
    results.value?.roleKeys.map((roleKey) => ({
      key: roleKey,
      label: formatRoleLabel(results.value!.roles[roleKey]),
    })) ?? []
  ).sort((left, right) => left.label.localeCompare(right.label)),
);
const filteredSkills = computed(() => {
  const role = activeRole.value;
  const query = skillQuery.value.trim().toLowerCase();
  if (!role) {
    return [];
  }

  return role.uniqueSkills.filter((skill) => matchesSkill(skill, query));
});

watch(
  () => explorerStore.activeRoleKey,
  () => {
    if (explorerStore.detail.kind === 'role-skill' && explorerStore.detail.roleKey !== activeRoleKey.value) explorerStore.closeDetail();
    skillQuery.value = '';
  },
);

const moveRow = useReaderRows(() => filteredSkills.value.map(skill => skill.skillKey));
function openActiveSkill(key: string, title: string) {
  openDetail(key, title, activeRoleKey.value);
}
watch(filteredSkills, skills => {
  const detail = explorerStore.detail;
  if (detail.kind === 'role-skill' && !skills.some(s => s.skillKey === detail.skillKey)) explorerStore.closeDetail();
});
function openDetail(skillKey: string, skillTitle: string, roleKey: string) {
  explorerStore.openRoleSkillDetail(skillKey, skillTitle, roleKey);
}

function isActiveSkill(skillKey: string, roleKey: string) {
  return (
    explorerStore.detail.kind === 'role-skill' &&
    explorerStore.detail.skillKey === skillKey &&
    explorerStore.detail.roleKey === roleKey
  );
}

function primaryTscCcsType(skill: UniqueSkillAnalysis) {
  return skill.tscs[0]?.type || skill.skillType;
}

function skillTypeLabel(skill: UniqueSkillAnalysis) {
  return formatTscCcsTypeLabel(primaryTscCcsType(skill));
}

function isGenericSkill(skill: UniqueSkillAnalysis) {
  return isGenericSkillType(primaryTscCcsType(skill));
}
const shown = ref(100);
const directory = computed(() =>
  datasetStore.roles.filter(
    (r) =>
      (!explorerStore.sectorFilter || explorerStore.sectorFilter === r.sector) &&
      (!explorerStore.trackFilter || explorerStore.trackFilter === r.track) &&
      [r.role, r.sector, r.track].join(' ').toLowerCase().includes(explorerStore.roleSearchQuery.trim().toLowerCase()),
  ),
);
const directorySectors = computed(() => new Set(directory.value.map((r) => r.sector)).size);
function inspect(key: string) {
  explorerStore.setSelection([key]);
  void explorerStore.runAnalysis(datasetStore.dataset);
}
const unmapped = computed(
  () =>
    activeRole.value?.tscs.filter(
      (t) =>
        (!t.parentSkillTitle || !t.proficiency) &&
        [t.title, t.code, t.sector].join(' ').toLowerCase().includes(skillQuery.value.toLowerCase().trim()),
    ) ?? [],
);
function roleRows() {
  const role = formatRoleLabel(activeRole.value!);
  return [
    ['Role', 'Skill', 'Codes', 'Type', 'Levels', 'Flags'],
    ...filteredSkills.value.map(s => [role, s.title, skillCodes(s), skillTypeLabel(s), s.proficiencyLevels.join(', '),
      [s.isEmerging && 'Emerging', s.isCasl && 'CASL'].filter(Boolean).join(', ')]),
    ...unmapped.value.map(t => [role, t.title, t.code, t.type, t.proficiency, 'Unmapped requirement']),
  ];
}
function roleDetails() {
  return roleRequirements([{label: formatRoleLabel(activeRole.value!), skills: filteredSkills.value, unmapped: unmapped.value}]);
}
</script>

<style scoped>
.profile-sections {
  display: flex;
  flex-wrap: wrap;
  padding: 0 14px;
  gap: 0 20px;
}
details[open] {
  flex-basis: 100%;
  padding-bottom: 14px;
}
summary {
  cursor: pointer;
  padding: 11px 0;
  color: var(--primary-strong);
  font-size: 12px;
  font-weight: 600;
}
h3 {
  margin: 12px 0 4px;
  font-weight: 600;
}
p,
li {
  color: var(--text-secondary);
  line-height: 1.65;
  max-width: 100ch;
}
</style>
