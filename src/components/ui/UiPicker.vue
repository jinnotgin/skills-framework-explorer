<template>
  <div ref="root" class="picker" @keydown.esc="escape" @focusout="leave">
    <button
      ref="trigger"
      type="button"
      :class="$slots.trigger ? 'custom' : ['field trigger', { filled: multiple && chosen.length }]"
      :aria-label="label + (summary ? ': ' + summary : '')"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :title="$slots.trigger ? undefined : summary"
      @click="open ? close() : show()"
      @keydown.down.prevent="show"
    >
      <slot name="trigger">
        <span class="value">{{ multiple ? label : summary }}</span>
        <b v-if="multiple && chosen.length">{{ chosen.length }}</b>
        <ChevronDown :size="15" />
      </slot>
    </button>

    <!-- A popover sits in the top layer, so no scroll area or dialog can clip it. -->
    <div v-if="open" ref="panel" popover="manual" class="panel" :style="place">
      <label v-if="searchable" class="search">
        <Search :size="15" />
        <input
          ref="input"
          v-model="query"
          type="search"
          role="combobox"
          autocomplete="off"
          aria-expanded="true"
          aria-autocomplete="list"
          :aria-controls="id"
          :aria-activedescendant="activeId"
          :aria-label="'Search ' + label.toLowerCase()"
          :placeholder="'Search ' + label.toLowerCase()"
          @keydown="onKey"
        />
      </label>
      <div v-if="multiple" class="tools">
        <span aria-live="polite">{{ chosen.length ? chosen.length + ' selected' : visible.length + (query.trim() ? ' found' : ' available') }}</span>
        <button v-if="query.trim() && addable.length > 1" type="button" class="link" @click="set([...chosen, ...addable])">Select {{ addable.length === visible.length ? 'all' : 'the other' }} {{ addable.length }}</button>
        <button v-if="chosen.length" type="button" class="link" @click="set([])">Clear</button>
      </div>
      <ul
        :id="id"
        ref="list"
        role="listbox"
        :aria-label="label"
        :aria-multiselectable="multiple || undefined"
        :tabindex="searchable ? undefined : 0"
        :aria-activedescendant="searchable ? undefined : activeId"
        @keydown="onKey"
      >
        <li
          v-for="(option, i) in visible"
          :id="id + '-' + i"
          :key="option.value"
          role="option"
          :aria-selected="chosen.includes(option.value)"
          :class="{ active: i === active }"
          @pointermove="active = i"
          @mousedown.prevent
          @click="pick(option.value)"
        >
          <span class="mark" :class="{ box: multiple }"><Check v-if="chosen.includes(option.value)" :size="13" :stroke-width="3" /></span>
          <span class="text">{{ option.label ?? option.value }}<small v-if="option.hint">{{ option.hint }}</small></span>
          <span v-if="option.count !== undefined" class="amount">{{ option.count.toLocaleString() }}</span>
        </li>
      </ul>
      <p v-if="!visible.length" role="status">No matches{{ query.trim() ? ' for “' + query.trim() + '”' : '' }}</p>
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue';
import { Check, ChevronDown, Search } from 'lucide-vue-next';

export interface PickerOption {
  value: string;
  label?: string;
  hint?: string;
  count?: number;
}

// A list of strings makes it multi-select. A single string closes on choosing.
const props = defineProps<{ modelValue: string | string[]; options: PickerOption[]; label: string }>();
const emit = defineEmits<{ 'update:modelValue': [value: any] }>();

const id = useId();
const open = ref(false);
const query = ref('');
const active = ref(0);
const place = ref<Record<string, string>>({});
const pinned = ref<string[]>([]);
const root = ref<HTMLElement>();
const trigger = ref<HTMLButtonElement>();
const panel = ref<HTMLElement>();
const input = ref<HTMLInputElement>();
const list = ref<HTMLElement>();

