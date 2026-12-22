import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { nextChristmas, type Doc2D, type LetterTreeConfig, type PublicMessage, type Role, type WorkMeta } from '@cw/shared';
import { api, ApiError } from '../lib/api';
import { idb, type LocalWork } from '../lib/idb';
import { RealtimeClient } from '../lib/realtime';
import { downloadBlob } from '../lib/works';
import { useSettings } from '../store/settings';
import { toast } from '../components/ui';
import { CHARMS, charmName, charmSvg } from './charms';
import { PER_PAGE, SKIES, SLOTS, TOPPERS, TREE_STYLES, skySvg, treeSvg } from './scene';
import { Backdrop, Sheet, TreeView, daysUntil, useL, type LStrings } from './ui';
import { LegalNote } from '../pages/Legal';

export function LangSwitch() {
  const { locale, set } = useSettings();
  return (
    <select className="wt-lang" value={locale} onChange={(e) => set({ locale: e.target.value as typeof locale })} aria-label="Language">
      <option value="zh-TW">繁中</option>
      <option value="en">EN</option>
      <option value="ja">日本語</option>
    </select>
  );
}

const MAX_LEN = 300;

export default function WishTree() {
  const { id = '' } = useParams();
  const L = useL();
  const nav = useNavigate();
  const settings = useSettings();
  const [local, setLocal] = useState<LocalWork | null>(null);
  const [meta, setMeta] = useState<WorkMeta | null>(null);
  const [doc, setDoc] = useState<Doc2D | null>(null);
  const [role, setRole] = useState<Role>('viewer');
  const [messages, setMessages] = useState<PublicMessage[]>([]);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState(false);
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<PublicMessage | null>(null);
  const [sheet, setSheet] = useState<null | 'pick' | 'write' | 'sent' | 'share' | 'style'>(null);
  const [charm, setCharm] = useState<string>('cocoa');
  const [body, setBody] = useState('');
  const [from, setFrom] = useState(settings.displayName);
  const [sending, setSending] = useState(false);
  const [pop, setPop] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  const creds = useMemo(() => ({ workToken: local?.ownerToken, editKey: local?.editKey }), [local]);
  const letters = doc?.letters;
  const owner = role === 'owner';
  const nick = letters?.nickname ?? meta?.ownerName ?? '';

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  const serverNow = now + offset;

  const load = useCallback(async () => {
    const lw = (await idb.findByServerId(id)) ?? null;
    setLocal(lw);
    const c = { workToken: lw?.ownerToken, editKey: lw?.editKey };
    try {
      const [env, msgs] = await Promise.all([api.getWork(id, c), api.messages(id, c)]);
      if (!(env.doc as Doc2D).letters) {
        nav(`/w/${id}`, { replace: true });
        return;
      }
      setMeta(env.meta);
      setDoc(env.doc as Doc2D);
      setRole(env.role);
      setMessages(msgs.messages);
      setOffset(new Date(msgs.now).getTime() - Date.now());
    } catch {
      setError(true);
    }
  }, [id, nav]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (meta) document.title = `${L.treeOf(nick)} · ${L.appTitle}`;
  }, [meta, nick, L]);

  // live: new charms appear while the page is open
  useEffect(() => {
    if (!meta) return;
    const rt = new RealtimeClient(id, creds, {
      onMessage: (m) => setMessages((list) => (list.some((x) => x.id === m.id) ? list.map((x) => (x.id === m.id ? m : x)) : [...list, m])),
      onMessageRemoved: (mid) => setMessages((list) => list.filter((x) => x.id !== mid)),
      onMeta: (m) => setMeta(m),
      onDoc: (d) => d?.letters && setDoc(d),
    });
    return () => rt.close();
  }, [meta?.id, creds, id]);

  // re-fetch the moment wishes unlock so bodies arrive from the server
  useEffect(() => {
    if (!meta?.unlockAt) return;
    const ms = new Date(meta.unlockAt).getTime() - serverNow;
    if (ms <= 0 || ms > 2 ** 31 - 1) return;
    const t = setTimeout(load, ms + 500);
    return () => clearTimeout(t);
  }, [meta?.unlockAt, serverNow, load]);

  const shown = useMemo(() => messages.filter((m) => m.status !== 'hidden').sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [messages]);
  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const curPage = Math.min(page, pages - 1);
  const items = shown.slice(curPage * PER_PAGE, curPage * PER_PAGE + PER_PAGE).map((message, i) => ({ message, index: i }));
  const dleft = daysUntil(meta?.unlockAt, serverNow);
  const dxmas = useMemo(() => daysUntil(nextChristmas(new Date(serverNow), -new Date().getTimezoneOffset()).toISOString(), serverNow), [serverNow]);
  const isXmas = useMemo(() => { const d = new Date(serverNow); return d.getMonth() === 11 && d.getDate() === 25; }, [serverNow]);
  const nextSlot = shown.length % PER_PAGE;

  async function send() {
    if (!body.trim()) return toast(L.needBody, 'error');
    if (!from.trim()) return toast(L.needNick, 'error');
    setSending(true);
    try {
      const r = await api.postMessage(id, { authorName: from.trim(), body: body.trim(), isSecret: true, placement: { assetId: charm } }, creds);
      settings.set({ displayName: from.trim() });
      setMessages((list) => (list.some((x) => x.id === r.message.id) ? list : [...list, r.message]));
      setPage(Math.floor(shown.length / PER_PAGE));
      setPop(r.message.id);
      setTimeout(() => setPop(null), 1400);
      setBody('');
      setSheet('sent');
    } catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      toast(code === 'IP_QUOTA_MESSAGE' ? L.quotaWish : code === 'DECORATING_CLOSED' ? L.closedNote : L.failed, 'error');
    } finally {
      setSending(false);
    }
  }

  async function share() {
    const url = `${location.origin}/t/${id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast(L.copied, 'success');
    } catch {
      /* clipboard may be blocked; the sheet still shows the link */
    }
    setSheet('share');
  }

  async function remove(m: PublicMessage) {
    await api.deleteMessage(id, m.id, creds).catch(() => toast(L.failed, 'error'));
    setMessages((list) => list.filter((x) => x.id !== m.id));
    setOpen(null);
  }

  if (error)
    return (
      <Backdrop sky="night">
        <div className="m-auto flex flex-col items-center gap-4 text-center">
          <h1 className="wt-title">{L.notFound}</h1>
          <Link to="/tree" className="wt-btn wt-btn-primary px-8">
            {L.makeMine}
          </Link>
        </div>
      </Backdrop>
    );
  if (!meta || !letters)
    return (
      <Backdrop sky="night">
        <div className="m-auto" role="status">
          <span className="wt-loader" />
        </div>
      </Backdrop>
    );

  return (
    <Backdrop sky={letters.sky}>
      <header className="wt-top">
        <Link to="/tree" className="wt-icon-btn" aria-label={L.home}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
            <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
          </svg>
        </Link>
        <div className="flex items-center gap-2">
          {owner && (
            <button type="button" className="wt-icon-btn" onClick={() => saveImage(L, letters, nick, items).catch(() => toast(L.failed, 'error'))} aria-label={L.saveImage} data-testid="save-image">
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
                <path d="M12 4v11m0 0l-4-4m4 4l4-4M5 19h14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
          <LangSwitch />
        </div>
      </header>

      <h1 className="wt-title mt-1 text-center" data-testid="tree-title">
        {L.treeOf(nick)}
      </h1>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
        <span className="wt-chip" data-testid="wish-count">
          {L.received(shown.length)}
        </span>
        <span className="wt-chip wt-chip-gold" data-testid="dday">
          {isXmas ? 'D-DAY' : `D-${dxmas}`}
        </span>
      </div>
      <p className="wt-sub mt-1 text-center text-sm">{meta.unlockAt && dleft > 0 ? L.dday(dleft) : meta.unlockAt || isXmas ? L.dday(0) : L.openAnytime}</p>

      <div className="relative mt-1 w-full">
        <TreeView style={letters.tree} topper={letters.topper} items={items} onOpen={setOpen} pop={pop} ghost={sheet === 'write' && curPage === Math.floor(shown.length / PER_PAGE) ? { charm, slot: nextSlot } : null} />
        {pages > 1 && (
          <>
            <button type="button" className="wt-pager left-0" disabled={curPage === 0} onClick={() => setPage(curPage - 1)} aria-label="previous page" data-testid="page-prev">
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
                <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <button type="button" className="wt-pager right-0" disabled={curPage >= pages - 1} onClick={() => setPage(curPage + 1)} aria-label="next page" data-testid="page-next">
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
                <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </>
        )}
      </div>
      {pages > 1 && <p className="wt-sub text-center text-sm font-bold" data-testid="page-label">{L.page(curPage + 1, pages)}</p>}
      {shown.length === 0 && <p className="wt-sub mt-1 text-center">{owner ? L.emptyOwner : L.emptyGuest}</p>}

      <div className="mt-auto flex w-full flex-col gap-3 pt-4">
        {owner ? (
          <>
            <button type="button" className="wt-btn wt-btn-primary" onClick={share} data-testid="share-tree">
              {L.share}
            </button>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" className="wt-btn wt-btn-secondary" onClick={() => setSheet('style')} data-testid="style-tree">
                {L.settings}
              </button>
              <button type="button" className="wt-btn wt-btn-secondary" onClick={() => setSheet('pick')} data-testid="decorate-own">
                {L.hang}
              </button>
            </div>
          </>
        ) : (
          <>
            <button type="button" className="wt-btn wt-btn-primary" disabled={!meta.allowDecorate} onClick={() => setSheet('pick')} data-testid="decorate-tree">
              {meta.allowDecorate ? L.decorate(nick) : L.closedNote}
            </button>
            <Link to="/tree" className="wt-btn wt-btn-secondary" data-testid="make-mine">
              {L.makeMine}
            </Link>
          </>
        )}
      </div>

      {/* ---------- choose a charm ---------- */}
      <Sheet open={sheet === 'pick'} onClose={() => setSheet(null)} label={L.pickCharm}>
        <h2 className="wt-h2">{L.pickCharm}</h2>
        <div className="wt-grid mt-3" role="listbox" aria-label={L.pickCharm}>
          {CHARMS.map((c) => (
            <button key={c.id} type="button" role="option" aria-selected={charm === c.id} aria-pressed={charm === c.id} className="wt-pick" onClick={() => setCharm(c.id)} data-testid={`charm-${c.id}`} title={c.name[L.lang]}>
              <span dangerouslySetInnerHTML={{ __html: charmSvg(c.id) }} />
            </button>
          ))}
        </div>
        <p className="mt-3 text-center text-sm">{charmName(charm, L.locale)}</p>
        <button type="button" className="wt-btn wt-btn-primary mt-3" onClick={() => setSheet('write')} data-testid="charm-next">
          {L.next}
        </button>
      </Sheet>

      {/* ---------- write the wish ---------- */}
      <Sheet open={sheet === 'write'} onClose={() => setSheet(null)} label={L.writeTo(nick)}>
        <div className="flex items-center gap-3">
          <span className="wt-charm-lg" dangerouslySetInnerHTML={{ __html: charmSvg(charm) }} />
          <h2 className="wt-h2 !text-left">{L.writeTo(nick)}</h2>
        </div>
        <textarea className="wt-paper mt-3" value={body} maxLength={MAX_LEN} onChange={(e) => setBody(e.target.value)} placeholder={L.letterPh} rows={6} data-testid="wish-text" autoFocus />
        <p className="mt-1 text-right text-xs opacity-70">{L.wishCount(body.length, MAX_LEN)}</p>
        <label className="wt-label" htmlFor="wt-from">
          {L.from}
        </label>
        <input id="wt-from" className="wt-input" value={from} maxLength={20} onChange={(e) => setFrom(e.target.value)} placeholder={L.fromPh} data-testid="wish-from" />
        <div className="mt-4 grid grid-cols-[1fr_2fr] gap-2">
          <button type="button" className="wt-btn wt-btn-secondary" onClick={() => setSheet('pick')}>
            {L.back}
          </button>
          <button type="button" className="wt-btn wt-btn-primary" disabled={sending} onClick={send} data-testid="wish-send">
            {L.hang}
          </button>
        </div>
        <LegalNote className="mt-3 text-center" />
      </Sheet>

      {/* ---------- sent ---------- */}
      <Sheet open={sheet === 'sent'} onClose={() => setSheet(null)} label={L.sentTitle}>
        <div className="flex flex-col items-center text-center" data-testid="wish-sent">
          <span className="wt-charm-xl wt-bounce" dangerouslySetInnerHTML={{ __html: charmSvg(charm) }} />
          <h2 className="wt-h2 mt-2">{L.sentTitle}</h2>
          <p className="mt-2">{L.sentBody(nick, dleft === 0)}</p>
          {!owner && (
            <Link to="/tree" className="wt-btn wt-btn-primary mt-5">
              {L.makeMine}
            </Link>
          )}
          <button type="button" className="wt-btn wt-btn-secondary mt-3" onClick={() => setSheet(null)}>
            {L.close}
          </button>
        </div>
      </Sheet>

      {/* ---------- share ---------- */}
      <ShareSheet open={sheet === 'share'} onClose={() => setSheet(null)} url={`${location.origin}/t/${id}`} L={L} nick={nick} />

      {/* ---------- owner style ---------- */}
      {owner && sheet === 'style' && (
        <StyleSheet
          L={L}
          letters={letters}
          meta={meta}
          onClose={() => setSheet(null)}
          onSave={async (next, allow, atXmas) => {
            const newDoc = { ...doc!, letters: next };
            try {
              const unlockAt = atXmas ? (meta.unlockAt ?? nextChristmas(new Date(serverNow), -new Date().getTimezoneOffset()).toISOString()) : null;
              const r = await api.updateWork(id, { doc: newDoc, allowDecorate: allow, unlockAt }, creds);
              setDoc(newDoc);
              setMeta(r.meta);
              if (local) idb.putWork({ ...local, doc: newDoc, meta: r.meta, updatedAt: new Date().toISOString() });
              await load();
              setSheet(null);
            } catch {
              toast(L.failed, 'error');
            }
          }}
        />
      )}

      {/* ---------- open a charm ---------- */}
      <Sheet open={!!open} onClose={() => setOpen(null)} label={open?.authorName ?? ''}>
        {open && (
          <div className="flex flex-col items-center text-center" data-testid="wish-open">
            <span className="wt-charm-xl" dangerouslySetInnerHTML={{ __html: charmSvg(open.placement?.assetId) }} />
            {open.private ? (
              <>
                <h2 className="wt-h2 mt-2">From. {open.authorName ?? L.anonymous}</h2>
                <p className="mt-2" data-testid="wish-private">
                  {L.privateBody(nick)}
                </p>
              </>
            ) : open.locked ? (
              <>
                <h2 className="wt-h2 mt-2">{L.lockedTitle}</h2>
                <p className="mt-1 text-sm">From. {open.authorName ?? L.anonymous}</p>
                <div className="wt-lock mt-3" data-testid="wish-locked">
                  <span className="text-3xl font-bold">D-{dleft}</span>
                  <p className="mt-1">{L.lockedBody(dleft)}</p>
                </div>
              </>
            ) : (
              <div className="wt-letter mt-3 w-full text-left" data-testid="wish-letter">
                {open.mine && <p className="mb-1 text-xs opacity-70">{L.yours}</p>}
                <p className="whitespace-pre-wrap" data-testid="wish-letter-body">
                  {open.body}
                </p>
                <p className="mt-4 text-right">From. {open.authorName ?? L.anonymous}</p>
              </div>
            )}
            {(owner || open.mine) && (
              <button type="button" className="mt-4 text-sm underline opacity-70" onClick={() => remove(open)} data-testid="wish-delete">
                {L.lang === 1 ? 'Remove this charm' : L.lang === 2 ? 'この飾りを外す' : '移除這個吊飾'}
              </button>
            )}
          </div>
        )}
      </Sheet>
    </Backdrop>
  );
}

function ShareSheet({ open, onClose, url, L, nick }: { open: boolean; onClose: () => void; url: string; L: LStrings; nick: string }) {
  const [qr, setQr] = useState('');
  useEffect(() => {
    if (open) QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: '#4a3428', light: '#fff9f0' } }).then(setQr);
  }, [open, url]);
  return (
    <Sheet open={open} onClose={onClose} label={L.share}>
      <h2 className="wt-h2">{L.share}</h2>
      <div className="mt-3 flex flex-col items-center gap-3">
        {qr && <img src={qr} alt="QR code" className="w-44 rounded-2xl border-2 border-[#ead9c2]" data-testid="tree-qr" />}
        <input className="wt-input text-center text-sm" readOnly value={url} onFocus={(e) => e.target.select()} data-testid="tree-url" />
        <div className="grid w-full grid-cols-2 gap-2">
          <button
            type="button"
            className="wt-btn wt-btn-primary"
            onClick={() => navigator.clipboard.writeText(url).then(() => toast(L.copied, 'success'), () => undefined)}
            data-testid="copy-link"
          >
            {L.lang === 1 ? 'Copy link' : L.lang === 2 ? 'リンクをコピー' : '複製連結'}
          </button>
          <button
            type="button"
            className="wt-btn wt-btn-secondary"
            onClick={() => {
              if (navigator.share) navigator.share({ title: L.treeOf(nick), url }).catch(() => undefined);
              else navigator.clipboard.writeText(url).then(() => toast(L.copied, 'success'), () => undefined);
            }}
          >
            {L.lang === 1 ? 'Share…' : L.lang === 2 ? '共有…' : '分享…'}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

function StyleSheet({ L, letters, meta, onClose, onSave }: { L: LStrings; letters: LetterTreeConfig; meta: WorkMeta; onClose: () => void; onSave: (l: LetterTreeConfig, allow: boolean, atXmas: boolean) => Promise<void> }) {
  const [v, setV] = useState(letters);
  const [allow, setAllow] = useState(meta.allowDecorate);
  const [atXmas, setAtXmas] = useState(!!meta.unlockAt);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open onClose={onClose} label={L.settings}>
      <h2 className="wt-h2">{L.settings}</h2>
      <label className="wt-label" htmlFor="wt-nick2">
        {L.nickname}
      </label>
      <input id="wt-nick2" className="wt-input" value={v.nickname} maxLength={20} onChange={(e) => setV({ ...v, nickname: e.target.value })} />
      <p className="wt-label">{L.chooseTree}</p>
      <div className="wt-opts">
        {TREE_STYLES.map((s) => (
          <button key={s.id} type="button" className="wt-opt" aria-pressed={v.tree === s.id} onClick={() => setV({ ...v, tree: s.id })}>
            <span className="wt-opt-img" dangerouslySetInnerHTML={{ __html: treeSvg(s.id, 'star', { id: 'st-' + s.id }) }} />
            {s.name[L.lang]}
          </button>
        ))}
      </div>
      <p className="wt-label">{L.chooseTopper}</p>
      <div className="wt-opts wt-opts-4">
        {TOPPERS.map((tp) => (
          <button key={tp.id} type="button" className="wt-opt" aria-pressed={v.topper === tp.id} onClick={() => setV({ ...v, topper: tp.id })}>
            {tp.name[L.lang]}
          </button>
        ))}
      </div>
      <p className="wt-label">{L.chooseSky}</p>
      <div className="wt-opts wt-opts-4">
        {SKIES.map((s) => (
          <button key={s.id} type="button" className="wt-opt" aria-pressed={v.sky === s.id} onClick={() => setV({ ...v, sky: s.id })}>
            <span className="wt-opt-sky" dangerouslySetInnerHTML={{ __html: skySvg(s.id, 'ss-' + s.id) }} />
            {s.name[L.lang]}
          </button>
        ))}
      </div>
      <p className="wt-label">{L.openTime}</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="wt-opt !flex-row !justify-center !py-3" aria-pressed={atXmas} onClick={() => setAtXmas(true)}>
          {L.atXmas}
        </button>
        <button type="button" className="wt-opt !flex-row !justify-center !py-3" aria-pressed={!atXmas} onClick={() => setAtXmas(false)}>
          {L.rightAway}
        </button>
      </div>
      <label className="mt-4 flex items-center justify-between gap-3 rounded-2xl border-2 border-[#ead9c2] bg-white px-4 py-3">
        <span>{L.allow}</span>
        <input type="checkbox" className="wt-switch" checked={allow} onChange={(e) => setAllow(e.target.checked)} data-testid="allow-decorate" />
      </label>
      <button
        type="button"
        className="wt-btn wt-btn-primary mt-4"
        disabled={busy || !v.nickname.trim()}
        onClick={async () => {
          setBusy(true);
          await onSave({ ...v, nickname: v.nickname.trim() }, allow, atXmas);
          setBusy(false);
        }}
        data-testid="style-save"
      >
        {L.save}
      </button>
    </Sheet>
  );
}

// ------------------------------------------------------------------ export

function svgImage(svg: string, w: number, h: number): Promise<HTMLImageElement> {
  const sized = svg.replace('width="100%" height="100%"', `width="${w}" height="${h}"`);
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sized);
  });
}

async function saveImage(L: LStrings, letters: LetterTreeConfig, nick: string, items: { message: PublicMessage; index: number }[]) {
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  await document.fonts.ready;
  g.drawImage(await svgImage(skySvg(letters.sky, 'ex'), W, H), 0, 0);
  const dark = SKIES.find((s) => s.id === letters.sky)?.dark;
  g.textAlign = 'center';
  g.fillStyle = dark ? '#fff' : '#4a3428';
  g.font = `700 76px Gaegu, Huninn, sans-serif`;
  g.fillText(L.treeOf(nick), W / 2, 130);
  g.font = `36px Huninn, Gaegu, sans-serif`;
  g.fillText(L.received(items.length), W / 2, 186);
  const tw = 820;
  const th = (tw * 520) / 400;
  const tx = (W - tw) / 2;
  const ty = H - th - 40;
  g.drawImage(await svgImage(treeSvg(letters.tree, letters.topper, { id: 'ex' }), tw, th), tx, ty);
  for (const { message, index } of items) {
    const [px, py] = SLOTS[index % PER_PAGE];
    const size = tw * 0.19;
    const cx = tx + (px / 100) * tw;
    const cy = ty + (py / 100) * th - size * 0.3;
    g.drawImage(await svgImage(charmSvg(message.placement?.assetId).replace(/width="100" height="100"/, 'width="100%" height="100%"'), size, size), cx - size / 2, cy, size, size);
    const name = message.authorName ?? '♡';
    g.font = `26px Huninn, Gaegu, sans-serif`;
    const nw = Math.min(g.measureText(name).width + 28, size * 1.4);
    g.fillStyle = '#fff6ea';
    g.strokeStyle = '#4a3428';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(cx - nw / 2, cy + size - 8, nw, 38, 19);
    g.fill();
    g.stroke();
    g.fillStyle = '#4a3428';
    g.fillText(name, cx, cy + size + 20, nw - 16);
  }
  const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'));
  downloadBlob(blob, `${nick || 'wish-tree'}.png`);
}
