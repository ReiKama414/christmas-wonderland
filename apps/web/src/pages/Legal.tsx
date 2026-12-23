import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PHOTO_CREDITS } from '@cw/shared';
import { useSettings } from '../store/settings';

type Lang = 'zh-TW' | 'en' | 'ja';
type Block = { h: string; p: string[] };
type Doc = { title: string; updated: string; intro: string; blocks: Block[] };

const UPDATED = '2026-12-10';

const PRIVACY: Record<Lang, Doc> = {
  'zh-TW': {
    title: '隱私權政策',
    updated: `最後更新：${UPDATED}`,
    intro: '這個網站不需要註冊、不使用 Cookie、沒有廣告，也不使用任何分析或追蹤工具；字型與素材都由本站自行提供，瀏覽時不會連到任何第三方服務。以下說明我們實際儲存的資料',
    blocks: [
      {
        h: '我們儲存哪些資料',
        p: [
          'IP 位址：當你公開作品、留下祝福或上傳圖片時，伺服器會記錄你的 IP，只用來防止濫用（每個 IP 只能公開一件作品、在每棵樹只能留一則祝福、每天有上傳上限）。IP 不會出現在任何頁面或 API 回應，也不會顯示給其他使用者。伺服器的存取紀錄只記錄請求方法與路徑，不記錄 IP',
          '你送出的內容：作品標題、暱稱、樹的設計、祝福內容、署名，以及你上傳的圖片',
          '瀏覽器中的權杖：建立作品或留下祝福時，會在你的瀏覽器（localStorage）存一組隨機權杖，用來證明你是作品主人或寄件人。伺服器只保存它的雜湊值。清除瀏覽器資料後將無法再管理該作品',
          '本機草稿：還沒公開的作品只存在你自己的裝置（IndexedDB），不會上傳',
        ],
      },
      {
        h: '誰看得到你的內容',
        p: [
          '祝福聖誕樹上的祝福只有樹的主人看得到（寄件人可以重看自己寫的那則）。在解鎖時間之前，連主人也看不到內容；這個限制由伺服器執行，未解鎖的內容不會送到任何人的瀏覽器',
          '作品可以設定為公開（出現在作品牆）、不公開連結（知道連結的人可以看）或私人（只有主人與共同編輯者）',
          '共同編輯連結等同編輯權限，請只交給信任的人；主人可以隨時重設連結，舊連結會立即失效',
        ],
      },
      {
        h: '照片與圖片',
        p: [
          '上傳前，圖片會在你的瀏覽器中重新輸出，照片裡的 EXIF 資訊（包含拍攝地點 GPS）會被移除。去背在你的裝置上執行，不會傳到外部服務',
          '請只上傳你有權使用的圖片；含有他人肖像時，請先取得對方同意',
        ],
      },
      {
        h: '保存期限與刪除',
        p: [
          '作品存在期間，相關資料會一直保存。主人刪除作品時，作品內容、所有祝福、寄件人 IP、暱稱與建立者 IP 都會一併從資料庫刪除，只保留一個空的編號，讓舊連結顯示「找不到」',
          '寄件人可以隨時刪除自己寫的祝福，主人也可以隱藏或刪除樹上的祝福',
          '用於每日上傳上限的上傳者 IP 會在 30 天後自動清除',
        ],
      },
      {
        h: '自架站台',
        p: ['本專案可以自行架設。每個站台由各自的管理者營運，資料保存在該站台的伺服器上；如有資料相關請求，請聯絡該站台的管理者'],
      },
      {
        h: '兒童',
        p: ['未滿 13 歲的使用者請在家長或監護人陪同下使用，並且不要在祝福中留下姓名、電話、地址等個人資料'],
      },
    ],
  },
  en: {
    title: 'Privacy Policy',
    updated: `Last updated: ${UPDATED}`,
    intro: 'No sign-up, no cookies, no ads, no analytics or tracking. Fonts and art are served by this site itself, so browsing never contacts a third party. This is what we actually store.',
    blocks: [
      {
        h: 'What we store',
        p: [
          'IP address: when you publish a work, leave a wish or upload an image, the server records your IP solely to prevent abuse (one public work per IP, one wish per tree per IP, a daily upload limit). IPs are never shown on any page, returned by the API or revealed to other users. Server access logs contain only the request method and path, not IPs.',
          'What you submit: titles, nicknames, tree designs, wish text, signatures and uploaded images.',
          'A token in your browser: creating a work or a wish stores a random token in localStorage that proves you are its owner or sender. The server keeps only its hash. If you clear browser data you can no longer manage that work.',
          'Local drafts: unpublished works stay on your device (IndexedDB) and are never uploaded.',
        ],
      },
      {
        h: 'Who can see your content',
        p: [
          'Wishes on a wish tree are readable only by the tree owner (a sender can re-read their own). Before the unlock time not even the owner can read them; the server enforces this and never sends locked text to any browser.',
          'Works can be public (shown in the gallery), unlisted (anyone with the link) or private (owner and co-editors only).',
          'A co-edit link grants edit rights: share it only with people you trust. The owner can reset it at any time and the old link stops working immediately.',
        ],
      },
      {
        h: 'Photos and images',
        p: [
          'Images are re-encoded in your browser before upload, which strips EXIF metadata including GPS location. Background removal runs on your device, not on an external service.',
          'Only upload images you have the right to use, and get consent before using someone else’s likeness.',
        ],
      },
      {
        h: 'Retention and deletion',
        p: [
          'Data is kept for as long as the work exists. When the owner deletes a work, its content, every wish, sender IPs, names and the creator IP are erased from the database; only an empty id remains so old links show “not found”.',
          'Senders can delete their own wish at any time; owners can hide or delete wishes on their tree.',
          'Uploader IPs used for the daily upload limit are cleared automatically after 30 days.',
        ],
      },
      { h: 'Self-hosted instances', p: ['This project can be self-hosted. Each instance is run by its own operator and stores data on its own server; contact that operator for any data request.'] },
      { h: 'Children', p: ['Users under 13 should use the site with a parent or guardian and must not put names, phone numbers or addresses in wishes.'] },
    ],
  },
  ja: {
    title: 'プライバシーポリシー',
    updated: `最終更新：${UPDATED}`,
    intro: '登録不要、Cookie・広告・アクセス解析・トラッキングは一切使いません。フォントや素材はこのサイト自身が配信するため、閲覧中に第三者のサービスへ接続することはありません。実際に保存するデータは以下のとおりです',
    blocks: [
      {
        h: '保存するデータ',
        p: [
          'IP アドレス：作品の公開、メッセージの投稿、画像のアップロード時に、不正利用防止の目的に限って IP を記録します（1 IP につき公開作品 1 件、ツリーごとにメッセージ 1 件、1 日のアップロード上限）。IP はページや API の応答に含まれず、他のユーザーに表示されることもありません。サーバーのアクセスログはメソッドとパスのみで、IP は記録しません',
          '送信された内容：タイトル、ニックネーム、ツリーのデザイン、メッセージ本文、署名、アップロード画像',
          'ブラウザ内のトークン：作品やメッセージを作成すると、所有者・送信者であることを示すランダムなトークンを localStorage に保存します。サーバーにはハッシュ値のみ保存されます。ブラウザのデータを消去すると、その作品は管理できなくなります',
          'ローカル下書き：未公開の作品はお使いの端末（IndexedDB）にのみ保存され、アップロードされません',
        ],
      },
      {
        h: '内容を見られる人',
        p: [
          'メッセージツリーのメッセージを読めるのはツリーの持ち主だけです（送信者は自分のメッセージを読み返せます）。開封日時までは持ち主も読めません。これはサーバーが制御しており、未開封の本文がブラウザに送られることはありません',
          '作品は公開（ギャラリーに表示）、限定公開（リンクを知っている人）、非公開（持ち主と共同編集者のみ）から選べます',
          '共同編集リンクは編集権限そのものです。信頼できる相手にだけ共有してください。持ち主はいつでもリンクを再発行でき、古いリンクは直ちに無効になります',
        ],
      },
      {
        h: '写真と画像',
        p: [
          '画像はアップロード前にブラウザ内で再エンコードされ、位置情報（GPS）を含む EXIF 情報が削除されます。背景除去はお使いの端末上で実行され、外部サービスには送信されません',
          '使用権のある画像だけをアップロードし、他人の肖像を使う場合は事前に同意を得てください',
        ],
      },
      {
        h: '保存期間と削除',
        p: [
          '作品が存在する間はデータを保存します。持ち主が作品を削除すると、作品の内容、すべてのメッセージ、送信者の IP、名前、作成者の IP がデータベースから削除され、古いリンクが「見つかりません」と表示されるよう空の ID だけが残ります',
          '送信者はいつでも自分のメッセージを削除でき、持ち主はツリー上のメッセージを非表示・削除できます',
          '1 日のアップロード上限に使うアップロード者の IP は 30 日後に自動的に消去されます',
        ],
      },
      { h: 'セルフホスト', p: ['本プロジェクトはセルフホストできます。各サイトはそれぞれの管理者が運営し、データはそのサーバーに保存されます。データに関するご依頼はそのサイトの管理者へご連絡ください'] },
      { h: 'お子さま', p: ['13 歳未満の方は保護者と一緒にご利用ください。メッセージに氏名・電話番号・住所などを書かないでください'] },
    ],
  },
};

