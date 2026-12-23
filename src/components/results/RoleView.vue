<template>
  <div v-if="explorerStore.isAnalysisLoading" class="empty-results">
    <h2>Loading analysis</h2>
    <p>Fetching the selected role analysis.</p>
  </div>

  <section v-else-if="!results && datasetStore.hasDataset" class="flex min-h-0 flex-1 flex-col">
    <div class="view-title">
      <div><h2>Role directory</h2><p>{{ directory.length.toLocaleString() }} roles across {{ new Set(directory.map(r => r.sector)).size }} sectors</p></div>
      <input v-if="!uiStore.sidebarOpen" class="field max-w-xs" type="search" aria-label="Search directory" placeholder="Search roles" v-model="explorerStore.roleSearchQuery" />
    </div>
    <div class="page-panel overflow-auto">
      <table class="dense-table directory">
        <thead><tr><th>Job role</th><th>Sector</th><th>Track</th></tr></thead>
        <tbody><tr v-for="r in directory.slice(0, shown)" :key="r.key" @click="inspect(r.key)">
          <td><button class="link text-left">{{ r.role }}</button></td><td><span class="sector-tag" :data-color="datasetStore.sectors.indexOf(r.sector) % 5">{{ r.sector }}</span></td><td>{{ r.track }}</td>
        </tr></tbody>
      </table>
      <button v-if="directory.length > shown" class="link p-3" @click="shown+=100">Show more roles</button>
      <p v-if="!directory.length" class="p-3">No roles match the current filters.</p>
    </div>
  </section>
  <div v-else-if="!results" class="empty-results"><h2>Load a dataset to browse roles</h2></div>

  <div v-else-if="!activeRole" class="empty-results">
    <h2>No analysed role is selected</h2>
    <p>Choose one of the analysed roles to inspect it.</p>
  </div>

  <div v-else class="space-y-2">
    <div class="view-title">
      <div><h2>{{ activeRole.role }}</h2><p>{{ activeRole.sector }} · {{ activeRole.track }}</p></div>
      <ReportActions name="Role" :enabled="!!(filteredSkills.length || unmapped.length)" :rows="roleRows" />
    </div>
    <section class="page-panel overflow-hidden">
      <div class="border-b border-[var(--border-default)] px-4 py-3">
        <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div class="min-w-0 flex-1">
            <UiSelect aria-label="Active role" v-model="rolePickerValue">
              <option v-for="role in analyzedRoleOptions" :key="role.key" :value="role.key">{{ role.label }}</option>
            </UiSelect>
          </div>
          <span class="text-xs">{{ activeRole.tscs.length }} requirements</span>
        </div>
      </div>

      <div class="grid gap-4 px-4 py-4">
        <section class="grid gap-4 lg:grid-cols-2">
          <section>
            <h3 class="text-sm font-semibold text-[var(--text-primary)]">Role description</h3>
            <p class="mt-2 text-sm leading-6 text-[var(--text-secondary)]" :style="descriptionExpanded ? undefined : clampStyle">
              {{ activeRole.description || 'No role description available.' }}
            </p>
            <button
              v-if="shouldClamp(activeRole.description)"
              class="mt-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
              type="button"
              @click="descriptionExpanded = !descriptionExpanded"
            >
              {{ descriptionExpanded ? 'Show less' : 'Read more' }}
            </button>
          </section>
          <section>
            <h3 class="text-sm font-semibold text-[var(--text-primary)]">Performance expectations</h3>
            <p class="mt-2 text-sm leading-6 text-[var(--text-secondary)]" :style="performanceExpanded ? undefined : clampStyle">
              {{ activeRole.performance || 'No performance expectations available.' }}
            </p>
            <button
              v-if="shouldClamp(activeRole.performance)"
              class="mt-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
              type="button"
              @click="performanceExpanded = !performanceExpanded"
            >
              {{ performanceExpanded ? 'Show less' : 'Read more' }}
            </button>
          </section>
        </section>

        <section v-if="activeRole.cwf.length" class="rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-muted)] px-4 py-4">
          <div class="flex items-center justify-between gap-3">
            <div>
              <h3 class="text-sm font-semibold text-[var(--text-primary)]">Critical work functions</h3>

            </div>
            <UiButton size="sm" variant="ghost" @click="cwfOpen = !cwfOpen">
              {{ cwfOpen ? 'Hide' : 'Show' }}
            </UiButton>
          </div>

          <div v-show="cwfOpen" class="mt-3 space-y-3">
            <div v-for="cwf in activeRole.cwf" :key="cwf.title" class="rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-default)] px-3 py-3">
              <div class="text-sm font-semibold text-[var(--text-primary)]">{{ cwf.title }}</div>
              <ul class="mt-2 space-y-1.5 text-sm text-[var(--text-secondary)]">
                <li v-for="task in cwf.tasks" :key="task" class="flex gap-2">
                  <span class="mt-[0.45rem] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--text-muted)]"></span>
                  <span>{{ task }}</span>
                </li>
              </ul>
            </div>
          </div>
        </section>
      </div>
    </section>

    <section class="table-shell overflow-visible">
      <div class="border-b border-[var(--border-default)] px-4 py-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-semibold text-[var(--text-primary)]">Skill variants ({{ filteredSkills.length }}{{ filteredSkills.length === activeRole.uniqueSkills.length ? '' : ' of ' + activeRole.uniqueSkills.length }})</h3>
          </div>

          <div class="min-w-36 max-w-xs flex-1">
            <UiInput v-model="skillQuery" aria-label="Filter role skills" placeholder="Skill, code or content" />
          </div>
        </div>
      </div>

      <p v-if="!activeRole.tscs.length" role="status" class="bg-amber-50 p-3">Data unavailable. No requirements were published for this role.</p>
      <details v-else-if="incomplete(activeRole)" class="bg-amber-50 p-3">
        <summary class="cursor-pointer">Incomplete mapping · {{ unmapped.length }} unmatched requirements in this filter</summary>
        <ul><li v-for="t in unmapped" :key="t.code+t.proficiency">{{ t.title }} · {{ t.code }} · {{ t.proficiency }}</li></ul>
      </details>
      <UiVirtualTable
        v-if="filteredSkills.length"
        :contained="false"
        table-class="dense-table role-skills-table"
        :items="filteredSkills"
        :item-height="54"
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
            :class="{ active: isActiveSkill(skill.skillKey, activeRoleKey) }"
            tabindex="0" @keydown.enter.self="openDetail(skill.skillKey, skill.title, activeRoleKey)"
            @click="openDetail(skill.skillKey, skill.title, activeRoleKey)"
          >
            <td>
              <div class="font-medium text-[var(--text-primary)]">{{ skill.title }}</div>
              <small class="sm:hidden">{{ skillTypeLabel(skill) }}</small>
              <div v-if="skill.subtitle" class="mt-1 text-xs text-[var(--text-muted)]">{{ skill.subtitle }}</div>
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
                <span v-if="!skill.isEmerging && !skill.isCasl" class="text-xs text-[var(--text-muted)]">None</span>
              </div>
            </td>
          </tr>
        </template>
      </UiVirtualTable>

      <div v-if="!filteredSkills.length && !incomplete(activeRole)" class="border-t border-[var(--border-default)] px-4 py-8 text-center text-sm text-[var(--text-secondary)]">
        No skills match this filter.
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import LevelMark from '../ui/LevelMark.vue';
import ReportActions from '../ui/ReportActions.vue';
import { requirements } from '../../lib/skills-framework/report';
import { matchesSkill, incomplete } from '../../lib/skills-framework/workbench';
import { computed, ref, watch } from 'vue';
import { Info } from 'lucide-vue-next';

