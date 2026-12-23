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
        <ul v-if="levelGroups.length" class="columns" aria-label="Roles by proficiency level">
          <li v-for="group in levelGroups" :key="group.label">
            <button v-if="group.level !== null" class="level-choice"
              :aria-pressed="activeLevel === group.level" @click="showLevel(group.level)">
              {{ group.label }}
            </button>
            <span v-else class="level-status">{{ group.label }}</span>
            <div>
              <button v-for="role in group.roles" :key="role.key" class="role-choice"
                :disabled="!role.assigned"
                :aria-pressed="detail.roleKey === role.key && activeLevel === group.level"
                :title="[role.context, role.assigned ? (detail.roleKey === role.key ? 'Show every role' : 'Focus on this role') : ''].filter(Boolean).join(' · ')"
                @click="focusRole(role.key, group.level)">
                {{ role.name }}<small v-if="role.duplicate">{{ role.context }}</small>
              </button>
            </div>
          </li>
        </ul>
        <dl v-else-if="roleSkillDetail && detail.roleKey && analysisResults" class="assignments">
          <dt>{{ formatRoleLabel(analysisResults.roles[detail.roleKey]) }}</dt>
          <dd>{{ formatLevelSummary(roleSkillDetail.proficiencyLevels) }}</dd>
        </dl>
        <section v-if="current" class="proficiency">
          <div v-if="!levelGroups.length" class="level-options" role="group" aria-label="Proficiency levels">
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
        <details v-if="!levelGroups.length && skillCentricDetail?.roles.length" open>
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
import { computed, nextTick, ref, watch } from 'vue';
import { ArrowDown, ArrowLeft, ArrowUp, BookOpen, ListChecks, Maximize2, Minimize2, X } from 'lucide-vue-next';
import UiCopyButton from '../ui/UiCopyButton.vue';
import ResizeGrip from '../ui/ResizeGrip.vue';
import { useRoute } from 'vue-router';

import { scopeSkill, unusable } from '../../lib/skills-framework/workbench';
import { formatLevelHeading, formatLevelSummary, formatRoleLabel, sortLevels } from '../../lib/skills-framework/utils';
import { useReaderResults } from '../../composables/useReaderResults';
import { useExplorerStore } from '../../stores/explorer';
import { useUiStore } from '../../stores/ui';

const explorerStore = useExplorerStore();
const uiStore = useUiStore();
const route = useRoute();

const activeLevel = ref('');
const scrollContainer = ref<HTMLElement | null>(null);

const analysisResults = useReaderResults();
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

const levelGroups = computed(() => {
  const results = analysisResults.value;
  if (route.name !== 'compare' || !results) return [];
  const names = results.roleKeys.map(key => results.roles[key].role);
  const roles = results.roleKeys.map(key => {
    const role = results.roles[key];
    const own = role.uniqueSkills.find(item => item.skillKey === detail.value.skillKey);
    const unavailable = unusable(role);
    return {
      key,
      name: role.role,
      duplicate: names.indexOf(role.role) !== names.lastIndexOf(role.role),
      context: [role.track, role.sector].filter(Boolean).join(' · '),
      assigned: !!own && !unavailable,
      levels: unavailable ? [] : own?.proficiencyLevels ?? [],
      status: unavailable ? 'N/A' : own ? 'No level' : 'Not listed',
    };
  });
  const required = sortLevels(roles.flatMap(role => role.levels)).map(level => ({
    level,
    label: formatLevelHeading(level),
    roles: roles.filter(role => role.levels.includes(level)),
  }));
  const other = ['No level', 'Not listed', 'N/A'].map(label => ({
    level: null,
    label,
    roles: roles.filter(role => !role.levels.length && role.status === label),
  }));
  return [...required, ...other.filter(group => group.roles.length)];
});

function showLevel(level: string) {
  const { skillKey, skillTitle, roleKey } = detail.value;
  if (roleKey) explorerStore.openSkillCentricDetail(skillKey, skillTitle);
  activeLevel.value = level;
}

