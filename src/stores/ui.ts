import { defineStore } from 'pinia';

interface UiState {
  isMobile: boolean;
  sidebarOpen: boolean;
  dataModalOpen: boolean;
  readerExpanded: boolean;
  skillOrder: string[];
  fileSectionExpanded: boolean;
  dragActive: boolean;
}

export const useUiStore = defineStore('ui', {
  state: (): UiState => ({
    isMobile: false,
    sidebarOpen: true,
    dataModalOpen: false,
    readerExpanded: false,
    skillOrder: [],
    fileSectionExpanded: false,
    dragActive: false,
  }),
  actions: {
    setIsMobile(value: boolean) {
      if (value !== this.isMobile) this.sidebarOpen = !value;
      this.isMobile = value;
      if (value) this.readerExpanded = false;
    },
    setSidebarOpen(value: boolean) {
      this.sidebarOpen = value;
    },
    setDataModalOpen(value: boolean) {
      this.dataModalOpen = value;
    },
    setReaderExpanded(value: boolean) {
      this.readerExpanded = value;
    },
    setFileSectionExpanded(value: boolean) {
      this.fileSectionExpanded = value;
    },
    setDragActive(value: boolean) {
      this.dragActive = value;
    },
  },
});