import UiButton from '../ui/UiButton.vue';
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
const cwfOpen = ref(false);
const descriptionExpanded = ref(false);
const performanceExpanded = ref(false);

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
const analyzedRoleOptions = computed(() =>
  (
    results.value?.roleKeys.map((roleKey) => ({
      key: roleKey,
      label: formatRoleLabel(results.value!.roles[roleKey]),
    })) ?? []
  ).sort((left, right) => left.label.localeCompare(right.label)),
);
const clampStyle = {
  display: '-webkit-box',
  overflow: 'hidden',
  WebkitBoxOrient: 'vertical' as const,
  WebkitLineClamp: '3',
};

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
    if (explorerStore.detail.kind === 'role-skill') explorerStore.closeDetail();
    skillQuery.value = '';
    cwfOpen.value = false;
    descriptionExpanded.value = false;
    performanceExpanded.value = false;
  },
);

function openDetail(skillKey: string, skillTitle: string, roleKey: string) {
  explorerStore.openRoleSkillDetail(skillKey, skillTitle, roleKey);
}

function isActiveSkill(skillKey: string, roleKey: string) {
  return explorerStore.detail.kind === 'role-skill' && explorerStore.detail.skillKey === skillKey && explorerStore.detail.roleKey === roleKey;
}

function shouldClamp(value: string | null | undefined) {
  return Boolean(value && value.trim().length > 180);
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
const directory = computed(() => datasetStore.roles.filter(r =>
  (!explorerStore.sectorFilter || explorerStore.sectorFilter === r.sector) &&
  (!explorerStore.trackFilter || explorerStore.trackFilter === r.track) &&
  [r.role,r.sector,r.track].join(' ').toLowerCase().includes(explorerStore.roleSearchQuery.trim().toLowerCase())));
function inspect(key: string) {
  explorerStore.setSelection([key]);
  void explorerStore.runAnalysis(datasetStore.dataset);
}
const unmapped = computed(() => activeRole.value?.tscs.filter(t =>
  (!t.parentSkillTitle || !t.proficiency) && [t.title, t.code, t.sector].join(' ').toLowerCase().includes(skillQuery.value.toLowerCase().trim())) ?? []);
function roleRows() {
  return requirements(filteredSkills.value, unmapped.value).map((row,i) => [i ? formatRoleLabel(activeRole.value!) : 'Role', ...row]);
}
</script>
