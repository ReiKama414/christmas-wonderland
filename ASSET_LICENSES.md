# ASSET_LICENSES

## 本專案原創

| 項目 | 來源 | 授權 |
| --- | --- | --- |
| 343 個程式產生的素材、12 套 2D 主題的場景與樹 | `packages/shared/src/assets/` 的程式產生 SVG | 本專案 |
| 祝福聖誕樹的 35 個吊飾、6 種樹、4 種背景 | `apps/web/src/letters/` 手寫 SVG | 本專案 |
| 3D 房間材質（壁紙、磚牆、地毯、木紋、針葉、夜景、火焰） | `apps/web/src/three/textures.ts` 以 Canvas 產生 | 本專案 |
| 3D 模型（樹、家具、壁爐、吊飾） | three.js 幾何體以程式組合 | 本專案 |
| 影片背景音樂（Bells、Music Box） | `lib/exporter.ts` 以 Web Audio 即時合成的原創旋律 | 本專案 |
| 網站圖示 `favicon.svg` | 手寫 SVG | 本專案 |

## 迷因貓咪照片（Wikimedia Commons）

修改內容：去背、縮小並轉成 WebP。網站的 `/terms` 頁也會列出作者與來源。

| 素材 | 原始檔案 | 作者 | 授權 |
| --- | --- | --- | --- |
| 震驚貓（`meme-cat-shocked`） | [Surprised young cat.JPG](https://commons.wikimedia.org/wiki/File:Surprised_young_cat.JPG) | T. Piesk | CC BY 3.0 |
| 懷疑貓（`meme-cat-skeptical`） | [Red tabby staring at camera (2023-08-27).jpg](https://commons.wikimedia.org/wiki/File:Red_tabby_staring_at_camera_(2023-08-27).jpg) | Roc0ast3r | CC0 |
| 尖叫貓（`meme-cat-screaming`） | [Angry cat by Juliet van Ree.jpg](https://commons.wikimedia.org/wiki/File:Angry_cat_by_Juliet_van_Ree.jpg) | Jvanree | CC0 |
| 拜託貓（`meme-cat-please`） | [Patterned Tabby Cat Standing.jpg](https://commons.wikimedia.org/wiki/File:Patterned_Tabby_Cat_Standing.jpg) | Panini! | CC0 |
| 吐舌貓（`meme-cat-blep`） | [Cat getting an itch in Nakano (2445950348).jpg](https://commons.wikimedia.org/wiki/File:Cat_getting_an_itch_in_Nakano_(2445950348).jpg) | Christopher Liang | CC BY 2.0 |
| 瞪眼貓（`meme-cat-staring`） | [Mo face.jpg](https://commons.wikimedia.org/wiki/File:Mo_face.jpg) | Kiaonfire | CC BY 4.0 |
| 胖橘（`meme-cat-chonky`） | [Red tabby staring at the camera.jpg](https://commons.wikimedia.org/wiki/File:Red_tabby_staring_at_the_camera.jpg) | Roc0ast3r | CC0 |
| 舉手貓（`meme-cat-hands-up`） | [Mime cat.jpg](https://commons.wikimedia.org/wiki/File:Mime_cat.jpg) | Andrew from Sheffield, UK | CC BY 2.0 |
| 拖鞋小貓（`meme-cat-slipper`） | [Matata the'Doll-faced persian kitten' in the boot..jpg](https://commons.wikimedia.org/wiki/File:Matata_the%27Doll-faced_persian_kitten%27_in_the_boot..jpg) | Rudolph.A.furtado | Public domain |
| 崩潰貓（`meme-cat-dramatic`） | [June scream-yawning (8316695960).jpg](https://commons.wikimedia.org/wiki/File:June_scream-yawning_(8316695960).jpg) | Keith Kissel from Durham, NC, USA | CC BY 2.0 |
| 冷眼貓（`meme-cat-unimpressed`） | [Bicolor cat staring at camera (2023-08-12).jpg](https://commons.wikimedia.org/wiki/File:Bicolor_cat_staring_at_camera_(2023-08-12).jpg) | Roc0ast3r | CC0 |
| 乖乖坐貓（`meme-cat-polite`） | [Scottish Fold - CFF cat show Heinola 2008-05-03 IMG 7882.JPG](https://commons.wikimedia.org/wiki/File:Scottish_Fold_-_CFF_cat_show_Heinola_2008-05-03_IMG_7882.JPG) | Heikki Siltala | CC BY 3.0 |
| 斜眼貓（`meme-cat-side-eye`） | [Cat Close Up.jpg](https://commons.wikimedia.org/wiki/File:Cat_Close_Up.jpg) | CoolKid1993 at en.wikipedia | Public domain |
| 異色瞳貓（`meme-cat-odd-eyed`） | [Odd-eyed Turkish Angora cat - 20080830.jpg](https://commons.wikimedia.org/wiki/File:Odd-eyed_Turkish_Angora_cat_-_20080830.jpg) | Karatas | Public domain |
| 嫌棄貓（`meme-cat-annoyed`） | [Black cat staring at the camera (2023-07-16).jpg](https://commons.wikimedia.org/wiki/File:Black_cat_staring_at_the_camera_(2023-07-16).jpg) | Roc0ast3r | CC0 |
| 大耳貓（`meme-cat-big-ears`） | [Savannah Cat closeup.jpg](https://commons.wikimedia.org/wiki/File:Savannah_Cat_closeup.jpg) | Jason Douglas | Public domain |

除了上表的照片，沒有使用其他下載的圖片、模型、HDRI、音效或來源不明的素材。祝福聖誕樹參考的是韓國「留言聖誕樹」這類網站的玩法；美術、文字與名稱都是本專案重新設計，沒有使用對方網站的素材。參考影片 `references/21286.mp4` 只用於分析與比對，不會出現在網站上，也不會打包進 Docker 映像（見 `.dockerignore`）。

## 字型（透過 @fontsource 自行託管，不連到 Google Fonts）

| 字型 | 用途 | 授權 |
| --- | --- | --- |
| Fredoka | 標題、文字吊飾與影片祝福文字的預設字型 | SIL OFL 1.1 |
| Nunito | 介面內文 | SIL OFL 1.1 |
| Gaegu | 祝福聖誕樹（韓系手寫風） | SIL OFL 1.1 |
| Huninn（粉圓體） | 祝福聖誕樹中文 | SIL OFL 1.1 |
| Zen Maru Gothic | 文字字型選項 | SIL OFL 1.1 |
| Caveat、Press Start 2P | 2D 文字、文字吊飾、影片祝福文字的字型選項 | SIL OFL 1.1 |

## 主要程式庫

| 套件 | 授權 |
| --- | --- |
| three、@react-three/fiber、@react-three/drei、konva、react-konva、zustand、qrcode、gifenc、react、react-router、fastify 及其外掛、zod、pg | MIT |
| postprocessing | Zlib |
| idb | ISC |
| mediabunny（WebCodecs 封裝） | MPL 2.0：未修改原始碼，直接以 npm 套件使用 |
| gsap | GSAP Standard License（免費使用，不得用於與 GSAP 競爭的工具） |
| @electric-sql/pglite | Apache 2.0 / PostgreSQL License |
| @aws-sdk/client-s3 | Apache 2.0 |
| ffmpeg（Docker 映像內，選用） | LGPL／GPL，依 Debian 套件；只以外部程式呼叫 |

完整的相依套件清單與授權以 `pnpm licenses list` 為準。

## 使用者上傳的內容

使用者上傳的照片與自製吊飾屬於使用者本人。服務條款（`/terms`）要求上傳者擁有使用權，並取得照片中人物的同意。
