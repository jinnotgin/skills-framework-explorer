<template>
  <fieldset class="sectors">
    <legend class="sr-only">Sectors</legend>
    <div class="sectors-head">
      <div>
      <strong>Sectors</strong>
      <button v-if="modelValue.length" type="button" class="link" @click="$emit('update:modelValue', [])">Clear {{ modelValue.length }}</button>
      </div>
      <input v-model="query" class="field" type="search" aria-label="Filter sectors" placeholder="Filter sectors" />
    </div>
    <label v-for="item in visible" :key="item.sector" :class="{ on: modelValue.includes(item.sector) }">
      <input type="checkbox" :checked="modelValue.includes(item.sector)" @change="toggle(item.sector)" />
      <span>{{ item.sector }}</span>
      <small>{{ item.count.toLocaleString() }}</small>
    </label>
    <p v-if="!visible.length">No sectors match</p>
  </fieldset>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue';

const props = defineProps<{ modelValue: string[]; items: { sector: string; count: number }[] }>();
const emit = defineEmits<{ 'update:modelValue': [value: string[]] }>();

// An empty sector stays listed while ticked, so it can always be unticked.
const query = ref('');
const visible = computed(() =>
  props.items.filter(
    (item) => (item.count || props.modelValue.includes(item.sector)) && item.sector.toLowerCase().includes(query.value.trim().toLowerCase()),
  ),
);
function toggle(sector: string) {
  const on = props.modelValue.includes(sector);
  emit('update:modelValue', on ? props.modelValue.filter((s) => s !== sector) : [...props.modelValue, sector]);
}
</script>
<style scoped>
.sectors {
  min-width: 0;
  font-size: 12.5px;
}
.sectors-head {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 6px 4px;
  background: white;
}
.sectors-head div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 38px;
  padding: 0 6px;
}
strong {
  font-weight: 640;
}
label {
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 32px;
  padding: 4px 10px;
  border-radius: 7px;
  cursor: pointer;
}
label:hover {
  background: var(--surface-head);
}
label.on {
  background: var(--primary-soft);
  color: var(--primary-strong);
  font-weight: 570;
}
.field {
  height: 32px;
}
label input {
  flex: none;
  width: 16px;
  height: 16px;
}
span {
  flex: 1;
  min-width: 0;
  line-height: 1.3;
}
small {
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}
p {
  padding: 8px 10px;
  color: var(--text-muted);
}
@media (max-width: 1023px) {
  label {
    min-height: 42px;
  }
}
</style>