const TERMS: Record<Lang, Doc> = {
  'zh-TW': {
    title: '服務條款',
    updated: `最後更新：${UPDATED}`,
    intro: '使用本網站（建立作品、分享連結、掛吊飾或留下祝福）即表示你同意以下條款',
    blocks: [
      { h: '你的內容', p: ['你上傳或寫下的內容仍屬於你。你同意本站為了提供服務（儲存、顯示給你選擇分享的對象、產生縮圖與分享預覽）而使用這些內容', '你必須擁有上傳內容的權利，包括圖片的著作權與照片中人物的同意'] },
      {
        h: '禁止的行為',
        p: [
          '違法內容；騷擾、霸凌、仇恨或威脅；任何涉及未成年人的性內容；未經同意公開他人的個人資料；侵害著作權或商標；惡意程式、釣魚或詐騙連結；垃圾訊息與廣告',
          '濫用服務：規避 IP 限制或速率限制、大量自動化存取、攻擊或癱瘓服務、未經授權測試或利用系統漏洞',
        ],
      },
      { h: '管理與移除', p: ['樹的主人可以隱藏或刪除自己樹上的祝福，也可以關閉讓朋友裝飾', '站台管理者可以移除違反本條款的內容或整件作品，必要時不另行通知'] },
      { h: '封存的祝福', p: ['解鎖時間由伺服器控管，但請不要在祝福中寫入密碼、證件號碼等敏感資料'] },
      { h: '服務現狀', p: ['本服務依現狀免費提供，不保證不中斷或不遺失資料。重要作品請使用「輸出 → 作品 JSON 備份」自行保存'] },
      { h: '回報問題', p: ['發現安全漏洞或不當內容，請聯絡站台管理者。請負責任地揭露漏洞，不要存取或破壞他人的資料'] },
      { h: '條款變更', p: ['條款更新時會修改本頁的日期；更新後繼續使用即表示同意新的條款'] },
    ],
  },
  en: {
    title: 'Terms of Service',
    updated: `Last updated: ${UPDATED}`,
    intro: 'By using this site — creating works, sharing links, hanging ornaments or leaving wishes — you agree to these terms.',
    blocks: [
      { h: 'Your content', p: ['What you upload or write stays yours. You let this site use it as needed to run the service: storing it, showing it to the people you choose to share with, and generating thumbnails and link previews.', 'You must have the rights to what you upload, including image copyright and consent from people in your photos.'] },
      {
        h: 'Not allowed',
        p: [
          'Illegal content; harassment, bullying, hate or threats; any sexual content involving minors; publishing someone’s personal information without consent; copyright or trademark infringement; malware, phishing or scam links; spam and advertising.',
          'Abusing the service: evading IP or rate limits, bulk automated access, attacking or overloading the service, or probing or exploiting vulnerabilities without authorization.',
        ],
      },
      { h: 'Moderation and removal', p: ['Tree owners can hide or delete wishes on their tree and can close decorating.', 'The site operator may remove content or whole works that break these terms, without notice where necessary.'] },
      { h: 'Sealed wishes', p: ['Unlock times are enforced by the server, but do not put passwords, ID numbers or other sensitive data in a wish.'] },
      { h: 'As-is service', p: ['The service is free and provided as is, without a guarantee of uptime or against data loss. Keep important works with Export → Work JSON backup.'] },
      { h: 'Reporting', p: ['Report security issues or abusive content to the site operator. Please disclose vulnerabilities responsibly and do not access or damage other people’s data.'] },
      { h: 'Changes', p: ['When these terms change the date above is updated; continuing to use the site means you accept the new terms.'] },
    ],
  },
  ja: {
    title: '利用規約',
    updated: `最終更新：${UPDATED}`,
    intro: '本サイトを利用する（作品の作成、リンクの共有、オーナメントの飾り付け、メッセージの投稿）ことで、以下の規約に同意したものとみなします',
    blocks: [
      { h: 'あなたのコンテンツ', p: ['アップロード・投稿した内容の権利はあなたに残ります。サービス提供に必要な範囲（保存、共有相手への表示、サムネイルやリンクプレビューの生成）で本サイトが利用することに同意するものとします', 'アップロードする内容について、画像の著作権や写真に写る人の同意など、必要な権利を持っている必要があります'] },
      {
        h: '禁止事項',
        p: [
          '違法なコンテンツ、嫌がらせ・いじめ・差別・脅迫、未成年者に関わる性的コンテンツ、同意のない個人情報の公開、著作権・商標の侵害、マルウェア・フィッシング・詐欺リンク、スパムや広告',
          'サービスの悪用：IP 制限やレート制限の回避、大量の自動アクセス、サービスへの攻撃や過負荷、許可のない脆弱性の調査・悪用',
        ],
      },
      { h: '管理と削除', p: ['ツリーの持ち主は自分のツリーのメッセージを非表示・削除でき、飾り付けを締め切ることもできます', 'サイト管理者は本規約に違反する内容や作品を、必要に応じて予告なく削除できます'] },
      { h: '封印されたメッセージ', p: ['開封日時はサーバーが管理しますが、パスワードや身分証番号などの機密情報はメッセージに書かないでください'] },
      { h: '現状有姿での提供', p: ['本サービスは無料で現状のまま提供され、稼働やデータの保全を保証しません。大切な作品は「書き出し → 作品 JSON バックアップ」で保存してください'] },
      { h: '報告', p: ['セキュリティ上の問題や不適切な内容はサイト管理者へご連絡ください。脆弱性は責任ある方法で開示し、他人のデータにアクセスしたり破損させたりしないでください'] },
      { h: '規約の変更', p: ['規約を変更した場合は上記の日付を更新します。変更後も利用を続けることで新しい規約に同意したものとみなします'] },
    ],
  },
};

