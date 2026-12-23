<template>
  <div><div class="modes" role="group" aria-label="Row density">
    <button v-for="mode in modes" :key="mode.label" type="button" :aria-label="mode.label" :title="mode.label + ' rows'" :aria-pressed="store.matrix.compact === mode.compact" @click="store.matrix.compact = mode.compact">
      <component :is="mode.icon" :size="16" />
    </button>
  </div></div>
</template>
<script setup lang="ts">
import { Rows2, Rows4 } from 'lucide-vue-next';

import { useExplorerStore } from '../../stores/explorer';

const store = useExplorerStore();
const modes = [
  { label: 'Compact', compact: true, icon: Rows4 },
  { label: 'Comfortable', compact: false, icon: Rows2 },
];
</script>
<style scoped>
.modes {
  display: flex;
  flex: none;
  gap: 2px;
  padding: 3px;
  border-radius: 8px;
  background: var(--surface-track);
}
button {
  display: grid;
  place-items: center;
  width: 32px;
  height: 29px;
  border-radius: 6px;
  color: var(--text-muted);
}
button:hover {
  color: var(--text-primary);
}
button[aria-pressed='true'] {
  background: white;
  color: var(--primary-strong);
  box-shadow: 0 1px 3px #23234425;
}
@media (max-width: 1023px) {
  button {
    width: 40px;
    height: 36px;
  }
}
</style>
