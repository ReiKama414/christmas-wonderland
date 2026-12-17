import { uid, type Doc2D, type Doc3D, type WorkKind, type WorkMeta } from '@cw/shared';
import { api, externalizeImages, type CreateWorkInput } from './api';
import { idb, type LocalWork } from './idb';

export async function createLocalWork(kind: WorkKind, doc: Doc2D | Doc3D, title: string): Promise<LocalWork> {
  const now = new Date().toISOString();
  const w: LocalWork = { id: uid('lw_'), kind, title, doc, thumbnail: null, createdAt: now, updatedAt: now, year: new Date().getFullYear(), serverId: null, ownerToken: null, editKey: null, meta: null };
  await idb.putWork(w);
  return w;
}

export async function saveLocal(w: LocalWork, patch: Partial<LocalWork>) {
  const next = { ...w, ...patch, updatedAt: new Date().toISOString() };
  await idb.putWork(next);
  return next;
}

/** Publish (first time) or sync (later) a local work to the server. */
export async function publishWork(w: LocalWork, opts: Omit<CreateWorkInput, 'kind' | 'doc' | 'title'> & { title?: string }, thumbnail?: string | null): Promise<LocalWork> {
  const doc = await externalizeImages(w.doc);
  let meta: WorkMeta;
  let ownerToken = w.ownerToken;
  let editKey = w.editKey;
  if (!w.serverId) {
    const r = await api.createWork({ kind: w.kind, doc, title: opts.title ?? w.title, ...opts });
    meta = r.meta;
    ownerToken = r.ownerToken;
    editKey = r.editKey;
  } else {
    meta = (await api.updateWork(w.serverId, { doc, title: opts.title ?? w.title, ...opts }, { workToken: w.ownerToken, editKey: w.editKey })).meta;
  }
  if (thumbnail && ownerToken) {
    try {
      await api.uploadThumbnail(meta.id, thumbnail, { workToken: ownerToken });
    } catch {
      /* preview image is optional */
    }
  }
  return saveLocal(w, { serverId: meta.id, ownerToken, editKey, meta, doc, title: meta.title, thumbnail: thumbnail ?? w.thumbnail });
}

export function shareUrls(w: LocalWork) {
  if (!w.serverId) return null;
  const base = `${location.origin}/w/${w.serverId}`;
  return { view: base, edit: w.editKey ? `${base}#edit=${encodeURIComponent(w.editKey)}` : null };
}

export function downloadBlob(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export function exportJson(w: LocalWork) {
  const data = { format: 'christmas-wonderland', version: 1, kind: w.kind, title: w.title, doc: w.doc, exportedAt: new Date().toISOString() };
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `${(w.title || 'christmas-tree').replace(/[^\w\u4e00-\u9fff-]+/g, '_')}.json`);
}

export async function importJson(file: File): Promise<LocalWork> {
  const data = JSON.parse(await file.text());
  if (data?.format !== 'christmas-wonderland' || (data.kind !== '2d' && data.kind !== '3d') || typeof data.doc !== 'object') throw new Error('Not a Christmas Wonderland backup');
  return createLocalWork(data.kind, data.doc, data.title || 'Imported');
}
