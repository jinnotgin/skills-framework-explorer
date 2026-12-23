<template>
  <dialog ref="dialog" class="role-picker" aria-labelledby="role-picker-title" @close="ui.closePicker()" @click.self="ui.closePicker()">
    <div v-if="ui.pickerOpen" class="sheet">
      <header>
        <h2 id="role-picker-title">Select roles</h2>
        <button class="icon-btn" aria-label="Close role picker" @click="ui.closePicker()"><X :size="16" /></button>
      </header>
      <RoleFinder picker />
      <footer>
        <button v-if="store.hasSelection && !ui.selectedOnly" class="link" @click="ui.selectedOnly = true">{{ count }} selected</button>
        <span v-else>{{ count }} selected</span>
        <button class="excel-btn" @click="ui.closePicker()">Done</button>
      </footer>
    </div>
  </dialog>
</template>
<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { X } from 'lucide-vue-next';

import { useExplorerStore } from '../../stores/explorer';
import { useUiStore } from '../../stores/ui';
import RoleFinder from './RoleFinder.vue';

const ui = useUiStore();
const store = useExplorerStore();
const dialog = ref<HTMLDialogElement>();
const count = computed(() => store.selectedRoleKeys.length + (store.selectedRoleKeys.length === 1 ? ' role' : ' roles'));

watch(
  () => ui.pickerOpen,
  async (open) => {
    if (!open) return dialog.value?.close();
    dialog.value?.showModal();
    await nextTick();
    // A phone keyboard would cover the list before anyone chose to type.
    if (!ui.isMobile) dialog.value?.querySelector<HTMLInputElement>('[data-search]')?.focus();
  },
  { flush: 'post' },
);
</script>
<style scoped>
.role-picker {
  width: min(1080px, calc(100vw - 48px));
  max-width: none;
  height: min(820px, calc(100dvh - 48px));
  max-height: none;
  margin: auto;
  padding: 0;
  overflow: hidden;
  border-radius: 14px;
  background: var(--bg-app);
  color: inherit;
}
.role-picker::backdrop {
  background: var(--overlay-scrim);
}
.sheet {
  display: flex;
  flex-direction: column;
  height: 100%;
  gap: 14px;
  padding: 16px 20px 0;
}
header,
footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
h2 {
  font-size: 19px;
  font-weight: 670;
  letter-spacing: -0.5px;
}
footer {
  margin: 0 -20px;
  padding: 10px 20px;
  border-top: 1px solid var(--border-default);
  background: white;
}
footer .excel-btn {
  min-height: 36px;
  padding: 0 20px;
}
@media (max-width: 1023px) {
  .role-picker {
    width: 100vw;
    height: 100dvh;
    border-radius: 0;
  }
  .sheet {
    gap: 10px;
    padding: calc(10px + var(--safe-top)) calc(10px + var(--safe-right)) 0 calc(10px + var(--safe-left));
  }
  footer {
    margin: 0 -10px;
    padding: 10px 14px calc(10px + var(--safe-bottom));
  }
  footer .excel-btn {
    min-height: 44px;
  }
}
</style>
