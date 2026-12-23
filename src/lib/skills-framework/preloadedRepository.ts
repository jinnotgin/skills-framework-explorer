import Dexie, { type Table } from 'dexie';

import { compareSkillEntries } from './analysis';
import { compareRoles, loadModels, type PreloadedReadModels } from './preloadedModels';
import type { LoadProgressListener } from './loadProgress';
import { loadPreloadedDatasetMetadata } from './parser';
import type {
  DatasetMetaRecord,
  DatasetMetaSnapshot,
  DatasetSyncState,
  PreloadedDatasetMetadata,
  PreloadedDataSource,
  RoleAnalysisRecord,
  RoleCatalogRecord,
  RoleCwfRecord,
  RoleKey,
  RoleSummary,
  SkillIndexRecord,
} from './types';

export const PRELOADED_DB_NAME = 'sfe_data';
export const PRELOADED_SCHEMA_VERSION = 6;
export const PRELOADED_STORE_PREFIX = 'sfe';

const APP_NAME = 'skills-framework-explorer';
const META_RECORD_ID = 'current';

const STORES = {
  meta: `${PRELOADED_STORE_PREFIX}_meta`,
  roles: `${PRELOADED_STORE_PREFIX}_roles`,
  roleCwf: `${PRELOADED_STORE_PREFIX}_role_cwf`,
  roleAnalysis: `${PRELOADED_STORE_PREFIX}_role_analysis`,
  skillIndex: `${PRELOADED_STORE_PREFIX}_skill_index`,
} as const;

interface FallbackCache {
  meta: DatasetMetaSnapshot;
  roles: RoleCatalogRecord[];
  roleAnalysesByKey: Map<RoleKey, RoleAnalysisRecord>;
  skillIndex: SkillIndexRecord[];
  skillIndexByKey: Map<string, SkillIndexRecord>;
}

class PreloadedDatasetDatabase extends Dexie {
  meta!: Table<DatasetMetaRecord, string>;
  roles!: Table<RoleCatalogRecord, string>;
  roleCwf!: Table<RoleCwfRecord, string>;
  roleAnalysis!: Table<RoleAnalysisRecord, string>;
  skillIndex!: Table<SkillIndexRecord, string>;

  constructor() {
    super(PRELOADED_DB_NAME);
    this.version(PRELOADED_SCHEMA_VERSION).stores({
      [STORES.meta]: 'id, generatedAt',
      [STORES.roles]: '&roleKey, sector, role, track',
      [STORES.roleCwf]: '&roleKey',
      [STORES.roleAnalysis]: '&roleKey',
      [STORES.skillIndex]: '&skillKey, title',
    });

    this.meta = this.table(STORES.meta);
    this.roles = this.table(STORES.roles);
    this.roleCwf = this.table(STORES.roleCwf);
    this.roleAnalysis = this.table(STORES.roleAnalysis);
    this.skillIndex = this.table(STORES.skillIndex);
  }
}

function toRoleSummary(record: RoleCatalogRecord): RoleSummary {
  return {
    key: record.roleKey,
    role: record.role,
    sector: record.sector,
    track: record.track,
    description: record.description,
    performance: record.performance,
  };
}

async function loadDatasetForRebuild(
  metadata: PreloadedDatasetMetadata | null,
  report?: LoadProgressListener,
): Promise<PreloadedReadModels> {
  const url = import.meta.env.BASE_URL + 'data/skills-framework-data.json.zip';
  if (typeof Worker === 'undefined') return loadModels(metadata, url, report);

  try {
    const worker = new Worker(new URL('./preloadWorker.ts', import.meta.url), { type: 'module' });
    try {
      return await new Promise<PreloadedReadModels>((resolve, reject) => {
        worker.onmessage = ({ data }) => {
          if (data.progress) report?.(data.progress);
          else if (data.error) reject(new Error(data.error));
          else resolve(data.models);
        };
        worker.onerror = reject;
        worker.onmessageerror = reject;
        worker.postMessage({ metadata, url });
      });
    } finally {
      worker.terminate();
    }
  } catch {
    return loadModels(metadata, url, report);
  }
}

