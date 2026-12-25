# DEPLOYMENT

## Docker Compose（建議）

服務組成（[docker-compose.yml](docker-compose.yml)）：

| 服務 | 映像 | 用途 | 對外 |
| --- | --- | --- | --- |
| `app` | 本專案 [Dockerfile](Dockerfile) | Fastify API、WebSocket、前端靜態檔、ffmpeg 轉檔 | `APP_PORT`（預設 8787） |
| `db` | `postgres:17-alpine` | 作品、祝福、上傳紀錄 | 不對外 |
| `minio` | `minio/minio` | S3 相容物件儲存（照片、縮圖） | 不對外；檔案經由 app 的 `/uploads/*` 提供 |
| `minio-init` | `minio/mc` | 建立 bucket 並設為非公開 | 執行一次即結束 |

步驟：

1. 複製設定檔，並把每個 `change-me` 換成隨機值（例如 `openssl rand -base64 32`）：

   ```powershell
   Copy-Item deploy/.env.docker.example .env
   ```

2. 建置並啟動：

   ```powershell
   docker compose up -d --build
   ```

3. 開啟 `http://<主機>:8787`。到「設定」頁輸入 `ADMIN_TOKEN`，你自己就不受 IP 配額與速率限制。

`app` 容器以非 root 的 `node` 使用者執行，根目錄唯讀（只有 `/data` volume 與 `/tmp` tmpfs 可寫），並開啟 `no-new-privileges`。資料庫遷移在啟動時自動執行。

> 開發環境沒有安裝 Docker，所以這份 Compose 與 Dockerfile 沒有實際建置驗證過。已用相同的指令（`node --import tsx src/index.ts`、`pnpm install --frozen-lockfile`）在本機以正式環境變數驗證過；第一次部署時請留意建置輸出。

## HTTPS 與反向代理

對外公開時請在前面放一層 HTTPS 反向代理，範例見 [deploy/Caddyfile.example](deploy/Caddyfile.example)。設定：

- `PUBLIC_BASE_URL=https://你的網域`：用於分享連結與社群預覽圖；以 `https://` 開頭時伺服器會送出 HSTS。
- `TRUST_PROXY=true`：只相信**一層**代理加上的 `X-Forwarded-For`。如果有多層（例如 Cloudflare → Caddy），設成層數（`2`），或代理的 IP／CIDR 清單（`10.0.0.0/8,127.0.0.1`）。
- **沒有反向代理時務必保持 `TRUST_PROXY=false`**，否則任何人都能偽造 IP 繞過配額，或冒充 `ADMIN_IPS`。
- 代理的上傳大小上限至少要 230 MB（伺服器端 MP4 轉檔的上限）。
- WebSocket 路徑是 `/ws`，代理需要支援 Upgrade（Caddy 預設支援）。

## 環境變數

| 變數 | 預設 | 說明 |
| --- | --- | --- |
| `PORT` | `8787` | 監聽埠 |
| `PUBLIC_BASE_URL` | `http://localhost:8787` | 對外網址 |
| `DATABASE_URL` | 空 | PostgreSQL 連線字串；空白時使用內建 PGlite（`DATA_DIR/pg`） |
| `DATA_DIR` | `.data` | PGlite 與本機上傳的存放位置 |
| `S3_ENDPOINT` `S3_REGION` `S3_BUCKET` `S3_ACCESS_KEY` `S3_SECRET_KEY` | 空 | 物件儲存；`S3_ENDPOINT` 空白時存本機磁碟 |
| `UPLOAD_LIMIT_MB` | `12` | 單張圖片上限 |
| `FFMPEG_PATH` | `ffmpeg` | 伺服器端 WebM→MP4，只在瀏覽器無法用 WebCodecs 直接輸出 MP4 時使用；沒有 ffmpeg 時這種瀏覽器只能輸出 WebM／GIF |
| `ADMIN_TOKEN` | 空 | 管理者權杖（請求標頭 `X-Admin-Token`）；豁免 IP 配額與速率限制，可下架作品 |
| `ADMIN_IPS` | 空 | 豁免配額的固定 IP，逗號分隔 |
| `TRUST_PROXY` | `false` | 見上節 |
| `CORS_ORIGINS` | 空 | 允許跨來源呼叫 API 的網域；預設只允許同源 |
| `SITE_CONTACT` | 空 | 顯示在服務條款／隱私權頁的聯絡方式 |
| `WEB_DIST` | `../web/dist` | 前端建置輸出位置 |

## 不用 Docker 的部署

```powershell
pnpm install --frozen-lockfile
pnpm --filter @cw/web build
pnpm start
```

以 systemd、pm2 或 Windows 服務常駐 `pnpm start`。設定 `DATABASE_URL` 指向 PostgreSQL，可在多台機器之間保持資料一致；PGlite 只適合單機。

## 備份

- PostgreSQL：`docker compose exec db pg_dump -U cw christmas_wonderland > backup.sql`
- MinIO：備份 `minio-data` volume，或用 `mc mirror`。
- 使用者也可以在每件作品的「輸出 → 作品 JSON 備份」自行下載。

## 更新

```powershell
docker compose up -d --build
```

前端資源檔名帶 hash，`index.html` 一律 `no-cache`；更新後使用者重新整理即可取得新版，不會載到舊的程式碼。
