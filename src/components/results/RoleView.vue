<template>
  <!-- Kept alive behind a profile, so going back returns to the same rows and scroll position. -->
  <section v-show="!activeRoleKey" class="flex min-h-0 flex-1 flex-col">
    <h2 class="sr-only">Find roles</h2>
    <RoleFinder v-if="datasetStore.hasDataset" />
    <div v-else class="empty-results"><h2>Load a dataset to browse roles</h2></div>
  </section>

  <div v-if="activeRoleKey && !activeRole" class="empty-results" role="status">
    <template v-if="explorerStore.profileLoading">Loading role…</template>
    <template v-else>
      <h2>This role could not be loaded</h2>
      <div class="mt-4 flex gap-2">
        <button class="excel-btn" @click="explorerStore.openRole(datasetStore.dataset, activeRoleKey)">Try again</button>
        <button class="icon-btn" @click="explorerStore.closeRole()">All roles</button>
      </div>
    </template>
  </div>

  <div v-else-if="activeRole" class="space-y-2">
    <button class="back" @click="explorerStore.closeRole()"><ArrowLeft :size="15" />All roles</button>
    <div class="view-title">
      <div>
        <h2>{{ activeRole.role }}</h2>
        <p>{{ activeRole.sector }} · {{ activeRole.track }} · {{ activeRole.tscs.length }} requirements{{ links === activeRole.tscs.length - unmatched(activeRole).length ? '' : ` · ${links} skill links` }}</p>
      </div>
      <div class="actions">
        <button class="icon-btn select" :aria-pressed="selected" @click="explorerStore.toggleRole(datasetStore.dataset, activeRoleKey)">
          <component :is="selected ? Check : Plus" :size="15" />{{ selected ? 'Selected' : 'Select role' }}
        </button>
        <ReportActions name="Role" :count="filteredSkills.length + unmapped.length"
          :roles="[formatRoleLabel(activeRole)]" :filter="skillQuery.trim()" :rows="roleRows" :details="roleDetails" />
      </div>
    </div>
    <section class="page-panel role-profile">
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

          <div class="flex min-w-36 max-w-md flex-1 items-center gap-2">
            <UiInput v-model="skillQuery" data-search aria-label="Filter role skills" placeholder="Skill, code or content" />
            <DensityControl class="hidden lg:block" />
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
        :item-height="explorerStore.matrix.compact && !uiStore.isMobile ? 46 : 64"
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
                <small class="mobile-context" v-if="skill.isEmerging || skill.isCasl">{{ [skill.isEmerging ? 'Emerging' : '',skill.isCasl ? 'CASL' : ''].filter(Boolean).join(' · ') }}</small>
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
import { computed, nextTick, ref, watch } from 'vue';
import { ArrowLeft, Check, Info, Plus } from 'lucide-vue-next';

import RoleFinder from '../roles/RoleFinder.vue';
import UiInput from '../ui/UiInput.vue';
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

const activeRoleKey = computed(() => explorerStore.activeRoleKey ?? '');
const activeRole = computed(() => explorerStore.profileResults?.roles[activeRoleKey.value] ?? null);
const selected = computed(() => explorerStore.selectedRoleSet.has(activeRoleKey.value));
const links = computed(() => (activeRole.value ? skillLinks([activeRole.value]) : 0));
const filteredSkills = computed(() => {
  const role = activeRole.value;
  const query = skillQuery.value.trim().toLowerCase();
  if (!role) {
    return [];
  }

  return role.uniqueSkills.filter((skill) => matchesSkill(skill, query));
});

// On a phone the whole page scrolls, so remember where the list was.
let listScroll = 0;
watch(
  () => explorerStore.activeRoleKey,
  (key, previous) => {
    skillQuery.value = '';
    if (key && !previous) listScroll = window.scrollY;
    void nextTick(() => window.scrollTo(0, key ? 0 : listScroll));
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
.back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 28px;
  color: var(--primary-strong);
  font-size: 12.5px;
  font-weight: 560;
}
.back:hover {
  text-decoration: underline;
}
.actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.select[aria-pressed='true'] {
  border-color: transparent;
  background: var(--primary-soft);
  color: var(--primary-strong);
}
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
@media (max-width: 1023px) {
  .back {
    min-height: 40px;
  }
  summary {
    padding: 13px 0;
  }
}
@media (max-width: 640px) {
  .actions {
    width: 100%;
  }
  .select {
    flex: 1;
  }
}
</style>
