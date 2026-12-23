<template>
  <select class="field density-select" aria-label="Row density" v-model="store.matrix.compact">
    <option :value="true">Compact</option>
    <option :value="false">Comfortable</option>
  </select>
</template>
<script setup lang="ts">
import { useExplorerStore } from '../../stores/explorer';
const store = useExplorerStore();
</script>
<style scoped>
.density-select { width: auto; font-size: 12px; }
</style>
