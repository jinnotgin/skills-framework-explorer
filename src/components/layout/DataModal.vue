<template>
  <div v-if="uiStore.dataModalOpen" class="fixed inset-0 z-50 flex items-center justify-center bg-[var(--overlay-scrim)] px-4 py-6" @click.self="uiStore.setDataModalOpen(false)">
    <div class="max-h-full overflow-auto w-full max-w-2xl rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-default)] shadow-[var(--shadow-subtle)]">
      <div class="flex items-start justify-between gap-4 border-b border-[var(--border-default)] px-5 py-4">
        <div>
          <div class="text-base font-semibold text-[var(--text-primary)]">Data files</div>
          <div class="mt-1 text-sm text-[var(--text-secondary)]">Use the bundled dataset or upload the latest SkillsFuture workbooks.</div>
        </div>
        <button
          class="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-default)] text-[var(--text-secondary)]"
          type="button"
          aria-label="Close data files" @click="uiStore.setDataModalOpen(false)"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div class="space-y-4 px-5 py-5">
        <div class="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-secondary)]">
          <div>
            <span class="font-medium text-[var(--text-primary)]">Source:</span>
            {{ datasetModeLabel }} {{ datasetStore.generatedAt.slice(0,10) }}
          </div>
          <button v-if="canExportUploadedJson" class="link" @click="restoreBundle">Use bundled data</button>
          <button
            v-if="canExportUploadedJson"
            class="inline-flex h-8 items-center gap-2 rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-default)] px-3 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--primary)] hover:text-[var(--primary)]"
            type="button"
            @click="handleExportJson"
          >
            <Download class="h-4 w-4" />
            Export JSON
          </button>
        </div>

        <div
          v-if="datasetStore.importMode === 'preloaded' && datasetStore.preloadStatusMessage"
          class="rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-secondary)]"
        >
          {{ datasetStore.preloadStatusMessage }}
        </div>

        <div v-if="datasetStore.importMode === 'preloaded'" class="text-xs leading-5">
          <a class="link" href="https://jobsandskills.swda.gov.sg/skills-frameworks" target="_blank" rel="noreferrer">Official workbooks ↗</a>
          · <a class="link" :href="manifest" target="_blank" rel="noreferrer">Source files and checksums ↗</a>
          <p>The date shows when this bundle was built. “Mapping only” identifies a title absent from the unique skills list.</p>
        </div>
        <label
          class="block rounded-[8px] border border-dashed border-[var(--border-strong)] bg-[var(--surface-muted)] px-4 py-6 text-center transition-colors"
          :class="datasetStore.isLoading ? 'cursor-wait opacity-80' : 'cursor-pointer hover:border-[var(--primary)] hover:bg-[var(--primary-soft)]'"
          @dragover.prevent
          @drop.stop.prevent="handleDrop"
        >
          <LoaderCircle v-if="datasetStore.isLoading" class="mx-auto mb-2 h-5 w-5 animate-spin text-[var(--primary)]" />
          <Upload v-else class="mx-auto mb-2 h-5 w-5 text-[var(--primary)]" />
          <div class="text-sm font-medium text-[var(--text-primary)]">
            {{ datasetStore.isLoading ? 'Processing uploaded workbooks' : 'Drop XLSX files or click to browse' }}
          </div>
          <div class="mt-1 text-xs text-[var(--text-muted)]">
            {{ datasetStore.isLoading ? uploadProgressMessage : 'Upload all 3 SkillsFuture workbooks' }}
          </div>
          <div v-if="datasetStore.isLoading && datasetStore.uploadProgress.percent !== null" class="mx-auto mt-3 h-2 w-full max-w-sm overflow-hidden rounded-full bg-[var(--border-default)]">
            <div class="h-full rounded-full bg-[var(--primary)] transition-[width]" :style="{ width: `${datasetStore.uploadProgress.percent}%` }"></div>
          </div>
          <input ref="fileInput" class="hidden" type="file" accept=".xlsx" multiple :disabled="datasetStore.isLoading" @change="handleFileInput" />
        </label>

        <div class="grid gap-2 md:grid-cols-3">
          <div
            v-for="status in fileStatuses"
            :key="status.label"
            class="rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-default)] px-3 py-3 text-sm"
          >
            <div class="text-[var(--text-secondary)]">{{ status.label }}</div>
            <div v-if="status.filename" class="mt-1 truncate text-xs text-[var(--text-muted)]" :title="status.filename">{{ status.filename }}</div>
            <div class="mt-2">
              <span class="badge" :class="status.loaded ? 'badge-success' : 'badge-primary'">
                {{ status.loaded ? 'Loaded' : 'Missing' }}
              </span>
            </div>
          </div>
        </div>

        <div v-if="datasetStore.error" class="rounded-[8px] border border-[var(--danger)] bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--danger)]">
          {{ datasetStore.error }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { Download, LoaderCircle, Upload, X } from 'lucide-vue-next';

import { useDatasetStore } from '../../stores/dataset';
import { useExplorerStore } from '../../stores/explorer';
import { useUiStore } from '../../stores/ui';

const datasetStore = useDatasetStore();
const explorerStore = useExplorerStore();
const uiStore = useUiStore();
const fileInput = ref<HTMLInputElement | null>(null);

const datasetModeLabel = computed(() => {
  if (datasetStore.isPreloading) {
    return 'Bundled dataset';
  }
  if (datasetStore.importMode === 'upload') {
    return 'Uploaded workbooks';
  }
  if (datasetStore.importMode === 'preloaded') {
    return datasetStore.dataSource === 'fallback-memory' ? 'Bundled dataset (fallback memory mode)' : 'Bundled dataset (IndexedDB cache)';
  }
  return 'No dataset loaded';
});

const fileStatuses = computed(() => [
  { label: 'Skills framework dataset', loaded: datasetStore.workbookStatus.framework.loaded, filename: datasetStore.workbookStatus.framework.filename },
  { label: 'TSC to unique skills mapping', loaded: datasetStore.workbookStatus.tscMap.loaded, filename: datasetStore.workbookStatus.tscMap.filename },
  { label: 'Unique skills list', loaded: datasetStore.workbookStatus.unique.loaded, filename: datasetStore.workbookStatus.unique.filename },
]);

const canExportUploadedJson = computed(() => datasetStore.importMode === 'upload' && Boolean(datasetStore.dataset));
const uploadProgressMessage = computed(() => datasetStore.uploadProgress.message || 'Processing uploaded workbooks.');

const manifest = import.meta.env.BASE_URL + 'data/skills-framework-data.meta.json';
async function restoreBundle() {
  explorerStore.resetForDatasetChange();
  uiStore.setDataModalOpen(false);
  await datasetStore.preload();
}
async function processFiles(files: File[]) {
  if (!files.length || datasetStore.isLoading) {
    return;
  }

  const dataset = await datasetStore.loadFromFiles(files);
  if (dataset) {
    explorerStore.resetForDatasetChange();
    uiStore.setDataModalOpen(false);
  }
}

async function handleDrop(event: DragEvent) {
  await processFiles(Array.from(event.dataTransfer?.files ?? []));
}

async function handleFileInput(event: Event) {
  const files = Array.from((event.target as HTMLInputElement).files ?? []);
  await processFiles(files);
  if (fileInput.value) {
    fileInput.value.value = '';
  }
}

function handleExportJson() {
  const data = datasetStore.exportUploadedDatasetJson();
  if (!data) {
    return;
  }

  const blob = new Blob([`${JSON.stringify(data, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  link.href = url;
  link.download = `skills-framework-data-${timestamp}.json`;
  link.click();
  URL.revokeObjectURL(url);
}
</script>
