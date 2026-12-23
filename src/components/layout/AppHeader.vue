<template>
  <header class="mast">
    <div class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></div>
    <h1>Skills Framework <span class="hidden sm:inline">Explorer</span></h1>
    <nav class="hidden lg:flex">
      <RouterLink v-for="view in views" :key="view.path" :to="view.path" :class="{ 'mt-auto': view === aboutView }">
        <component :is="view.icon" :size="16" />{{ view.label }}
      </RouterLink>
    </nav>
    <ChevronRight class="hidden sm:block" :size="14" /><span class="hidden sm:inline">{{
      views.find((v) => v.path === $route.path)?.label
    }}</span>
    <TermsHelp />
    <RouterLink
      :to="aboutView.path"
      :aria-label="aboutView.label"
      :title="aboutView.label"
      class="grid size-[42px] shrink-0 place-items-center rounded-lg hover:bg-[var(--hover)] lg:hidden"
      active-class="bg-[var(--primary-soft)] text-[var(--primary-strong)]"
    >
      <component :is="aboutView.icon" :size="17" />
    </RouterLink>
    <button class="icon-btn data" :class="{ uploaded: data.importMode === 'upload' }" :aria-label="'Data files: ' + source" :title="source" @click="$emit('openDataModal')">
      <Database :size="16" />
    </button>
  </header>
</template>
<script setup lang="ts">
import { computed } from 'vue';
import { ChevronRight, Database } from 'lucide-vue-next';
import TermsHelp from '../ui/TermsHelp.vue';
import { aboutView, views } from '../../lib/views';
import { useDatasetStore } from '../../stores/dataset';
defineEmits<{ openDataModal: [] }>();
const data = useDatasetStore();
// The dialog has the details. A dot marks your own files, since they change every page.
const source = computed(() =>
  data.isPreloading ? 'Loading data' : data.importMode === 'upload' ? 'Your uploaded data' : 'Bundled data' + (data.generatedAt ? ', built ' + data.generatedAt.slice(0, 10) : ''),
);
</script>
<style scoped>
.data {
  position: relative;
}
.data.uploaded::after {
  content: '';
  position: absolute;
  top: -3px;
  right: -3px;
  width: 9px;
  height: 9px;
  border: 2px solid white;
  border-radius: 50%;
  background: #12a695;
}
</style>
