import type { Doc2D, Doc3D, PublicMessage, WorkEnvelope, WorkKind, WorkMeta } from '@cw/shared';
import { useSettings } from '../store/settings';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface Creds {
  workToken?: string | null;
  editKey?: string | null;
}

function headers(creds: Creds = {}, json = true): Record<string, string> {
  const s = useSettings.getState();
  const h: Record<string, string> = { 'x-client-token': s.clientToken };
  if (json) h['content-type'] = 'application/json';
  if (s.adminToken) h['x-admin-token'] = s.adminToken;
  if (creds.workToken) h['x-work-token'] = creds.workToken;
  if (creds.editKey) h['x-edit-key'] = creds.editKey;
  return h;
}

async function req<T>(method: string, url: string, body?: unknown, creds?: Creds): Promise<T> {
  const r = await fetch(url, { method, headers: headers(creds, body !== undefined), body: body !== undefined ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, data.error ?? 'HTTP_' + r.status, data.message ?? r.statusText);
  return data as T;
}

export interface CreateWorkInput {
  kind: WorkKind;
  title: string;
  ownerName: string;
  doc: Doc2D | Doc3D;
  visibility: WorkMeta['visibility'];
  allowDecorate: boolean;
  requireApproval: boolean;
  unlockAt: string | null;
}

export const api = {
  time: () => req<{ now: string }>('GET', '/api/time'),
  quota: () => req<{ admin: boolean; worksUsed: number; worksLimit: number | null; canCreate: boolean }>('GET', '/api/quota'),
  adminCheck: () => req<{ admin: boolean; ip: string }>('GET', '/api/admin/check'),
  createWork: (input: CreateWorkInput) => req<{ meta: WorkMeta; ownerToken: string; editKey: string }>('POST', '/api/works', input),
  getWork: (id: string, creds?: Creds) => req<WorkEnvelope>('GET', `/api/works/${id}`, undefined, creds),
  updateWork: (id: string, patch: Partial<CreateWorkInput> & { baseRevision?: number }, creds: Creds) => req<{ meta: WorkMeta }>('PUT', `/api/works/${id}`, patch, creds),
  deleteWork: (id: string, creds: Creds) => req<{ ok: true }>('DELETE', `/api/works/${id}`, undefined, creds),
  rotateEditKey: (id: string, creds: Creds) => req<{ editKey: string }>('POST', `/api/works/${id}/edit-key`, {}, creds),
  uploadThumbnail: (id: string, dataUrl: string, creds: Creds) => req<{ url: string }>('POST', `/api/works/${id}/thumbnail`, { dataUrl }, creds),
  gallery: (kind?: WorkKind) => req<{ works: WorkMeta[] }>('GET', `/api/works${kind ? '?kind=' + kind : ''}`),
  messages: (id: string, creds?: Creds) => req<{ messages: PublicMessage[]; now: string }>('GET', `/api/works/${id}/messages`, undefined, creds),
  postMessage: (id: string, body: { authorName: string | null; body: string; isSecret: boolean; unlockAt?: string | null; placement?: PublicMessage['placement'] }, creds?: Creds) =>
    req<{ message: PublicMessage }>('POST', `/api/works/${id}/messages`, body, creds),
  moderate: (id: string, mid: string, status: 'approved' | 'hidden' | 'pending', creds: Creds) => req('PATCH', `/api/works/${id}/messages/${mid}`, { status }, creds),
  deleteMessage: (id: string, mid: string, creds?: Creds) => req('DELETE', `/api/works/${id}/messages/${mid}`, undefined, creds),
  advent: () => req<{ now: string; doors: { day: number; open: boolean; asset?: string; en?: string; zh?: string; ja?: string }[] }>('GET', `/api/advent?tz=${-new Date().getTimezoneOffset()}`),
  async upload(blob: Blob, filename = 'image.png'): Promise<{ id: string; url: string }> {
    const fd = new FormData();
    fd.append('file', blob, filename);
    const r = await fetch('/api/uploads', { method: 'POST', body: fd, headers: headers({}, false) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new ApiError(r.status, data.error ?? 'UPLOAD_FAILED', data.message ?? 'Upload failed');
    return data;
  },
  transcodeAvailable: () => req<{ available: boolean }>('GET', '/api/transcode/available'),
  async transcode(webm: Blob): Promise<Blob> {
    const fd = new FormData();
    fd.append('file', webm, 'video.webm');
    const r = await fetch('/api/transcode', { method: 'POST', body: fd });
    if (!r.ok) throw new ApiError(r.status, 'TRANSCODE_FAILED', 'Transcode failed');
    return r.blob();
  },
};

/** Upload any data: URLs embedded in designs so published docs stay small and shareable. */
export async function externalizeImages<T>(value: T): Promise<T> {
  const cache = new Map<string, string>();
  async function walk(v: any): Promise<any> {
    if (typeof v === 'string' && v.startsWith('data:image/') && v.length > 2000) {
      if (cache.has(v)) return cache.get(v);
      const blob = await (await fetch(v)).blob();
      const { url } = await api.upload(blob, blob.type === 'image/jpeg' ? 'image.jpg' : 'image.png');
      cache.set(v, url);
      return url;
    }
    if (Array.isArray(v)) return Promise.all(v.map(walk));
    if (v && typeof v === 'object') {
      const out: any = {};
      for (const [k, x] of Object.entries(v)) out[k] = await walk(x);
      return out;
    }
    return v;
  }
  return walk(value);
}