function createDatasetMetaRecord(generatedAt: string): DatasetMetaRecord {
  return {
    id: META_RECORD_ID,
    app: APP_NAME,
    schemaVersion: PRELOADED_SCHEMA_VERSION,
    generatedAt,
    source: 'preloaded',
    rebuiltAt: new Date().toISOString(),
  };
}

export class PreloadedDatasetRepository {
  private db: PreloadedDatasetDatabase | null = null;
  private source: PreloadedDataSource | null = null;
  private fallbackCache: FallbackCache | null = null;
  private statusListener?: (status: DatasetSyncState) => void;
  private progressListener?: LoadProgressListener;

  setStatusListener(listener?: (status: DatasetSyncState) => void, progress?: LoadProgressListener) {
    this.statusListener = listener;
    this.progressListener = progress;
  }

  private emitStatus(status: DatasetSyncState) {
    this.statusListener?.(status);
  }

  private async openDatabase(): Promise<PreloadedDatasetDatabase> {
    if (!this.db) {
      this.db = new PreloadedDatasetDatabase();
    }

    await this.db.open();
    return this.db;
  }

  private async hasHealthyCache(db: PreloadedDatasetDatabase, expectedGeneratedAt?: string): Promise<boolean> {
    const [meta, roleCount, roleCwfCount, roleAnalysisCount, skillIndexCount] = await Promise.all([
      db.meta.get(META_RECORD_ID),
      db.roles.count(),
      db.roleCwf.count(),
      db.roleAnalysis.count(),
      db.skillIndex.count(),
    ]);

    if (!meta || meta.app !== APP_NAME || meta.schemaVersion !== PRELOADED_SCHEMA_VERSION) {
      return false;
    }

    if (expectedGeneratedAt && meta.generatedAt !== expectedGeneratedAt) {
      return false;
    }

    return roleCount > 0 && roleCwfCount === roleCount && roleAnalysisCount === roleCount && skillIndexCount > 0;
  }

  private async rebuildDatabase(db: PreloadedDatasetDatabase, models: PreloadedReadModels): Promise<void> {
    const meta = createDatasetMetaRecord(models.generatedAt);

    await db.transaction('rw', [db.meta, db.roles, db.roleCwf, db.roleAnalysis, db.skillIndex], async () => {
      await Promise.all([
        db.meta.clear(),
        db.roles.clear(),
        db.roleCwf.clear(),
        db.roleAnalysis.clear(),
        db.skillIndex.clear(),
      ]);

      await db.meta.put(meta);
      const total = models.roles.length + models.roleCwf.length + models.roleAnalysis.length + models.skillIndex.length;
      let written = 0;
      const save = async <T>(table: Table<T, string>, records: T[]) => {
        for (let start = 0; start < records.length; start += 200) {
          const batch = records.slice(start, start + 200);
          await table.bulkPut(batch);
          written += batch.length;
          this.progressListener?.({ phase: 'save', fraction: written / total });
        }
      };
      await save(db.roles, models.roles);
      await save(db.roleCwf, models.roleCwf);
      await save(db.roleAnalysis, models.roleAnalysis);
      await save(db.skillIndex, models.skillIndex);
    });
  }

  private activateIndexedDb(generatedAt: string) {
    this.source = 'indexeddb';
    this.fallbackCache = null;
  }

  private activateFallback(models: PreloadedReadModels) {
    this.source = 'fallback-memory';
    this.fallbackCache = {
      meta: {
        generatedAt: models.generatedAt,
        source: 'fallback-memory',
      },
      roles: models.roles,
      roleAnalysesByKey: new Map(models.roleAnalysis.map((role) => [role.roleKey, role])),
      skillIndex: [...models.skillIndex],
      skillIndexByKey: new Map(models.skillIndex.map((skill) => [skill.skillKey, skill])),
    };
  }

