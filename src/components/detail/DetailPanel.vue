<template>
  <aside
    v-if="detail.open && skill"
    ref="reader"
    tabindex="-1"
    class="reader"
    :class="{ expanded: uiStore.readerExpanded }"
    :style="{ '--reader-width': width + 'px' }"
    :aria-label="skill.title"
    @keydown.up="move(-1, $event)"
    @keydown.down="move(1, $event)"
  >
    <ResizeGrip
      v-if="!uiStore.isMobile && !uiStore.readerExpanded"
      left
      label="Resize skill inspector"
      :min="340"
      :max="660"
      :value="width"
      @resize="width = $event"
      @reset="width = 400"
    />
    <header>
      <button v-if="uiStore.readerExpanded" class="icon-btn" @click="explorerStore.closeDetail()">
        <ArrowLeft :size="15" /> Back to {{ route.name === 'skills' ? 'skills' : 'results' }}
      </button>
      <span v-else class="reader-label">Skill details</span>
      <div class="reader-actions">
        <template v-if="position >= 0">
          <small>{{ position + 1 }} / {{ uiStore.skillOrder.length }}</small>
          <button title="Previous skill (↑)" aria-label="Previous skill" :disabled="position === 0" @click="move(-1)">
            <ArrowUp :size="16" />
          </button>
          <button
            title="Next skill (↓)"
            aria-label="Next skill"
            :disabled="position === uiStore.skillOrder.length - 1"
            @click="move(1)"
          >
            <ArrowDown :size="16" />
          </button>
        </template>
        <UiCopyButton size="sm" variant="ghost" :text="copyText" tooltip="Copy skill details" />
        <button
          v-if="!uiStore.isMobile"
          :title="uiStore.readerExpanded ? 'Dock inspector' : 'Expand skill'"
          :aria-label="uiStore.readerExpanded ? 'Dock inspector' : 'Expand skill'"
          @click="uiStore.setReaderExpanded(!uiStore.readerExpanded)"
        >
          <component :is="uiStore.readerExpanded ? Minimize2 : Maximize2" :size="16" />
        </button>
        <button
          v-if="!uiStore.readerExpanded"
          title="Close details (Esc)"
          aria-label="Close details"
          @click="explorerStore.closeDetail()"
        >
          <X :size="17" />
        </button>
      </div>
    </header>
    <div ref="scrollContainer" class="reader-scroll">
      <div class="reader-page" :key="detail.skillKey">
        <h2>{{ skill.title }}</h2>
        <div class="metadata">
          <span>{{ skill.subtitle }}</span>
          <span v-if="flags.emerging" class="badge badge-warning">Emerging</span>
          <span v-if="flags.casl" class="badge badge-success">CASL</span>
        </div>
        <p v-if="skill.description">{{ skill.description }}</p>
        <dl v-if="compareSkillDetail || roleSkillDetail" class="assignments">
          <template v-if="compareSkillDetail">
            <dt>{{ compareSkillDetail.role1Label }}</dt>
            <dd>{{ compareSkillDetail.role1Levels }}</dd>
            <dt>{{ compareSkillDetail.role2Label }}</dt>
            <dd>{{ compareSkillDetail.role2Levels }}</dd>
          </template>
          <template v-else-if="roleSkillDetail && detail.roleKey && analysisResults">
            <dt>{{ formatRoleLabel(analysisResults.roles[detail.roleKey]) }}</dt>
            <dd>{{ formatLevelSummary(roleSkillDetail.proficiencyLevels) }}</dd>
          </template>
        </dl>
        <section v-if="current" class="proficiency">
          <div class="level-options" role="group" aria-label="Proficiency levels">
            <button v-for="level in levels" :key="level" :aria-pressed="activeLevel === level" @click="activeLevel = level">
              {{ formatLevelHeading(level) }}
            </button>
          </div>
          <p v-if="current.proficiencyDescription">{{ current.proficiencyDescription }}</p>
        </section>
        <div v-if="current" class="statements">
          <section v-for="group in groups" :key="group.label">
            <h3>
              <component :is="group.icon" :size="16" />{{ group.label }} <small>{{ group.items.length }}</small>
            </h3>
            <ul v-if="group.items.length">
              <li v-for="(item, i) in group.items" :key="i">{{ item }}</li>
            </ul>
            <p v-else>No published statements.</p>
          </section>
        </div>
        <details v-if="current?.tscs.length" open>
          <summary>Related competencies ({{ current.tscs.length }})</summary>
          <div v-for="t in current.tscs" :key="t.code + t.proficiency" class="source-row">
            <code>{{ t.code }}</code> {{ t.title }}
          </div>
        </details>
        <details v-if="skillCentricDetail?.roles.length" open>
          <summary>
            Required by {{ skillCentricDetail.roles.length }} {{ skillCentricDetail.roles.length === 1 ? 'role' : 'roles' }}
          </summary>
          <div v-for="role in skillCentricDetail.roles" :key="role.key" class="source-row">
            <div class="mr-auto">
              {{ role.name }}<small class="block">{{ role.sector }} · {{ role.track }}</small>
            </div>
            <strong>{{ formatLevelSummary(role.proficiencies) }}</strong>
          </div>
        </details>
      </div>
    </div>
  </aside>
