import { markRaw } from 'vue';
import { defineStore } from 'pinia';

import { buildAnalysisResultsFromSkillIndex, buildSkillsIndex, compareSkillEntries } from '../lib/skills-framework/analysis';
import { createPreloadedDatasetJson } from '../lib/skills-framework/parser';
import type { LoadProgress } from '../lib/skills-framework/loadProgress';
import { preloadedDatasetRepository } from '../lib/skills-framework/preloadedRepository';
import { parseWorkbookFilesInWorker } from '../lib/skills-framework/workbookUploadWorkerClient';
import type {
  AnalysisResults,
  DatasetSyncState,
  GlobalSkillAnalysis,
  ImportMode,
  NormalizedDataset,
  PreloadedDataSource,
  PreloadedDatasetMetadata,
  RoleKey,
  RoleSummary,
  SkillIndexRecord,
  WorkbookKind,
  WorkbookProcessingProgress,
  WorkbookStatus,
} from '../lib/skills-framework/types';

interface DatasetState {
  dataset: NormalizedDataset | null;
  importMode: ImportMode;
  isLoading: boolean;
  isGlobalSkillsLoading: boolean;
  syncState: DatasetSyncState;
  preloadProgress: LoadProgress | null;
  dataSource: PreloadedDataSource | null;
  generatedAt: string;
  workbookStatus: Record<WorkbookKind, WorkbookStatus>;
  uploadProgress: WorkbookProcessingProgress;
  error: string;
  uploadError: string;
  rolesCatalog: RoleSummary[];
  roleByKey: Record<RoleKey, RoleSummary>;
  sectorsCatalog: string[];
  globalSkillsIndex: Record<string, GlobalSkillAnalysis>;
  globalSkillKeys: string[];
  globalSkillsResultsCache: AnalysisResults | null;
}

function emptyWorkbookStatus(): Record<WorkbookKind, WorkbookStatus> {
  return {
    framework: { loaded: false, filename: '' },
    tscMap: { loaded: false, filename: '' },
    unique: { loaded: false, filename: '' },
  };
}

function preloadedWorkbookStatus(sources: PreloadedDatasetMetadata['sources'] = []): Record<WorkbookKind, WorkbookStatus> {
  const status = emptyWorkbookStatus();
  for (const kind of Object.keys(status) as WorkbookKind[]) {
    const version = sources.find((source) => source.kind === kind)?.version;
    status[kind] = { loaded: true, filename: version || 'Version unavailable' };
  }
  return status;
}

function buildRoleLookup(roles: RoleSummary[]) {
  const roleByKey: Record<RoleKey, RoleSummary> = {};
  for (const role of roles) {
    roleByKey[role.key] = role;
  }

  const sectors = Array.from(new Set(roles.map((role) => role.sector))).sort((left, right) => left.localeCompare(right));
  return { roleByKey, sectors };
}

function skillIndexToMap(skills: SkillIndexRecord[]) {
  const globalSkillsIndex: Record<string, GlobalSkillAnalysis> = {};
  for (const skill of skills) {
    globalSkillsIndex[skill.skillKey] = skill;
  }

  return {
    globalSkillsIndex,
    globalSkillKeys: [...skills].sort(compareSkillEntries).map((skill) => skill.skillKey),
  };
}

function buildCachedGlobalSkillsResults(skills: SkillIndexRecord[], roleKeys: RoleKey[]): AnalysisResults | null {
  return buildAnalysisResultsFromSkillIndex(skills, roleKeys);
}