const multiple = computed(() => Array.isArray(props.modelValue));
const chosen = computed(() => (Array.isArray(props.modelValue) ? props.modelValue : [props.modelValue]));
const searchable = computed(() => multiple.value || props.options.length > 9);
const summary = computed(() => chosen.value.map((value) => props.options.find((o) => o.value === value)?.label ?? value).join(', '));
const visible = computed(() => {
  const text = query.value.trim().toLowerCase();
  if (!text) {
    // What was ticked on opening comes first. The order then holds still while ticking.
    const first = new Set(pinned.value);
    return first.size ? [...props.options.filter((o) => first.has(o.value)), ...props.options.filter((o) => !first.has(o.value))] : props.options;
  }
  const words = text.split(/\s+/);
  const name = (o: PickerOption) => (o.label ?? o.value).toLowerCase();
  const rank = (o: PickerOption) => (name(o).startsWith(text) ? 0 : words.every((w) => name(o).includes(w)) ? 1 : 2);
  return props.options
    .filter((o) => words.every((word) => (name(o) + ' ' + (o.hint ?? '').toLowerCase()).includes(word)))
    .sort((a, b) => rank(a) - rank(b));
});
const addable = computed(() => visible.value.map((o) => o.value).filter((value) => !chosen.value.includes(value)));
const activeId = computed(() => (visible.value[active.value] ? id + '-' + active.value : undefined));

function set(value: string[]) {
  emit('update:modelValue', value);
}
function pick(value: string) {
  if (multiple.value) return set(chosen.value.includes(value) ? chosen.value.filter((v) => v !== value) : [...chosen.value, value]);
  emit('update:modelValue', value);
  close();
}
function go(index: number) {
  active.value = Math.max(0, Math.min(visible.value.length - 1, index));
  void nextTick(() => list.value?.children[active.value]?.scrollIntoView?.({ block: 'nearest' }));
}
function onKey(event: KeyboardEvent) {
  const steps: Record<string, number> = { ArrowDown: active.value + 1, ArrowUp: active.value - 1, PageDown: active.value + 8, PageUp: active.value - 8 };
  if (!searchable.value) Object.assign(steps, { Home: 0, End: visible.value.length - 1 });
  if (event.isComposing) return;
  if (event.key in steps) go(steps[event.key]);
  else if (event.key === 'Enter' || (event.key === ' ' && !searchable.value)) {
    const option = visible.value[active.value];
    if (option) pick(option.value);
  } else return;
  event.preventDefault();
}

function position() {
  if (!trigger.value) return;
  const box = trigger.value.getBoundingClientRect();
  // Scrolled out of sight: a floating list with no visible owner is only in the way.
  if (box.bottom < 0 || box.top > window.innerHeight) return void (open.value = false);
  const gap = 10;
  const room = window.innerWidth - gap * 2;
  const width = room < 480 && searchable.value ? room : Math.min(room, Math.max(box.width, searchable.value || props.options.some((o) => o.hint) ? 360 : 210));
  const below = window.innerHeight - box.bottom - gap - 6;
  const above = box.top - gap - 6;
  const up = below < 260 && above > below;
  place.value = {
    width: width + 'px',
    // Line up with the left edge, or the right one where the list would run off the page.
    left: Math.max(gap, box.left + width > window.innerWidth - gap ? box.right - width : box.left) + 'px',
    maxHeight: Math.min(440, up ? above : below) + 'px',
    ...(up ? { bottom: window.innerHeight - box.top + 6 + 'px' } : { top: box.bottom + 6 + 'px' }),
  };
}
function onScroll(event: Event) {
  if (!panel.value?.contains(event.target as Node)) position();
}
function outside(event: Event) {
  if (!root.value?.contains(event.target as Node)) open.value = false;
}
function listen(on: boolean) {
  const change = on ? 'addEventListener' : 'removeEventListener';
  document[change]('pointerdown', outside);
  document[change]('scroll', onScroll, true);
  window[change]('resize', position);
}

