# Christmas Wonderland

自架的聖誕節互動創作平台：3D 聖誕房間、韓系 2D 祝福聖誕樹、2D 自由編輯器、吊飾工坊，以及分享、留言、定時解鎖、多人共同編輯與圖片／影片輸出。

美術由程式產生（SVG／Canvas），另有 16 張授權明確的去背貓咪照片；字型自行託管，不呼叫任何付費或第三方 API，也沒有追蹤或分析工具。

## 功能一覽

| 模式 | 路徑 | 內容 |
| --- | --- | --- |
| 3D 聖誕房間 | `/studio/3d` | 參考模式（重現 `references/21286.mp4`）與強化模式；拖曳吊飾到樹上、燈串分層、品質 Low–Ultra、攝影／自動運鏡／全螢幕、輸出圖片與影片 |
| 2D 祝福聖誕樹 | `/tree` → `/t/:id` | 建立自己的樹 → 分享連結 → 朋友選吊飾、寫祝福 → 聖誕節當天主人才能打開（伺服器控管） |
| 2D 自由編輯器 | `/studio/2d` | Konva 編輯器：12 套主題、圖層、群組、對齊吸附、Undo/Redo、文字、圖片去背、賀卡 |
| 吊飾工坊 | `/workshop` | 上傳圖片 → 裁切／去背／描邊／濾鏡 → 19 種吊飾外型 → 2D/3D 預覽 → 存入「我的吊飾」 |
| 分享頁 | `/w/:id` | 唯讀、訪客裝飾、秘密祝福、留言審核、QR Code、社群預覽圖 |
| 其他 | `/advent` `/works` `/terms` `/privacy` | 降臨節日曆、我的作品／時光膠囊、服務條款、隱私權政策 |

介面支援繁體中文、English、日本語。

## 快速開始（開發）

需求：Node.js 22 以上（開發使用 24）、pnpm 12。

```powershell
pnpm install
pnpm --filter @cw/web build
pnpm start
```

開啟 <http://localhost:8787>。沒有設定 `DATABASE_URL` 時使用內建 PGlite（WASM 版 PostgreSQL，資料在 `apps/server/.data`），沒有設定 `S3_ENDPOINT` 時圖片存在本機磁碟。

前端熱更新開發：

```powershell
pnpm dev
```

Vite 在 <http://localhost:5173>，`/api`、`/uploads`、`/ws` 會代理到 8787。

## 自架部署

```powershell
Copy-Item deploy/.env.docker.example .env
docker compose up -d --build
```

詳見 [DEPLOYMENT.md](DEPLOYMENT.md)。

## 測試

```powershell
pnpm --filter @cw/server test
pnpm --filter @cw/web typecheck
pnpm e2e
```

結果見 [TEST_REPORT.md](TEST_REPORT.md)。

## 文件

| 文件 | 內容 |
| --- | --- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | 系統架構、資料流、權限模型 |
| [FEATURE_MATRIX.md](FEATURE_MATRIX.md) | 參考影片功能（R-xx）與新增功能（E-xx）的實作與驗證狀態 |
| [REFERENCE_ANALYSIS.md](REFERENCE_ANALYSIS.md) | 參考影片分析 |
| [VISUAL_COMPARISON.md](VISUAL_COMPARISON.md) | 3D 參考模式逐輪比對紀錄與尚存差異 |
| [API_SPEC.md](API_SPEC.md) | HTTP 與 WebSocket API |
| [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) | 資料表 |
| [SECURITY.md](SECURITY.md) | 安全與隱私措施 |
| [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) | 視覺語言 |
| [ASSET_CATALOG.md](ASSET_CATALOG.md) / [ASSET_LICENSES.md](ASSET_LICENSES.md) | 素材清單與授權 |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Docker Compose 與反向代理 |
| [TEST_REPORT.md](TEST_REPORT.md) | 測試結果 |
| [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md) | 進度與待辦 |
| [CHANGELOG.md](CHANGELOG.md) | 變更紀錄 |
| [AGENTS.md](AGENTS.md) | 開發規範 |