export const useDatasetStore = defineStore('dataset', {
  state: (): DatasetState => ({
    dataset: null,
    importMode: 'none',
    isLoading: false,
    isGlobalSkillsLoading: false,
    syncState: 'idle',
    preloadProgress: null,
    dataSource: null,
    generatedAt: '',
    workbookStatus: emptyWorkbookStatus(),
    uploadProgress: { message: '', percent: null },
    error: '',
    uploadError: '',
    rolesCatalog: [],
    roleByKey: {},
    sectorsCatalog: [],
    globalSkillsIndex: {},
    globalSkillKeys: [],
    globalSkillsResultsCache: null,
  }),
  getters: {
    hasDataset: (state) => state.rolesCatalog.length > 0,
    roles: (state) => state.rolesCatalog,
    sectors: (state) => state.sectorsCatalog,
    loadedCount: (state) => Object.values(state.workbookStatus).filter((entry) => entry.loaded).length,
    isFullyLoaded(): boolean {
      return this.loadedCount === 3;
    },
    isPreloading: (state) => ['checking', 'downloading', 'rebuilding'].includes(state.syncState),
    preloadStatusMessage: (state) => {
      if (state.syncState === 'checking') {
        return 'Checking local cache before loading bundled data.';
      }
      if (state.syncState === 'downloading') {
        return 'Downloading bundled dataset.';
      }
      if (state.syncState === 'rebuilding') {
        return 'Rebuilding local IndexedDB cache.';
      }
      if (state.importMode === 'preloaded' && state.dataSource === 'fallback-memory') {
        return 'Using fallback memory mode because the local IndexedDB cache is unavailable.';
      }
      return '';
    },
    globalSkillsResults: (state): AnalysisResults | null => state.globalSkillsResultsCache,
  },
  actions: {
    clearGlobalSkillsCache() {
      this.globalSkillsIndex = {};
      this.globalSkillKeys = [];
      this.globalSkillsResultsCache = null;
    },
    cacheGlobalSkills(skills: SkillIndexRecord[]) {
      const { globalSkillsIndex, globalSkillKeys } = skillIndexToMap(skills);
      this.globalSkillsIndex = globalSkillsIndex;
      this.globalSkillKeys = globalSkillKeys;
      const results = buildCachedGlobalSkillsResults(
        skills,
        this.rolesCatalog.map((role) => role.key),
      );
      this.globalSkillsResultsCache = results ? markRaw(results) : null;
    },
    setRoleCatalog(roles: RoleSummary[]) {
      this.rolesCatalog = roles;
      const { roleByKey, sectors } = buildRoleLookup(roles);
      this.roleByKey = roleByKey;
      this.sectorsCatalog = sectors;

      if (this.globalSkillKeys.length) {
        const skills = this.globalSkillKeys.map((skillKey) => this.globalSkillsIndex[skillKey]).filter(Boolean);
        const results = buildCachedGlobalSkillsResults(
          skills,
          this.rolesCatalog.map((role) => role.key),
        );
        this.globalSkillsResultsCache = results ? markRaw(results) : null;
      }
    },
    setDataset(dataset: NormalizedDataset | null, mode: ImportMode, workbookStatus?: Record<WorkbookKind, WorkbookStatus>) {
      this.dataset = dataset ? markRaw(dataset) : null;
      this.importMode = mode;
      this.workbookStatus = workbookStatus ?? emptyWorkbookStatus();
      this.error = '';
      this.clearGlobalSkillsCache();

      if (!dataset) {
        this.generatedAt = '';
        this.dataSource = null;
        this.setRoleCatalog([]);
        return;
      }

      this.generatedAt = dataset.generatedAt ?? '';
      this.dataSource = null;
      this.syncState = 'ready';
      this.setRoleCatalog(dataset.roles);
    },
    async preload() {
      this.error = '';
      this.dataset = null;
      this.importMode = 'preloaded';
      this.dataSource = null;
      this.generatedAt = '';
      this.workbookStatus = emptyWorkbookStatus();
      this.clearGlobalSkillsCache();
      this.setRoleCatalog([]);
      this.syncState = 'checking';
      this.preloadProgress = null;

      preloadedDatasetRepository.setStatusListener(
        (status) => {
          this.syncState = status;
        },
        (progress) => {
          this.preloadProgress = progress;
        },
      );

      try {
        const manifest = await preloadedDatasetRepository.syncPreloadedDataset();
        const [meta, roles] = await Promise.all([
          preloadedDatasetRepository.getDatasetMeta(),
          preloadedDatasetRepository.getRolesCatalog(),
        ]);

        this.importMode = 'preloaded';
        this.dataSource = meta?.source ?? 'indexeddb';
        this.generatedAt = meta?.generatedAt ?? '';
        this.workbookStatus = preloadedWorkbookStatus(manifest?.generatedAt === this.generatedAt ? manifest.sources : undefined);
        this.setRoleCatalog(roles);
        this.syncState = 'ready';

        return roles.length ? roles : null;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'Failed to load preloaded data';
        this.syncState = 'error';
        return null;
      } finally {
        preloadedDatasetRepository.setStatusListener(undefined);
      }
    },
    async loadFromFiles(files: File[]) {
      this.isLoading = true;
      this.uploadError = '';
      this.uploadProgress = { message: 'Starting workbook processing.', percent: 0 };

      try {
        const { dataset, workbookStatus } = await parseWorkbookFilesInWorker(files, (progress) => {
          this.uploadProgress = progress;
        });
        this.setDataset(dataset, 'upload', workbookStatus);
        return dataset;
      } catch (error) {
        this.uploadError = error instanceof Error ? error.message : 'Failed to parse uploaded workbooks';
        return null;
      } finally {
        this.isLoading = false;
        this.uploadProgress = { message: '', percent: null };
      }
    },
    async ensureGlobalSkillsLoaded(force = false) {
      if (!force && this.globalSkillKeys.length) {
        return this.globalSkillsResults;
      }

      this.isGlobalSkillsLoading = true;

      try {
        if (this.importMode === 'upload' && this.dataset) {
          const results = buildSkillsIndex(this.dataset);
          if (!results) {
            this.clearGlobalSkillsCache();
            return null;
          }

          const skills = results.uniqueSkillKeys.map((skillKey) => results.uniqueSkills[skillKey]);
          this.cacheGlobalSkills(skills);
          return this.globalSkillsResults;
        }

        if (this.importMode !== 'preloaded') {
          this.clearGlobalSkillsCache();
          return null;
        }

        const skills = await preloadedDatasetRepository.getGlobalSkillsIndex();
        this.cacheGlobalSkills(skills);
        return this.globalSkillsResults;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'Failed to load skill index';
        return null;
      } finally {
        this.isGlobalSkillsLoading = false;
      }
    },
    exportUploadedDatasetJson() {
      if (this.importMode !== 'upload' || !this.dataset) {
        return null;
      }

      return createPreloadedDatasetJson(this.dataset);
    },
  },
});
