import { defineStore } from 'pinia';

interface UiState {
  isMobile: boolean;
  pickerOpen: boolean;
  /** The role list shows only the roles already selected. */
  selectedOnly: boolean;
  dataModalOpen: boolean;
  readerExpanded: boolean;
  skillOrder: string[];
  fileSectionExpanded: boolean;
  dragActive: boolean;
}

export const useUiStore = defineStore('ui', {
  state: (): UiState => ({
    isMobile: false,
    pickerOpen: false,
    selectedOnly: false,
    dataModalOpen: false,
    readerExpanded: false,
    skillOrder: [],
    fileSectionExpanded: false,
    dragActive: false,
  }),
  actions: {
    setIsMobile(value: boolean) {
      this.isMobile = value;
      if (value) this.readerExpanded = false;
    },
    openPicker(selectedOnly = false) {
      this.selectedOnly = selectedOnly;
      this.pickerOpen = true;
    },
    closePicker() {
      this.pickerOpen = false;
      this.selectedOnly = false;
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
