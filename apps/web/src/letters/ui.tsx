import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import type { PublicMessage } from '@cw/shared';
import { useSettings } from '../store/settings';
import { charmSvg } from './charms';
import { PER_PAGE, SLOTS, SKIES, skySvg, treeSvg } from './scene';

type Lang = 0 | 1 | 2;
const pick = <T,>(l: Lang, a: T, b: T, c: T) => (l === 1 ? b : l === 2 ? c : a);

export function useL() {
  const locale = useSettings((s) => s.locale);
  const l: Lang = locale === 'en' ? 1 : locale === 'ja' ? 2 : 0;
  return useMemo(
    () => ({
      lang: l,
      locale,
      appTitle: pick(l, '聖誕祝福樹', 'Wish Tree', 'ウィッシュツリー'),
      tagline: pick(l, '做一棵聖誕樹\n朋友掛上祝福\n聖誕節一起打開', 'Plant a tree,\nfriends hang wishes,\nopen them on Christmas', 'ツリーを作って\n友だちがメッセージを飾り\nクリスマスにひらく'),
      create: pick(l, '建立我的聖誕樹', 'Make my tree', 'ツリーをつくる'),
      goMine: pick(l, '回到我的聖誕樹', 'Go to my tree', '自分のツリーへ'),
      nickname: pick(l, '你的暱稱', 'Your nickname', 'ニックネーム'),
      nickPh: pick(l, '朋友會看到這個名字', 'Friends will see this name', '友だちに表示される名前'),
      chooseTree: pick(l, '選一棵樹', 'Pick a tree', 'ツリーをえらぶ'),
      chooseSky: pick(l, '選擇背景', 'Backdrop', '背景'),
      chooseTopper: pick(l, '樹頂裝飾', 'Tree topper', 'てっぺんの飾り'),
      next: pick(l, '下一步', 'Next', 'つぎへ'),
      back: pick(l, '上一步', 'Back', 'もどる'),
      close: pick(l, '關閉', 'Close', '閉じる'),
      treeOf: (n: string) => pick(l, `${n} 的聖誕樹`, `${n}'s Christmas tree`, `${n}のクリスマスツリー`),
      received: (c: number) => pick(l, `已經收到 ${c} 則祝福`, `${c} wish${c === 1 ? '' : 'es'} received`, `メッセージ ${c} 件`),
      dday: (d: number) => (d > 0 ? pick(l, `聖誕節還有 ${d} 天`, `${d} day${d === 1 ? '' : 's'} until Christmas`, `クリスマスまであと ${d} 日`) : pick(l, '聖誕快樂，祝福可以打開了', 'Merry Christmas, wishes are open', 'メリークリスマス！ひらけるよ')),
      share: pick(l, '分享我的聖誕樹', 'Share my tree', 'ツリーをシェア'),
      copied: pick(l, '連結已複製', 'Link copied', 'リンクをコピーしました'),
      decorate: (n: string) => pick(l, `幫 ${n} 裝飾聖誕樹`, `Decorate ${n}'s tree`, `${n}のツリーを飾る`),
      makeMine: pick(l, '我也要做一棵', 'Make my own', '自分も作る'),
      pickCharm: pick(l, '選一個吊飾', 'Choose a charm', '飾りをえらぶ'),
      writeTo: (n: string) => pick(l, `寫給 ${n} 的祝福`, `A wish for ${n}`, `${n}へのメッセージ`),
      from: pick(l, '署名', 'From', 'なまえ'),
      fromPh: pick(l, '你的暱稱', 'Your nickname', 'あなたのニックネーム'),
      letterPh: pick(l, '想說的話', 'Your wish', 'メッセージ'),
      hang: pick(l, '掛上去', 'Hang it', '飾る'),
      sentTitle: pick(l, '祝福掛好了', 'Your wish is on the tree', '飾れました'),
      sentBody: (n: string, open: boolean) =>
        open ? pick(l, `${n} 現在就能看`, `${n} can read it now`, `${n}はすぐに読めます`) : pick(l, `${n} 聖誕節當天會打開`, `${n} opens it on Christmas Day`, `${n}はクリスマス当日にひらけます`),
      lockedTitle: pick(l, '還不能打開', 'Not yet', 'まだひらけません'),
      lockedBody: (d: number) => pick(l, `還有 ${d} 天才能打開`, `Opens in ${d} day${d === 1 ? '' : 's'}`, `あと ${d} 日、クリスマスにひらけます`),
      privateBody: (n: string) => pick(l, `只有 ${n} 看得到`, `Only ${n} can read this`, `${n}へのメッセージは${n}だけが読めます`),
      yours: pick(l, '你寫的祝福', 'Your wish', 'あなたのメッセージ'),
      emptyOwner: pick(l, '還沒有吊飾，把連結傳給朋友', 'No charms yet, share your link', 'まだ飾りがありません、リンクをシェア'),
      emptyGuest: pick(l, '來掛第一個祝福', 'Hang the first wish', '最初のメッセージを飾る'),
      settings: pick(l, '裝扮', 'Style', 'きせかえ'),
      save: pick(l, '儲存', 'Save', '保存'),
      allow: pick(l, '開放朋友裝飾', 'Friends can decorate', '友だちが飾れる'),
      closedNote: pick(l, '主人目前關閉了裝飾', 'Decorating is closed', '飾りつけは終了しました'),
      openTime: pick(l, '祝福打開時間', 'When wishes open', 'ひらける日'),
      atXmas: pick(l, '聖誕節當天', 'On Christmas', 'クリスマス当日'),
      rightAway: pick(l, '馬上就能看', 'Right away', 'すぐに'),
      openAnytime: pick(l, '祝福隨時都能打開', 'Wishes can be opened any time', 'メッセージはいつでも読めます'),
      quotaTree: pick(l, '你已經建立過作品了（每人限一件）', 'You have already created one (limit one per person)', 'すでに作成済みです（1人1件まで）'),
      quotaWish: pick(l, '你已經在這棵樹上留過祝福了（每人一則）', 'You already left a wish on this tree (one each)', 'このツリーにはもう書きました（1人1件）'),
      notFound: pick(l, '找不到這棵樹', 'Tree not found', 'ツリーが見つかりません'),
      failed: pick(l, '出了點問題，請再試一次', 'Something went wrong, try again', 'エラーが発生しました'),
      advanced: pick(l, '進階 2D 編輯器', 'Advanced 2D editor', '高度な2Dエディタ'),
      home: pick(l, '首頁', 'Home', 'ホーム'),
      page: (a: number, b: number) => `${a} / ${b}`,
      saveImage: pick(l, '存成圖片', 'Save image', '画像で保存'),
      wishCount: (c: number, max: number) => `${c}/${max}`,
      needNick: pick(l, '先取個暱稱吧', 'Pick a nickname first', 'ニックネームを入れてね'),
      needBody: pick(l, '寫點什麼吧', 'Write something first', 'メッセージを書いてね'),
      making: pick(l, '種樹中…', 'Planting…', 'つくっています…'),
      lettersOpen: pick(l, '打開祝福', 'Open', 'ひらく'),
      anonymous: pick(l, '匿名', 'Anonymous', '匿名'),
    }),
    [l, locale],
  );
}
export type LStrings = ReturnType<typeof useL>;

