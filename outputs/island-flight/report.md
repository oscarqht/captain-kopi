# 新加坡低飛實測　3C 同 3D

[44 組同機位對照](../../output/playwright/island-flight/compare.html) · [全島覆蓋圖同組屋搜尋](../../output/playwright/island-flight/coverage.html) · [資料來源同配色依據](sources.md) · [量度結果](../../output/playwright/island-flight/verification/summary.csv)

完整地圖嘅 Flight Mode 預設用全島版本。想由熟悉嘅地標開始，可以揀 **Start from → R5 · Buona Vista → Free flight**，升到 145 米，沿多佛、金文泰飛去裕廊東。想睇唔同年代嘅組屋，就揀 **R4 · Hougang**，沿盛港飛向榜鵝。呢兩條線都可以由小地圖嘅黃線同箭嘴認路。

按 **N** 或 **Set target** 開[全線地圖](../../output/playwright/island-flight/play/map.jpg)。手動設定目的地會優先顯示導航，清除目標或者抵達後會再見到航線。黃線只標示方向，轉彎同爬升由玩家控制。要有完整地圖先會開放新起點，[直接開單檔而讀唔到地圖時](../../output/playwright/island-flight/verification/stages/local.jpg)，仍然可以由濱海灣、聖淘沙同烏節路起飛。

## 3C　八條航線同附近街區

全長約 **41.5 公里**，按遊戲內各站之間嘅直線相加，唔包括起飛同轉彎。每條線都揀咗一個車站附近嘅建築，跟現有樓形訂製臨街面。下面嘅高度按飛行儀表顯示，冇爬升提示嘅路線就保持起飛高度。下表列出水上飛機按提示飛行時，成架飛機外框底部同下方障礙物之間最細嘅垂直距離，偏離航線仲要留意高樓。

