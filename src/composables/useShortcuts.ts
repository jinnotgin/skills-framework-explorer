import { onBeforeUnmount, onMounted } from 'vue';

import { useExplorerStore } from '../stores/explorer';
import { useUiStore } from '../stores/ui';

/** `/` focuses the search of the current page. Escape steps out of the skill reader. */
export function useShortcuts() {
  const ui = useUiStore();
  const store = useExplorerStore();

  function onKeydown(event: KeyboardEvent) {
    const dialog = document.querySelector('dialog[open]');
    if (event.key === 'Escape' && !dialog) {
      if (ui.readerExpanded) ui.setReaderExpanded(false);
      else if (store.detail.open) store.closeDetail();
    }
    if (event.key !== '/' || ui.readerExpanded) return;
    if ((event.target as HTMLElement).closest('input:not([type=checkbox]),select,textarea,[contenteditable]')) return;
    const search = Array.from((dialog ?? document).querySelectorAll<HTMLElement>('[data-search]')).find((el) => el.offsetParent);
    if (!search) return;
    event.preventDefault();
    search.focus();
  }

  onMounted(() => window.addEventListener('keydown', onKeydown));
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));
}