const CONTACT: Record<Lang, string> = { 'zh-TW': '站台聯絡方式', en: 'Contact', ja: 'お問い合わせ' };
const OTHER: Record<Lang, { terms: string; privacy: string; home: string }> = {
  'zh-TW': { terms: '服務條款', privacy: '隱私權政策', home: '回首頁' },
  en: { terms: 'Terms of Service', privacy: 'Privacy Policy', home: 'Home' },
  ja: { terms: '利用規約', privacy: 'プライバシーポリシー', home: 'ホーム' },
};

/** Inline "by continuing you agree…" line for create / publish / send actions. */
export function LegalNote({ className = '' }: { className?: string }) {
  const lang = useLang();
  const o = OTHER[lang];
  const pre = { 'zh-TW': '繼續即表示你同意', en: 'By continuing you agree to the', ja: '続行すると' }[lang];
  const and = { 'zh-TW': '與', en: 'and', ja: 'と' }[lang];
  const post = { 'zh-TW': '', en: '.', ja: 'に同意したものとみなします' }[lang];
  return (
    <p className={`text-[11px] leading-snug opacity-75 ${className}`} data-testid="legal-note">
      {pre}{lang === 'en' ? ' ' : ''}
      <Link to="/terms" target="_blank" rel="noopener" className="underline">
        {o.terms}
      </Link>
      {lang === 'en' ? ' ' : ''}{and}{lang === 'en' ? ' ' : ''}
      <Link to="/privacy" target="_blank" rel="noopener" className="underline">
        {o.privacy}
      </Link>
      {post}
    </p>
  );
}

