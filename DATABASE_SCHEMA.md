# DATABASE_SCHEMA

PostgreSQL（正式環境）或 PGlite（單機／開發，同一套 SQL）。遷移檔在 `apps/server/migrations/`，啟動時依檔名順序執行並記錄在 `schema_migrations`。

## `works`

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `id` | TEXT PK | 短 id，出現在分享網址 |
| `kind` | TEXT | `2d` / `3d` |
| `title` / `owner_name` | TEXT | 標題、主人暱稱 |
| `owner_token_hash` | TEXT | 主人權杖的 SHA-256 |
| `edit_key_hash` | TEXT NULL | 共同編輯金鑰的 SHA-256 |
| `visibility` | TEXT | `public` / `unlisted` / `private` |
| `allow_decorate` | BOOLEAN | 是否允許訪客掛吊飾、留祝福 |
| `require_approval` | BOOLEAN | 祝福需主人審核 |
| `unlock_at` | TIMESTAMPTZ NULL | 作品層級的封存時間（例如聖誕節早上） |
| `year` | INTEGER | 建立年份（歷年作品收藏） |
| `doc` | JSONB | 作品文件 `Doc2D` / `Doc3D`，上限 4 MB |
| `thumbnail_key` | TEXT NULL | 社群預覽圖的物件鍵 |
| `revision` | INTEGER | 每次寫入 +1，用於衝突偵測 |
| `creator_ip` | TEXT NULL | 建立者 IP，只用於「每 IP 一件作品」 |
| `created_at` / `updated_at` | TIMESTAMPTZ | |
| `deleted_at` | TIMESTAMPTZ NULL | 刪除時間；刪除時同時清空 `doc`、`title`、`owner_name`、`creator_ip`、`thumbnail_key`、`edit_key_hash` |

索引：`(visibility, created_at DESC) WHERE deleted_at IS NULL`、`(creator_ip) WHERE deleted_at IS NULL`。

## `messages`（祝福）

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `id` | TEXT PK | |
| `work_id` | TEXT FK → works ON DELETE CASCADE | |
| `author_name` | TEXT NULL | 署名；空值為匿名 |
| `body` | TEXT | 內文（≤2000 字）；未授權時永不送出 |
| `is_secret` | BOOLEAN | 秘密祝福 |
| `unlock_at` | TIMESTAMPTZ NULL | 個別祝福的解鎖時間（實際以它和作品 `unlock_at` 較晚者為準） |
| `status` | TEXT | `pending` / `approved` / `hidden` |
| `placement` | JSONB NULL | 吊飾位置與外型（2D：x,y／3D：u,theta），可含訪客自製吊飾 |
| `sender_token_hash` | TEXT NULL | 寄件人權杖的 SHA-256，用於「重看／刪除我寫的」 |
| `sender_ip` | TEXT NULL | 寄件人 IP，只用於「每棵樹每 IP 一則」 |
| `created_at` | TIMESTAMPTZ | |

索引：`(work_id, created_at)`、`(work_id, sender_ip)`。作品刪除時整批刪除。

## `uploads`

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `id` | TEXT PK | |
| `key` | TEXT UNIQUE | 物件鍵 `img/<id>.<ext>` |
| `mime` / `size` | TEXT / INTEGER | |
| `uploader_ip` | TEXT NULL | 每日上傳上限用，30 天後自動清為 NULL |
| `created_at` | TIMESTAMPTZ | |

## 不在伺服器上的資料

- 未公開的作品、自製吊飾、自訂素材、收藏與最近使用：瀏覽器 IndexedDB。
- 主人權杖、編輯金鑰、訪客權杖、語言與畫質設定：瀏覽器 localStorage。
