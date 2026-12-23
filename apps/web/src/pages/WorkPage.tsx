import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { assetDataUrl, isDoc3D, newDesign, type Doc2D, type Doc3D, type OrnamentDesign, type PublicMessage, type Role, type WorkMeta } from '@cw/shared';
import { useT } from '../i18n';
import { api, ApiError } from '../lib/api';
import { idb, type LocalWork } from '../lib/idb';
import { RealtimeClient } from '../lib/realtime';
import { saveLocal } from '../lib/works';
import { useSettings } from '../store/settings';
import { Scene3D, sceneApi } from '../three/Scene';
import { STARTER_DESIGNS } from '../three/defaultDesigns';
import { resolveOverlap } from '../three/treeMath';
import { Canvas2D, type Canvas2DHandle } from '../two/Canvas2D';
import { DesignThumb } from '../components/OrnamentTray';
import { AssetLibrary } from '../components/AssetLibrary';
import { ShareDialog } from '../components/ShareDialog';
import { Icon, LangSwitch, Modal, Toggle, toast } from '../components/ui';
import { ACCEPT, quickCutout } from '../lib/imageproc';
import { LegalNote } from './Legal';

type Step = 'idle' | 'pick' | 'place' | 'write';

function useNow(serverOffset: number) {
  const [now, setNow] = useState(() => Date.now() + serverOffset);
  useEffect(() => {
    const h = setInterval(() => setNow(Date.now() + serverOffset), 1000);
    return () => clearInterval(h);
  }, [serverOffset]);
  return now;
}

function fmtLeft(ms: number) {
  if (ms <= 0) return '0s';
  const d = Math.floor(ms / 864e5),
    h = Math.floor((ms % 864e5) / 36e5),
    m = Math.floor((ms % 36e5) / 6e4),
    s = Math.floor((ms % 6e4) / 1000);
  return d > 0 ? `${d}d ${h}h ${m}m` : `${h}h ${m}m ${s}s`;
}

