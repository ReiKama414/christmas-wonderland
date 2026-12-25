# SECURITY

安全與隱私的實作說明。回報漏洞請聯絡站台管理者（`SITE_CONTACT`），請勿存取或破壞他人資料。

## 威脅與對策

| 威脅 | 對策 | 位置 | 測試 |
| --- | --- | --- | --- |
| 偷看未解鎖或不是寫給自己的祝福 | 伺服器依角色、解鎖時間與 `ownerOnly` 過濾，未授權時根本不送出 `body`；WebSocket 廣播也逐一依連線者過濾 | `packages/shared/src/permissions.ts`、`routes/works.ts`、`realtime.ts` | server 測試 3 項；E2E 檢查 API 回應不含內文 |
| 冒充作品主人或共同編輯者 | 主人權杖與編輯金鑰為 24 bytes 隨機值，資料庫只存 SHA-256，以 `timingSafeEqual` 比對；主人可重設編輯連結，持舊連結的即時連線會立刻中斷 | `auth.ts` | server 測試 |
| 私人作品外洩 | 非主人／編輯者一律回 404；作品改為私人時，已連線的訪客會被中斷 | `routes/works.ts`、`realtime.ts` | server 測試 |
| 偽造 IP 繞過配額或冒充 `ADMIN_IPS` | 預設不信任 `X-Forwarded-For`；`TRUST_PROXY=true` 只相信一層代理，也可指定層數或代理 IP | `security.ts` | server 測試 2 項 |
| 洗版、暴力嘗試、資源耗盡 | 全域每分鐘 300 次；建立作品 10、祝福 10、上傳 30、轉檔 3、儲存 240 次／分鐘；每 IP 每日上傳 200 張；WebSocket 每連線每秒 120 則、每 IP 50 條連線、每房間 100 人；管理者豁免 | `app.ts`、`routes/*.ts`、`realtime.ts` | server 測試 |
| XSS | React 一律以文字輸出使用者內容；`dangerouslySetInnerHTML` 只用於查表產生的內建 SVG；網頁 CSP `script-src 'self'`、`object-src 'none'`、`frame-ancestors 'none'` | `security.ts` | 瀏覽器實測無 CSP 違規 |
| 惡意上傳 | 只收 PNG/JPEG/WebP/GIF/SVG，並比對檔頭位元組；`/uploads/*` 加 `nosniff` 與 `sandbox` CSP，SVG 即使直接開啟也無法執行腳本 | `routes/misc.ts` | server 測試 |
| 透過作品內容追蹤訪客 IP | 作品與吊飾的圖片欄位只接受站內 `/uploads/...` 或 `data:image/*`，拒絕外部網址、`javascript:`、`data:text/html`；CSP `img-src 'self' data: blob:` 作為第二道防線 | `security.ts` `findUnsafeUrl` | server 測試 |
| ffmpeg 被利用（SSRF、讀取伺服器檔案、耗盡 CPU） | 檢查 EBML 檔頭、強制 `-f matroska`、`-protocol_whitelist file`、120 秒逾時、同時只跑一個工作 | `routes/misc.ts` | — |
| 跨站請求 | 驗證走請求標頭裡的權杖，不用 Cookie；CORS 預設只允許同源 | `app.ts` | server 測試 |
| 點擊劫持、Referrer 外洩 | `X-Frame-Options: DENY`、`frame-ancestors 'none'`、`Referrer-Policy: same-origin`；共同編輯金鑰放在網址的 `#` 片段，不會送到伺服器或其他網站 | `security.ts` | — |

## 隱私

詳細內容見站內 `/privacy`（三種語言）。重點：

- 不使用 Cookie、廣告、分析或追蹤工具，瀏覽時不連到任何第三方。
- IP 只用於配額與速率限制，不會出現在任何頁面或 API 回應；`/api/admin/check` 只對管理者回傳 IP。伺服器日誌只記錄方法與路徑。
- 照片在瀏覽器中經 Canvas 重新輸出後才上傳，EXIF（含 GPS）會被移除；去背在使用者裝置上執行。
- 刪除作品時，作品內容、所有祝福、寄件人 IP、暱稱與建立者 IP 都會刪除，只留下一個空的編號。管理者下架作品時也一樣。
- 上傳者 IP 在 30 天後自動清除。

## 已知限制

- IP 配額可用不同網路（例如行動網路）繞過；同一個 NAT 後的多人（學校、公司）會共用配額。這是使用者指定的取捨。
- WebSocket 的主人權杖放在連線網址的查詢字串。伺服器日誌不記錄查詢字串，但反向代理的存取日誌可能會記錄，請關閉或遮蔽代理日誌中的查詢字串。
- 封存的祝福在伺服器上是明文；能存取資料庫的人可以讀到。
- 服務條款與隱私權政策是依本程式的實際行為撰寫的範本；正式營運前請依所在地法規檢視。
