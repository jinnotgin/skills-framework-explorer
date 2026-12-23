import { markRaw } from 'vue';
import { defineStore } from 'pinia';

import { buildAnalysis, buildAnalysisFromRoleAnalyses } from '../lib/skills-framework/analysis';
import { preloadedDatasetRepository } from '../lib/skills-framework/preloadedRepository';
import type { AnalysisResults, CompareFilter, DetailState, NormalizedDataset, RoleKey, SkillKey } from '../lib/skills-framework/types';

interface ExplorerState {
  selectedRoleKeys: RoleKey[];
  analyzedRoleKeys: RoleKey[];
  activeRoleKey: RoleKey | null;
  /** The open role profile. Independent of the selection, so browsing never changes it. */
  profileResults: AnalysisResults | null;
  profileLoading: boolean;
  profileRequestId: number;
  analysisResults: AnalysisResults | null;
  isAnalysisLoading: boolean;
  roleSearchQuery: string;
  matrix: { width: number; compact: boolean; reverse: boolean; scope: string };
  trackFilters: string[];
  sectorFilters: string[];
  skillSectors: string[];
  skillScope: 'selected' | 'all';
  skillSearchQuery: string;
  matrixSearchQuery: string;
  compareFilter: CompareFilter;
  compareShowDescriptions: boolean;
  compareSelection: {
    role1: RoleKey | null;
    role2: RoleKey | null;
  };
  detail: DetailState;
  analysisRequestId: number;
}

function emptyDetailState(): DetailState {
  return {
    open: false,
    kind: null,
    skillKey: '',
    skillTitle: '',
    roleKey: null,
    role1Key: null,
    role2Key: null,
    focusedRoleKey: null,
  };
}

