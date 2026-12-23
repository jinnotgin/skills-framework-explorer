<template>
  <span class="skill-reference">
    <span class="reference" :title="text">{{ text }}</span>
    <span v-if="hint" class="hint">{{ hint }}</span>
  </span>
</template>
<script setup lang="ts">
// The reference tells same-named variants apart, so a match reason sits beside it.
defineProps<{ text: string; hint?: string }>();
</script>
<style scoped>
.skill-reference {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
  font-size: 11px;
  line-height: 18px;
  color: var(--text-muted);
}
.reference {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.hint {
  flex: none;
  color: var(--primary-strong);
  white-space: nowrap;
}
</style>
