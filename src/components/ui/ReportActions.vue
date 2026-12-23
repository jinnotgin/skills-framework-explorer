<template>
  <div class="report-tools">
    <button
      class="icon-btn"
      :disabled="!enabled || busy"
      aria-label="Copy table"
      title="Copy table for spreadsheets"
      @click="download('Copy')"
    >
      <Check v-if="status === 'Copied'" :size="16" /><Copy v-else :size="16" />
    </button>
    <button class="excel-btn" title="Download Excel workbook" :disabled="!enabled || busy" @click="download('Excel')">
      <Download :size="15" />Excel
    </button>
    <button class="icon-btn" title="Download CSV" aria-label="Download CSV" :disabled="!enabled || busy" @click="download('CSV')">
      <FileSpreadsheet :size="16" />CSV
    </button>
    <span role="status" class="text-xs">{{ status }}</span>
  </div>
</template>
<script setup lang="ts">
import { Download, Copy, Check, FileSpreadsheet } from 'lucide-vue-next';
import { ref } from 'vue';
import { useDatasetStore } from '../../stores/dataset';
import { delimited } from '../../lib/skills-framework/report';
const props = defineProps<{ name: string; enabled: boolean; rows: () => string[][]; details?: () => string[][] }>();
const data = useDatasetStore();
const formats = ['Excel', 'CSV', 'Copy'] as const;
const status = ref(''),
  busy = ref(false);
async function download(format: (typeof formats)[number]) {
  busy.value = true;
  status.value = '';
  try {
    const source =
      data.importMode === 'upload'
        ? Object.values(data.workbookStatus)
            .map((w) => w.filename)
            .join(', ')
        : data.generatedAt;
    const rows = props.rows().map((r, i) => [...r, i ? source : 'Dataset']);
    if (format === 'Copy') {
      await navigator.clipboard.writeText(delimited(rows, '\t'));
      status.value = 'Copied';
      setTimeout(() => {
        status.value = '';
      }, 2000);
      return;
    }
    let blob: Blob;
    if (format === 'Excel') {
      const details = props.details?.();
      const { utils, write } = await import('xlsx');
      const book = utils.book_new();
      utils.book_append_sheet(book, utils.aoa_to_sheet(rows), props.name);
      if (details) utils.book_append_sheet(book, utils.aoa_to_sheet(details), 'Requirements');
      blob = new Blob([write(book, { type: 'array', bookType: 'xlsx', compression: true })]);
    } else {
      blob = new Blob(['\uFEFF', delimited(rows, ',')], { type: 'text/csv;charset=utf-8' });
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = props.name + (format === 'Excel' ? '.xlsx' : '.csv');
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  } catch {
    status.value = 'Export failed. Try fewer rows or another format.';
  } finally {
    busy.value = false;
  }
}
</script>
