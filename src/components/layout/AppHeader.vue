<template>
  <header class="mast">
    <div class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></div>
    <h1>Skills Framework <span class="hidden sm:inline">Explorer</span></h1>
    <nav class="hidden lg:flex">
      <RouterLink v-for="view in views" :key="view.path" :to="view.path">
        <component :is="view.icon" :size="16" />{{ view.label }}
      </RouterLink>
    </nav>
    <ChevronRight class="hidden sm:block" :size="14" /><span class="hidden sm:inline">{{
      views.find((v) => v.path === $route.path)?.label
    }}</span>
    <TermsHelp />
    <button class="source" @click="$emit('openDataModal')">
      <Database :size="15" />{{ data.isPreloading ? 'Loading' : data.importMode === 'preloaded' ? 'Bundle' : 'Data' }}
      <span class="hidden sm:inline">{{ data.importMode === 'upload' ? 'Uploaded' : data.generatedAt && 'built ' + data.generatedAt.slice(0, 10) }}</span>
    </button>
  </header>
</template>
<script setup lang="ts">
import { ChevronRight, Database } from 'lucide-vue-next';
import TermsHelp from '../ui/TermsHelp.vue';
import { views } from '../../lib/views';
import { useDatasetStore } from '../../stores/dataset';
defineEmits<{ openDataModal: [] }>();
const data = useDatasetStore();
</script>
