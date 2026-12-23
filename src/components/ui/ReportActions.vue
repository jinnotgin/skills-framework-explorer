<template>
  <div ref="root" class="report-tools" @keydown.esc.stop="close" @focusout="leave">
    <button ref="trigger" class="excel-btn" :disabled="!count || busy" :aria-expanded="open" @click="toggle">
      <Download :size="15" /><span :class="{ busy }">{{ busy ? 'Preparing…' : 'Export' }}</span><ChevronDown :size="14" />
    </button>
    <!-- The top layer keeps it clear of scroll areas and the bars at the bottom of a phone. -->
    <div v-if="open" ref="panel" popover="manual" class="export-options" :style="place" role="group" aria-label="Export options">
      <div class="scope">
        <strong
          >{{ count.toLocaleString() }} {{ count === 1 ? 'result' : 'results' }} · {{ roles.length }}
          {{ roles.length === 1 ? 'role' : 'roles' }}</strong
        >
        <small>{{ filter || 'All results' }}{{ visible ? ' · All pages' : '' }}</small>
        <small>Full requirements repeat a code under each skill it maps to.</small>
        <small v-if="note">Left out, no published mapping: {{ note }}</small>
      </div>
      <button @click="download('Excel')"><FileSpreadsheet />Excel · Summary + requirements</button>
      <button @click="download('Summary')"><FileText />CSV · Summary</button>
      <button @click="download('Requirements')"><FileText />CSV · Full requirements</button>
      <hr />
      <button @click="download('Copy')"><Copy />Copy {{ visible ? 'visible page' : 'summary' }}</button>
      <button @click="download('Details')"><ClipboardList />Copy full requirements</button>
      <button v-if="json" @click="download('JSON')"><Braces />Copy JSON</button>
    </div>
    <span role="status" :class="{ feedback: status }">{{ status }}</span>
  </div>
</template>
<script setup lang="ts">
import { Braces, ChevronDown, ClipboardList, Copy, Download, FileSpreadsheet, FileText } from 'lucide-vue-next';
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { anchorTo } from '../../lib/anchor';
import { useDatasetStore } from '../../stores/dataset';
import { csvRows, delimited, reportFilename } from '../../lib/skills-framework/report';
const props = defineProps<{
  name: string;
  count: number;
  roles: string[];
  filter: string;
  note?: string;
  rows: () => string[][];
  details: () => string[][] | Promise<string[][]>;
  visible?: () => string[][];
  json?: () => string;
}>();
const data = useDatasetStore();
const status = ref(''),
  busy = ref(false),
  open = ref(false);
const root = ref<HTMLElement>(),
  trigger = ref<HTMLButtonElement>(),
  panel = ref<HTMLElement>();
const place = ref<Record<string, string>>({});
let timer: number;
function position() {
  if (!open.value || !trigger.value) return;
  const next = anchorTo(trigger.value, 274, { align: 'right' });
  if (next) place.value = next;
  else open.value = false;
}
async function toggle() {
  open.value = !open.value;
  position();
  await nextTick();
  panel.value?.showPopover?.();
}
function onScroll(event: Event) {
  if (!panel.value?.contains(event.target as Node)) position();
}
function close() {
  if (open.value) {
    open.value = false;
    trigger.value?.focus();
  }
}
function leave(event: FocusEvent) {
  if (event.relatedTarget && !root.value?.contains(event.relatedTarget as Node)) open.value = false;
}
function outside(event: Event) {
  if (!root.value?.contains(event.target as Node)) open.value = false;
}
onMounted(() => {
  document.addEventListener('pointerdown', outside);
  document.addEventListener('scroll', onScroll, true);
  window.addEventListener('resize', position);
});
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', outside);
  document.removeEventListener('scroll', onScroll, true);
  window.removeEventListener('resize', position);
  window.clearTimeout(timer);
});
async function download(format: 'Excel' | 'Summary' | 'Requirements' | 'Copy' | 'Details' | 'JSON') {
  close();
  busy.value = true;
  window.clearTimeout(timer);
  status.value = '';
  try {
    const source =
      data.importMode === 'upload'
        ? Object.values(data.workbookStatus)
            .map((w) => w.filename)
            .filter(Boolean)
            .join(', ')
        : data.generatedAt;
    const scope = {
      name: props.name,
      roles: props.roles,
      filter: props.filter || 'All results',
      date: new Date().toISOString().slice(0, 10),
      source,
      note: props.note,
    };
    if (format === 'Copy' || format === 'Details' || format === 'JSON') {
      const text =
        format === 'JSON'
          ? props.json!()
          : delimited(format === 'Details' ? await props.details() : (props.visible ?? props.rows)(), '\t');
      await navigator.clipboard.writeText(text);
      status.value = 'Copied';
      return;
    }
    let blob: Blob;
    if (format === 'Excel') {
      const summary = props.rows();
      const details = await props.details();
      const { utils, write } = await import('xlsx');
      const book = utils.book_new();
      utils.book_append_sheet(book, utils.aoa_to_sheet(summary), scope.name);
      utils.book_append_sheet(book, utils.aoa_to_sheet(details), 'Requirements');
      utils.book_append_sheet(
        book,
        utils.aoa_to_sheet([
          ['Report', scope.name],
          ['Export date (UTC)', scope.date],
          ['Dataset', source],
          ['Filter', scope.filter],
          ...(scope.note ? [['Left out (no published mapping)', scope.note]] : []),
          ...scope.roles.map((role, i) => ['Role ' + (i + 1), role]),
        ]),
        'Scope',
      );
      blob = new Blob([write(book, { type: 'array', bookType: 'xlsx', compression: true })]);
    } else {
      const rows = format === 'Summary' ? props.rows() : await props.details();
      blob = new Blob(['\uFEFF', delimited(csvRows(rows, scope), ',')], { type: 'text/csv;charset=utf-8' });
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = reportFilename(scope, format);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  } catch {
    status.value = 'Export failed. Try fewer rows or another format.';
  } finally {
    busy.value = false;
    timer = window.setTimeout(() => {
      status.value = '';
    }, 3500);
  }
}
</script>
<style scoped>
.report-tools {
  position: relative;
  gap: 0;
  margin-left: auto;
}
.export-options,
.feedback {
  background: white;
  border: 1px solid var(--line-control);
  border-radius: 10px;
  box-shadow: 0 8px 30px #1b20351a;
  padding: 5px;
  font-size: 13px;
}
.feedback {
  position: absolute;
  right: 0;
  top: calc(100% + 6px);
  z-index: 40;
  padding: 10px;
  width: max-content;
  max-width: 240px;
}
.export-options {
  position: fixed;
  inset: auto;
  margin: 0;
  overflow: auto;
  color: var(--text-primary);
}
.scope {
  padding: 7px 10px 9px;
  border-bottom: 1px solid var(--line);
  overflow-wrap: anywhere;
}
.scope small {
  display: block;
  color: var(--text-muted);
  font-size: 12px;
}
.export-options button {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 9px;
  padding: 10px;
  border-radius: 6px;
  text-align: left;
}
.export-options button:hover,
.export-options button:focus-visible {
  background: var(--primary-soft);
  color: var(--primary-strong);
}
.export-options svg {
  width: 16px;
  height: 16px;
  flex: none;
}
/* Exporting is desk work. On a phone it steps back to a quiet icon. */
@media (max-width: 1023px) {
  .excel-btn {
    border-color: var(--line-control);
    background: white;
    color: var(--text-primary);
  }
  .excel-btn > span:not(.busy) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .excel-btn > :last-child {
    display: none;
  }
}
</style>
