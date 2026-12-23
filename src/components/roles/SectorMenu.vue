<template>
  <div ref="root" class="sector-menu" @keydown.esc.stop="close" @focusout="leave">
    <button ref="trigger" class="icon-btn" :aria-expanded="open" @click="open = !open">
      <ListFilter :size="15" />Sectors<b v-if="modelValue.length">{{ modelValue.length }}</b>
    </button>
    <SectorList v-if="open" class="menu" :model-value="modelValue" :items="items" @update:model-value="$emit('update:modelValue', $event)" />
  </div>
</template>
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { ListFilter } from 'lucide-vue-next';

import SectorList from './SectorList.vue';

defineProps<{ modelValue: string[]; items: { sector: string; count: number }[] }>();
defineEmits<{ 'update:modelValue': [value: string[]] }>();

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
.sector-menu {
  position: relative;
}
.icon-btn {
  height: 35px;
}
b {
  min-width: 18px;
  padding: 0 5px;
  border-radius: 9px;
  background: var(--primary);
  color: white;
  font-size: 11px;
  line-height: 18px;
}
.menu {
  position: absolute;
  left: 0;
  top: calc(100% + 6px);
  z-index: 20;
  width: 300px;
  max-width: calc(100vw - 20px);
  max-height: min(460px, 60dvh);
  overflow-y: auto;
  padding: 6px;
  border: 1px solid var(--border-default);
  border-radius: 11px;
  background: white;
  box-shadow: 0 8px 30px #1b20351a;
}
</style>