export default function WorkPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const t = useT();
  const quality = useSettings((s) => s.quality);
  const displayName = useSettings((s) => s.displayName);
  const [meta, setMeta] = useState<WorkMeta | null>(null);
  const [doc, setDoc] = useState<Doc2D | Doc3D | null>(null);
  const [role, setRole] = useState<Role>('viewer');
  const [messages, setMessages] = useState<PublicMessage[]>([]);
  const [local, setLocal] = useState<LocalWork | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [step, setStep] = useState<Step>('idle');
  const [choice, setChoice] = useState<{ design?: OrnamentDesign; assetId?: string } | null>(null);
  const [placement, setPlacement] = useState<{ u?: number; theta?: number; x?: number; y?: number } | null>(null);
  const [ghost3d, setGhost3d] = useState<{ design: OrnamentDesign; u: number; theta: number } | null>(null);
  const [form, setForm] = useState({ name: displayName, anonymous: false, secret: true, body: '' });
  const [sending, setSending] = useState(false);
  const [open, setOpen] = useState<PublicMessage | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const canvas2d = useRef<Canvas2DHandle>(null);
  const now = useNow(offset);

  // edit links (#edit=KEY) open the shared work in the studio as a co-editor
  useEffect(() => {
    const m = location.hash.match(/edit=([^&]+)/);
    if (!m) return;
    const editKey = decodeURIComponent(m[1]);
    (async () => {
      try {
        const env = await api.getWork(id, { editKey });
        let w = await idb.findByServerId(id);
        const ts = new Date().toISOString();
        if (!w) w = { id: 'remote_' + id, kind: env.meta.kind, title: env.meta.title, doc: env.doc, thumbnail: null, createdAt: ts, updatedAt: ts, year: env.meta.year, serverId: id, ownerToken: null, editKey, meta: env.meta };
        else w = { ...w, editKey };
        await idb.putWork(w);
        nav(`/studio/${env.meta.kind}/${w.id}`, { replace: true });
      } catch {
        toast(t('notFound'), 'error');
      }
    })();
  }, [id]);

  const creds = useMemo(() => ({ workToken: local?.ownerToken, editKey: local?.editKey }), [local]);

  useEffect(() => {
    if (location.hash.includes('edit=')) return;
    (async () => {
      const lw = (await idb.findByServerId(id)) ?? null;
      setLocal(lw);
      try {
        const [env, msgs] = await Promise.all([api.getWork(id, { workToken: lw?.ownerToken, editKey: lw?.editKey }), api.messages(id, { workToken: lw?.ownerToken, editKey: lw?.editKey })]);
        if ((env.doc as { letters?: unknown }).letters) {
          nav(`/t/${id}`, { replace: true });
          return;
        }
        setMeta(env.meta);
        setDoc(env.doc);
        setRole(env.role);
        setMessages(msgs.messages);
        setOffset(new Date(msgs.now).getTime() - Date.now());
        document.title = `${env.meta.title} · Christmas Wonderland`;
      } catch (e) {
        setError(e instanceof ApiError && e.status === 404 ? t('notFound') : (e as Error).message);
      }
    })();
  }, [id]);

  // live updates: new wishes, moderation, owner edits
  useEffect(() => {
    if (!meta) return;
    const c = new RealtimeClient(id, creds, {
      onMessage: (m) => setMessages((l) => [...l.filter((x) => x.id !== m.id), m]),
      onMessageRemoved: (mid) => setMessages((l) => l.filter((x) => x.id !== mid)),
      onDoc: (d) => setDoc(d),
      onOp: async () => {
        const env = await api.getWork(id, creds).catch(() => null);
        if (env) setDoc(env.doc);
      },
      onMeta: setMeta,
    });
    return () => c.close();
  }, [meta?.id, creds]);

  // refresh locked wishes once their time has come (server decides what is unlocked)
  const nextUnlock = useMemo(() => Math.min(...messages.filter((m) => m.locked && m.unlockAt).map((m) => new Date(m.unlockAt!).getTime()), Infinity), [messages]);
  useEffect(() => {
    if (nextUnlock === Infinity) return;
    const wait = nextUnlock - now;
    if (wait > 2_000_000_000) return;
    const h = setTimeout(async () => {
      const r = await api.messages(id, creds).catch(() => null);
      if (r) setMessages(r.messages);
    }, Math.max(500, wait + 800));
    return () => clearTimeout(h);
  }, [nextUnlock]);

  const is3d = doc ? isDoc3D(doc) : false;
  const guestOrnaments = useMemo(() => {
    if (!doc || !is3d) return [];
    return messages
      .filter((m) => m.placement && m.placement.u != null)
      .map((m) => ({ msg: m, design: m.placement!.design ?? STARTER_DESIGNS.find((s) => s.design.id === m.placement!.designId)?.design ?? STARTER_DESIGNS[8].design }));
  }, [messages, doc, is3d]);

  // placing on the 3D tree: follow the pointer, click to drop
  useEffect(() => {
    if (step !== 'place' || !is3d || !choice?.design || !doc) return;
    const d3 = doc as Doc3D;
    const others = guestOrnaments.map((g) => ({ u: g.msg.placement!.u!, theta: g.msg.placement!.theta!, scale: 1, id: g.msg.id })).concat(d3.ornaments.map((o) => ({ u: o.u, theta: o.theta, scale: o.scale, id: o.id })));
    const mv = (e: PointerEvent) => {
      const hit = sceneApi.raycastTree(e.clientX, e.clientY);
      if (hit) setGhost3d({ design: choice.design!, ...resolveOverlap(d3.tree, hit.u, hit.theta, others) });
    };
    const up = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('button,input,textarea,[role=dialog]')) return;
      const hit = sceneApi.raycastTree(e.clientX, e.clientY);
      if (!hit) return;
      const r = resolveOverlap(d3.tree, hit.u, hit.theta, others);
      setPlacement(r);
      setGhost3d({ design: choice.design!, ...r });
      setStep('write');
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
    };
  }, [step, is3d, choice, doc, guestOrnaments]);

  const send = async () => {
    if (!form.body.trim()) return;
    setSending(true);
    try {
      const p = placement ?? {};
      const design = choice?.design;
      const r = await api.postMessage(
        id,
        {
          authorName: form.anonymous ? null : form.name.trim() || null,
          body: form.body.trim(),
          isSecret: form.secret,
          placement: { ...p, design: design && (design.image || !STARTER_DESIGNS.some((s) => s.design.id === design.id)) ? design : null, designId: design?.id ?? null, assetId: choice?.assetId ?? null, scale: 1 },
        },
        creds,
      );
      setMessages((l) => [...l.filter((x) => x.id !== r.message.id), r.message]);
      if (!form.anonymous && form.name) useSettings.getState().set({ displayName: form.name });
      toast(t('wishSent'), 'success');
      setStep('idle');
      setChoice(null);
      setPlacement(null);
      setGhost3d(null);
      setForm({ ...form, body: '' });
    } catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      toast(code === 'IP_QUOTA_MESSAGE' ? t('quotaMessage') : code === 'DECORATING_CLOSED' ? t('decoratingClosed') : `${t('failed')}: ${(e as Error).message}`, 'error');
    } finally {
      setSending(false);
    }
  };

  const moderate = async (m: PublicMessage, status: 'approved' | 'hidden') => {
    await api.moderate(id, m.id, status, creds).catch((e) => toast((e as Error).message, 'error'));
    const r = await api.messages(id, creds).catch(() => null);
    if (r) setMessages(r.messages);
  };
  const remove = async (m: PublicMessage) => {
    await api.deleteMessage(id, m.id, creds).catch((e) => toast((e as Error).message, 'error'));
    setMessages((l) => l.filter((x) => x.id !== m.id));
    setOpen(null);
  };

  if (error)
    return (
      <div className="grid h-full place-items-center bg-night p-6 text-paper">
        <div className="text-center">
          <h1 className="font-display text-3xl">{error}</h1>
          <Link to="/" className="btn mt-6">
            <Icon name="home" /> {t('back')}
          </Link>
        </div>
      </div>
    );
  if (!doc || !meta) return <div className="grid h-full place-items-center bg-night text-paper">…</div>;

  const owner = role === 'owner';
  const unlockAt = meta.unlockAt ? new Date(meta.unlockAt).getTime() : null;
  const sealed = unlockAt != null && unlockAt > now;
  const visibleWishes = messages.filter((m) => m.status === 'approved' || owner || m.mine);
  const wishes2d = !is3d ? visibleWishes.filter((m) => m.placement?.x != null) : [];

  const wishList = (
    <div className="space-y-2" data-testid="wish-list">
      {visibleWishes.length === 0 && <p className="text-sm text-ink-soft">{t('noWishes')}</p>}
      {[...visibleWishes].reverse().map((m) => (
        <article key={m.id} className="rounded-xl border-2 border-ink bg-snow p-2.5" data-testid="wish-item" data-locked={m.locked}>
          <header className="flex items-center gap-2 text-xs font-extrabold">
            <span className="truncate">{m.authorName ?? t('anonymous')}</span>
            {m.isSecret && (
              <span className={`chip !py-0 !text-[10px] ${m.locked ? '!bg-ink !text-paper' : '!bg-pine !text-snow'}`}>
                <Icon name={m.locked ? 'lock' : 'unlock'} size={11} /> {m.locked ? t('sealedUntil') : t('secretWish')}
              </span>
            )}
            {m.status === 'pending' && <span className="chip !py-0 !text-[10px]">{t('pending')}</span>}
            {m.status === 'hidden' && <span className="chip !py-0 !text-[10px]">{t('hideMsg')}</span>}
            <span className="flex-1" />
            {m.mine && <span className="text-[10px] text-ink-soft">★</span>}
          </header>
          {m.locked ? (
            <p className="mt-1 text-sm italic text-ink-soft" data-testid="wish-sealed">
              {t('opensIn')} {m.unlockAt ? fmtLeft(new Date(m.unlockAt).getTime() - now) : ''}
            </p>
          ) : (
            <p className="mt-1 whitespace-pre-wrap break-words text-sm" data-testid="wish-body">
              {m.body}
            </p>
          )}
          {(owner || m.mine) && (
            <div className="mt-2 flex gap-1.5">
              {owner && m.status !== 'approved' && (
                <button className="chip" onClick={() => moderate(m, 'approved')} data-testid="approve">
                  {t('approve')}
                </button>
              )}
              {owner && m.status !== 'hidden' && (
                <button className="chip" onClick={() => moderate(m, 'hidden')} data-testid="hide-wish">
                  {t('hideMsg')}
                </button>
              )}
              <button className="chip" onClick={() => remove(m)} data-testid="delete-wish">
                {t('delete')}
              </button>
            </div>
          )}
        </article>
      ))}
    </div>
  );

  return (
    <div className="relative h-full w-full overflow-hidden bg-night" data-testid="work-page">
      <div className={`absolute inset-0 ${step === 'place' ? 'cursor-crosshair' : ''}`}>
        {is3d ? (
          <Scene3D doc={doc as Doc3D} quality={quality} cameraMode="orbit" guestOrnaments={guestOrnaments} ghost={ghost3d} onGuestOrnament={(m) => setOpen(m)} interacting={step === 'place'} />
        ) : (
          <div className="h-full bg-[#2a1c14] pb-24 pt-16">
            <Canvas2D
              ref={canvas2d}
              doc={doc as Doc2D}
              editable={false}
              wishes={wishes2d}
              onWishClick={(m) => setOpen(m)}
              ghost={step === 'write' && placement?.x != null && choice?.assetId ? { x: placement.x! * (doc as Doc2D).width, y: placement.y! * (doc as Doc2D).height, src: assetDataUrl(choice.assetId) ?? '' } : null}
              onStageTap={(p) => {
                if (step !== 'place') return;
                const d2 = doc as Doc2D;
                setPlacement({ x: p.x / d2.width, y: p.y / d2.height });
                setStep('write');
              }}
            />
          </div>
        )}
      </div>

      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3">
        <div className="pointer-events-auto flex min-w-0 items-center gap-2">
          <Link to="/" className="btn btn-icon" aria-label={t('back')}>
            <Icon name="home" />
          </Link>
          <div className="badge-title max-w-[55vw] truncate" data-testid="work-title">
            {meta.title}
          </div>
        </div>
        <div className="pointer-events-auto flex items-center gap-1.5">
          {owner && local && (
            <Link to={`/studio/${meta.kind}/${local.id}`} className="btn" data-testid="edit-this">
              <Icon name="brush" /> <span className="hidden sm:inline">{t('editThis')}</span>
            </Link>
          )}
          {owner && local && (
            <button className="btn btn-icon" onClick={() => setShareOpen(true)} aria-label={t('share')}>
              <Icon name="share" />
            </button>
          )}
          <LangSwitch />
        </div>
      </header>

      {/* status banner: owner, time capsule */}
      <div className="pointer-events-none absolute inset-x-0 top-16 z-10 flex justify-center px-3">
        <div className="panel pointer-events-auto px-3 py-1.5 text-center text-xs font-bold" data-testid="capsule-banner">
          {meta.ownerName} · {meta.year} · {messages.length} {t('wishes')}
          {sealed && (
            <span className="ml-2 inline-flex items-center gap-1 text-cranberry">
              <Icon name="lock" size={12} /> {t('opensIn')} {fmtLeft(unlockAt! - now)}
            </span>
          )}
        </div>
      </div>

      {/* bottom actions */}
      <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 p-3">
        {step === 'place' && (
          <div className="panel px-4 py-2 text-sm font-bold" role="status" data-testid="place-hint">
            {t('placeOrnament')}
            <button className="btn btn-ghost ml-2 !py-0.5 text-xs" onClick={() => (setStep('idle'), setGhost3d(null))}>
              {t('cancel')}
            </button>
          </div>
        )}
        {step === 'idle' && (
          <div className="flex gap-2">
            {meta.allowDecorate || owner ? (
              <button className="btn btn-primary !px-5 !py-3 text-base" onClick={() => setStep('pick')} data-testid="leave-wish">
                <Icon name="gift" /> {t('leaveWish')}
              </button>
            ) : (
              <span className="panel px-3 py-2 text-sm font-bold">{t('decoratingClosed')}</span>
            )}
            <button className="btn !py-3" onClick={() => setListOpen(true)} data-testid="open-wish-list">
              <Icon name="message" /> {visibleWishes.length}
            </button>
          </div>
        )}
      </div>

      {/* step: pick ornament */}
      <Modal open={step === 'pick'} onClose={() => setStep('idle')} title={t('pickOrnament')} wide>
        {is3d ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2" data-testid="guest-designs">
              {STARTER_DESIGNS.map((s) => (
                <button
                  key={s.design.id}
                  className="tray-slot"
                  onClick={() => {
                    setChoice({ design: s.design });
                    setStep('place');
                  }}
                  aria-label={s.design.name}
                  data-testid="guest-design"
                >
                  <DesignThumb design={s.design} size={60} />
                </button>
              ))}
            </div>
            <GuestUpload
              onDesign={(d) => {
                setChoice({ design: d });
                setStep('place');
              }}
            />
          </div>
        ) : (
          <div className="h-[60vh]">
            <AssetLibrary
              themeId={(doc as Doc2D).themeId}
              onPick={async (p) => {
                if (p.kind === 'asset') setChoice({ assetId: p.id });
                else {
                  try {
                    const blob = await (await fetch(p.src)).blob();
                    const { url } = await api.upload(blob, 'ornament.png');
                    setChoice({ design: newDesign('photoTag', { image: url, name: p.name.slice(0, 30) }) });
                  } catch (err) {
                    toast((err as Error).message, 'error');
                    return;
                  }
                }
                setStep('place');
              }}
            />
          </div>
        )}
      </Modal>

      {/* step: write the wish */}
      <Modal open={step === 'write'} onClose={() => (setStep('idle'), setGhost3d(null))} title={t('writeWish')}>
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            {choice?.design && <DesignThumb design={choice.design} size={56} />}
            <div className="flex-1">
              <label className="block">
                <span className="label">{t('yourName')}</span>
                <input className="field" value={form.name} disabled={form.anonymous} maxLength={40} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="wish-name" />
              </label>
            </div>
          </div>
          <Toggle label={t('anonymous')} checked={form.anonymous} onChange={(v) => setForm({ ...form, anonymous: v })} testId="wish-anonymous" />
          <Toggle label={t('secretWish')} checked={form.secret} onChange={(v) => setForm({ ...form, secret: v })} testId="wish-secret" />
          {form.secret && meta.unlockAt && <p className="text-xs font-bold text-cranberry">{t('sealedUntil')}: {new Date(meta.unlockAt).toLocaleString()}</p>}
          <textarea className="field" rows={4} maxLength={1000} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} placeholder={t('writeWish')} data-testid="wish-body-input" />
          <button className="btn btn-primary w-full justify-center" disabled={sending || !form.body.trim()} onClick={send} data-testid="send-wish">
            <Icon name="heart" /> {t('send')}
          </button>
          <LegalNote className="text-center" />
        </div>
      </Modal>

      {/* open a single wish */}
      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.authorName ?? t('anonymous')}>
        {open && (
          <div className="space-y-3" data-testid="wish-detail">
            {open.locked ? (
              <div className="text-center">
                <Icon name="lock" size={40} className="mx-auto" />
                <p className="mt-2 font-bold">{t('sealedUntil')}</p>
                <p className="font-display text-2xl">{open.unlockAt ? fmtLeft(new Date(open.unlockAt).getTime() - now) : ''}</p>
              </div>
            ) : (
              <p className="whitespace-pre-wrap text-lg">{open.body}</p>
            )}
            {(owner || open.mine) && (
              <button className="btn" onClick={() => remove(open)}>
                <Icon name="trash" /> {t('delete')}
              </button>
            )}
          </div>
        )}
      </Modal>

      <Modal open={listOpen} onClose={() => setListOpen(false)} title={t('wishes')}>
        {wishList}
      </Modal>

      {owner && local && <ShareDialog open={shareOpen} onClose={() => setShareOpen(false)} work={local} thumbnail={async () => null} onPublished={async (w) => (setLocal(await saveLocal(w, {})), w.meta && setMeta(w.meta))} />}
    </div>
  );
}

function GuestUpload({ onDesign }: { onDesign: (d: OrnamentDesign) => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  return (
    <label className="btn cursor-pointer">
      <Icon name="upload" /> {busy ? '…' : t('uploadPhoto')}
      <input
        type="file"
        accept={ACCEPT}
        className="hidden"
        data-testid="guest-upload"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setBusy(true);
          try {
            const img = await quickCutout(f, true);
            const blob = await (await fetch(img)).blob();
            const { url } = await api.upload(blob, 'ornament.png');
            onDesign(newDesign('memeStandee', { image: url, name: f.name.slice(0, 30), strokeWidth: 8 }));
          } catch (err) {
            toast((err as Error).message, 'error');
          } finally {
            setBusy(false);
          }
        }}
      />
    </label>
  );
}
