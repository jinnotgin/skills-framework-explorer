<template>
  <ul v-if="items.length" class="filter-chips" aria-label="Active filters">
    <li v-for="item in items" :key="item">
      <button type="button" :aria-label="'Remove filter ' + item" @click="$emit('remove', item)">{{ item }}<X :size="13" /></button>
    </li>
    <li><button type="button" class="clear" @click="$emit('clear')">Clear filters</button></li>
  </ul>
</template>
<script setup lang="ts">
import { X } from 'lucide-vue-next';

defineProps<{ items: string[] }>();
defineEmits<{ remove: [item: string]; clear: [] }>();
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
  background: #ddd6ff;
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
