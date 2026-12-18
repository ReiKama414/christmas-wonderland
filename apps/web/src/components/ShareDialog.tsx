import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { nextChristmas, type Visibility } from '@cw/shared';
import { useT } from '../i18n';
import { api, ApiError } from '../lib/api';
import type { LocalWork } from '../lib/idb';
import { publishWork, shareUrls } from '../lib/works';
import { useSettings } from '../store/settings';
import { Icon, Modal, Segmented, Toggle, toast } from './ui';
import { LegalNote } from '../pages/Legal';

function toLocalInput(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function ShareDialog({ open, onClose, work, onPublished, thumbnail }: { open: boolean; onClose: () => void; work: LocalWork | null; onPublished: (w: LocalWork) => void; thumbnail: () => Promise<string | null> }) {
  const t = useT();
  const displayName = useSettings((s) => s.displayName);
  const [title, setTitle] = useState(work?.title ?? '');
  const [ownerName, setOwnerName] = useState(displayName);
  const [visibility, setVisibility] = useState<Visibility>(work?.meta?.visibility ?? 'unlisted');
  const [allowDecorate, setAllowDecorate] = useState(work?.meta?.allowDecorate ?? true);
  const [requireApproval, setRequireApproval] = useState(work?.meta?.requireApproval ?? false);
  const [unlockMode, setUnlockMode] = useState<'none' | 'christmas' | 'custom'>(work?.meta?.unlockAt ? 'custom' : 'christmas');
  const [customUnlock, setCustomUnlock] = useState(toLocalInput(work?.meta?.unlockAt ?? null));
  const [busy, setBusy] = useState(false);
  const [canCreate, setCanCreate] = useState(true);
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    if (!open || !work) return;
    setTitle(work.title);
    if (!work.serverId) {
      api
        .quota()
        .then((q) => setCanCreate(q.canCreate))
        .catch(() => setCanCreate(true));
    } else {
      setCanCreate(true);
    }
    if (work.meta) {
      setVisibility(work.meta.visibility);
      setAllowDecorate(work.meta.allowDecorate);
      setRequireApproval(work.meta.requireApproval);
      const xmas = nextChristmas(new Date()).toISOString();
      setUnlockMode(!work.meta.unlockAt ? 'none' : work.meta.unlockAt === xmas ? 'christmas' : 'custom');
      setCustomUnlock(toLocalInput(work.meta.unlockAt));
    }
  }, [open, work?.id]);
  const urls = work ? shareUrls(work) : null;
  useEffect(() => {
    if (urls?.view) QRCode.toDataURL(urls.view, { margin: 1, width: 220, color: { dark: '#2a1c14', light: '#fbf4e4' } }).then(setQr);
    else setQr(null);
  }, [urls?.view]);

  const publish = async () => {
    if (!work) return;
    setBusy(true);
    try {
      const unlockAt = unlockMode === 'none' ? null : unlockMode === 'christmas' ? nextChristmas(new Date()).toISOString() : customUnlock ? new Date(customUnlock).toISOString() : null;
      const thumb = await thumbnail().catch(() => null);
      const w = await publishWork(work, { title: title || work.title, ownerName: ownerName || 'Santa', visibility, allowDecorate, requireApproval, unlockAt }, thumb);
      onPublished(w);
      toast(t('saved'), 'success');
    } catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      toast(code === 'IP_QUOTA_WORK' ? t('quotaWork') : `${t('failed')}: ${(e as Error).message}`, 'error');
    } finally {
      setBusy(false);
    }
  };
  const copy = async (s: string) => {
    await navigator.clipboard?.writeText(s).catch(() => {});
    toast(t('copied'), 'success');
  };
  return (
    <Modal open={open} onClose={onClose} title={t('shareTitle')} wide>
      <div className="grid gap-5 sm:grid-cols-[1fr_auto]">
        <div className="space-y-3">
          <label className="block">
            <span className="label">{t('title')}</span>
            <input className="field" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} data-testid="share-title" />
          </label>
          <label className="block">
            <span className="label">{t('yourName')}</span>
            <input className="field" value={ownerName} maxLength={40} onChange={(e) => setOwnerName(e.target.value)} />
          </label>
          <Segmented
            label={t('visibility')}
            value={visibility}
            options={[
              { value: 'public', label: t('public') },
              { value: 'unlisted', label: t('unlisted') },
              { value: 'private', label: t('private') },
            ]}
            onChange={setVisibility}
          />
          <Toggle label={t('allowDecorate')} checked={allowDecorate} onChange={setAllowDecorate} testId="share-allow-decorate" />
          <Toggle label={t('requireApproval')} checked={requireApproval} onChange={setRequireApproval} />
          <Segmented
            label={t('sealedUntil')}
            value={unlockMode}
            options={[
              { value: 'none', label: t('none') },
              { value: 'christmas', label: t('unlockAtChristmas') },
              { value: 'custom', label: t('customUnlock') },
            ]}
            onChange={setUnlockMode}
          />
          {unlockMode === 'custom' && <input type="datetime-local" className="field" value={customUnlock} onChange={(e) => setCustomUnlock(e.target.value)} data-testid="share-unlock" />}
          {!work?.serverId && !canCreate && (
            <p className="rounded-xl border-2 border-cranberry/40 bg-cranberry/10 px-3 py-2 text-xs font-bold text-cranberry" data-testid="share-quota-reached">
              {t('quotaWork')}
            </p>
          )}
          <button className="btn btn-primary" onClick={publish} disabled={busy || !work || (!work.serverId && !canCreate)} data-testid="share-publish">
            <Icon name="share" /> {busy ? t('publishing') : work?.serverId ? t('save') : t('publish')}
          </button>
          <LegalNote />
        </div>
        <div className="w-full sm:w-60">
          {urls ? (
            <div className="space-y-3">
              <div>
                <span className="label">{t('viewLink')}</span>
                <div className="flex gap-1">
                  <input readOnly className="field text-xs" value={urls.view} data-testid="share-view-url" />
                  <button className="btn btn-icon" onClick={() => copy(urls.view)} aria-label={t('copyLink')}>
                    <Icon name="copy" />
                  </button>
                </div>
              </div>
              {urls.edit && (
                <div>
                  <span className="label">{t('editLink')}</span>
                  <div className="flex gap-1">
                    <input readOnly className="field text-xs" value={urls.edit} data-testid="share-edit-url" />
                    <button className="btn btn-icon" onClick={() => copy(urls.edit!)} aria-label={t('copyLink')}>
                      <Icon name="copy" />
                    </button>
                  </div>
                </div>
              )}
              {qr && (
                <figure>
                  <span className="label">{t('qrCode')}</span>
                  <img src={qr} alt="QR" className="w-full rounded-lg border-2 border-ink" data-testid="share-qr" />
                </figure>
              )}
              {work?.meta?.thumbnailUrl && (
                <figure>
                  <span className="label">{t('socialPreview')}</span>
                  <img src={work.meta.thumbnailUrl} alt="" className="w-full rounded-lg border-2 border-ink" />
                </figure>
              )}
            </div>
          ) : (
            <p className="text-sm text-ink-soft">{t('publish')} → {t('viewLink')} · {t('qrCode')}</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
