<template>
  <div class="app-frame flex min-h-screen flex-col bg-[var(--bg-app)] text-[var(--text-primary)] lg:h-[100dvh] lg:overflow-hidden">
    <div
      v-if="uiStore.dragActive"
      class="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[var(--overlay-scrim)] px-4"
    >
      <div class="w-full max-w-md rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-default)] px-6 py-6 text-center shadow-[var(--shadow-subtle)]">
        <div class="text-base font-semibold text-[var(--text-primary)]">Drop files to update the dataset</div>
        <div class="mt-2 text-sm text-[var(--text-secondary)]">
          Upload the SkillsFuture XLSX workbooks anywhere in the window.
        </div>
      </div>
    </div>

    <AppHeader @open-data-modal="uiStore.setDataModalOpen(true)" />

    <main class="relative flex min-h-0 flex-1 pb-[calc(124px+var(--safe-bottom))] lg:overflow-hidden lg:pb-0">
      <div v-if="$route.name === 'about'" class="workspace-surface">
        <RouterView />
      </div>
      <section v-else :inert="uiStore.readerExpanded || (uiStore.isMobile && explorerStore.detail.open)" class="flex min-h-0 min-w-0 flex-1 flex-col">
        <SelectionBar v-if="datasetStore.hasDataset && !datasetStore.isPreloading" />
        <div v-if="datasetStore.isPreloading" class="workspace-surface">
          <DatasetLoading />
        </div>
        <div v-else class="workspace-surface">
          <p v-if="datasetStore.error" role="alert" class="bg-red-50 p-3 text-red-800">{{ datasetStore.error }}</p>
          <RouterView />
        </div>
      </section>

      <DetailPanel v-if="$route.name !== 'about'" />
    </main>

    <footer class="border-t border-[var(--border-default)] bg-[var(--surface-overlay)]">
      <div class="app-footer-inner mx-auto flex max-w-[1600px] flex-col gap-1 px-4 py-2 text-xs text-[var(--text-secondary)] sm:flex-row sm:items-center sm:justify-between lg:px-6">
        <div class="flex flex-wrap items-center gap-2">
          <div>
            Built by
            <a
              :href="APP_AUTHOR_URL"
              class="font-medium text-[var(--primary-strong)] underline decoration-[color:var(--border-strong)] underline-offset-4"
              target="_blank"
              rel="noreferrer"
            >
              {{ APP_AUTHOR_NAME }}
            </a>
          </div>
          <div aria-hidden="true">|</div>
          <div>© {{ copyrightYearLabel }}</div>
        </div>
        <div v-if="explorerStore.analysisResults" class="flex gap-4">
          <span>Selected: {{ explorerStore.analysisResults.totalRoles }} {{ explorerStore.analysisResults.totalRoles === 1 ? 'role' : 'roles' }}</span>
          <span>{{ new Set(Object.values(explorerStore.analysisResults.uniqueSkills).map(s => s.title)).size }} skill titles</span>
          <span>{{ explorerStore.analysisResults.totalUniqueSkills }} variants</span>
          <span>{{ explorerStore.analysisResults.totalTscs }} requirements</span>
          <span v-if="links">{{ links }} skill links</span>
        </div>
        <a
          v-if="APP_COMMIT"
          :href="APP_REPO_URL"
          class="font-mono text-[11px] text-[var(--text-muted)] opacity-80 hover:text-[var(--primary-strong)] hover:underline hover:opacity-100 focus-visible:opacity-100"
          target="_blank"
          rel="noreferrer"
          title="View project on GitHub"
          :aria-label="`Build ${APP_COMMIT}, view project on GitHub`"
          >{{ APP_COMMIT }}</a
        >
      </div>
    </footer>

    <DataModal />
    <RolePicker />
    <AppBottomNav />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { RouterView } from 'vue-router';

import AppBottomNav from './components/layout/AppBottomNav.vue';
import DatasetLoading from './components/layout/DatasetLoading.vue';
import DataModal from './components/layout/DataModal.vue';
import AppHeader from './components/layout/AppHeader.vue';
import RolePicker from './components/roles/RolePicker.vue';
import SelectionBar from './components/roles/SelectionBar.vue';
import DetailPanel from './components/detail/DetailPanel.vue';
import { useDatasetLoader } from './composables/useDatasetLoader';
import { useResponsiveLayout } from './composables/useResponsiveLayout';
import { useShortcuts } from './composables/useShortcuts';
import { useUrlSync } from './composables/useUrlSync';
import { skillLinks, unmatched } from './lib/skills-framework/workbench';
import { useDatasetStore } from './stores/dataset';
import { useExplorerStore } from './stores/explorer';
import { useUiStore } from './stores/ui';
import { APP_AUTHOR_NAME, APP_AUTHOR_URL, APP_COMMIT, APP_COPYRIGHT_START_YEAR, APP_REPO_URL } from './lib/appMeta';

const datasetStore = useDatasetStore();
const explorerStore = useExplorerStore();
const uiStore = useUiStore();
const currentYear = new Date().getFullYear();
const copyrightYearLabel =
  currentYear === APP_COPYRIGHT_START_YEAR ? `${APP_COPYRIGHT_START_YEAR}` : `${APP_COPYRIGHT_START_YEAR} - ${currentYear}`;

useResponsiveLayout();
useDatasetLoader();
useUrlSync();
useShortcuts();
// Pages restore their own scroll. The browser would overwrite it after Back.
history.scrollRestoration = 'manual';

// Shown only when a code maps to several skills, which is when exports have more rows than requirements.
const links = computed(() => {
  const results = explorerStore.analysisResults;
  if (!results) return 0;
  const roles = Object.values(results.roles);
  const count = skillLinks(roles);
  return count === results.totalTscs - roles.reduce((n, role) => n + unmatched(role).length, 0) ? 0 : count;
});

let dragCounter = 0;

async function processFiles(files: File[]) {
  if (!files.length) {
    return;
  }

  if (await datasetStore.loadFromFiles(files)) explorerStore.resetForDatasetChange();
  else uiStore.setDataModalOpen(true);
  uiStore.setFileSectionExpanded(false);
  uiStore.setDragActive(false);
  dragCounter = 0;
}

function onDragEnter(event: DragEvent) {
  if (uiStore.dataModalOpen || !event.dataTransfer?.types.includes('Files')) {
    return;
  }
  dragCounter += 1;
  uiStore.setDragActive(true);
}

function onDragLeave() {
  dragCounter -= 1;
  if (dragCounter <= 0) {
    dragCounter = 0;
    uiStore.setDragActive(false);
  }
}

function onDrop(event: DragEvent) {
  event.preventDefault();
  processFiles(Array.from(event.dataTransfer?.files ?? []));
}

function onDragOver(event: DragEvent) {
  event.preventDefault();
}

function onVisibilityChange() {
  if (document.hidden) {
    dragCounter = 0;
    uiStore.setDragActive(false);
  }
}

onMounted(() => {
  window.addEventListener('dragenter', onDragEnter);
  window.addEventListener('dragleave', onDragLeave);
  window.addEventListener('dragover', onDragOver);
  window.addEventListener('drop', onDrop);
  document.addEventListener('visibilitychange', onVisibilityChange);
});

onBeforeUnmount(() => {
  window.removeEventListener('dragenter', onDragEnter);
  window.removeEventListener('dragleave', onDragLeave);
  window.removeEventListener('dragover', onDragOver);
  window.removeEventListener('drop', onDrop);
  document.removeEventListener('visibilitychange', onVisibilityChange);
});
</script>