</template>
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { ArrowDown, ArrowLeft, ArrowUp, BookOpen, ListChecks, Maximize2, Minimize2, X } from 'lucide-vue-next';
import UiCopyButton from '../ui/UiCopyButton.vue';
import ResizeGrip from '../ui/ResizeGrip.vue';
import { useRoute } from 'vue-router';

import { compareTscEntries, comparisonSubtitle } from '../../lib/skills-framework/analysis';
import { scopeSkill } from '../../lib/skills-framework/workbench';
import { formatLevelHeading, formatLevelSummary, formatRoleLabel, sortLevels } from '../../lib/skills-framework/utils';
import { useDatasetStore } from '../../stores/dataset';
import { useExplorerStore } from '../../stores/explorer';
import { useUiStore } from '../../stores/ui';

const datasetStore = useDatasetStore();
const explorerStore = useExplorerStore();
const uiStore = useUiStore();
const route = useRoute();

const activeLevel = ref('');
const scrollContainer = ref<HTMLElement | null>(null);

const analysisResults = computed(() => {
  if (explorerStore.analysisResults && explorerStore.selectedRoleKeys.length > 0) {
    return explorerStore.analysisResults;
  }

  if (route.path === '/skills' && datasetStore.hasDataset && !explorerStore.selectedRoleKeys.length) {
    return datasetStore.globalSkillsResults;
  }

  return explorerStore.analysisResults;
});
const detail = computed(() => explorerStore.detail);

const roleSkillDetail = computed(() => {
  if (!analysisResults.value || detail.value.kind !== 'role-skill' || !detail.value.roleKey || !detail.value.skillKey) {
    return null;
  }

  return (
    analysisResults.value.roles[detail.value.roleKey]?.uniqueSkills.find((skill) => skill.skillKey === detail.value.skillKey) ??
    null
  );
});

const compareSkillDetail = computed(() => {
  if (!analysisResults.value || detail.value.kind !== 'compare-skill' || !detail.value.role1Key || !detail.value.role2Key) {
    return null;
  }

  const role1 = analysisResults.value.roles[detail.value.role1Key];
  const role2 = analysisResults.value.roles[detail.value.role2Key];
  if (!role1 || !role2) {
    return null;
  }

  const skill1 = role1.uniqueSkills.find((skill) => skill.skillKey === detail.value.skillKey) ?? null;
  const skill2 = role2.uniqueSkills.find((skill) => skill.skillKey === detail.value.skillKey) ?? null;
  if (!skill1 && !skill2) {
    return null;
  }

  const allLevels = sortLevels([...Object.keys(skill1?.proficiencies ?? {}), ...Object.keys(skill2?.proficiencies ?? {})]);

  return {
    title: skill1?.title || skill2?.title || detail.value.skillTitle,
    subtitle: comparisonSubtitle(skill1, skill2),
    description: skill1?.description || skill2?.description || 'No description available.',
    role1Label: formatRoleLabel(role1),
    role2Label: formatRoleLabel(role2),
    role1Levels: skill1 ? formatLevelSummary(skill1.proficiencyLevels) : 'No assignment',
    role2Levels: skill2 ? formatLevelSummary(skill2.proficiencyLevels) : 'No assignment',
    levels: allLevels.map((level) => {
      const left = skill1?.proficiencies[level];
      const right = skill2?.proficiencies[level];
      const knowledgeItems = Array.from(new Set([...(left?.knowledgeItems ?? []), ...(right?.knowledgeItems ?? [])]));
      const abilityItems = Array.from(new Set([...(left?.abilityItems ?? []), ...(right?.abilityItems ?? [])]));
      const tscs = [...(left?.tscs ?? []), ...(right?.tscs ?? [])]
        .filter(
          (tsc, index, items) =>
            items.findIndex((candidate) => candidate.code === tsc.code && candidate.proficiency === tsc.proficiency) === index,
        )
        .sort(compareTscEntries);

      return {
        level,
        proficiencyDescription: left?.proficiencyDescription || right?.proficiencyDescription || '',
        knowledgeItems,
        abilityItems,
        tscs,
      };
    }),
  };
});