function focusRole(key: string, level: string | null) {
  const { skillKey, skillTitle, roleKey } = detail.value;
  if (roleKey === key && activeLevel.value === level) explorerStore.openSkillCentricDetail(skillKey, skillTitle);
  else explorerStore.openRoleSkillDetail(skillKey, skillTitle, key);
  if (level !== null) activeLevel.value = level;
}

const skillCentricDetail = computed(() => {
  if (!analysisResults.value || detail.value.kind !== 'skill-centric' || !detail.value.skillKey) {
    return null;
  }

  const whole = analysisResults.value.uniqueSkills[detail.value.skillKey];
  const skill =
    whole && route.name === 'skills' && explorerStore.browsingAllSkills
      ? scopeSkill(whole, explorerStore.skillSectors)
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

const skill = computed(() => roleSkillDetail.value ?? skillCentricDetail.value);
const levels = computed(
  () =>
    roleSkillDetail.value?.proficiencyLevels ??
    skillCentricDetail.value?.proficiencyLevels ??
    [],
);
const current = computed(
  () =>
    (roleSkillDetail.value ?? skillCentricDetail.value)?.proficiencies[activeLevel.value],
);
const flags = computed(() => {
  const codes = roleSkillDetail.value?.tscs ?? skillCentricDetail.value?.tscs ?? [];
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
    ...levelGroups.value.flatMap(group => [
      group.label,
      ...group.roles.map(role => [role.name, role.context].filter(Boolean).join(' · ')),
    ]),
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
  const { kind, roleKey, focusedRoleKey } = detail.value;
  // Compare steps through every row, so a role that lacks the next skill gives way to all of them.
  const held = !!roleKey && !!analysisResults.value?.roles[roleKey]?.uniqueSkills.some((skill) => skill.skillKey === next.skillKey);
  if (kind === 'role-skill' && roleKey && held) explorerStore.openRoleSkillDetail(next.skillKey, next.title, roleKey);
  else explorerStore.openSkillCentricDetail(next.skillKey, next.title, focusedRoleKey);
}

watch(
  () => detail.value.open,
  (open) => {
    if (!open) uiStore.setReaderExpanded(false);
  },
);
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
.columns {
  display: grid;
  gap: 2px;
  max-height: 264px;
  margin-top: 14px;
  padding: 4px;
  overflow-y: auto;
  list-style: none;
  border: 1px solid var(--border-default);
  border-radius: 9px;
}
.columns li {
  display: grid;
  grid-template-columns: 86px minmax(0, 1fr);
  align-items: start;
  gap: 6px;
  padding: 5px;
}
.columns li + li {
  border-top: 1px solid var(--border-default);
}
.level-status, .level-choice {
  padding: 6px 4px;
  text-align: center;
  font-size: 12px;
  font-weight: 600;
  border-radius: 6px;
}
.level-choice {
  color: var(--primary-strong);
  background: var(--primary-soft);
}
.level-choice[aria-pressed='true'] {
  background: var(--primary);
  color: white;
}
.role-choice {
  display: block;
  width: 100%;
  padding: 7px 8px;
  border-radius: 6px;
  color: var(--text-primary);
  font-size: 12.5px;
  font-weight: 560;
  line-height: 1.35;
  text-align: left;
}
.role-choice:not(:disabled):hover {
  background: var(--surface-muted);
}
.role-choice[aria-pressed='true'] {
  background: var(--primary-soft);
}
.role-choice:disabled {
  opacity: 1;
  color: var(--text-muted);
}
.role-choice small {
  display: block;
  font-weight: 400;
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
  color: var(--brand);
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
    padding: var(--safe-top) var(--safe-right) 0 var(--safe-left);
  }
  .reader-scroll {
    padding-bottom: var(--safe-bottom);
  }
  .reader-actions > button,
  .reader-actions :deep(button) {
    min-width: 42px;
    min-height: 42px;
  }
  .level-options button {
    min-width: 42px;
    min-height: 38px;
  }
}
</style>