  async syncPreloadedDataset(): Promise<PreloadedDatasetMetadata | null> {
    this.emitStatus('checking');
    const metadata = await loadPreloadedDatasetMetadata().catch(() => null);

    try {
      const db = await this.openDatabase();
      const healthyCache = await this.hasHealthyCache(db, metadata?.generatedAt);

      if (!healthyCache) {
        this.emitStatus('downloading');
        const models = await loadDatasetForRebuild(metadata, this.progressListener);
        if (!models.generatedAt) {
          models.generatedAt = metadata?.generatedAt || '';
        }
        this.emitStatus('rebuilding');
        this.progressListener?.({ phase: 'save', fraction: 0 });
        await this.rebuildDatabase(db, models);
      }

      const currentMeta = await db.meta.get(META_RECORD_ID);
      if (!currentMeta) {
        throw new Error('Missing preloaded dataset metadata');
      }

      this.activateIndexedDb(currentMeta.generatedAt);
      this.emitStatus('ready');
    } catch (error) {
      this.emitStatus('downloading');
      const models = await loadDatasetForRebuild(metadata, this.progressListener);
      if (!models.generatedAt) {
        models.generatedAt = metadata?.generatedAt || '';
      }
      this.activateFallback(models);

      if (error instanceof Error) {
        console.warn(`IndexedDB cache unavailable, using fallback memory mode: ${error.message}`);
      }

      this.emitStatus('ready');
    }
    return metadata;
  }

  async getDatasetMeta(): Promise<DatasetMetaSnapshot | null> {
    if (this.source === 'fallback-memory') {
      return this.fallbackCache?.meta ?? null;
    }

    const db = await this.openDatabase();
    const meta = await db.meta.get(META_RECORD_ID);
    if (!meta) {
      return null;
    }

    return {
      generatedAt: meta.generatedAt,
      source: 'indexeddb',
    };
  }

  async getRolesCatalog(): Promise<RoleSummary[]> {
    if (this.source === 'fallback-memory') {
      return [...(this.fallbackCache?.roles ?? [])].sort(compareRoles).map(toRoleSummary);
    }

    const db = await this.openDatabase();
    const roles = await db.roles.toArray();
    return [...roles].sort(compareRoles).map(toRoleSummary);
  }

  async getRoleAnalyses(roleKeys: RoleKey[]): Promise<RoleAnalysisRecord[]> {
    if (!roleKeys.length) {
      return [];
    }

    if (this.source === 'fallback-memory') {
      return roleKeys
        .map((roleKey) => this.fallbackCache?.roleAnalysesByKey.get(roleKey) ?? null)
        .filter((role): role is RoleAnalysisRecord => Boolean(role));
    }

    const db = await this.openDatabase();
    const roles: Array<RoleAnalysisRecord | undefined> = await db.roleAnalysis.bulkGet(roleKeys);
    return roles.filter((role): role is RoleAnalysisRecord => Boolean(role));
  }

  async getGlobalSkillsIndex(): Promise<SkillIndexRecord[]> {
    if (this.source === 'fallback-memory') {
      return [...(this.fallbackCache?.skillIndex ?? [])].sort(compareSkillEntries);
    }

    const db = await this.openDatabase();
    const skills = await db.skillIndex.toArray();
    return skills.sort(compareSkillEntries);
  }

  async getGlobalSkill(skillKey: string): Promise<SkillIndexRecord | null> {
    if (!skillKey) {
      return null;
    }

    if (this.source === 'fallback-memory') {
      return this.fallbackCache?.skillIndexByKey.get(skillKey) ?? null;
    }

    const db = await this.openDatabase();
    return (await db.skillIndex.get(skillKey)) ?? null;
  }

  async resetForTests(): Promise<void> {
    this.source = null;
    this.fallbackCache = null;
    this.statusListener = undefined;
    this.progressListener = undefined;

    if (this.db) {
      this.db.close();
      this.db = null;
    }

    await Dexie.delete(PRELOADED_DB_NAME);
  }
}

export const preloadedDatasetRepository = new PreloadedDatasetRepository();
