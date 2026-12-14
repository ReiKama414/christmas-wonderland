import type { MessageStatus, PublicMessage, Role, Visibility, WorkMeta } from './types';

export interface MessageRow {
  id: string;
  work_id: string;
  author_name: string | null;
  body: string;
  is_secret: boolean;
  unlock_at: string | Date | null;
  status: MessageStatus;
  placement: unknown;
  created_at: string | Date;
  sender_token_hash: string | null;
}

const iso = (d: string | Date | null) => (d == null ? null : new Date(d).toISOString());

/** Who is the caller relative to the work? Pure, so it can be unit-tested. */
export function resolveRole(opts: {
  isOwner: boolean;
  hasEditKey: boolean;
  allowDecorate: boolean;
}): Role {
  if (opts.isOwner) return 'owner';
  if (opts.hasEditKey) return 'editor';
  if (opts.allowDecorate) return 'decorator';
  return 'viewer';
}

export function canView(visibility: Visibility, role: Role): boolean {
  if (role === 'owner' || role === 'editor') return true;
  // unlisted works are viewable by anyone holding the link (that is the point of the link)
  return visibility === 'public' || visibility === 'unlisted';
}

export const canEditDoc = (role: Role) => role === 'owner' || role === 'editor';
export const canModerate = (role: Role) => role === 'owner';
export const canPostMessage = (role: Role, meta: Pick<WorkMeta, 'allowDecorate'>) =>
  role === 'owner' || role === 'editor' || meta.allowDecorate;

/** A secret message is readable once its unlock time has passed. */
export function isUnlocked(unlockAt: string | Date | null, now: Date): boolean {
  if (unlockAt == null) return true;
  return new Date(unlockAt).getTime() <= now.getTime();
}

/**
 * Convert a DB row into what a given caller may receive.
 * SECURITY: the body of a locked secret message is never included — not even for the owner.
 * The sender can see their own message (they wrote it) when they present their sender token.
 */
export function toPublicMessage(
  row: MessageRow,
  ctx: { role: Role; now: Date; senderTokenHash?: string | null; ownerOnly?: boolean },
): PublicMessage | null {
  const mine = !!ctx.senderTokenHash && row.sender_token_hash === ctx.senderTokenHash;
  if (row.status === 'hidden' && ctx.role !== 'owner' && !mine) return null;
  if (row.status === 'pending' && ctx.role !== 'owner' && !mine) return null;
  const locked = row.is_secret && !isUnlocked(row.unlock_at, ctx.now);
  const msg: PublicMessage = {
    id: row.id,
    workId: row.work_id,
    authorName: row.author_name,
    isSecret: row.is_secret,
    locked: locked && !mine,
    unlockAt: iso(row.unlock_at),
    placement: (row.placement as PublicMessage['placement']) ?? null,
    status: row.status,
    createdAt: iso(row.created_at)!,
    mine,
  };
  // wish trees: only the tree's owner (and the sender) may ever read a wish
  if (ctx.ownerOnly && ctx.role !== 'owner' && !mine) msg.private = true;
  if (!msg.locked && !msg.private) msg.body = row.body;
  return msg;
}

/** A 2D wish tree ("letters" doc) keeps every wish private to its owner. */
export function isOwnerOnlyDoc(doc: unknown): boolean {
  return !!doc && typeof doc === 'object' && !!(doc as { letters?: unknown }).letters;
}

/** Next Christmas morning (Dec 25 00:00) in the given UTC offset, relative to now. */
export function nextChristmas(now: Date, utcOffsetMinutes = 480): Date {
  const local = new Date(now.getTime() + utcOffsetMinutes * 60000);
  let year = local.getUTCFullYear();
  const candidate = (y: number) => new Date(Date.UTC(y, 11, 25, 0, 0, 0) - utcOffsetMinutes * 60000);
  if (candidate(year).getTime() <= now.getTime()) year += 1;
  return candidate(year);
}

/** Advent door N (1..24) opens on Dec N local time. */
export function adventDoorOpen(day: number, now: Date, utcOffsetMinutes = 480): boolean {
  const local = new Date(now.getTime() + utcOffsetMinutes * 60000);
  const m = local.getUTCMonth();
  if (m !== 11) return false;
  return local.getUTCDate() >= day;
}