const skillCentricDetail = computed(() => {
  if (!analysisResults.value || detail.value.kind !== 'skill-centric' || !detail.value.skillKey) {
    return null;
  }

  const whole = analysisResults.value.uniqueSkills[detail.value.skillKey];
  const skill =
    whole && route.path === '/skills' && !explorerStore.selectedRoleKeys.length
      ? scopeSkill(whole, explorerStore.sectorFilter, explorerStore.trackFilter)
      : whole;
  if (!skill) {
    return null;
  }

  const roles = detail.value.focusedRoleKey
    ? skill.roles.filter((role) => role.key === detail.value.focusedRoleKey)
    : skill.roles;
  return {
    ...skill,
    roles,
  };
});

const skill = computed(() => roleSkillDetail.value ?? compareSkillDetail.value ?? skillCentricDetail.value);
const levels = computed(
  () =>
    compareSkillDetail.value?.levels.map((l) => l.level) ??
    roleSkillDetail.value?.proficiencyLevels ??
    skillCentricDetail.value?.proficiencyLevels ??
    [],
);
const current = computed(
  () =>
    compareSkillDetail.value?.levels.find((l) => l.level === activeLevel.value) ??
    (roleSkillDetail.value ?? skillCentricDetail.value)?.proficiencies[activeLevel.value],
);
const flags = computed(() => {
  const codes = compareSkillDetail.value?.levels.flatMap(level => level.tscs) ??
    roleSkillDetail.value?.tscs ?? skillCentricDetail.value?.tscs ?? [];
  return { emerging: codes.some(code => code.isEmerging), casl: codes.some(code => code.isCasl) };
});
const groups = computed(() => [
  { label: 'Knowledge', icon: BookOpen, items: current.value?.knowledgeItems ?? [] },
  { label: 'Abilities', icon: ListChecks, items: current.value?.abilityItems ?? [] },
]);
const copyText = computed(() =>
  [
    skill.value?.title,
    skill.value?.subtitle,
    skill.value?.description,
    ...(compareSkillDetail.value
      ? [
          compareSkillDetail.value.role1Label + ' — ' + compareSkillDetail.value.role1Levels,
          compareSkillDetail.value.role2Label + ' — ' + compareSkillDetail.value.role2Levels,
        ]
      : []),
    formatLevelHeading(activeLevel.value),
    current.value?.proficiencyDescription,
    ...groups.value.flatMap((g) => [g.label, ...g.items]),
    ...(current.value?.tscs.map((t) => t.code + ' ' + t.title) ?? []),
  ]
    .filter(Boolean)
    .join('\n'),
);
const position = computed(() => uiStore.skillOrder.indexOf(detail.value.skillKey));
const width = ref(400);
const reader = ref<HTMLElement>();
function move(delta: number, event?: KeyboardEvent) {
  if (position.value < 0) return;
  event?.preventDefault();
  const next = analysisResults.value?.uniqueSkills[uiStore.skillOrder[position.value + delta]];
  if (!next) return;
  const { kind, roleKey, role1Key, role2Key, focusedRoleKey } = detail.value;
  if (kind === 'role-skill' && roleKey) explorerStore.openRoleSkillDetail(next.skillKey, next.title, roleKey);
  else if (kind === 'compare-skill' && role1Key && role2Key) {
    explorerStore.openCompareSkillDetail(next.skillKey, next.title, role1Key, role2Key);
  } else explorerStore.openSkillCentricDetail(next.skillKey, next.title, focusedRoleKey);
}

