<template>
  <div ref="root" class="terms" @keydown.esc.stop="close" @focusout="leave">
    <button ref="trigger" aria-label="Explain terms" title="Explain terms" :aria-expanded="open" @click="open = !open">
      <CircleHelp :size="17" />
    </button>
    <dl v-if="open" aria-label="Terms used in this app">
      <template v-for="[term, meaning] in terms" :key="term">
        <dt>{{ term }}</dt>
        <dd>{{ meaning }}</dd>
      </template>
    </dl>
  </div>
</template>
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { CircleHelp } from 'lucide-vue-next';

const terms = [
  ['Skill title', 'The name that groups related competencies in the published framework.'],
  ['Skill variant', 'One version of a skill title. A title has several variants when sectors or revisions publish different content for it.'],
  ['Requirement', 'One competency code at one level, assigned to one role. A role can have several requirements for the same variant.'],
  ['Skill link', 'A requirement matched to a skill. A code that maps to two skills has two links, and exports list one row per link.'],
  ['Levels', 'Technical skills use numbers, with higher meaning more advanced. Generic (critical core) skills use Basic, Intermediate and Advanced.'],
  ['Families', 'Shown when one variant combines competency code families whose published content matches.'],
  ['Emerging, CASL', 'Flags copied from the official workbooks.'],
  ['N/A', 'The published data for a role is missing or incomplete, so the app does not count it as “no assignment”.'],
];
const open = ref(false);
const root = ref<HTMLElement>();
const trigger = ref<HTMLButtonElement>();
function close() {
  if (!open.value) return;
  open.value = false;
  trigger.value?.focus();
}
function leave(event: FocusEvent) {
  if (event.relatedTarget && !root.value?.contains(event.relatedTarget as Node)) open.value = false;
}
function outside(event: Event) {
  if (!root.value?.contains(event.target as Node)) open.value = false;
}
onMounted(() => document.addEventListener('pointerdown', outside));
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside));
</script>
<style scoped>
.terms {
  position: relative;
  margin-left: auto;
}
dl {
  position: absolute;
  right: 0;
  top: calc(100% + 8px);
  z-index: 44;
  width: min(330px, calc(100vw - 24px));
  max-height: 70dvh;
  overflow: auto;
  padding: 14px 16px;
  border: 1px solid var(--border-default);
  border-radius: 10px;
  background: white;
  box-shadow: 0 8px 30px #1b20351a;
  font-size: 12px;
  line-height: 1.5;
}
dt {
  color: var(--text-primary);
  font-weight: 620;
}
dd {
  color: var(--text-secondary);
}
dd + dt {
  margin-top: 10px;
}
@media (max-width: 640px) {
  dl {
    position: fixed;
    inset: 62px 12px auto;
    width: auto;
  }
}
</style>
