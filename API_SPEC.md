# API_SPEC

Base URL：同源。所有 JSON 端點使用 `application/json`。錯誤格式：`{ "error": "CODE", "message"?: string }`。

## 驗證標頭

| 標頭 | 意義 |
| --- | --- |
| `X-Work-Token` | 作品主人權杖（建立作品時回傳一次，只存在瀏覽器） |
| `X-Edit-Key` | 共同編輯金鑰（分享的編輯連結 `#edit=` 片段） |
| `X-Client-Token` | 訪客自己的隨機權杖，用來辨識「我寫的祝福」 |
| `X-Admin-Token` | 站台管理者，豁免 IP 配額與速率限制 |

角色由 `resolveRole` 決定：`owner` › `editor` › `decorator`（允許裝飾時）› `viewer`。

## 速率限制

超過時回 `429 { error: "RATE_LIMITED" }`。每分鐘：全域 300、`POST /api/works` 10、`PUT /api/works/:id` 240、`POST …/messages` 10、`POST /api/uploads` 30、`POST /api/transcode` 3、縮圖與重設金鑰 20。管理者豁免。

## 作品

### `POST /api/works`
建立公開作品。Body：`{ kind: '2d'|'3d', doc, title?, ownerName?, visibility?: 'public'|'unlisted'|'private', allowDecorate?, requireApproval?, unlockAt?: ISO|null }`。

- `201 { meta, ownerToken, editKey }`
- `429 IP_QUOTA_WORK`：每個 IP 只能有一件未刪除的作品（管理者除外）
- `413 DOC_TOO_LARGE`：文件超過 4 MB
- `400 UNSAFE_URL`：圖片欄位含外部網址或腳本網址

### `GET /api/works?kind=&year=&limit=`
公開作品牆，最多 60 筆。`{ works: WorkMeta[] }`

### `GET /api/works/:id`
`{ meta, doc, role }`。私人作品對非主人／編輯者回 404。

### `PUT /api/works/:id`
主人或編輯者。Body：`{ doc?, baseRevision?, title?, ownerName?, visibility?, allowDecorate?, requireApproval?, unlockAt? }`；後六個欄位只有主人能改（否則 `403 OWNER_ONLY`）。`baseRevision` 不符時回 `409 REVISION_CONFLICT`。

### `DELETE /api/works/:id`
主人。刪除作品內容、所有祝福與相關個資，只留下 id。

### `POST /api/works/:id/edit-key`
主人。產生新的編輯金鑰，舊的立即失效，持舊金鑰的即時連線會被中斷。`{ editKey }`

### `POST /api/works/:id/thumbnail`
主人或編輯者。`{ dataUrl: 'data:image/(png|jpeg|webp);base64,…' }` → `{ url }`

## 祝福

### `GET /api/works/:id/messages`
`{ messages: PublicMessage[], now }`。每則依呼叫者過濾：

- `locked: true`：未到解鎖時間，沒有 `body`。
- `private: true`：祝福聖誕樹（文件含 `letters`）上，不是主人也不是寄件人，沒有 `body`。
- `status: 'pending'|'hidden'`：只有主人看得到。

### `POST /api/works/:id/messages`
Body：`{ authorName?, body (1–2000), isSecret, unlockAt?, placement?: { x?, y?, u?, theta?, assetId?, designId?, design?, scale? } }`。

- `201 { message }`
- `403 DECORATING_CLOSED`
- `429 IP_QUOTA_MESSAGE`：每個 IP 在每棵樹只能留一則（主人與管理者除外）

作品設定了 `unlockAt` 時，所有祝福都封存到該時間；個別祝福可以設定更晚的時間。

### `PATCH /api/works/:id/messages/:mid`
主人。`{ status: 'pending'|'approved'|'hidden' }`

### `DELETE /api/works/:id/messages/:mid`
主人，或帶著相同 `X-Client-Token` 的寄件人。

## 上傳與輸出

### `POST /api/uploads`
`multipart/form-data`，欄位 `file`。PNG/JPEG/WebP/GIF/SVG，大小上限 `UPLOAD_LIMIT_MB`，會比對檔頭。每 IP 每日 200 張。`201 { id, url: '/uploads/img/…' }`

### `GET /uploads/*`
回傳上傳的檔案，`Cache-Control: immutable`，`Content-Security-Policy: sandbox`。

### `POST /api/transcode`
`multipart` WebM（≤200 MB，需為 EBML 格式）→ `video/mp4`。同時只處理一件（忙碌時 `503 BUSY`），沒有 ffmpeg 時 `501 FFMPEG_UNAVAILABLE`。

### `GET /api/transcode/available`
`{ available: boolean }`

## 其他

| 端點 | 回應 |
| --- | --- |
| `GET /api/time` | `{ now }`：伺服器時間（倒數與解鎖以此為準） |
| `GET /api/quota` | `{ admin, worksUsed, worksLimit, canCreate }` |
| `GET /api/admin/check` | `{ admin }`；管理者另外回傳 `ip` |
| `DELETE /api/admin/works/:id` | 管理者下架作品（同作品刪除）；非管理者回 404 |
| `GET /api/advent?tz=` | 24 扇門，未到日期的門沒有內容 |
| `GET /api/site` | `{ contact }` |
| `GET /w/:id`、`GET /t/:id` | 單頁應用的 HTML，附 Open Graph 預覽標籤（私人作品不附） |

## WebSocket `/ws`

查詢參數：`work`（必填）、`token`（主人）、`edit`（編輯金鑰）、`client`（訪客權杖）、`name`（顯示名稱，≤30 字）。

關閉代碼：`4404` 找不到或已刪除、`4403` 無權限或權限被撤銷、`4429` 連線數或訊息量超過上限。

伺服器 → 用戶端：

| `t` | 內容 |
| --- | --- |
| `hello` | `{ you, role, revision, color }` |
| `peers` | `{ peers: { id, name, color, role }[] }` |
| `presence` | `{ id, name, color, cursor, selection }` |
| `op` | `{ op, from, revision? , transient? }` |
| `ack` / `reject` | `{ clientSeq, revision? }` |
| `doc` | 整份文件被 `PUT` 取代時 `{ doc, revision }` |
| `meta` | `{ meta }` |
| `message` | 依該連線者過濾後的 `PublicMessage` |
| `message-removed` | `{ id }` |

用戶端 → 伺服器：

| `t` | 內容 |
| --- | --- |
| `presence` | `{ cursor?, selection?: string[], name? }` |
| `op` | `{ op: DocOp, clientSeq, transient? }`：需要主人或編輯者；`transient` 只轉送（拖曳預覽，≤64 KB），否則套用並遞增 revision |