let restoreFilters = false;
function checkWidth() {
  if (uiStore.isMobile || !detail.value.open) return;
  const filters = document.querySelector<HTMLElement>('.catalog');
  if (uiStore.sidebarOpen && filters && window.innerWidth - filters.offsetWidth - width.value < 680) {
    restoreFilters = true;
    uiStore.setSidebarOpen(false);
  }
}
watch([() => detail.value.open, width], ([open]) => {
  if (open) checkWidth();
  else {
    uiStore.setReaderExpanded(false);
    if (restoreFilters && !uiStore.isMobile) uiStore.setSidebarOpen(true);
    restoreFilters = false;
  }
});
watch(
  [() => detail.value.skillKey, levels],
  () => {
    if (!levels.value.includes(activeLevel.value)) activeLevel.value = levels.value[0] ?? '';
    if (scrollContainer.value) scrollContainer.value.scrollTop = 0;
  },
  { immediate: true, flush: 'post' },
);
watch([() => uiStore.readerExpanded, () => detail.value.open], async ([expanded, open], [wasExpanded]) => {
  if (open && (expanded || wasExpanded || uiStore.isMobile)) {
    await nextTick();
    reader.value?.focus({ preventScroll: true });
  }
});
onMounted(() => window.addEventListener('resize', checkWidth));
onBeforeUnmount(() => window.removeEventListener('resize', checkWidth));
</script>
<style scoped>
.reader {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: none;
  width: min(var(--reader-width), 45vw);
  background: white;
  border-left: 1px solid var(--border-default);
  color: var(--text-primary);
  outline: none !important;
  container-type: inline-size;
}
.reader.expanded {
  position: absolute;
  inset: 0;
  width: auto;
  z-index: 25;
  border: 0;
}
header,
.reader-actions,
.metadata,
.level-options,
h3,
.source-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
header {
  justify-content: space-between;
  flex-wrap: wrap;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border-default);
}
.reader-label {
  font-weight: 600;
  font-size: 13px;
}
.reader-actions {
  gap: 2px;
  margin-left: auto;
}
.reader-actions > button {
  min-width: 34px;
  min-height: 34px;
  padding: 7px;
  border-radius: 6px;
  color: var(--text-secondary);
}
.reader-actions > button:hover {
  background: var(--surface-muted);
}
small,
.metadata {
  color: var(--text-muted);
  font-size: 12px;
}
.reader-actions small {
  font-variant-numeric: tabular-nums;
  margin-right: 5px;
}
.reader-scroll {
  overflow-y: auto;
  overscroll-behavior: contain;
  flex: 1;
  min-height: 0;
}
.reader-page {
  max-width: 1120px;
  margin: auto;
  padding: 20px;
  overflow-wrap: anywhere;
}
h2 {
  font-weight: 670;
  font-size: 20px;
  line-height: 1.25;
  letter-spacing: -0.5px;
}
.metadata {
  margin-top: 5px;
  flex-wrap: wrap;
}
p,
li {
  line-height: 1.65;
  color: var(--text-secondary);
}
p {
  margin-top: 12px;
}
.assignments {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 9px;
  margin-top: 16px;
  font-size: 12px;
}
dd {
  color: var(--primary-strong);
  font-weight: 620;
}
.proficiency {
  margin: 20px 0;
  border-top: 1px solid var(--border-default);
  padding-top: 14px;
}
.level-options {
  flex-wrap: wrap;
  gap: 6px;
}
.level-options button {
  font-size: 12px;
  font-weight: 600;
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid var(--border-default);
}
.level-options button[aria-pressed='true'] {
  color: white;
  background: var(--primary);
  border-color: var(--primary);
}
.statements {
  display: grid;
  gap: 22px;
  margin-bottom: 24px;
}
h3,
summary {
  font-weight: 620;
  font-size: 14px;
}
h3 svg {
  color: var(--primary-strong);
}
h3 small {
  background: var(--surface-muted);
  border-radius: 5px;
  padding: 2px 6px;
}
ul {
  list-style: disc;
  padding-left: 17px;
}
li {
  margin-top: 8px;
  padding-left: 2px;
}
li::marker {
  color: #9289bc;
}
details {
  border-top: 1px solid var(--border-default);
  padding: 14px 0;
}
summary {
  cursor: pointer;
}
.source-row {
  margin-top: 10px;
  padding: 9px 12px;
  background: var(--surface-muted);
  border-radius: 7px;
  flex-wrap: wrap;
}
code {
  font-size: 12px;
  color: var(--primary-strong);
}
@container (min-width:700px) {
  .reader-page {
    padding: 32px 42px;
    font-size: 14px;
  }
  h2 {
    font-size: 26px;
  }
  .statements {
    grid-template-columns: 1fr 1fr;
    gap: 36px;
  }
  .statements section + section {
    border-left: 1px solid var(--border-default);
    padding-left: 32px;
  }
}
@media (max-width: 1023px) {
  .reader {
    position: fixed;
    inset: 0;
    z-index: 46;
    width: 100%;
  }
}
</style>