export const useExplorerStore = defineStore('explorer', {
  state: (): ExplorerState => ({
    selectedRoleKeys: [],
    analyzedRoleKeys: [],
    activeRoleKey: null,
    profileResults: null,
    profileLoading: false,
    profileRequestId: 0,
    analysisResults: null,
    isAnalysisLoading: false,
    roleSearchQuery: '',
    matrix: { width: 150, compact: true, reverse: false, scope: 'All variants' },
    trackFilters: [],
    sectorFilters: [],
    skillSectors: [],
    skillScope: 'selected',
    skillSearchQuery: '',
    matrixSearchQuery: '',
    compareFilter: 'all',
    compareShowDescriptions: false,
    compareSelection: {
      role1: null,
      role2: null,
    },
    detail: emptyDetailState(),
    analysisRequestId: 0,
  }),
  getters: {
    selectedRoleSet: (state) => new Set(state.selectedRoleKeys),
    hasSelection: (state) => state.selectedRoleKeys.length > 0,
    /** The Skills page lists the whole framework instead of the selected roles. */
    browsingAllSkills: (state) => !state.selectedRoleKeys.length || state.skillScope === 'all',
    hasAnalysis: (state) => Boolean(state.analysisResults),
  },
  actions: {
    resetForDatasetChange() {
      this.roleSearchQuery = '';
      this.skillSearchQuery = '';
      this.matrixSearchQuery = '';
      this.sectorFilters = [];
      this.skillSectors = [];
      this.skillScope = 'selected';
      this.trackFilters = [];
      this.compareFilter = 'all';
      this.matrix.scope = 'All variants';
      this.selectedRoleKeys = [];
      this.analyzedRoleKeys = [];
      this.closeRole();
      this.analysisResults = null;
      this.isAnalysisLoading = false;
      this.analysisRequestId += 1;
      this.compareSelection = { role1: null, role2: null };
      this.closeDetail();
    },
    /** Every change to the selected roles goes through here, so each page updates at once. */
    selectRoles(dataset: NormalizedDataset | null, roleKeys: RoleKey[]) {
      this.setSelection(roleKeys);
      return this.runAnalysis(dataset);
    },
    toggleRole(dataset: NormalizedDataset | null, roleKey: RoleKey) {
      const keys = this.selectedRoleKeys;
      return this.selectRoles(dataset, keys.includes(roleKey) ? keys.filter((key) => key !== roleKey) : [...keys, roleKey]);
    },
    setSelection(roleKeys: RoleKey[]) {
      this.selectedRoleKeys = Array.from(new Set(roleKeys));
    },
    setRoleSearchQuery(value: string) {
      this.roleSearchQuery = value;
    },
    setSkillSearchQuery(value: string) {
      this.skillSearchQuery = value;
    },
    setCompareFilter(value: CompareFilter) {
      this.compareFilter = value;
    },
    setCompareShowDescriptions(value: boolean) {
      this.compareShowDescriptions = value;
    },
    setCompareSelection(role1: RoleKey | null, role2: RoleKey | null) {
      this.compareSelection = { role1, role2 };
      if (this.analysisResults) {
        this.ensureCompareSelection();
      }
    },
    async runAnalysis(dataset: NormalizedDataset | null = null, roleKeys?: RoleKey[]) {
      const nextKeys = roleKeys ?? this.selectedRoleKeys;
      this.analyzedRoleKeys = [...nextKeys];
      if (!nextKeys.length) this.skillScope = 'selected';

      const requestId = this.analysisRequestId + 1;
      this.analysisRequestId = requestId;
      this.isAnalysisLoading = true;

      try {
        const nextResults =
          dataset || nextKeys.length === 0
            ? buildAnalysis(dataset, nextKeys)
            : buildAnalysisFromRoleAnalyses(await preloadedDatasetRepository.getRoleAnalyses(nextKeys));

        if (this.analysisRequestId !== requestId) {
          return;
        }

        this.analysisResults = nextResults ? markRaw(nextResults) : null;
        this.ensureCompareSelection();
        // The reader on an open role profile does not depend on the selection.
        if (!this.activeRoleKey || this.detail.roleKey !== this.activeRoleKey) this.closeDetail();
      } finally {
        if (this.analysisRequestId === requestId) {
          this.isAnalysisLoading = false;
        }
      }
    },
    async openRole(dataset: NormalizedDataset | null, roleKey: RoleKey) {
      if (this.activeRoleKey === roleKey && this.profileResults) return;
      if (this.activeRoleKey !== roleKey) this.closeDetail();
      const requestId = ++this.profileRequestId;
      this.activeRoleKey = roleKey;
      this.profileResults = null;
      this.profileLoading = true;
      try {
        const results = dataset
          ? buildAnalysis(dataset, [roleKey])
          : buildAnalysisFromRoleAnalyses(await preloadedDatasetRepository.getRoleAnalyses([roleKey]));
        if (this.profileRequestId === requestId) this.profileResults = results ? markRaw(results) : null;
      } catch (error) {
        // The profile page shows a retry when nothing loaded.
        console.error(error);
      } finally {
        if (this.profileRequestId === requestId) this.profileLoading = false;
      }
    },
    closeRole() {
      if (this.activeRoleKey && this.detail.roleKey === this.activeRoleKey) this.closeDetail();
      this.profileRequestId += 1;
      this.activeRoleKey = null;
      this.profileResults = null;
      this.profileLoading = false;
    },
    ensureCompareSelection() {
      const roleKeys = this.analysisResults?.roleKeys ?? [];
      if (roleKeys.length === 0) {
        this.compareSelection = { role1: null, role2: null };
        return;
      }

      let role1 = this.compareSelection.role1;
      let role2 = this.compareSelection.role2;

      if (!role1 || !roleKeys.includes(role1)) {
        role1 = roleKeys[0] ?? null;
      }

      if (!role2 || !roleKeys.includes(role2) || role1 === role2) {
        role2 = roleKeys.find((key) => key !== role1) ?? null;
      }

      this.compareSelection = { role1, role2 };
    },
    openRoleSkillDetail(skillKey: SkillKey, skillTitle: string, roleKey: RoleKey) {
      this.detail = {
        open: true,
        kind: 'role-skill',
        skillKey,
        skillTitle,
        roleKey,
        role1Key: null,
        role2Key: null,
        focusedRoleKey: null,
      };
    },
    openCompareSkillDetail(skillKey: SkillKey, skillTitle: string, role1Key: RoleKey, role2Key: RoleKey) {
      this.detail = {
        open: true,
        kind: 'compare-skill',
        skillKey,
        skillTitle,
        roleKey: null,
        role1Key,
        role2Key,
        focusedRoleKey: null,
      };
    },
    openSkillCentricDetail(skillKey: SkillKey, skillTitle: string, focusedRoleKey: RoleKey | null = null) {
      this.detail = {
        open: true,
        kind: 'skill-centric',
        skillKey,
        skillTitle,
        roleKey: null,
        role1Key: null,
        role2Key: null,
        focusedRoleKey,
      };
    },
    closeDetail() {
      this.detail = emptyDetailState();
    },
  },
});