| 起點 | 沿途車站 | 外牆對照 | 公里 | 儀表高度 | 全機最低垂直淨空 |
| --- | --- | --- | ---: | ---: | ---: |
| [R1](../../output/playwright/island-flight/play/r1.jpg) | Toa Payoh → Bishan → Ang Mo Kio | [Junction 8](../../output/playwright/island-flight/compare.html#junction-8) | 4.18 | 升到 140 m | 88.25 m |
| [R2](../../output/playwright/island-flight/play/r2.jpg) | Yishun → Sembawang → Woodlands | [Sun Plaza](../../output/playwright/island-flight/compare.html#sun-plaza) | 6.72 | 保持 82 m | 13.62 m |
| [R3](../../output/playwright/island-flight/play/r3.jpg) | Bedok → Tampines → Pasir Ris | [Tampines Mall](../../output/playwright/island-flight/compare.html#tampines-mall) | 5.87 | 保持 96 m | 28.61 m |
| [R4](../../output/playwright/island-flight/play/r4.jpg) | Hougang → Sengkang → Punggol | [Compass One](../../output/playwright/island-flight/compare.html#compass-one) | 3.92 | 保持 91 m | 31.21 m |
| [R5](../../output/playwright/island-flight/play/r5.jpg) | Buona Vista → Dover → Clementi → Jurong East | [The Clementi Mall](../../output/playwright/island-flight/compare.html#clementi-mall) | 6.12 | 升到 145 m | 14.07 m |
| [R6](../../output/playwright/island-flight/play/r6.jpg) | Jurong East → Chinese Garden → Lakeside → Boon Lay | [Jurong Point](../../output/playwright/island-flight/compare.html#jurong-point) | 4.60 | 升到 130 m | 19.46 m |
| [R7](../../output/playwright/island-flight/play/r7.jpg) | Jurong East → Bukit Batok → Bukit Gombak → Choa Chu Kang | [West Mall](../../output/playwright/island-flight/compare.html#west-mall) | 6.07 | 升到 150 m | 22.26 m |
| [R8](../../output/playwright/island-flight/play/r8.jpg) | Queenstown → Redhill → Tiong Bahru → Outram Park | [Queenstown Public Library](../../output/playwright/island-flight/compare.html#queenstown-library) | 4.02 | 升到 210 m | 25.26 m |

**試飛方法**　先沿黃線量屋頂。用遊戲嘅飛行物理每秒行 60 步，按提示爬升同轉彎，飛到終點 50 米內。另試 12 個起點頭一分鐘唔郁操縱桿，兩組都會停低等地圖載入，唔用嚟計 FPS。睇[桌面](../../output/playwright/island-flight/play/entries.json)、[Chrome 觸控](../../output/playwright/island-flight/verification/touch/entries.json)同 [WebKit 觸控](../../output/playwright/island-flight/verification/webkit-touch/entries.json)嘅選單操作同直飛記錄。桌面記錄另有左右各 6 米嘅機翼抽樣，範圍比全機窄。

**全機檢查**　水上飛機翼展連外框約 13.49 米。由實際載具模型取外框，每 3 步合併起點同途中各姿態，用地圖軸同當段航向兩套座標檢查每個 1 米屋頂格，水平多預留 1 米，另計山坡高度。桌面同觸控各驗證 4 款載具 ×（12 個起點直飛 + 8 條航線），合共 160 次。兩邊結果一致，最低垂直淨空都出現喺 Hover Roadster，直飛係 R5 嘅 7.41 米，跟航線係 R2 嘅 11.31 米。見[桌面](../../output/playwright/island-flight/verification/geometry/airframes.json)及[輕量](../../output/playwright/island-flight/verification/light/airframes.json)逐項數值。

**斜飛時嘅側距**　初次只用地圖方向嘅長方框，R5 同 R6 直飛時框角伸出機翼，誤報同屋頂重疊。按機身方向投影成個屋頂格後，兩處屋頂格同水上飛機外框嘅水平距離分別最少有 1.92 米同 6.24 米。起點、飛行高度同遊戲碰撞判定都冇改。

另用[桌面實際載入嘅樓宇表面](../../output/playwright/island-flight/verification/geometry/wings.json)核對 12 個起點嘅水上飛機直飛路徑。每條分做 15 段，按飛行方向掃過整段，用外框同可見樓宇三角形做相交檢查。逐步向六面擴闊外框，量度至多 15 米。最近嘅 R5 同 R6 分別可以擴闊 2.55 米同 8.83 米而唔相交。呢個量度只包括樓宇外殼同近景，唔包括活動載具或樹木。

## 3D　沿線以外嘅四個起點

| 起點 | 飛近時可以睇到 |
| --- | --- |
| [Tuas Ave 12](../../output/playwright/island-flight/play/tuas.jpg) | [工廠天窗同光伏板](../../output/playwright/island-flight/compare.html#tuas-roof)、裝卸口、靠海嘅圓筒外殼 |
| [Marine Drive](../../output/playwright/island-flight/play/marine-drive.jpg) | 排屋斜頂、[店屋五腳基同百葉窗](../../output/playwright/island-flight/compare.html#east-shops)、海旁組屋 |
| [MacPherson](../../output/playwright/island-flight/play/macpherson.jpg) | Circuit Road 嘅組屋、[辦公樓入口](../../output/playwright/island-flight/compare.html#east-offices)、工場 |
| [East Coast shore](../../output/playwright/island-flight/play/seafront.jpg) | 左邊嘅[紅色單車徑](../../output/playwright/island-flight/compare.html#cycleway)、行人徑同長凳，右邊嘅乾濕沙灘同淺水 |

### 全島覆蓋點樣計

以遊戲地圖嘅 **192 個分區** 為界。每個分區都檢查過，當中 166 區有新近景模型。路線橫跨同一個街區時只計一次。

想低飛睇組屋，可以先試 **R4**。由後港飛到榜鵝只需約 3.92 公里，沿線 350 米內有 233 座新配對組屋。**R2** 沿線最多，有 287 座。八條線合共有 1,096 座喺呢個距離內，路線重疊嘅樓只計一次。下面嘅 3C 統計亦包括同一分區內較遠嘅街道。

| 批次 | 分區 | 有新近景模型 | 新組屋替換 | 只改組屋外牆 |
| --- | ---: | ---: | ---: | ---: |
| 3C 沿線街區 | 28 | 28 | 4,158 | 0 |
| 3C 進入主城嘅一段 | 1 | 1 | 0 | 93 |
| 3D 其餘外圍 | 152 | 137 | 1,766 | 0 |
| 保留現有主城 | 11 | 0 | 0 | 0 |
| 合計 | **192** | **166** | **5,924** | **93** |

- **組屋**　新配對嘅 6,017 座分佈喺 468 條街。按資料表嘅最高樓層、落成年份同地圖樓形處理。1,469 座用同街或同批翻新相片做配色參考，4,548 座按市鎮、街名同座號段推算。兩類喺[搜尋頁](../../output/playwright/island-flight/coverage.html#housing)有標明。未逐座核實現時油漆、天台設備或每翼樓高。配對唔穩、跨界或太近道路嘅樓保留原狀。3A、3B 嘅 54 座另計。
- **其他樓宇**　按原有輪廓做咗 62,545 個住宅、3,004 個店屋、14,336 個商業及辦公、4,921 個工業外觀。工業當中 1,534 個圓形輪廓用筒形處理，包括 48 個跨界、只改外殼嘅例子。呢啲係按外形同地圖類別推斷，唔代表逐個設施做過測繪。
- **街道同水岸**　路邊有 307,468 段鋪面，另有 312,549 段路徑，當中 68,301 段按闊度處理成單車徑。呢啲係切開繪製嘅片段。同一條路可以有好多段。176 個外圍分區有陸地貼水嘅取樣，連河道、湖泊、港池都計在內。3D 有 15 區冇合適樓形或路段可以加模型，當中 11 區有水岸材質。餘下 4 區保留底圖。
- **載入**　沿飛行前方 500 米範圍預取，離開 650 米先釋放。輕量設定最多同時有 3 個細節請求，桌面 4 個。近景到位先切換舊模型同碰撞高度。讀唔到遠景或樓形唔一致，就用原有樓宇或後備幾何。

[桌面逐區數據](../../output/playwright/island-flight/verification/geometry/coverage.csv) · [輕量逐區數據](../../output/playwright/island-flight/verification/light/coverage.csv) · [道路及鐵路檢查](../../tools/island/clearance.js) · [地址配對條件同未採用原因](sources.md#離線重建)

## 連續飛行同載入成本

**量度方法**　用 Apple M1 Pro、Node 22.22.2、Playwright 1.65.1，將瀏覽器請求直接對應到本機 production build 同遊戲地圖。每組只跑一個瀏覽器，用同一批資源、隨機種子 831、晴天、飛機同 Balanced。桌面用 Chrome 159，1280 × 720。觸控用 Chrome 159 同 WebKit 27.2，390 × 844、DPR 3。另用 Chrome 模擬四核同 CPU 慢 4 倍。全部用 Mac GPU，未有實體 Android 或 iPhone 嘅熱降頻、GPU 同網絡數據。

[12 分鐘跨島航程](flight.js)由東海岸起飛，經勿洛、淡濱尼、後港、盛港、義順、宏茂橋、大巴窰、中峇魯、女皇鎮同西部各區到大士。飛行中只改操縱桿同時間，第 6 分鐘轉夜景。共 18 個航點，最西端 West 只作方向參考。每幀記錄遊戲實際有提交繪圖嘅時間，唔計空白回調。由第一幀開始計全程、最慢連續 10 秒同 1 秒。穩定期 P95 扣起飛頭 5 秒同轉夜景後 2 秒。平均同最慢 10 秒要達 30 FPS，穩定期 P95 要 ≤ 33.3 ms，另查有冇中斷、偏離航點同地圖讀取失敗。頭 5 秒後每秒抽查機身 200 米內未到位嘅細節區塊。

### 12 分鐘跨島結果

每格左邊係 **3A／3B**，右邊係 **3C／3D**。每款設定每版各跑一次，表內只計完整航程。四組全島測試都符合上面嘅幀率門檻，冇地圖讀取失敗，亦冇抽到逾時嘅近景區塊。睇[全程逐項數據](../../output/playwright/island-flight/verification/summary.csv)同[按航段同日夜劃分嘅數據](../../output/playwright/island-flight/verification/segments.csv)。

| 設定 | 平均 FPS | 最慢 10 秒 FPS | 最慢 1 秒 FPS | 穩定期 P95（ms） | 結尾渲染尺寸 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chrome 桌面 | 59.99 → 59.99 | 59.5 → 59.3 | 55 → 53 | 16.7 → 16.7 | 1280 × 720 → 1280 × 720 |
| Chrome 觸控 | 60.00 → 60.00 | 59.6 → 59.8 | 56 → 58 | 16.7 → 16.7 | 390 × 844 → 390 × 844 |
| Chrome 觸控，CPU 慢 4 倍 | 56.62 → 55.58 | 42.4 → 34.6 | 35 → 30 | 33.3 → 33.3 | 312 × 675 → 234 × 506 |
| WebKit 觸控 | 43.62 → 59.64 | 40.9 → 56.5 | 25 → 41 | 33.0 → 20.0 | 234 × 506 → 390 × 844 |

**畫質取捨**　慢速 Chrome 喺第 517 秒飛近金文泰，接住嘅 10 秒平均得 34.6 FPS。全程有 12 幀超過 50 ms，最長 83.3 ms。每秒抽查畫面尺寸，721 次入面有 586 次降到 234 × 506，之前係 220 次。呢組嘅平均幀率、最慢 10 秒同清晰度都有倒退。WebKit 舊版有 708 次用最低尺寸，全島版 721 次都維持 390 × 844。呢啲係內部渲染尺寸，畫面會再放大到螢幕大小。

**近景記憶體**　地圖讀取量兩版相同，桌面係 12,184,353 bytes，觸控係 10,892,848 bytes。每秒統計已掛載近景嘅頂點屬性、索引同碰撞高度陣列，桌面嘅最高用量由 6.47 MB 增至 34.06 MB，慢速 Chrome 由 4.45 MB 增至 24.82 MB。呢度用十進制 MB，未計紋理、遠景、暫存或 GPU 副本。

**載入成本**　用同一 Node gzip 量度，3A／3B（`ef4d5b6`）嘅遊戲 HTML 為 15,364,887 bytes，全島版為 15,754,700 bytes。壓縮後由 10,286,544 增至 10,405,298 bytes，增加 118,754 bytes（約 1.15%）。沿用本機地圖，冇加付費或即時地圖服務。

### 逐個起點實時試飛

飛機由遊戲選單起飛，晴天日景，冇等模型載入先開始計。每組按相同次序由 R1 飛起，八條線跟操縱桿同爬升提示飛到終點 50 米內。四個額外起點各自直飛一分鐘。用[慢速 Chrome](../../output/playwright/island-flight/verification/departures-chrome/departures.json)同 [WebKit](../../output/playwright/island-flight/verification/departures-webkit/departures.json) 各飛逾 15 分鐘。24 次試飛都冇地圖請求失敗，起飛 5 秒後每秒抽查都搵到所屬分區，200 米內冇細節區塊逾時。

每格依次係 **平均 FPS / 最慢 10 秒 FPS / 最慢 1 秒 FPS / 穩定期 P95 毫秒**。呢組嘅穩定期由第 5 秒後計。

| 起點 | Chrome 觸控，CPU 慢 4 倍 | WebKit 觸控 |
| --- | ---: | ---: |
| R1 | 58.83 / 54.5 / 20 / 16.8 | 59.17 / 58.1 / 53 / 21 |
| R2 | 59.56 / 58.0 / 46 / 16.7 | 59.16 / 57.9 / 52 / 21 |
| R3 | 59.59 / 58.2 / 46 / 16.8 | 59.54 / 58.7 / 55 / 21 |
| R4 | 59.21 / 56.7 / 45 / 16.8 | 59.57 / 58.8 / 54 / 21 |
| R5 | 59.56 / 57.8 / 49 / 16.8 | 59.26 / 58.0 / 53 / 22 |
| R6 | 59.73 / 58.7 / 51 / 16.8 | 59.53 / 58.8 / 55 / 21 |
| R7 | 59.73 / 59.0 / 51 / 16.8 | 59.10 / 58.1 / 54 / 22 |
| R8 | 59.56 / 58.2 / 51 / 16.8 | 58.47 / 57.2 / 52 / 23 |
| Tuas Ave 12 | 55.15 / 51.2 / 45 / 33.3 | 59.08 / 58.0 / 52 / 22 |
| Marine Drive | 59.22 / 57.8 / 40 / 16.8 | 58.13 / 57.5 / 50 / 23 |
| MacPherson | 59.59 / 58.9 / 50 / 16.7 | 58.62 / 57.4 / 54 / 22 |
| East Coast shore | 59.42 / 56.5 / 45 / 16.8 | 59.17 / 58.3 / 53 / 22 |

**第一秒**　慢速 Chrome 喺 R1 第一次起飛，第一秒錄得 20 幀，第一段畫面時間戳相差 500 ms。由撳掣到觀察到首幀係 502 ms。兩段計時有重疊，唔可以相加。其後 11 次係同一分頁再起飛，唔代表每個起點嘅冷啟動。

**起飛等候**　撳掣到第一幀要另計。用四核、CPU 慢 4 倍嘅 [R1 單次診斷](../../output/playwright/island-flight/verification/stages/first-render.json)，由撳 Free flight 到觀察到首幀約 442 ms，其中 379 ms 用咗喺現有音效初始化。呢次冇改聲音。診斷有額外記錄開銷，唔代表所有起點。

**原始資料**　部分舊版量度工具由第二幀先開始滑動計時，會漏咗由第 0 秒開始嘅一段。保留原始摘要同畫面。上面兩組表同 CSV 都按第一幀為第 0 秒，以整數毫秒重算，計到每段右端點為止。以跨島 WebKit 為例，最慢 10 秒由 56.7 修正為 56.5 FPS，最慢 1 秒由 44 修正為 41 FPS。用下面嘅核對指令可以由 [Chrome](../../output/playwright/island-flight/verification/departures-chrome/samples.json.gz)及 [WebKit](../../output/playwright/island-flight/verification/departures-webkit/samples.json.gz) 逐幀紀錄重現每條線嘅結果。

### 輕量畫面嘅調整

**計時修正**　最初嘅[全島 WebKit 測試](../../output/playwright/island-flight/verification/webkit-before-fix/flow.json)得 41.79 FPS，穩定期 P95 為 34 ms，結尾縮到 234 × 506。60 Hz 畫面時間取整數後會出現 17、16、17 ms，重設計時令部分 16 ms 回調被跳過。輕量自由飛行而家保留下一幀嘅預定時間。75 秒獨立抽查入面，[修正前](../../output/playwright/island-flight/verification/callbacks-before/summary.json) 984 個 16 ms 回調漏畫 573 次，[修正後](../../output/playwright/island-flight/verification/callbacks-after/summary.json) 1,166 個當中漏畫 1 次。呢項測試額外監察瀏覽器回調，獨立於上面嘅 12 分鐘航程。

**倒影同陰影**　Balanced 輕量自由飛行喺已載入嘅外圍分區高過 36 米時，水面倒影同遠景陰影各自每四幀更新，兩者錯開。貼水同濱海灣低飛時仍然每兩幀更新，近景陰影照常。用 19 個機位各試日夜 12 幀，固定模擬同曝光，每幀移動 1.05 米、轉向 0.3 度、傾斜 0.45 度，同每幀完整更新比較。曾試過略去 6 公里外主城倒影，東岸 east 日景最差一幀嘅平均 RGB 差由 0.566 增至 0.814（每通道 0–255），最後保留遠處天際線嘅倒影。睇[逐機位誤差](../../output/playwright/island-flight/verification/reflections/results.csv)、[海邊日景](../../output/playwright/island-flight/verification/reflections/shore.jpg)同[市中心夜景](../../output/playwright/island-flight/verification/reflections/bay-night.jpg)。

## 點樣驗證

- **畫面**　[44 組對照](../../output/playwright/island-flight/compare.html)用[相同機位](views.json)、視角、晴天同場景時鐘，輸出 1600 × 900。包括 11 個 1.65 米機位同 6 組夜景。拍攝時先等場景齊備，再隱藏飛機同介面。[之前](../../output/playwright/island-flight/before/capture.json)同[之後](../../output/playwright/island-flight/after/capture.json)都有逐張記錄。另有 12 張保留操作介面嘅起飛圖。[Chrome](../../output/playwright/island-flight/verification/gallery/chrome/review.json) 同 [WebKit](../../output/playwright/island-flight/verification/gallery/webkit/review.json) 都喺 1440、390 同 320 像素闊度試過拖動分界、換相、地圖篩選同搵座號。
- **實際載入**　[桌面](../../output/playwright/island-flight/verification/geometry/resident.json)用 961 個停點，[輕量](../../output/playwright/island-flight/verification/light/resident.json)用 964 個。兩次都經遊戲地圖 worker 讀晒 192 個分區，11,272 個有內容同 1,085 個空白細節區塊，5,978 座含舊試點嘅替換模型，7,444 組碰撞補丁。逐區同[桌面](../../output/playwright/island-flight/verification/geometry/audit.json)及[輕量](../../output/playwright/island-flight/verification/light/audit.json)離線核對，兩邊都多出 32,094 支來自實際地圖嘅燈柱。離線檢查未發現無效三角形、跨界屋頂或新增碰撞面蓋住受保護嘅道路同鐵路。呢個係分區抽點載入檢查，唔係連續飛行幀率。
- **故障復原**　[刻意破壞第一個遠景回應](../../output/playwright/island-flight/verification/recovery/recovery.json)，驗證 37 組後備模型同 7,498 個屋頂取樣，5.87 秒後重試成功，15 組遠近景配對完成。另延遲一個已離開分區嘅回應，再來回五處三輪。追蹤嘅 726 組幾何全部釋放，冇殘留掛載。
- **分批開關**　[實測記錄](../../output/playwright/island-flight/verification/stages/stages.json)包括原試點 `?scenery=pilot`、只開沿線 `?scenery=routes`、預設全島，同只略過指定分區嘅 `?skipScenery=10_2&skipScenery=10_8`。三個階段各有 54、4,212、5,978 座替換模型。分區開關針對新模型，水岸著色按全島階段開關。另驗證[觀光模式](../../output/playwright/island-flight/verification/stages/tour.jpg)同[街道模式](../../output/playwright/island-flight/verification/stages/street.jpg)切換，離開 Flight Mode 會移除飛行場景同碰撞補丁。
- **舊起點**　舊測試假設只有義順一個分區共用遠景，放喺全島版會揀錯分區。原本 3A、3B 嘅[載入檢查](../../output/playwright/island-flight/verification/legacy/checks.json)、[復原檢查](../../output/playwright/island-flight/verification/legacy/recovery.json)、對照同計時工具而家明確用 `?scenery=pilot`。另喺全島版以[桌面](../../output/playwright/island-flight/verification/legacy/desktop.json)、[Chrome 觸控](../../output/playwright/island-flight/verification/legacy/touch.json)同 [WebKit 觸控](../../output/playwright/island-flight/verification/legacy/webkit-touch.json)試飛 Holland Village、Buona Vista、one-north、大巴窰同義順，頭一分鐘中立操縱最低淨空 29.4 米。
- **建置**　遊戲同獨立 showroom 嘅 production build 通過。80 項 Node 測試全部通過。WebKit 自帶影片控制圖示警告同 Chrome 嘅 Canvas 讀取提示保留喺原始結果。冇獨立 TypeScript 檢查指令。

### 重現同手機驗收

喺中階 Android 嘅 Chrome 同 iPhone 嘅 Safari，各自用私人分頁開[手機測試頁](phone.html)。遊戲、`island/` 同兩個測試目錄要由同一個受信任嘅網站提供，保留專案相對路徑。呢頁只供測試，唔會加到玩家選單。保持前景、唔好轉動裝置，12 分鐘後儲存結果。連同機型、系統、電量模式同有冇發熱記低。結果留喺本機，包含瀏覽器同畫面資料。

以下指令喺專案根目錄執行。`$GAME` 係有完整地圖嘅建置目錄，`$OUT` 係新嘅測試目錄。瀏覽器測試需要 Playwright、Chrome 同 WebKit，離線幾何檢查另需 Python 3 同 Pillow。長時間量度要逐項跑，避免搶用 GPU。

```sh
node --test tests/*.test.js
npm run build
npm run build:showroom
node outputs/island-flight/audit.js "$OUT/geometry"
node outputs/island-flight/audit.js "$OUT/light" light
node outputs/island-flight/check-districts.cjs "$GAME" "$OUT/resident" desktop "$OUT/geometry/coverage.csv"
node outputs/island-flight/check-districts.cjs "$GAME" "$OUT/resident-light" touch "$OUT/light/coverage.csv"
node outputs/island-flight/verify.cjs "$GAME" "$OUT/start" desktop
node outputs/island-flight/verify.cjs "$GAME" "$OUT/legacy" desktop original
node outputs/island-flight/airframes.cjs "$GAME" "$OUT/airframes-desktop" desktop
node outputs/island-flight/airframes.cjs "$GAME" "$OUT/airframes-touch" touch
node outputs/island-flight/check-walls.cjs "$GAME" "$OUT/walls" "$OUT/start/entries.json"
node outputs/island-flight/stages.cjs "$GAME" "$OUT/stages"
node outputs/island-flight/recovery.cjs "$GAME" "$OUT/recovery"
node outputs/island-flight/shots.cjs "$GAME" "$OUT/after" after
node outputs/island-flight/departures.cjs "$GAME" "$OUT/departures-chrome" low-touch
node outputs/island-flight/departures.cjs "$GAME" "$OUT/departures-webkit" webkit-touch
node outputs/island-flight/run.cjs "$GAME" "$OUT/after-desktop" desktop 720
node outputs/island-flight/run.cjs "$GAME" "$OUT/after-low-touch" low-touch 720
node outputs/island-flight/verify-phone.cjs "$GAME" "$OUT/after-touch" full touch
node outputs/island-flight/verify-phone.cjs "$GAME" "$OUT/after-webkit-touch" full webkit-touch
```

以下只會喺本機讀取結果。最後一行用實機下載嘅檔案路徑代入 `$PHONE`，唔需要提供個人帳戶或上載結果。

```sh
V=output/playwright/island-flight/verification
node outputs/island-flight/metrics.cjs "$V" --check
node outputs/island-flight/departures.cjs --check "$V/departures-chrome"
node outputs/island-flight/departures.cjs --check "$V/departures-webkit"
node outputs/island-flight/check-districts.cjs --check "$V/geometry/resident.json" "$V/geometry/coverage.csv"
node outputs/island-flight/check-districts.cjs --check "$V/light/resident.json" "$V/light/coverage.csv"
node outputs/island-flight/airframes.cjs --check "$V/geometry/airframes.json"
node outputs/island-flight/airframes.cjs --check "$V/light/airframes.json"
node outputs/island-flight/check-walls.cjs --check "$V/geometry/wings.json" "$V/../play/entries.json"
node outputs/island-flight/verify-phone.cjs --check "$PHONE"
```
