<template>
  <div v-if="store.isAnalysisLoading || !results" class="empty-results">
    <h2>{{ store.isAnalysisLoading ? 'Updating matrix' : 'Select roles to build a matrix' }}</h2>
    <button class="action mt-3" @click="ui.openPicker()">Select roles</button>
  </div>
  <section v-else class="flex min-h-0 flex-1 flex-col">
    <div class="view-title">
      <div>
        <h2>Competency matrix</h2>
        <p>{{ rows.length }} skill variants · {{ roles.length }} roles</p>
      </div>
      <ReportActions
        name="Matrix"
        :count="rows.length"
        :roles="roles.map(r => r.label)"
        :filter="[scope, store.matrixSearchQuery.trim()].filter(Boolean).join(' · ')"
        :note="gaps"
        :visible="() => exportRows(true)"
        :rows="exportRows"
        :details="matrixDetails"
      />
    </div>
    <div class="page-panel flex min-h-0 flex-1 flex-col">
      <div class="flex flex-wrap items-center gap-3 border-b p-3">
        <input
          v-model="store.matrixSearchQuery"
          class="field max-w-xs"
          type="search" data-search
          placeholder="Skill, code or content"
          aria-label="Filter matrix"
        />
        <UiPicker v-model="scope" class="w-44" label="Coverage" :options="coverage" />

        <label class="hidden lg:flex items-center gap-2 text-xs"
          >Column width <input type="range" min="120" max="360" v-model.number="width"
        /></label>
        <DensityControl class="ml-auto" />
      </div>
      <p v-if="roles.some((r) => !r.available)" role="status" class="bg-amber-50 p-3">
        Roles with most or all of their data missing are marked N/A and excluded from coverage.
      </p>
      <p v-if="gaps" role="status" class="bg-amber-50 p-3">
        Left out because they have no published skill mapping: {{ gaps }}. “—” may not be final for those roles.
      </p>
      <p v-if="!rows.length" class="p-4">No comparable variants for these roles and filters. <button v-if="store.matrixSearchQuery || scope !== 'All variants'" class="link" @click="store.matrixSearchQuery='';scope='All variants'">Clear filters</button></p>
      <div class="matrix-scroll overflow-auto">
        <table class="dense-table matrix" :class="{ compact }">
          <thead>
            <tr>
              <th>
                <button @click="reverse = !reverse">Skill variant {{ reverse ? '↓' : '↑' }}</button>
              </th>
              <th v-for="r in visibleRoles" :key="r.key" :style="{ minWidth: width + 'px' }">
                <b>{{ r.name }}</b
                ><small>{{ r.context }}</small>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in pageRows" :key="row.skill.skillKey">
              <td>
                <button class="link text-left" :data-reader-key="row.skill.skillKey" data-reader-role="title" @click="store.openSkillCentricDetail(row.skill.skillKey, row.skill.title)">
                  {{ row.skill.title }}</button
                ><SkillReference :text="row.skill.subtitle" :hint="matchHint(row.skill, store.matrixSearchQuery)" />
              </td>
              <td v-for="r in visibleRoles" :key="r.key">
                <button
                  v-if="r.available && row.levels.has(r.key)"
                  class="matrix-levels"
                  :data-reader-key="row.skill.skillKey"
                  :data-reader-role="r.key"
                  @click="store.openRoleSkillDetail(row.skill.skillKey, row.skill.title, r.key)"
                >
                  <LevelMark v-for="level in row.levels.get(r.key)" :key="level" :level="level" />
                </button>
                <span v-else>{{ r.available ? '—' : 'N/A' }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="flex flex-wrap items-center gap-3 border-t p-2">
        <button class="action" :disabled="!page" @click="page--">Previous</button>
        {{ page + 1 }} / {{ Math.max(1, Math.ceil(rows.length / 50)) }}
        <button class="action" :disabled="(page + 1) * 50 >= rows.length" @click="page++">Next</button>
        <template v-if="roles.length > 20">
          <button class="action" :disabled="!start" @click="start -= 20">Earlier roles</button>
          Roles {{ start + 1 }}–{{ start + visibleRoles.length }} of {{ roles.length }}
          <button class="action" :disabled="start + 20 >= roles.length" @click="start += 20">More roles</button>
        </template>
        <span class="ml-auto text-xs">— No assignment · N/A Incomplete data</span>
      </div>
    </div>
  </section>
</template>
<script setup lang="ts">
import { useReaderRows } from '../../composables/useReaderRows';
import { computed, ref, watch, toRefs } from 'vue';
import { useExplorerStore } from '../../stores/explorer';
import { useUiStore } from '../../stores/ui';
import { formatRoleLabel } from '../../lib/skills-framework/utils';
import SkillReference from '../ui/SkillReference.vue';
import { gapNote, matchHint, unusable, matchesSkill } from '../../lib/skills-framework/workbench';
import { roleRequirements, skillCodes } from '../../lib/skills-framework/report';
import LevelMark from '../ui/LevelMark.vue';
import DensityControl from '../ui/DensityControl.vue';
import ReportActions from '../ui/ReportActions.vue';
import UiPicker from '../ui/UiPicker.vue';
const store = useExplorerStore(),
  ui = useUiStore();
const results = computed(() => store.analysisResults);
const coverage = ['All variants', 'All available roles', 'Partial coverage'].map((value) => ({ value }));
const { scope, width, compact, reverse } = toRefs(store.matrix);
const page = ref(0),
  start = ref(0);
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
const gaps = computed(() => gapNote(roles.value.map((r) => ({ label: r.label, role: results.value!.roles[r.key] }))));
const visibleRoles = computed(() => roles.value.slice(start.value, start.value + 20));
const rows = computed(() => {
  const available = new Set(roles.value.filter((r) => r.available).map((r) => r.key));
  const query = store.matrixSearchQuery.trim().toLowerCase();
  const list = (results.value?.uniqueSkillKeys ?? [])
    .map((key) => results.value!.uniqueSkills[key])
    .filter((s) => matchesSkill(s, query))
    .map((skill) => ({
      skill,
      levels: new Map(skill.roles.filter((r) => available.has(r.key)).map((r) => [r.key, r.proficiencies])),
    }))
    .filter(
      (r) =>
        r.levels.size &&
        (scope.value === 'All variants' ||
          (scope.value === 'All available roles' ? r.levels.size === available.size : r.levels.size < available.size)),
    );
  return reverse.value ? list.reverse() : list;
});
const pageRows = computed(() => rows.value.slice(page.value * 50, page.value * 50 + 50));
watch(rows, () => {
  page.value = 0;
});
watch(roles, () => {
  start.value = 0;
});
useReaderRows(() => {
  const role = store.detail.roleKey;
  return rows.value.filter(row => !role || row.levels.has(role)).map(row => row.skill.skillKey);
});
watch(() => [store.detail, rows.value] as const, ([detail, list]) => {
  if (!detail.open) return;
  const index = list.findIndex(row => row.skill.skillKey === detail.skillKey);
  if (index < 0) return store.closeDetail();
  page.value = Math.floor(index / 50);
  if (detail.roleKey) {
    const column = roles.value.findIndex(role => role.key === detail.roleKey);
    if (column >= 0) start.value = Math.floor(column / 20) * 20;
  }
}, { immediate: true });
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
function matrixDetails() {
  const keys = new Set(rows.value.map(row => row.skill.skillKey));
  return roleRequirements(roles.value.filter(r => r.available).map(role => ({
    label: role.label,
    skills: results.value!.roles[role.key].uniqueSkills.filter(skill => keys.has(skill.skillKey)),
  })));
}
</script>
