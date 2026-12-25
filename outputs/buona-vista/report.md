# Buona Vista 飛行場景試點

2026 年 12 月 25 日　·　基線 `ae9f742`　·　Flight Mode 分區 `08_07`

**建議採用手製地標、可重用組屋外牆同局部鋪地。** 低飛時，The Star Vista 嘅雙層弧形簷篷同懸空上蓋最易認。去到街角，組屋窗框、走廊同路緣先至顯出分別。高清正射影像值得留畀高空遠景，建議先複核近照同真機表現，暫緩購買整區 3D 網格。

**試點代價**　主頁 gzip 增加 8,034 B，冇額外地圖請求。首兩輪桌面平均 59.82 → 58.54 FPS，直屏觸控模擬 59.79 → 59.90 FPS。追加兩輪遇到高負載，下面列出全部數字。CPU 降速四倍時，兩版都未穩定達到 30 FPS。未測手機實機。

[四頁決策摘要 PDF](../../output/pdf/buona-vista.pdf)　·　[拉動或並排比較 13 組機位](../../output/playwright/buona-vista/compare.html)　·　[精選對照大圖](../../output/playwright/buona-vista/comparison.jpg)　·　[桌面起飛](../../output/playwright/buona-vista/flight/smoke.jpg)　·　[直屏起飛](../../output/playwright/buona-vista/flight/smoke-touch.jpg)

**試飛**　用提供完整地圖嘅網頁版，揀 **Flight Mode → Start from → Buona Vista → Free flight**。商場喺右前方，越過高架鐵路望向橙色直條就係 Ghim Moh Valley。按 `C` 或撳 **View** 切換視角。直接喺磁碟開遊戲只會載入基本地圖，呢個起點會停用。固定地面鏡頭只供取證。

## 睇邊幾個位置

