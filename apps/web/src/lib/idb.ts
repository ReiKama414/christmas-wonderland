import { openDB, type IDBPDatabase } from 'idb';
import type { Doc2D, Doc3D, OrnamentDesign, WorkKind, WorkMeta } from '@cw/shared';

export interface LocalWork {
  id: string; // local id (lw_...) or server id once published
  kind: WorkKind;
  title: string;
  doc: Doc2D | Doc3D;
  thumbnail: string | null;
  updatedAt: string;
  createdAt: string;
  year: number;
  serverId: string | null;
  ownerToken: string | null;
  editKey: string | null;
  meta: WorkMeta | null;
}

export interface CustomAsset {
  id: string;
  name: string;
  dataUrl: string;
  createdAt: string;
}

let dbp: Promise<IDBPDatabase> | null = null;
function db() {
  if (!dbp)
    dbp = openDB('christmas-wonderland', 1, {
      upgrade(d) {
        d.createObjectStore('works', { keyPath: 'id' });
        d.createObjectStore('designs', { keyPath: 'id' });
        d.createObjectStore('assets', { keyPath: 'id' });
        d.createObjectStore('kv');
      },
    });
  return dbp;
}

export const idb = {
  async listWorks(): Promise<LocalWork[]> {
    const all = (await (await db()).getAll('works')) as LocalWork[];
    return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },
  getWork: async (id: string) => (await (await db()).get('works', id)) as LocalWork | undefined,
  putWork: async (w: LocalWork) => (await db()).put('works', w),
  deleteWork: async (id: string) => (await db()).delete('works', id),
  async findByServerId(serverId: string) {
    return (await this.listWorks()).find((w) => w.serverId === serverId);
  },
  listDesigns: async () => ((await (await db()).getAll('designs')) as OrnamentDesign[]).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  putDesign: async (d: OrnamentDesign) => (await db()).put('designs', d),
  deleteDesign: async (id: string) => (await db()).delete('designs', id),
  listAssets: async () => (await (await db()).getAll('assets')) as CustomAsset[],
  putAsset: async (a: CustomAsset) => (await db()).put('assets', a),
  deleteAsset: async (id: string) => (await db()).delete('assets', id),
  getKv: async <T,>(k: string) => (await (await db()).get('kv', k)) as T | undefined,
  setKv: async (k: string, v: unknown) => (await db()).put('kv', v, k),
};