export function langName<T>(names: [T, T, T], l: Lang): T {
  return names[l];
}

/** Full-screen illustrated backdrop with gentle snowfall and paper grain. */
export function Backdrop({ sky, children }: { sky: string; children: ReactNode }) {
  const art = useMemo(() => skySvg(sky), [sky]);
  const flakes = useMemo(
    () =>
      Array.from({ length: 46 }, (_, i) => ({
        left: (i * 37.3) % 100,
        size: 3 + ((i * 7) % 6),
        dur: 9 + ((i * 13) % 11),
        delay: -((i * 1.7) % 18),
        drift: ((i % 5) - 2) * 14,
        op: 0.45 + ((i * 3) % 5) / 10,
      })),
    [],
  );
  const dark = SKIES.find((s) => s.id === sky)?.dark ?? false;
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute('content', dark ? '#121a36' : '#f6dfe6');
  }, [dark]);
  return (
    <div className={`wt-root ${dark ? 'wt-dark' : 'wt-light'}`}>
      <div className="wt-sky" aria-hidden dangerouslySetInnerHTML={{ __html: art }} />
      <div className="wt-snow" aria-hidden>
        {sky !== 'room' &&
          flakes.map((f, i) => (
            <span
              key={i}
              style={{ left: `${f.left}%`, width: f.size, height: f.size, opacity: f.op, animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s`, ['--drift' as string]: `${f.drift}px` }}
            />
          ))}
      </div>
      <div className="wt-grain" aria-hidden />
      <div className="wt-content">{children}</div>
    </div>
  );
}

export interface Hung {
  message: PublicMessage;
  index: number;
}

/** The tree with up to ten charms of the current page hanging on it. */
export function TreeView({
  style,
  topper,
  items,
  onOpen,
  ghost,
  pop,
}: {
  style: string;
  topper: string;
  items: Hung[];
  onOpen?: (m: PublicMessage) => void;
  ghost?: { charm: string; slot: number } | null;
  pop?: string | null;
}) {
  const art = useMemo(() => treeSvg(style, topper, { twinkle: true }), [style, topper]);
  return (
    <div className="wt-tree" data-testid="wish-tree">
      <div className="wt-tree-art" dangerouslySetInnerHTML={{ __html: art }} />
      {items.map(({ message: m, index }) => {
        const [x, y] = SLOTS[index % PER_PAGE];
        return (
          <button
            key={m.id}
            type="button"
            className={`wt-charm ${pop === m.id ? 'wt-pop' : ''}`}
            style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${(index % 5) * 0.35}s` }}
            onClick={() => onOpen?.(m)}
            data-testid="wish-charm"
            aria-label={m.authorName ?? 'wish'}
          >
            <span className="wt-charm-img" dangerouslySetInnerHTML={{ __html: charmSvg(m.placement?.assetId) }} />
            <span className="wt-charm-name">{m.authorName ?? '♡'}</span>
          </button>
        );
      })}
      {ghost && (
        <div className="wt-charm wt-ghost" style={{ left: `${SLOTS[ghost.slot % PER_PAGE][0]}%`, top: `${SLOTS[ghost.slot % PER_PAGE][1]}%` }} aria-hidden>
          <span className="wt-charm-img" dangerouslySetInnerHTML={{ __html: charmSvg(ghost.charm) }} />
        </div>
      )}
    </div>
  );
}

export function Sheet({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: ReactNode; label: string }) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open]);
  if (!open) return null;
  return (
    <div className="wt-sheet-wrap" role="dialog" aria-modal="true" aria-label={label} onClick={onClose}>
      <div className="wt-sheet" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="wt-x" onClick={onClose} aria-label="close">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          </svg>
        </button>
        {children}
      </div>
    </div>
  );
}

export function daysUntil(unlockAt: string | null | undefined, now: number) {
  if (!unlockAt) return 0;
  return Math.max(0, Math.ceil((new Date(unlockAt).getTime() - now) / 86400000));
}
