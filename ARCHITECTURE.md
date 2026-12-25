# ARCHITECTURE

## 總覽

```
瀏覽器 (React 19 + Vite)
 ├─ 3D 房間：three + React Three Fiber + drei + postprocessing
 ├─ 2D 自由編輯器：Konva / react-konva
 ├─ 祝福聖誕樹：純 SVG + CSS 動畫（letters/）
 ├─ 吊飾工坊：Canvas 影像處理（去背、裁切、描邊、濾鏡）
 ├─ 輸出：Canvas → PNG/JPG；gifenc → GIF；mediabunny (WebCodecs) → WebM/MP4
 ├─ 狀態：zustand（編輯器、設定）
 └─ 本機儲存：IndexedDB（草稿、自製吊飾、素材收藏）、localStorage（權杖、設定）
        │  HTTPS JSON / multipart          │  WebSocket /ws
        ▼                                   ▼
Node.js (Fastify 5)
 ├─ routes/works.ts   作品、祝福、權限、IP 配額
 ├─ routes/misc.ts    上傳、轉檔、降臨節日曆、分享頁 OG 標籤
 ├─ realtime.ts       多人同步（op 廣播、在線名單、祝福即時推送）
 ├─ security.ts       安全標頭、CSP、trust proxy、圖片網址檢查
 └─ 靜態檔           apps/web/dist（hash 資源 immutable，index.html no-cache）
        │                    │
        ▼                    ▼
 PostgreSQL / PGlite     S3 (MinIO) / 本機磁碟
```

## Monorepo

| 套件 | 內容 |
| --- | --- |
| `packages/shared` | 型別、預設文件、文件操作（`applyOp`）、權限（`resolveRole`、`toPublicMessage`）、343 個程序化素材、16 張去背貓咪照片與 12 套 2D 主題。前後端共用同一份權限與 op 邏輯 |
| `apps/web` | 前端 |
| `apps/server` | API 與即時伺服器 |
| `e2e` | Playwright 測試與視覺擷取腳本 |

## 作品生命週期

1. **本機草稿**：開啟編輯器時在 IndexedDB 建立 `LocalWork`，不需登入，也不連伺服器。
2. **公開**：分享對話框呼叫 `POST /api/works`，取得 `ownerToken` 與 `editKey`（只存在建立者的瀏覽器）。伺服器記錄建立者 IP 做配額。
3. **編輯同步**：編輯器每次變更產生一個 `DocOp`，本機立即套用並送到 `/ws`；伺服器在每件作品的互斥鎖內套用、遞增 `revision`，再廣播給其他編輯者。拖曳中的預覽以 `transient` op 轉送，不寫入資料庫。另有 600 ms 防抖的整份 `PUT` 作為備援。
4. **訪客**：開啟 `/w/:id` 或 `/t/:id`，以 `decorator` 角色選吊飾、放到樹上、寫祝福（`POST …/messages`）。
5. **解鎖**：伺服器以自己的時間判斷是否解鎖；前端在解鎖時間到時重新抓取。

## 權限模型

`resolveRole({ isOwner, hasEditKey, allowDecorate })` → `owner` › `editor` › `decorator` › `viewer`。

| 動作 | owner | editor | decorator | viewer |
| --- | --- | --- | --- | --- |
| 看作品（私人作品） | ✓ | ✓ | 404 | 404 |
| 編輯文件 | ✓ | ✓ | | |
| 改標題、公開範圍、解鎖時間、重設連結、刪除 | ✓ | | | |
| 留祝福 | ✓ | ✓ | ✓ | |
| 審核、隱藏、刪除祝福 | ✓ | | | |
| 讀未解鎖祝福 | | | | |
| 讀祝福聖誕樹上的祝福 | ✓（解鎖後） | 寄件人本人 | 寄件人本人 | |

`toPublicMessage` 在伺服器端逐則產生「這個人可以看到的版本」，REST 與 WebSocket 廣播共用同一個函式。

## 3D 場景

- `Scene.tsx`：Canvas、相機（orbit／攝影／自動運鏡／展示）、後製、截圖與影片擷取 API（`sceneApi`）。
- `Room.tsx`：牆面、窗戶與窗外夜景、窗簾、沙發、壁爐（動態火焰）、花圈、聖誕襪、地毯、禮物。材質全部由 `textures.ts` 用 Canvas 產生。
- `Tree.tsx`：以 instanced 針葉卡片組成分層下垂的冷杉，密度依品質調整。
- `Ornaments.tsx`：19 種吊飾的幾何與材質；每個吊飾是一個阻尼單擺（放上或碰觸時擺動，往樹內方向受限），不使用通用物理引擎。
- `treeMath.ts`：樹表面座標 `(u, θ)` 與世界座標互換、吊飾防重疊（`resolveOverlap`）。
- 品質設定 `lib/device.ts`：Low／Medium／High／Ultra 控制陰影、後製、景深、針葉數量與像素比；手機預設 Low（高階手機 Medium），不會套用桌面設定。

## 影像與輸出

- 去背 `lib/imageproc.ts`：取樣邊框顏色後做洪水填充，再加魔術棒、筆刷修邊、收縮與羽化。全部在瀏覽器執行，不使用 AI 模型，因此對複雜背景的效果有限。
- 圖片輸出以 Canvas 合成，最大邊長依裝置限制（`maxExportEdge`，手機最高 2560，桌面 3840）。
- 影片：逐格擷取場景，依鏡頭路徑移動相機，加上祝福文字與轉場，以 WebCodecs 編碼；背景音樂可選內建合成曲或自行上傳的音檔。瀏覽器不支援 H.264 時可送到伺服器用 ffmpeg 轉 MP4。

## 國際化

`i18n/index.ts` 以 `[zh-TW, en, ja]` 三元組定義所有字串；祝福聖誕樹有自己的 `useL()`。
