<template>
  <span
    role="separator"
    tabindex="0"
    aria-orientation="vertical"
    :aria-label="label"
    :aria-valuenow="Math.round(value)"
    :aria-valuemin="min"
    :aria-valuemax="max"
    class="resize-grip"
    :class="{ left, dragging: start !== null }"
    @pointerdown.stop="begin"
    @pointermove="move"
    @lostpointercapture="start = null"
    @keydown.left.prevent.stop="step($event, -16)"
    @keydown.right.prevent.stop="step($event, 16)"
    @dblclick.stop="$emit('reset')"
    title="Drag or use arrow keys to resize. Double-click to reset."
  />
</template>
<script setup lang="ts">
import { ref } from 'vue';
const props = defineProps<{ label: string; value: number; min: number; max: number; left?: boolean }>();
const emit = defineEmits<{ resize: [width: number]; reset: [] }>();
const start = ref<{ x: number; width: number } | null>(null);
function begin(e: PointerEvent) {
  if (e.button !== 0) return;
  const grip = e.currentTarget as HTMLElement;
  grip.setPointerCapture(e.pointerId);
  start.value = { x: e.clientX, width: grip.parentElement!.getBoundingClientRect().width };
}
function step(event: KeyboardEvent, delta: number) {
  const parent = (event.currentTarget as HTMLElement).parentElement!;
  adjust(parent.getBoundingClientRect().width || props.value, delta);
}
function adjust(width: number, delta: number) {
  emit('resize', Math.round(Math.max(props.min, Math.min(props.max, width + (props.left ? -delta : delta)))));
}
function move(e: PointerEvent) {
  if (start.value) adjust(start.value.width, e.clientX - start.value.x);
}
</script>
<style scoped>
.resize-grip {
  position: absolute;
  inset: 0 -4px 0 auto;
  width: 10px;
  cursor: col-resize;
  touch-action: none;
  user-select: none;
  z-index: 12;
}
.resize-grip.left {
  left: -5px;
  right: auto;
}
.resize-grip::before {
  content: '';
  display: block;
  width: 2px;
  margin: 10px auto;
  height: calc(100% - 20px);
  background: var(--line-control);
}
aside > .left::before {
  margin: 0 auto;
  height: 100%;
  background: transparent;
}
.resize-grip:hover::before,
.resize-grip.dragging::before,
.resize-grip:focus-visible::before {
  background: var(--primary);
}
</style>