function useLang(): Lang {
  const l = useSettings((s) => s.locale);
  return l === 'en' || l === 'ja' ? l : 'zh-TW';
}

const CREDITS: Record<Lang, { h: string; note: string; by: string }> = {
  'zh-TW': { h: '貓咪照片來源', note: '以下照片取自 Wikimedia Commons，已去背並縮小', by: '作者' },
  en: { h: 'Cat photo credits', note: 'These photos come from Wikimedia Commons; backgrounds were removed and sizes reduced.', by: 'by' },
  ja: { h: '猫写真のクレジット', note: 'Wikimedia Commons の写真です。背景を切り抜き、縮小しています', by: '作者' },
};

export default function Legal({ kind }: { kind: 'terms' | 'privacy' }) {
  const lang = useLang();
  const d = (kind === 'terms' ? TERMS : PRIVACY)[lang];
  const o = OTHER[lang];
  const [contact, setContact] = useState<string | null>(null);
  useEffect(() => {
    document.title = `${d.title} · Christmas Wonderland`;
  }, [d.title]);
  useEffect(() => {
    fetch('/api/site')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setContact(j?.contact ?? null))
      .catch(() => {});
  }, []);
  return (
    <main className="min-h-dvh bg-paper text-ink" data-testid={`legal-${kind}`}>
      <article className="mx-auto max-w-2xl px-5 py-10 leading-relaxed">
        <nav className="mb-8 flex flex-wrap gap-4 text-sm font-bold">
          <Link to="/" className="underline">
            {o.home}
          </Link>
          <Link to={kind === 'terms' ? '/privacy' : '/terms'} className="underline">
            {kind === 'terms' ? o.privacy : o.terms}
          </Link>
        </nav>
        <h1 className="font-display text-3xl">{d.title}</h1>
        <p className="mt-1 text-sm opacity-70">{d.updated}</p>
        <p className="mt-6">{d.intro}</p>
        {d.blocks.map((b) => (
          <section key={b.h} className="mt-8">
            <h2 className="text-lg font-extrabold">{b.h}</h2>
            {b.p.map((t, i) => (
              <p key={i} className="mt-2">
                {t}
              </p>
            ))}
          </section>
        ))}
        {kind === 'terms' && (
          <section className="mt-8" data-testid="photo-credits">
            <h2 className="text-lg font-extrabold">{CREDITS[lang].h}</h2>
            <p className="mt-2">{CREDITS[lang].note}</p>
            <ul className="mt-2 list-disc pl-5 text-sm">
              {PHOTO_CREDITS.map((c) => (
                <li key={c.id} className="break-words">
                  <a href={c.source} className="underline" target="_blank" rel="noreferrer noopener">
                    {c.title}
                  </a>{' '}
                  — {CREDITS[lang].by} {c.author}, {c.license}
                </li>
              ))}
            </ul>
          </section>
        )}
        {contact && (
          <section className="mt-8">
            <h2 className="text-lg font-extrabold">{CONTACT[lang]}</h2>
            <p className="mt-2 break-all">{contact}</p>
          </section>
        )}
      </article>
    </main>
  );
}