| 位置 | 低飛對照 | 地面對照 | 觀察 |
| --- | --- | --- | --- |
| The Star Vista | [72 米](../../output/playwright/buona-vista/compare.html#star-flight) | [正門](../../output/playwright/buona-vista/compare.html#star-ground) · [中庭](../../output/playwright/buona-vista/compare.html#atrium) | 原版 42 米平頂樓改成 75 米摺面上蓋。玻璃幕牆、斜柱、三層露台同開放前地喺[入夜後](../../output/playwright/buona-vista/compare.html#blue-hour)仍然分得開。 |
| Ghim Moh Valley | [70 米](../../output/playwright/buona-vista/compare.html#valley-flight) · [窗帶](../../output/playwright/buona-vista/compare.html#windows) | [兩座](../../output/playwright/buona-vista/compare.html#valley-ground) · [22 座](../../output/playwright/buona-vista/compare.html#block-22) · [23 座](../../output/playwright/buona-vista/compare.html#block-23) | 畫面左邊係 23 座，右邊係 22 座，保留各自輪廓。灰白牆、藍綠窗、橙色分段直條同兩列走廊開口取代通用方窗。兩座門牌配色相反。[天台](../../output/playwright/buona-vista/compare.html#roof)加咗女兒牆、格柵同機房。 |
| Ghim Moh Link | [23 米](../../output/playwright/buona-vista/compare.html#path-flight) | [路邊](../../output/playwright/buona-vista/compare.html#path-ground) | 約 151 米路段有錯縫鋪磚、紅磚邊、矮路緣、斜口、排水格、樹同灌木。支路接到大堂，兩座中間保留車輛出入口。 |

[兩區同框](../../output/playwright/buona-vista/compare.html#area)可以核對商場、鐵路同兩座組屋嘅相對位置。所有原圖都係實際遊戲畫面，1600 × 900，同一組用相同座標、目標、視角、模擬時間、天氣同光照。地面鏡頭固定喺地圖基準面上 1.65 米。畫面隱藏機身同儀表，車同列車位置可能略有不同。詳見[原版機位](../../output/playwright/buona-vista/before/shots.json)同[試點機位](../../output/playwright/buona-vista/after/shots.json)。

## 選擇下一步

| 方向 | 最有用嘅位置 | 建議同限制 |
| --- | --- | --- |
| A　參考相片自建 | 地標外形、住宅立面、近地路段 | **優先保留呢套做法。** 已有可玩效果同量度數據。挑選主要航線，自製少量標誌建築。其餘用實際外框配搭可重用嘅窗帶、遮簷同屋頂。近睇仍然見到重複圖案，尤其係窗戶同綠化。 |
| B　高解像正射影像 | 高空睇地塊、球場、綠化邊界 | 可用作遠景補充。樹冠遮住路面，樓影固定，側面同簷底冇資料。以 10 cm/像素計，試點一塊 26 × 13 cm 嘅磚只有 2.6 × 1.3 像素。行人路依然要靠本地材質。 |
| C　現成模型或有貼圖嘅實景網格 | 大片天際線、遠處複雜建築群 | 先要求同區樣本同權利證明。簡模可幫手核對體量。掃描網格要拆走重複車、樹、鐵路同地面，修補中庭，另做碰撞、夜景同遠近層次。暫緩採購。 |

**B 同 C 只評估公開文件同樣例。** 以下於 2026-12-25 查閱，未有明確標示影像取得日期嘅產品，唔以網頁更新日當拍攝日。未接駁服務、下載供應商地圖或量度佢哋嘅幀率。

- **本地航攝**　[Woolpert 為 SLA 做嘅項目](https://woolpert.com/projects/singapore-smart-city/)有 10 cm 正射影像交予獲授權政府用戶，並提及下一階段約 20 萬幢貼圖建築。[SLA 土地數據目錄](https://www.sla.gov.sg/geospatial/digitised-land-information/)有道路同建築外框。呢幾項資料都未確認可取得 Buona Vista 嘅可商用嘅最新網格。[OneMap 條款](https://www.onemap.gov.sg/legal/termsofuse.html)亦要按實際用途核實。
- **商業影像**　[Nearmap 澳洲垂直航攝](https://www.nearmap.com/au/products/imagery/vertical)列出 5.5–7.5 cm/像素。[離線交付說明](https://help.nearmap.com/kb/articles/130-about-nearmap-offline-content)提到冇覆蓋嘅地方可以留空。新加坡覆蓋同遊戲再分發權待確認。[Airbus Pléiades Neo](https://www.space-solutions.airbus.com/imagery/our-optical-and-radar-satellite-imagery/pleiades-neo/)提供 30 cm 衛星影像作另一個尺度對照，[使用範圍按產品授權](https://space-solutions.airbus.com/legal/terms-and-conditions/)。以一個 2,560 米見方分區計，10 cm 影像有 25,600² 像素，未壓縮 RGBA8 約 2.44 GiB，連多級縮圖約 3.26 GiB。30 cm 底層仍約 278 MiB。呢個係容量推算，實作要分塊、壓縮、校色同按距離載入。
- **現成組屋**　[NUS Urban Analytics Lab 嘅 HDB3D](https://ual.sg/post/2019/08/25/release-of-3d-building-open-data-of-hdbs-in-singapore/)（2019-08-25）係按外框拉高嘅 LOD1。[資料庫](https://github.com/ualsg/hdb3d-data)標示 MIT，列明有錯配、遺漏同重疊。可作地址配對複核，仍要處理上游 HDB、OSM 署名同授權，另建外牆。
- **商業網格**　[3D CAD Browser 嘅 Singapore City 2025](https://www.3dcadbrowser.com/3d-model/singapore-city-singapore-2025)（Jim Snecker，2025-12 上載）標示東經 103.8227–103.8713。**本區約東經 103.785–103.789，喺範圍外。** 29.21 km² 分 429 塊，樹、車、地面同樓宇合併，每塊 4096² 貼圖按 RGBA8 約 64 MiB，未計縮圖。[平台條款](https://www.3dcadbrowser.com/Terms)容許商業項目，限制獨立轉售或免費轉交，上載者嘅來源權利同瀏覽器端交付方式仍待核實。
- **線上網格**　[Google Photorealistic 3D Tiles](https://developers.google.com/maps/documentation/tile/3d-tiles)要查[精細 3D 覆蓋](https://developers.google.com/maps/documentation/javascript/3d/coverage)同[顯示署名、快取及匯出限制](https://developers.google.com/maps/documentation/tile/policies)。未有可離線打包嘅授權，亦超出今次範圍。

### 分階段工作量

以下係美術同工程合計人日估算，假設現有工具可重用，未計授權費、採購同等待供應商時間。今次本地試點原估 3–5 個工作日，以下工作全部留待揀定方向先做。

1. **複核 1–2 人日**　用有拍攝日期嘅近照確認油漆同鋪地。用中階 Android 同 iPhone 實機量入區延遲、峰值記憶體、連飛 10 分鐘嘅 p95 同 p99。建議以 p95 ≤ 33.3 ms 同冇持續退化做首個門檻。複查桌面偶發慢幀同遠近切換。
2. **A 局部擴展 6–11 人日**　下一個示範區用一個地標 2–4 日、同類組屋 8 座每座 0.25–0.5 日、半公里路段 1–2 日，另加整合驗收 1 日。擴大前將每區專屬資料移出共用主頁，先以實測訂每區預算同優先航線。
3. **B 或 C 可選對照**　要求同一範圍嘅覆蓋多邊形、拍攝日期、地理對位精度、留空比例、剪裁同改作權、客戶端離線分發、署名、到期安排、費用同更新周期。權利書面確認後，影像單區試驗約 3–5 人日，貼圖網格清理同整合約 5–10 人日。沿用今次機位同航線比較。全島成本要先點算可重用類型同實際數量。

## 效能同載入量

同一路線，每個設定每版四輪。時間以毫秒計，p50 係中位數，p95 同 p99 分別係 95% 同 99% 幀間隔嘅上限。間隔越短越好。

| 環境 | 版本 | 幀數 | 平均 | p50 | p95 | p99 | FPS | 每輪 FPS 範圍 | 繪圖呼叫中位數 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 桌面 | 原版 | 2,869 | 22.18 | 16.7 | 33.4 | 83.3 | 45.09 | 28.90–59.93 | 779 |
| 桌面 | 試點 | 2,938 | 19.20 | 16.7 | 33.4 | 50.0 | 52.08 | 36.14–59.22 | 793 |
| 直屏觸控 | 原版 | 3,335 | 16.79 | 16.7 | 16.8 | 16.8 | 59.56 | 58.65–60.00 | 590 |
| 直屏觸控 | 試點 | 3,336 | 16.80 | 16.7 | 16.8 | 16.8 | 59.54 | 58.65–60.00 | 602 |
| 觸控降速 | 原版 | 1,294 | 45.34 | 50.0 | 66.7 | 83.3 | 22.06 | 18.90–24.32 | 590 |
| 觸控降速 | 試點 | 1,239 | 52.16 | 50.0 | 83.3 | 100.0 | 19.17 | 16.51–26.27 | 602 |

同一部共用測試機喺追加測試期間負載明顯增加。20:30（新加坡時間）曾錄得一分鐘平均負載 185.73，主機有 10 個邏輯核心。呢個讀數反映取樣時成部電腦嘅排程壓力，未能代表每一輪測試。保留全部結果，另列兩批相同航線嘅 FPS，方便睇出時段差別。

| 環境 | 第 1、2 輪　原版 → 試點 | 第 3、4 輪　原版 → 試點 |
| --- | ---: | ---: |
| 桌面 | 59.82 → 58.54 | 33.51 → 45.71 |
| 觸控 | 59.79 → 59.90 | 59.32 → 59.18 |
| 觸控降速 | 22.98 → 21.81 | 21.15 → 16.83 |

首兩輪桌面 p95 維持 16.8 ms，p99 由 16.8 升至 33.3 ms。四輪觸控降速嘅 p95 由 66.7 升至 83.3 ms。機器負載同幀時間都波動，呢批數據足以指出低效能裝置嘅風險，未能單獨量出新場景嘅效能成本。

全部測試都用同一部 Apple M1 Pro，Chrome 159.0.8154.113 無頭模式，ANGLE Metal。桌面 1280 × 720、DPR 1、MSAA 4。直屏 390 × 844、DPR 3、觸控同流動瀏覽器設定，MSAA 2。固定渲染比例 1，直屏實際渲染 390 × 844。壓力測試額外將瀏覽器可見核心數設為 4，預熱同量度期間以 Chrome DevTools 將 CPU 降速四倍。未量度手機 GPU、發熱降頻、冷啟或網絡延遲。

- **檔案**　單頁遊戲 15,272,211 → 15,292,931 B（+20,720 B，約 0.14%）。Node 預設 gzip 10,249,882 → 10,257,916 B（**+8,034 B**）。兩版 `island/` 逐檔相同，`08_07.bin` 仍為 170,808 B。程式碼隨主頁下載，模型只喺對應分區生成。
- **地圖**　預載完成到航段結束嘅累計記錄，桌面 24 → 28 次請求，3,178,635 → 3,329,706 B。觸控 19 → 22 次，2,652,622 → 2,927,544 B。兩版數值一致，失敗數為零。呢啲係遊戲記錄嘅資產量，未計 HTTP 開銷。
- **分區**　新增 9 個網格共 37,310 個三角形，頂點屬性同索引 2,942,312 B，碰撞表 109,862 B，合計約 2.91 MiB。未計樹木實例、暫存、驅動同 GPU 副本。桌面每幀三角形中位數 5,155,090 → 5,201,838，觸控 3,558,524 → 3,589,968。受視野同載入時序影響。
- **量度方法**　兩版都由同一姿態自由飛行約 911 米，晴天日間，保留機身、儀表同地圖串流。按遊戲時間預熱 14 秒，重設位置後再量約 14 秒。物理更新每步最多 50 ms，慢機跑完航段可能要更長實際時間。每個設定依次跑原版、試點、試點、原版，然後反轉次序再做一組。用 `requestAnimationFrame` 記錄相鄰已繪製幀嘅間隔至 0.1 ms，合併四次樣本後按排序取百分位。FPS 用總幀數除總時間。只反映呢段航線，唔代表全島負載。

[24 輪數據同合併結果](../../output/playwright/buona-vista/measurements/summary.csv)最後兩欄指向同目錄下嘅逐幀 CSV 同執行環境 JSON。例如[桌面原版](../../output/playwright/buona-vista/measurements/before-1/desktop.csv)、[桌面試點](../../output/playwright/buona-vista/measurements/after-1/desktop.csv)、[直屏試點](../../output/playwright/buona-vista/measurements/after-1/touch.json)同[降速試點](../../output/playwright/buona-vista/measurements/after-1/low-touch.json)。

## 驗證同重現

- **建置同測試**　Node 22.22.2。遊戲同 showroom 嘅生產建置通過。10 項測試全部通過，包括 [6 項本區測試](../../tests/buonaVista.test.js)。用遊戲內嘅鐵路線位沿兩條高架路軌每 0.5 米抽查中心同兩側，列車高度冇碰到新增建築。路緣網格頂點亦避開 8.25 米主路同 5 米支路。呢啲檢查以遊戲座標為準，實際淨距未經現場測量。
- **試飛**　[桌面](../../output/playwright/buona-vista/flight/smoke.json)同[觸控](../../output/playwright/buona-vista/flight/smoke-touch.json)都由選單進入 Buona Vista，可以暫停、恢復同退出。按每秒 60 步模擬 60 秒唔掂控制，飛機中心離碰撞頂面最少 82 米。11 米高由前地飛入中庭約 71 米冇撞。中央 24 米撞上蓋、78 米飛越，兩座組屋 100 米高度都有碰撞。按遊戲現有機身中心判定，冇逐邊測機翼。
- **換區**　以射線驗證三幢舊樓一齊隱藏，關閉飛行場景或卸載後恢復。離區釋放 9 個網格，返嚟只得一套。四個主體隨分區顯示。商場裝飾、兩座組屋細節、行人路、路面細節分別喺 650、420、850、260 米附近切換，輕量設定用七成距離。測試喺界線內外 10 米來回切換。現時係直接開關，慢飛仍可能睇到細節突然出現。
- **回歸**　[原有檢查](../performance-check/check.cjs)嘅桌面、觸控、低效能設定通過，包括一般起飛、地圖、暴雨同街道模式，見[三組回歸記錄](../../output/playwright/buona-vista/flight/regression.json)。比較頁喺 320 至 1440 像素寬共六個尺寸測試，桌面同手機逐組核對 13 對圖片、拉動、並排、單圖同直接連結。直接開磁碟版時，新起點停用，原有三個基本起點可選，Marina Bay 正常起飛。

[取證腳本](check.cjs)用 Playwright 1.65.1 同 Chrome，從本機生產檔案回應瀏覽器同 worker 嘅請求。冇啟動外部服務或更改 Preview 設定。重做時分別用乾淨嘅 `ae9f742` 同試點建置，將下列 `dist` 換成相應目錄。每次用獨立嘅輸出資料夾，原版冇 Buona Vista 選項，只需跑機位同效能。Playwright 須可由 Node 載入。

```sh
npm ci --include=dev
npm run build
npm run build:showroom
node --test tests/*.test.js
node outputs/buona-vista/check.cjs dist output/recheck/after shots
node outputs/buona-vista/check.cjs dist output/recheck/flight smoke
node outputs/buona-vista/check.cjs dist output/recheck/flight smoke-touch
for profile in desktop touch low-touch
do
  node outputs/buona-vista/check.cjs dist output/recheck/after-1 "$profile"
done
```

## 實景依據同使用範圍

以下公開資料於 2026-12-25 查閱。相片只用作觀察形狀同配色，遊戲內模型、幾何細節、材質同文字由程式生成。冇將來源相片、第三方貼圖、地圖服務或商用模型打包。

- **商場**　[The STAR 業主介紹](https://www.thestar.sg/our-story)同[設計團隊 Aedas](https://www.aedas.com/en/project/the-star/)列明 2012 年嘅項目，設計師 Andrew Bromberg。[ArchDaily 建築師說明](https://www.archdaily.com/510587/the-star-andrew-bromberg-of-aedas)（2014-05-30）列明總高 75 米、跨地下層嘅 33 米大堂。[Aedas 刊物第 95 頁](https://media.aedas.com/The%20STAR%20is%20featuring%20on%20Architect%20Culture%20Magazine%21-20150908111952.pdf#page=2)提供上蓋同入口視角。[Henry Steed，NParks CITYGREEN 第 9 期](https://www.nparks.gov.sg/-/media/cuge/ebook/citygreen/cg9/cg9_star_vista.pdf#page=3)記錄種植層、柱陣同水景，舊刊連結有時會轉去錯誤頁。入口亦對照過 [Persis Gan，TheSmartLocal，2019-06-14](https://thesmartlocal.com/read/star-vista-new-shops-2019/) 同 [Raiz Redwan，HoneyKids，2026-05-12](https://honeykidsasia.com/buona-vista-with-kids/)。試點將地面拉平，中央上蓋底約 24 米，冇還原地下商場、斜坡高差或室內布局。
- **座號同層數**　新加坡建屋發展局 [HDB Property Information](https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view)（更新 2026-10-08）按 [GHIM MOH LINK 篩選](https://data.gov.sg/api/action/datastore_search?resource_id=d_17f5382f26140b1fdae0ba2ef6239d2f&filters=%7B%22street%22%3A%22GHIM%20MOH%20LINK%22%7D)，22、23 嘅 `max_floor_lvl` 都係 **40**，單位數分別 288、291。23A 只有一層，已排除。兩個郵址點投影後各自落入對應樓宇外框，參考 Companies.sg 收錄嘅 OneMap 地址紀錄 [271022，2023-10-04](https://www.companies.sg/building/271022/GHIM-MOH-VALLEY) 及 [271023，2023-10-16](https://www.companies.sg/building/271023/GHIM-MOH-VALLEY)。HDB 數據按 [Singapore Open Data Licence 1.0](https://data.gov.sg/open-data-licence) 標示來源，遊戲暫停頁亦有署名。地址只供核對。
- **組屋外觀同鋪地**　[8PROP 屋苑相簿](https://www.8prop.com/project/sg/mixed-hdb/ghim-moh-valley-3394238)嘅 [22 座相片](https://rea-app-assets.s3-ap-southeast-1.amazonaws.com/external_project_image/sg/17669fb87329250aec1224fabed7c560/GENERAL/20220215_093439-22%20Ghim%20Moh%20Link%2C%20Singapore%20271022-d3b016df83f14fffba75920dc94dada2)及 [23 座相片](https://rea-app-assets.s3-ap-southeast-1.amazonaws.com/external_project_image/sg/f239074b990773b1d9963979a6cc94a9/GENERAL/20220215_093703-23%20Ghim%20Moh%20Link%2C%20Singapore%20271023-7d2488568ee34b96bac8c2fd95e5c6e4)檔名有 20220215，拍攝日未獨立確認。配合 [Druce Teo，Stacked，2017-09-15](https://stackedhomes.com/ghim-moh-valley-review/) 核對門牌、上懸窗、遮簷、天台同路邊綠化。現時油漆顏色未現場確認。模型採一層大堂加 39 層住宅，沿用遊戲 122 米樓身尺度，最高格柵約 125 米。樓層分配、窗戶開合、機房尺寸、鋪磚圖案同花槽位置屬估算。
- **底圖同權利**　沿用[原有地圖來源說明](../../public/island/LICENSE.txt)，包括 © [OpenStreetMap 貢獻者](https://www.openstreetmap.org/copyright)（Geofabrik 2026-12-01，[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)）同 [EOX Sentinel-2 cloudless](https://s2maps.eu/)（經修改 Copernicus 2016–17，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）。第三方圖片權利仍歸原權利人，冇取得再分發授權。對外發行前另核實名稱、標識同任何新增素材嘅使用權。
