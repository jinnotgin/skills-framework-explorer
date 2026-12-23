import { nextTick, onBeforeUnmount, watch } from 'vue';
import { useExplorerStore } from '../stores/explorer';
import { useUiStore } from '../stores/ui';
import { useReaderResults } from './useReaderResults';

// Each result view owns its filtered order. Move within a matrix column when
// opened from a role cell, or across all visible skills from the title column.
export function useReaderRows(keys: () => string[]) {
  const ui = useUiStore();
  const store = useExplorerStore();
  const results = useReaderResults();
  watch(keys, order => { ui.skillOrder = order; }, { immediate: true });
  onBeforeUnmount(() => { ui.skillOrder = []; });

  watch(() => store.detail, async (current, previous) => {
    const destination = current.open ? current : previous;
    if (!destination?.open) return;
    await nextTick();
    const target = Array.from(document.querySelectorAll<HTMLElement>('[data-reader-key]')).find(el =>
      el.dataset.readerKey === destination.skillKey &&
      (!el.dataset.readerRole || el.dataset.readerRole === (destination.roleKey ?? "title"))
    );
    if (!target) return;
    if (!current.open) target.focus({ preventScroll: true });
    if (!current.open || (!ui.readerExpanded && !ui.isMobile)) target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, { flush: 'post', immediate: true });

  function moveRow(event: KeyboardEvent, key: string, open: (key: string, title: string) => void) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const index = ui.skillOrder.indexOf(key);
    const next = results.value?.uniqueSkills[ui.skillOrder[index + (event.key === 'ArrowUp' ? -1 : 1)]];
    if (!next || index < 0) return;
    open(next.skillKey, next.title);
    void nextTick(() => {
      const row = Array.from(document.querySelectorAll<HTMLElement>('[data-reader-key]')).find(el => el.dataset.readerKey === next.skillKey);
      row?.focus({ preventScroll: true });
    });
  }
  return moveRow;
}
