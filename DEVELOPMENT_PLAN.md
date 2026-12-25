# DEVELOPMENT_PLAN

## 已完成

| 階段 | 內容 |
| --- | --- |
| 1. 參考分析 | FFmpeg 擷取關鍵影格、[REFERENCE_ANALYSIS.md](REFERENCE_ANALYSIS.md)、功能對照 |
| 2. 基礎架構 | pnpm monorepo、共用型別與權限、Fastify + PGlite／PostgreSQL + 本機／S3 儲存 |
| 3. 3D 房間 | 參考模式與強化模式、拖曳放置、燈串、品質分級、攝影與運鏡 |
| 4. 2D | 自由編輯器（12 主題）；依使用者要求改為韓系祝福聖誕樹作為主要 2D 玩法 |
| 5. 工坊與素材 | 19 種吊飾、去背與修邊、343 個程序化素材 |
| 6. 社交 | 分享、QR、秘密祝福、伺服器控管解鎖、審核、多人同步、降臨節日曆 |
| 7. 輸出 | PNG／JPG／透明 PNG／GIF／WebM／MP4、影片鏡頭路徑與音樂、JSON 備份 |
| 8. IP 配額 | 每 IP 一件作品、每樹每 IP 一則祝福、管理者豁免；豁免者的留言不記錄 IP，不會占用同 IP 訪客的名額 |
| 9. 視覺比對 | 4 輪比對與修正（[VISUAL_COMPARISON.md](VISUAL_COMPARISON.md)） |
| 10. 安全與隱私 | 安全標頭與 CSP、分路由速率限制、trust proxy、轉檔防護、WebSocket 限制、外部網址過濾、刪除即清除個資、服務條款與隱私權政策 |
| 11. 測試 | 伺服器 20 項、Playwright 10 個流程 × 2 組裝置設定（[TEST_REPORT.md](TEST_REPORT.md)） |
| 12. 部署 | Dockerfile、Docker Compose（PostgreSQL、MinIO）、Caddy 範例 |

## 尚未完成或需要再驗證

| 項目 | 說明 | 優先 |
| --- | --- | --- |
| Docker 實機建置 | 開發機沒有 Docker，Compose 與映像未實際建置過 | 高 |
| 3D 樹身顏色 | 亮度與層次已接近參考影片，下半部略偏綠 | 低 |
| 自動去背 | 網站內的去背以邊框顏色推算，複雜背景效果有限；內建的真貓照片是開發時用本機 BiRefNet 模型去背 | 低 |
| 實機效能 | 低階裝置只用 CPU 降速模擬，未在實體舊手機上量測 | 中 |
| 法律文件 | 條款與隱私權政策需營運者依所在地法規檢視 | 營運前 |
