<template>
  <ul v-if="items.length" class="filter-chips" aria-label="Active filters">
    <li v-for="(item, i) in items" :key="i">
      <button type="button" :aria-label="'Remove filter ' + item" :title="item" @click="$emit('remove', item, i)"><span>{{ item }}</span><X :size="13" /></button>
    </li>
    <li><button type="button" class="clear" @click="$emit('clear')">Clear filters</button></li>
  </ul>
</template>
<script setup lang="ts">
import { X } from 'lucide-vue-next';

defineProps<{ items: string[] }>();
defineEmits<{ remove: [item: string, index: number]; clear: [] }>();
</script>
<style scoped>
.filter-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 28px;
  padding: 3px 9px 3px 11px;
  border-radius: 14px;
  background: var(--primary-soft);
  color: var(--primary-strong);
  font-size: 12px;
  font-weight: 550;
  text-align: left;
}
button:hover {
  background: var(--primary-soft-strong);
}
span {
  max-width: min(300px, 60vw);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
svg {
  flex: none;
}
.clear {
  background: none;
}
@media (max-width: 1023px) {
  button {
    min-height: 34px;
    border-radius: 17px;
  }
}
</style>
