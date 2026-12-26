# 大巴窰同義順 72 街試飛

**3A 同 3B 已經可以喺 Flight Mode 試飛。** 兩區合共換咗 54 座組屋。大巴窰市中心加咗行人街，義順就處理近景、遠景同碰撞資料點樣一齊切換。今次只擴展呢兩區。再擴區之前，仲要用中階 Android 同 iPhone 各飛 10 分鐘，驗證持續 30 FPS。

[揀座號睇試飛位置、層數同用色](../../output/playwright/heartlands/guide.html)　·　[拖動比較 21 組相](../../output/playwright/heartlands/compare.html)　·　[同一頁睇四組](../../output/playwright/heartlands/comparison.jpg)　·　[相片來源同署名](sources.md)　·　[56 座核對表](../../output/playwright/heartlands/verification/hdb.csv)

## 由邊度起飛

用有完整地圖嘅版本，揀 **Flight Mode → Start from → 地點 → Free flight**。建議先用日間、晴天、Balanced。位置圖嘅紅色虛線跟起點航向畫出，只示意起飛方向。兩區比例唔同，圖中揀座號可以睇樓層、落成年份同參考來源嘅詳細程度。

| 地點 | 直飛可以睇到 | 近睇 |
| --- | --- | --- |
| [Toa Payoh](../../output/playwright/heartlands/verification/desktop/toa-payoh.jpg) | 由市中心向北飛。由高座望向 Palm Spring 一帶，留意新舊座嘅窗帶、樓梯塔、走廊同天台。 | [178 同 183 座中間嘅行人街](../../output/playwright/heartlands/compare.html#toa-stalls)，下一張就係夜景。 |
| [Yishun St 72](../../output/playwright/heartlands/verification/desktop/yishun.jpg) | 由北面向南飛，先認 737 座紅邊，再睇對街兩個店舖入口。 | [747 同 748 座嘅弧形簷篷](../../output/playwright/heartlands/compare.html#yi-entrance)，對比藍色窗帶同地下商舖。 |

[固定鏡位](views.json)包含大巴窰 13 組、義順 8 組，當中 8 組離地 1.65 米、3 組夜景。原版用 `9f0ec44` 分三批拍攝，新版用今次建置。每幅圖都核對過原始截圖同鏡位紀錄。兩版用相同嘅 1600 × 900 畫面、相機位置、方向、視角、天氣、時間同隨機種子。相機比較收起飛機同介面，實際試飛保留兩者。[原版紀錄](../../output/playwright/heartlands/before/capture.json)同[新版紀錄](../../output/playwright/heartlands/after/capture.json)有逐張參數。地面鏡位只供驗收。

## 做咗邊啲改動

- **大巴窰**　1 巷 14 座、2 巷 11 座、4 巷 10 座、市中心 5 座。由大巴窰站向北約 900 米，喺路線兩旁 120 米內合適位置鋪行人路、加路緣、種植帶同路燈。喺分隔行車線附近，燈柱同光點一齊移去外側路緣。[86 座](../../output/playwright/heartlands/compare.html#toa-86)按有座號嘅實景相加返白柱、磚紅直條同藍牌。147 同 177 座貼近後勤車路，保留原樓同碰撞。
- **義順**　4 座由近景檔繪出，另外 10 座由遠景檔繪出。兩份樓形核對相符先換樓。遠景遲到時用本區嘅碰撞輪廓補畫原樓，收到檔案後再交接，畫面同碰撞同步更新。
- **外牆**　按 [HDB 樓宇輪廓](https://data.gov.sg/datasets/d_16b157c52ed637edd6ba1232e026258d/view)同[物業資料](https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view)核對座號、樓層同落成年份，再用 17 組配色。39 座有對應外牆相，2 座得局部相，5 座參考同屋苑，8 座參考附近樓宇。走廊朝向、窗格、簷篷、機房同現時翻油色都有估算成分。相片只供參考，遊戲冇內嵌相片。
- **載入**　組屋按 220 米分組，街道按 270 米分組。由飛機到預計前方 8 秒位置（上限 1,100 米）嘅短線量度距離，500 米內排隊生成，離開 650 米先釋放。背景最多同時處理兩組，包括等緊上畫嘅結果。轉彎或者工作未完成時仍然睇到原樓。

## 十分鐘日夜測試

**新版同原版嘅平均幀率相差唔超過 0.02 FPS。** 觸控模擬最慢一幀由 266.6 降至 116.5 ms，不過超過 50 ms 嘅幀由 3 幀增至 6 幀，當中 3 幀係 50.1 ms。首次起飛仍然有短暫停頓。

實測用 Chrome 159.0.8154.113，Apple M1 Pro。桌面 1280 × 720，觸控模擬 390 × 844、DPR 3、4 核設定，遊戲啟動後用 Chrome DevTools 將 CPU 減速 4 倍。**兩者都用 Mac GPU**。固定轉向後每個版本、每個設定各跑一次，數字足夠比較今次航程，未足以判斷手機溫升或者細微差距嘅成因。

用同一架飛機、晴天同 Balanced 畫質喺兩區之間來回。由 143 米開始，接近義順時降到 77 米，第 5 分鐘切換夜景。自動操舵經遊戲本身嘅物理系統轉彎，全程冇瞬移。每次飛行掉頭三次，兩區各經過四次。計遊戲有提交畫面嘅幀間隔，顯示器實際出光時間未量度。

| 設定 | 平均 FPS | 最慢連續 10 秒 FPS | 最慢連續 1 秒 FPS | 尾段 60 秒 FPS | 穩定段 P95（ms） |
| --- | ---: | ---: | ---: | ---: | ---: |
| [原版桌面](../../output/playwright/heartlands/verification/before-desktop/result.json) | 59.99 | 59.5 | 55 | 60.00 | 16.7 |
| [新版桌面](../../output/playwright/heartlands/verification/after-desktop/result.json) | 59.99 | 59.5 | 55 | 60.00 | 16.7 |
| [原版觸控模擬](../../output/playwright/heartlands/verification/before-low-touch/result.json) | 58.40 | 53.0 | 30 | 57.99 | 16.8 |
| [新版觸控模擬](../../output/playwright/heartlands/verification/after-low-touch/result.json) | 58.38 | 53.1 | 37 | 56.87 | 16.8 |

| 設定 | 起飛至首幀（ms） | 全程 P99（ms） | 最慢一幀（ms） | 超過 50 ms 幀數 | 地圖讀取（MiB） |
| --- | ---: | ---: | ---: | ---: | ---: |
| 原版桌面 | 277 | 16.8 | 50.0 | 0 | 11.10 |
| 新版桌面 | 330 | 16.8 | 50.1 | 1 | 11.10 |
| 原版觸控模擬 | 429 | 33.4 | 266.6 | 3 | 9.84 |
| 新版觸控模擬 | 446 | 33.4 | 116.5 | 6 | 9.84 |

新版觸控模擬喺大巴窰平均 58.27 FPS，義順 57.38 FPS。全程最慢嗰幀出現喺第 0.58 秒，長 116.5 ms。自動解像度由 390 × 844 起步，期間最低闊度 312 像素，結束時係 312 × 675。原版同新版按秒抽樣嘅平均闊度分別係 379 同 376 像素。

![觸控模擬嘅幀率、最慢幀同自動解像度](../../output/playwright/heartlands/verification/performance.svg)

[四次飛行摘要](../../output/playwright/heartlands/verification/summary.csv)　·　[每段 10 秒、每次入區同掉頭](../../output/playwright/heartlands/verification/segments.csv)

起飛時間由按下 Free flight 到首個遊戲畫面提交，唔包括載入 HTML 同開啟地圖所用時間。地圖讀取量按引擎完成載入嘅檔案大小累計，重複入區可能再次計入。所有檔案由本機回放，未量度流動網絡流量。16 秒短測同中途轉屏嘅測試都正確判為未達標。

### 點樣對齊兩版航線

[初測紀錄](../../output/playwright/heartlands/verification/initial-turns.csv)顯示，飛機要轉足 180° 時，幀長嘅微小差異都可以令測試操舵揀另一邊。觸控模擬喺第三次掉頭向相反方向飛，地圖讀取量由第 452 秒開始有差別，最後差 36,212 bytes。呢幾次初測獨立保留。

上表嘅覆測將接近 180° 嘅掉頭固定向左轉，只改測試操舵。用遊戲飛行物理喺 20 至 144 Hz 之間試咗 11 種頻率。再以每秒記錄嘅遊戲座標，檢查實際三次轉彎四秒後嘅橫向位移。原版同新版嘅飛行線路同轉向一致，幀時間同每秒採樣位置仍然有細微差異。

桌面每版讀地圖 110 次，每版 11,634,988 bytes。觸控模擬每版讀 92 次，每版 10,319,077 bytes。新舊版都喺第 144、297、450 秒記錄到轉向。每一對測試有 601 個同秒嘅位置可比，座標四捨五入到米。桌面兩條航線水平距離最大相差 1 米，觸控模擬中位數相差 12.2 米，最大 15.3 米。兩組高度相差最多 1 米。

### 飛近之前載齊未

[32 次入區嘅逐次紀錄](../../output/playwright/heartlands/verification/passes.csv)涵蓋新版桌面、四倍減速觸控同下面兩次手機驗收頁試跑。每次飛行經過兩區各四次，每秒抽一次遊戲座標，大巴窰同義順嘅計算半徑分別係 850 同 680 米。每次最接近測試中心嗰個取樣點，都已經載齊該區嘅新組屋。

| 地區 | 經過次數 | 最接近時載齊 | 比最近點提早幾耐載齊 |
| --- | ---: | ---: | ---: |
| 大巴窰 | 16 | 每次 40 座 | 6 至 7 秒 |
| 義順 | 16 | 每次 14 座 | 7 至 8 秒 |

四次飛行共 2,404 個取樣點，冇一次同時保留兩區嘅新組屋模型。呢度只數已經裝入場景嘅模型，鏡頭範圍外嘅樓都計，唔代表每一幀都見到所有座數。

## 模型同檔案大小

遊戲 HTML 由 15,339,520 增至 15,364,887 bytes。用同一版本 Node 嘅 gzip 計，增加 9,937 bytes。214 個底圖檔同兩段影片逐位元組相同，冇新增即時地圖要求。

| Chrome 載齊該區細節 | 組屋＋街道組數 | 完整版三角形 | 輕量版三角形 | 完整版陣列 | 輕量版陣列 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 大巴窰 | 17＋7 | 77,818 | 51,808 | 6.17 MiB | 4.24 MiB |
| 義順 | 6＋0 | 33,244 | 22,918 | 2.52 MiB | 1.77 MiB |

實際來回航程按秒抽樣，新細節陣列峰值喺桌面係 6.17 MiB，觸控模擬係 4.24 MiB。只計新組屋同街道嘅頂點、索引同碰撞高度陣列，未計原樓副本、材質、背景工作、其他地圖物件同 GPU 副本。

### 兩個瀏覽器嘅路燈數量

[路燈覆核](../../output/playwright/heartlands/verification/kerbs.json)發現，Chrome 同 WebKit 畫出嚟嘅路面邊緣有少少差別。舊版會按道路像素判斷可唔可以種樹，影響後面抽出嚟嘅燈位。用同一批地圖資料喺本機重播，單獨對調道路圖，兩邊嘅燈位亦隨之互換。保留原有分佈，避免改動附近街道。

- Chrome 三次重載都係 34 盞，WebKit 三次都係 33 盞。WebKit 嘅大巴窰輕量版有 51,768 個三角形，陣列佔 4,443,228 bytes。
- 兩個引擎每盞新燈都對應一個獨立夜間光點，燈頭中心相差約 17 厘米。按底圖車路同支路闊度計，燈柱外緣離行車範圍最近約 1.37 米。

## 手機驗收頁試跑

兩次都係 Mac 上嘅觸控模擬，390 × 844、DPR 3，冇額外 CPU 減速。測試頁會載入正式遊戲，自動飛十分鐘，喺本機產生記錄。兩次都完成三次掉頭，載齊 40 同 14 座，讀取地圖 92 次，冇出錯。另用 Node 從下載檔重算幀率、檢查覆蓋同頭尾解像度。**兩次都未能代替手機真機驗收。**

| 桌面瀏覽器模擬 | 平均 FPS | 最慢 10 秒 FPS | 最慢 1 秒 FPS | 尾段 60 秒 FPS | 穩定段 P95 | 結束渲染尺寸 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Chrome 159](../../output/playwright/heartlands/verification/phone-simulation/flow.json) | 60.00 | 59.8 | 58 | 60.00 | 16.7 ms | 390 × 844 |
| [WebKit 27.2](../../output/playwright/heartlands/verification/webkit-simulation/flow.json) | 44.06 | 40.6 | 23 | 45.53 | 33.0 ms | 234 × 506 |

[WebKit 試跑](../../output/playwright/heartlands/verification/webkit-simulation/finished.jpg)嘅最慢一幀出現喺起飛後 0.58 秒，長 300 ms。頭五秒之後最慢連續一秒有 36 FPS，仍然有一幀長 142 ms。引擎喺第 2 秒把畫面闊度降至 312，第 7 秒降至 234，之後維持到終點，即係原本闊度嘅 60%。兩次都達到下面嘅十分鐘數值要求。實機要特別睇起飛嗰一下、低飛時嘅招牌同窗格，以及發熱後畫質有冇再跌。

## 起飛頭幾秒

喺 Apple M1 Pro 嘅 Chrome 用 390 × 844 觸控模擬同四倍 CPU 減速做咗 [8 次冷啟動診斷](../../output/playwright/heartlands/verification/cold-start.json)。每次用新瀏覽器、即開即飛，分開記錄主執行緒、背景工作同[每幀間隔](../../output/playwright/heartlands/verification/cold-frames.csv.gz)。每次錄 12 秒，另外記錄函數耗時。長測冇加呢啲探針。

| 測試 | 頭三秒最慢一幀 | 出現時間 | 最慢連續一秒 | 最慢連續十秒 |
| --- | ---: | ---: | ---: | ---: |
| 原版跨區航程 | 266.7 ms | 0.50 s | 31 FPS | 56.4 FPS |
| 加入 54 座後、讀圖優化前 | 233.3 ms | 0.48 s | 31 FPS | 56.0 FPS |
| 優化後同一航程 | 100.0 ms | 0.62 s | 37 FPS | 57.1 FPS |
| 直接由大巴窰起飛 | 100.0 ms | 0.52 s | 37 FPS | 55.4 FPS |
| 直接由義順起飛 | 133.3 ms | 0.40 s | 29 FPS | 50.4 FPS |

- 優化前分三次將單一類別嘅檔案延遲 1.8 秒。延遲概覽圖嗰次，最慢一幀移到第 1.78 秒。延遲鐵路或分區資料，最慢一幀仍然喺頭半秒。概覽圖原本要喺主執行緒縮圖讀像素兩次，而家由原有地圖工作執行緒讀一次，同時生成海岸線同小地圖。按原圖逐點檢查，[Chrome](../../output/playwright/heartlands/verification/overview-chrome.json) 同 [WebKit](../../output/playwright/heartlands/verification/overview-webkit.json) 各 1,572,864 個位置嘅海岸值同小地圖顏色完全相符。
- 鐵路沿線樹木重用已有嘅模型尺寸。獨立測試中，重算次數由 499 降到 0，處理時間由 31.6 降到 18.8 ms。兩次都避開同一批 162 棵樹，離開時位置完全還原。
- **義順起飛時仍有短暫跌幀。** 呢次最慢一幀喺第 0.40 秒，第一組新細節到第 1.14 秒先上畫。測試機嘅結果說明要再睇真機首次起飛同折返，單靠平均幀率判斷唔到呢種短暫停頓。

## 碰撞、卸載同迴歸

- 55 項測試全部通過。包括新舊樓嘅樓層、樓形配對、車路同支路中心線每 0.5 米抽樣，以及高架 MRT 中線同兩邊。街邊物件同店舖簷篷都檢查過行人同車路淨空。抽樣唔代表逐個角落都實地量過。
- [桌面](../../output/playwright/heartlands/verification/desktop/checks.json)、[Chrome 觸控](../../output/playwright/heartlands/verification/touch/checks.json)同 [WebKit 觸控](../../output/playwright/heartlands/verification/webkit-touch/checks.json)都由選單進入、暫停、切畫質、繼續同退出。由兩個起點各模擬 3,600 個物理步，直飛 60 秒，機身中心左右各 6 米內最低淨空分別為 29.4 同 31.0 米。另以左右轉向實測兩個起點。
- 逐座揀一個屋頂位置射線檢查，54 個新屋頂同碰撞高度差都少過 8 厘米。兩座保留原樓嘅高度冇變。747 同 737 座分別代表近景同遠景，距離由 495 → 615 → 660 → 540 → 490 米時，兩座都依次顯示新、新、原、原、新樓。
- 兩區同樟宜之間重複切換三輪，三個設定各追蹤 180 個新幾何物件，全部離場同釋放。重做三輪時，全場景幾何物件總數隨背景載入進度有變化，兩區嘅樓宇數、三角形數、陣列大小、屋頂高度同燈位全部吻合。另一次[刻意送錯遠景檔](../../output/playwright/heartlands/verification/recovery.json)保留咗 10 座後備樓，約 5.6 秒後重試成功，14 座齊全。中途取消另一個請求再折返亦正常。呢次預期嘅錯誤同正常長測分開記錄。
- [西部航線同 Buona Vista](../../output/playwright/heartlands/verification/regressions.json)嘅桌面同觸控測試全部通過。主遊戲同 showroom 建置成功，兩份 HTML 再建一次都同原結果完全相同。專案用 JavaScript，冇獨立型別檢查指令，改動過嘅 JS 同 CJS 已通過語法檢查。

WebKit 27.2 喺 macOS 測試環境每次載入遊戲有四條原生影片控制圖示載入訊息，驗收頁連同預先載入嘅遊戲共八條。只放兩個空白影片元素嘅獨立頁面亦出現相同訊息。測試保留咗呢幾條紀錄，飛行本身冇報錯。

## 手機驗收

1. 喺已核准、手機可達嘅同源測試網站，用私人分頁開 `/outputs/heartlands/phone.html`。測正式建置時，將[測試頁](phone.html)同[飛行腳本](flight.js)放喺建置根目錄下嘅 `outputs/heartlands/`，保留根目錄嘅遊戲同 `island/`。直接開獨立檔案唔會載入地圖。測試唔會上傳結果。
2. 中階 Android 同 iPhone 各跑一轉，記低型號、瀏覽器、畫面方向同電量模式。撳「開始測試」後保持前景，唔好轉屏。完成後撳「儲存結果」，分開保留兩份 `heartlands-flight.json`。入面有瀏覽器識別字串、螢幕尺寸、幀間隔、遊戲內航點同解像度。喺本機用 `node outputs/heartlands/verify-phone.cjs --check heartlands-flight.json` 覆算幀率，再用 `node outputs/heartlands/passes.cjs heartlands-flight.json` 逐次核對經過兩區時嘅載入情況。兩個指令都毋須上傳個人資料。
3. 每部機都要完成 600 秒、三次掉頭，曾載齊 40 同 14 座，無地圖失敗、暫停或轉屏。全程、兩區各自、每個固定同滑動 10 秒時窗都要至少 30 FPS，穩定段 P95 要 ≤ 33.3 ms。穩定段只剔除起飛頭 5 秒同轉夜後 2 秒。另查最慢一秒、最慢幀、最後一分鐘幀率、解像度同發熱後表現。即使十分鐘數值達標，仍要覆核短暫跌幀同近距離漏載。未達標先縮減街邊小物或載入半徑。

以下指令會喺 `dist` 建立獨立嘅手機測試版本同顯示佢嘅位置，唔會啟動服務或者發佈遊戲。已經用呢個目錄嘅檔案，喺 Chrome 同 WebKit 離線測試載入、起飛同中途結束。

```sh
(
  set -e
  mkdir -p dist
  testRoot=$(mktemp -d dist/heartlands.XXXXXXXX)
  npm run build -- --outDir "$testRoot" --emptyOutDir false
  mkdir -p "$testRoot/outputs/heartlands"
  cp outputs/heartlands/phone.html outputs/heartlands/flight.js "$testRoot/outputs/heartlands/"
  printf '%s\n' "$testRoot"
)
```

### 重做檢查

用 Node 22.22.2、Chrome、Playwright 1.65.1 同佢配套嘅 WebKit。以下係工作目錄下嘅例子，瀏覽器腳本經 Playwright 攔截讀取本機建置，毋須開伺服器。測量用全新輸出目錄，原版同新版要分開建置。檢查已交付嘅統計只需要 Node。

```sh
node --test tests/*.test.js
npm run build
npm run build:showroom
node outputs/heartlands/verify.cjs dist results/desktop desktop
node outputs/heartlands/verify.cjs dist results/touch touch
node outputs/heartlands/verify.cjs dist results/webkit-touch webkit-touch
node outputs/heartlands/overview.cjs dist results/overview-chrome
node outputs/heartlands/overview.cjs dist results/overview-webkit webkit-touch
node outputs/heartlands/recovery.cjs dist results/recovery
node outputs/heartlands/shots.cjs dist results/after after
node outputs/heartlands/browser.cjs dist results/after-low-touch low-touch 600
node outputs/heartlands/browser.cjs dist results/after-desktop desktop 600
node outputs/heartlands/verify-phone.cjs dist results/phone-simulation full
node outputs/heartlands/verify-phone.cjs dist results/webkit-simulation full webkit-touch
node outputs/heartlands/metrics.cjs output/playwright/heartlands/verification --check
node outputs/heartlands/passes.cjs output/playwright/heartlands/verification | cmp - output/playwright/heartlands/verification/passes.csv
node outputs/heartlands/verify-phone.cjs --check output/playwright/heartlands/verification/phone-simulation/simulation.json.gz
node outputs/heartlands/verify-phone.cjs --check output/playwright/heartlands/verification/webkit-simulation/simulation.json.gz
```