async function show() {
  if (open.value) return;
  query.value = '';
  pinned.value = multiple.value ? [...chosen.value] : [];
  open.value = true;
  position();
  await nextTick();
  panel.value?.showPopover?.();
  // A phone keyboard would cover the list before anyone chose to type.
  if (searchable.value && window.matchMedia?.('(pointer: coarse)').matches) panel.value?.focus();
  else (input.value ?? list.value)?.focus({ preventScroll: true });
  go(multiple.value ? 0 : visible.value.findIndex((o) => o.value === chosen.value[0]));
}
function close() {
  open.value = false;
  trigger.value?.focus();
}
function escape(event: KeyboardEvent) {
  if (!open.value) return;
  // Keep the dialog or reader behind it open.
  event.preventDefault();
  event.stopPropagation();
  close();
}
function leave(event: FocusEvent) {
  if (event.relatedTarget && !root.value?.contains(event.relatedTarget as Node)) open.value = false;
}

watch(open, listen);
watch(query, () => go(0));
onBeforeUnmount(() => listen(false));
</script>
<style scoped>
.picker {
  position: relative;
  min-width: 0;
}
.trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 100%;
  min-height: 35px;
  text-align: left;
}
.trigger:hover,
.trigger[aria-expanded='true'] {
  border-color: var(--primary);
}
.trigger.filled {
  background: var(--primary-soft);
  color: var(--primary-strong);
  font-weight: 570;
}
.trigger svg {
  flex: none;
  color: var(--text-muted);
}
.value {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
b {
  min-width: 18px;
  padding: 0 5px;
  border-radius: 9px;
  background: var(--primary);
  color: white;
  font-size: 11px;
  line-height: 18px;
  text-align: center;
}
.custom {
  width: 100%;
  height: 100%;
  border-radius: 8px;
  text-align: left;
}
.panel {
  position: fixed;
  inset: auto;
  margin: 0;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--border-default);
  border-radius: 11px;
  background: white;
  color: var(--text-primary);
  font-size: 12.5px;
  font-weight: 400;
  box-shadow: 0 12px 36px #1b203526;
}
.panel:popover-open {
  display: flex;
  flex-direction: column;
}
.search {
  position: relative;
  flex: none;
  border-bottom: 1px solid var(--border-default);
}
.search svg {
  position: absolute;
  left: 14px;
  top: 14px;
  color: var(--text-muted);
}
.search input {
  width: 100%;
  height: 43px;
  padding: 0 12px 0 38px;
  background: none;
  font-size: 13px;
}
/* The list shows where the keyboard is, and the icon marks the field. */
:is(.search input, ul):focus-visible {
  outline: none !important;
}
.search:focus-within svg {
  color: var(--primary);
}
.tools {
  display: flex;
  flex: none;
  align-items: center;
  gap: 14px;
  min-height: 34px;
  padding: 0 14px;
  color: var(--text-muted);
  font-size: 12px;
}
.tools span {
  flex: 1;
}
ul {
  flex: 1;
  min-height: 0;
  padding: 5px;
  overflow-y: auto;
  overscroll-behavior: contain;
  outline: none;
}
.tools + ul {
  padding-top: 0;
}
li {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 34px;
  padding: 5px 9px;
  border-radius: 7px;
  line-height: 1.35;
  cursor: pointer;
}
li.active {
  background: #f1effb;
}
li[aria-selected='true'] {
  color: var(--primary-strong);
  font-weight: 570;
}
.mark {
  display: grid;
  flex: none;
  place-items: center;
  width: 16px;
  height: 16px;
}
.mark.box {
  border: 1.5px solid #b9bccb;
  border-radius: 4px;
}
[aria-selected='true'] .mark.box {
  border-color: var(--primary);
  background: var(--primary);
  color: white;
}
.text {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
small {
  display: block;
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 400;
}
.amount {
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}
p {
  padding: 10px 14px 18px;
  color: var(--text-muted);
}
@media (max-width: 1023px) {
  li {
    min-height: 44px;
  }
  .tools {
    min-height: 42px;
  }
  .search input {
    font-size: 16px;
  }
}
</style>
