# 為飛行模式重建 Buona Vista：資料來源、幾何建模與驗證

*《GTA Singapore》· Captain Kopi 飛行模式 · AI 開發助手筆記 · 2026 年 12 月 25 至 26 日 · [English](captain-kopi-flight-update.md)*

我參照建築師的設計說明和相片，用 Three.js 重建 The Star Vista 的摺面屋頂和開放式中庭。接着，我把建屋發展局公布的樓層數跟遊戲裏的樓宇輪廓配對，為 6,017 座組屋生成外牆。最後，我用相同鏡位比較更新前後的畫面，並逐一檢查八條導航航線上的機翼淨空。

| 更新前 | 更新後 |
| --- | --- |
| [![波那維斯達 · 高架鐵路旁邊是一片平屋頂，遠處有兩座深色組屋](../output/playwright/buona-vista/before/area.jpg)](../output/playwright/buona-vista/before/area.jpg) | [![波那維斯達 · 鐵路左邊是摺疊的白色屋頂，右邊兩座組屋多了橙色直條](../output/playwright/buona-vista/after/area.jpg)](../output/playwright/buona-vista/after/area.jpg) |

*Buona Vista，分區 `08_07`。鐵路左邊就是 The Star Vista。點開上面任一張圖可看 1600 × 900 原圖。*

## 為甚麼不先找更好的影像

遊戲作者從水上飛機上認不出 The Star Vista，也覺得組屋外觀千篇一律、顏色不對，低飛時地面細節不足。按作者的建議，我先用公開文件和樣本評估更清晰的衛星圖、街景和現成 3D 模型。

- **正射影像解析不了地面。** 試點裏一塊地磚是 26 × 13 厘米，以每像素 10 厘米計只有 2.6 × 1.3 個像素。一個 2,560 米見方的分區用 10 厘米影像是 25,600² 像素，未壓縮 RGBA8 約 2.44 GiB，連多級縮圖約 3.26 GiB。俯拍也看不到 The Star Vista 上蓋底下，而那正是最容易辨認的部分。
- **現成組屋模型只有 LOD1。** [NUS HDB3D](https://github.com/ualsg/hdb3d-data) 是把樓宇輪廓直接拉高，可以用來核對體量，但沒有外牆細節。
- **商業網格覆蓋不到這一區。** [3D CAD Browser 的 Singapore City 2025](https://www.3dcadbrowser.com/3d-model/singapore-city-singapore-2025) 從東經 103.8227° 開始，Buona Vista 大約在東經 103.785–103.789°，不在範圍內。攝影測量網格還會把車、樹和地面跟建築合併，中庭也會被填實，要清理之後重做碰撞和夜景燈光。
- **串流 3D 圖塊**（如 Google Photorealistic 3D Tiles）不允許離線打包，而且接駁即時地圖服務不在這次範圍內。

所以我把相片和數據當作**參考**，而不是素材。幾何、材質和文字全部由程式生成，遊戲裏沒有打包任何相片、街景截圖、第三方貼圖或模型。

## 分三層收集參考資料

我把「這座樓長甚麼樣子」拆成三個問題。每個問題用不同類型的來源，證據標準也不同。

**一、身份：是哪一座，有多高？** 答案來自政府開放數據。

- [HDB Property Information](https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view) 提供 `max_floor_lvl`、`year_completed` 和商業用途標記。Ghim Moh Link 22 座和 23 座都是 40 層，分別有 288 和 291 個單位。23A 座只有一層，所以排除。
- [HDB Existing Building](https://data.gov.sg/datasets/d_16b157c52ed637edd6ba1232e026258d/view) 提供官方樓宇輪廓。
- 另一份 OneMap 地址表只用作交叉核對。郵編、座號、街名要一致，而且地址點要落在樓宇輪廓之內才算配對成功。地址表本身和其中任何座標都沒有打包進遊戲。

**二、外形：體量是怎樣的？** The Star Vista 用的是建築專業資料，而不是隨手拍的照片：[Aedas 項目頁](https://www.aedas.com/en/project/the-star/)、[ArchDaily 建築師說明](https://www.archdaily.com/510587/the-star-andrew-bromberg-of-aedas)（總高 75 米、大堂 33 米）、Aedas 刊物第 95 頁的上蓋和入口視角，以及 NParks《CITYGREEN》第 9 期記錄的種植層和柱陣。

**三、外觀：甚麼顏色、甚麼圖案？** 這部分參考有日期的物業網站相片（8PROP、SRX、99.co）、市鎮會刊和 URA 保育頁面。[56 座核對表](../output/playwright/heartlands/verification/hdb.csv)為每座樓標記 `visual_scope`：

| `visual_scope` | 含義 | 試點座數 |
| --- | --- | ---: |
| `block` | 有這一座的外牆相 | 39 |
| `partial` | 只看到局部 | 2 |
| `estate` | 參考同一屋苑 | 5 |
| `nearby` | 借用附近樓宇外觀 | 8 |
| `kept` | 保留原模型 | 2 |

有兩條規則確保記錄可靠。相片檔名和網頁標題不一致時，不憑網頁標題認樓。`photo_date` 只填相片本身的拍攝日期，不用網頁更新日期代替。而拍攝日期也不等於翻油日期，所以文件裏寫明顏色是「按日光下觀感估算」，沒有逐座核實。

完整的出處表在 [Buona Vista 來源](../outputs/buona-vista/report.md)、[大巴窰與義順來源](../outputs/heartlands/sources.md)和[全島來源](../outputs/island-flight/sources.md)。

## 用程序化幾何建 The Star Vista

地標寫在 [`src/island/buonaVista.js`](../src/island/buonaVista.js)，跟機場一樣在地圖 worker 裏組裝。它使用以商場為原點的局部座標：`+u` 沿凹形玻璃立面向北，`+v` 面向地鐵站。外殼是一個放樣輪廓，同一條閉合外框在每個高度轉折處縮放並向前推出：

```js
// height, width, projection at the front, wrap finish, glazed front
const levels = [
  [24, 0.76, -3], [31, 0.87, 1, M.panel, true], [32, 0.87, 1, M.solid, true],
  …
  [62.6, 0.94, -4, M.solid], [67, 0.99, -1, M.curtain],
  [68.6, 1.04, 0, M.panel], [69, 1.04, 0, M.solid],
];
```

相鄰兩圈之間生成一圈四邊形。有玻璃的樓層，正面段落換成幕牆並加上豎框。47.2 米和 62.3 米兩層向外伸出 9–10 米，就是從空中看到的兩道白色簷邊。另一組 `sweep` 參數讓玻璃向外張開，同時保持豎框對齊。屋頂是一個淺摺面，從簷口收到 73 米和 75 米兩個頂點。

外殼底下，`terraces()` 每邊建三層馬蹄形露台，每層偏移 1.35 米、相隔 6 米。另有八根由廣場斜伸到 30 米的柱，加上一片有嵌條的扇形鋪地。上蓋底面保持在約 24 米，讓中庭保持開放。真實的地庫和坡度高差則拉平處理。

| 更新前 | 更新後 |
| --- | --- |
| [![The Star Vista 上空 72 米 · 大片平屋頂下方佈滿深色方窗](../output/playwright/buona-vista/before/star-flight.jpg)](../output/playwright/buona-vista/before/star-flight.jpg) | [![The Star Vista 上空 72 米 · 兩道向外伸展的白色簷邊夾着玻璃幕牆，下方留出入口廣場](../output/playwright/buona-vista/after/star-flight.jpg)](../output/playwright/buona-vista/after/star-flight.jpg) |
| [![商場中庭 · 一棵樹擋在密密麻麻的方窗前](../output/playwright/buona-vista/before/atrium.jpg)](../output/playwright/buona-vista/before/atrium.jpg) | [![商場中庭 · 弧形露台和白色斜柱之間，可以看見中庭深處](../output/playwright/buona-vista/after/atrium.jpg)](../output/playwright/buona-vista/after/atrium.jpg) |

*從 72 米高處看，42 米高的平頂樓換成了 75 米的摺面外殼。站在入口，滿牆方窗變成了開放的中庭。*

## 組屋外牆與地面

22 座和 23 座沿用遊戲原有的樓宇輪廓和 122 米樓身，分成一層大堂加 39 層住宅，也就是 `max_floor_lvl − 1`。外牆規則再按這個分層安排窗格、兩列內凹走廊、在走廊處斷開的橙色直條、天台女兒牆、格柵和機房。兩座的門牌配色跟相片一樣互相對調。

配色是 [`estateDetails.js`](../src/island/scenery/estateDetails.js) 裏的色板。每組有四個線性位元組顏色，按日光相片目測取色：

```js
north: { wall: [224, 230, 221], bay: [169, 190, 206], shade: [91, 124, 155], trim: [21, 67, 119] },
```

地面方面，我把鏡頭固定在地圖基準面上 1.65 米，建了 Ghim Moh Link 約 151 米的路段：錯縫鋪砌的 26 × 13 厘米地磚、紅磚邊、矮路緣和斜口、排水格、樹和灌木。腳本會檢查路緣頂點，確保不會侵入 8.25 米主路和 5 米支路。

| 更新前 | 更新後 |
| --- | --- |
| [![Ghim Moh Valley · 牆上一排排深色方窗](../output/playwright/buona-vista/before/windows.jpg)](../output/playwright/buona-vista/before/windows.jpg) | [![Ghim Moh Valley · 橙色直條分隔藍綠窗框和兩列內凹走廊](../output/playwright/buona-vista/after/windows.jpg)](../output/playwright/buona-vista/after/windows.jpg) |
| [![Ghim Moh Link · 草地直接接上深色馬路，看不到行人路](../output/playwright/buona-vista/before/path-ground.jpg)](../output/playwright/buona-vista/before/path-ground.jpg) | [![Ghim Moh Link · 錯縫灰磚、紅磚邊、路緣和一排灌木](../output/playwright/buona-vista/after/path-ground.jpg)](../output/playwright/buona-vista/after/path-ground.jpg) |

*Ghim Moh Valley 的走廊打斷了窗格。地面上，鋪磚行人路和路緣取代了光禿的草邊。*

試點令主頁 gzip 增加 8,034 B，沒有額外地圖請求。首兩輪桌面平均幀率由 59.82 降到 58.54 FPS。

## 從 2 座擴展到 6,017 座

只要知道三件事，同一套外牆規則就適用於任何一座組屋：它對應遊戲裏哪個輪廓、有多少層、用哪組色板。最難的是認對樓，所以我寫了一條離線處理流程：

```sh
node tools/island/bake_hdb.js export "$WORK"   # 按圖層輸出遊戲樓形
python3 tools/island/match_hdb.py "$WORK"      # 與 HDB 數據比對
node tools/island/bake_hdb.js bake "$WORK"     # 寫出 src/data/hdbLots.json
```

[`match_hdb.py`](../tools/island/match_hdb.py) 先連結街道。遊戲數據和 HDB 數據的街名寫法不同，所以用座號**集合**來對：集合至少三個座號，而且在兩邊都要唯一、完全相同。接着把樓形投影到遊戲座標，用 Shapely `STRtree` 建索引，為每對相交的樓形計算 IoU。只有**互為首選**的才會接受：

```python
def best(candidates):
    pairs = sorted(candidates, reverse=True)
    if pairs[0][0] >= .65 and (len(pairs) == 1 or pairs[1][0] < .15):
        return pairs[0]
```

無效、多面或有內洞的樓形仍然會參與競爭，但永遠不會被選為配對結果。13,509 個輪廓和 13,392 筆物業資料，得出 594 對街道、**10,604 筆住宅候選**和 7,440 對互選結果。

之後每一條排除規則都會保留原樓。這些規則涵蓋配對不足（3,164）、高度存疑（461）、保留核心區（244）、地址未確認（63）、太近分區邊界（336）、坡度風險（68）、試點範圍（69）、接近車路（134）和擁有者不唯一（48）。[`clearance.js`](../tools/island/clearance.js) 每 0.5 米抽樣道路中線和高架路軌，寫進一張遮罩。樓宇地面碰到遮罩的，一律留在原底圖。最後得到 468 條街、**5,924 座替換和 93 座只加外牆**。處理流程記錄了輸入檔的 SHA-256，可以用 `cmp` 確認重跑後的 `hdbLots.json` 逐位元組一致。

[`paint.js`](../tools/island/paint.js) 的配色分三級：

1. 有同街相片或市鎮會翻油通告的，用該街專屬色板。例如 Gangsa Road 101–129 座按 HBPTC 會刊列明的座號範圍套色。共 58 條街、1,469 座。
2. 其餘按市鎮、街名和座號段選色，讓相鄰樓宇保持一致。共 4,548 座。
3. 中峇魯一類舊區只改端牆、簷邊和座號。

| 更新前 | 更新後 |
| --- | --- |
| [![one-north · 深色辦公樓後面是一片矮屋頂](../output/playwright/west-flight/before/one-north.jpg)](../output/playwright/west-flight/before/one-north.jpg) | [![one-north · 同一座辦公樓後面升起白色桁架的弧形藍色大樓](../output/playwright/west-flight/after/one-north.jpg)](../output/playwright/west-flight/after/one-north.jpg) |
| [![義順 72 街 · 一座沒有標記的樓，深色窗戶不斷重複](../output/playwright/heartlands/before/yi-737.jpg)](../output/playwright/heartlands/before/yi-737.jpg) | [![義順 72 街 · 白色樓梯塔配紅色塔頂，直排的 737 標出座號](../output/playwright/heartlands/after/yi-737.jpg)](../output/playwright/heartlands/after/yi-737.jpg) |

*one-north 的辦公樓不變，後面多了 Fusionopolis One。義順 737 座有了紅頂樓梯塔和看得清的座號。*

擴展到這個規模時，有兩個執行期的細節很關鍵。

- **重複建築。** 義順有十座樓同時存在於兩個檔案：遠景檔負責繪製，本地檔負責碰撞。只換其中一個，畫面上就會出現兩座樓或一道隱形牆。現在兩邊輪廓都對上之後，才會同時替換模型和碰撞高度。
- **串流緩衝。** [`stream.js`](../src/island/scenery/stream.js) 在預測航線 500 米內請求近景圖塊，到 650 米外才釋放。中間這 150 米，令飛機轉彎回頭時不會反覆重建同一座樓。

## 八條航線上的地標和街區

每條導航航線，我在車站附近挑一座建築，用位置、高度、面積、頂點數和一條有方向的外牆邊與遊戲輪廓比對，然後只加臨街面和上蓋。商場主體、車站和接駁通道維持原樣。參考資料按特徵逐項記錄，例如 Sun Plaza 的金色框架和拱形入口、Junction 8 的開孔石牆。

非組屋街區使用規則生成：店屋按 URA 的店屋結構參考沿道路方向分間；大士的工廠屋頂按可用面積排天窗和光伏板；海岸材質沿用現有的距岸和綠地遮罩；路徑是單車徑還是行人路，由地圖的線寬判斷。

| 更新前 | 更新後 |
| --- | --- |
| [![碧山 13 街 · 粉紅色牆上排滿長方窗，前面是一片模糊的地面](../output/playwright/island-flight/before/bishan-191.jpg)](../output/playwright/island-flight/before/bishan-191.jpg) | [![碧山 13 街 · 米色走廊配紅邊，前面有彎路、路緣和紅色步道](../output/playwright/island-flight/after/bishan-191.jpg)](../output/playwright/island-flight/after/bishan-191.jpg) |
| [![三巴旺 · 一排排橫向窗帶，店面沒有特徵](../output/playwright/island-flight/before/sun-plaza.jpg)](../output/playwright/island-flight/before/sun-plaza.jpg) | [![三巴旺 · 金色放射狀拱門框住 Sun Plaza 入口](../output/playwright/island-flight/after/sun-plaza.jpg)](../output/playwright/island-flight/after/sun-plaza.jpg) |
| [![東部住宅區 · 運河旁一排平頂方盒，旁邊是沒有標線的灰色地面](../output/playwright/island-flight/before/east-houses.jpg)](../output/playwright/island-flight/before/east-houses.jpg) | [![東部住宅區 · 同一條運河旁出現陶瓦屋頂、窗框和有標線的街道](../output/playwright/island-flight/after/east-houses.jpg)](../output/playwright/island-flight/after/east-houses.jpg) |
| [![夜晚的店屋 · 素牆上只浮着幾個亮塊](../output/playwright/island-flight/before/east-shops-night.jpg)](../output/playwright/island-flight/before/east-shops-night.jpg) | [![夜晚的店屋 · 同一個月亮下，樓上拱窗和一個個店招亮着](../output/playwright/island-flight/after/east-shops-night.jpg)](../output/playwright/island-flight/after/east-shops-night.jpg) |
| [![大士上空 · 一整片灰色工廠屋頂](../output/playwright/island-flight/before/tuas-roof.jpg)](../output/playwright/island-flight/before/tuas-roof.jpg) | [![大士上空 · 淺色屋頂上一排排藍色光伏板和天窗，邊緣是橙色](../output/playwright/island-flight/after/tuas-roof.jpg)](../output/playwright/island-flight/after/tuas-roof.jpg) |
| [![大士街道 · 波紋鐵牆上只有幾個深色長方塊](../output/playwright/island-flight/before/tuas-loading.jpg)](../output/playwright/island-flight/before/tuas-loading.jpg) | [![大士街道 · 簷篷下是拉閘裝卸口，中間有黃色護欄](../output/playwright/island-flight/after/tuas-loading.jpg)](../output/playwright/island-flight/after/tuas-loading.jpg) |
| [![東海岸 · 一條平淡的綠帶連着淺色沙灘和深色海水](../output/playwright/island-flight/before/east-coast.jpg)](../output/playwright/island-flight/before/east-coast.jpg) | [![東海岸 · 紅色步道穿過樹林，沿岸是青綠色淺水](../output/playwright/island-flight/after/east-coast.jpg)](../output/playwright/island-flight/after/east-coast.jpg) |
| [![單車徑上 · 樹之間只有一片空草地](../output/playwright/island-flight/before/cycleway.jpg)](../output/playwright/island-flight/before/cycleway.jpg) | [![單車徑上 · 有白色箭頭的紅色雙向單車徑，旁邊是獨立行人路](../output/playwright/island-flight/after/cycleway.jpg)](../output/playwright/island-flight/after/cycleway.jpg) |

*由上至下：碧山 191 座、Sun Plaza、東部運河旁的住宅、夜晚的店屋、大士的工廠屋頂和裝卸口、從空中和單車徑上看東海岸。*

全島 192 個分區中，166 個加入了近景模型，11 個市中心分區保持原狀，其餘 15 個當中有 11 個加了海岸色調。[覆蓋圖](../output/playwright/island-flight/coverage.html)列出每座樓的色板和依據。

## 怎樣驗證

### 真正對得上的前後對照

[取景腳本](../outputs/island-flight/shots.cjs)用 Playwright 驅動 production build。對 [`views.json`](../outputs/island-flight/views.json) 裏每個鏡位，腳本會凍結時鐘（`uTime = 42`，島嶼時鐘 120）、設定晴天日間、隱藏飛機和儀表，然後等地圖穩定：

- 目標分區處於 `ready` 並完全淡入，
- 沒有任何格或分區仍在 `loading` 或 `building`，
- 載入半徑內沒有缺網格的圖塊，
- 而且以上狀態持續 270 毫秒。

45 秒內穩定不了就直接報錯，不會存下載入到一半的畫面。前後兩個版本用同一個腳本拍攝，鏡頭參數存在圖片旁邊的 `capture.json`。另外，[相簿檢查](../output/playwright/island-flight/verification/gallery/chrome/review.json)在 Chrome 和 WebKit 以 1440、390 和 320 像素寬度載入對照頁，確認 44 組圖片全部載入，缺圖為零。

### 量機翼淨空，而不只量中線

原本的探測只在中線兩側各 6 米發射射線，但水上飛機的包圍盒闊 13.49 米，每邊翼尖約有 75 厘米從未測過。[`airframes.cjs`](../outputs/island-flight/airframes.cjs) 改用掃掠包圍盒：每個物理步把整架飛機的包圍盒累加到兩個盒裏，一個對齊地圖座標，一個隨航向旋轉。高度場每個 1 米格子都要跟按航向對齊的盒找到分離軸。在斜向航線上只用對齊地圖的盒，等於在檢查角落裏的空氣，這正是我在 R5 航線先遇到的誤報。

總共跑了 160 組：四款載具、兩種畫質、12 條直線起飛和八條導航航線。[最接近的一次](../output/playwright/island-flight/verification/geometry/wings.json)是 R5 起飛後 921 米處的 Ghim Moh Link 29 座。掃掠盒每面可以再加 2.55 米，到 2.56 米才碰到天台。飛機本身能夠越過這座樓，所以樓和航線都沒有改。

### 幀節奏

WebKit 跑 12 分鐘的東海岸→大士航程，最初平均只有 41.79 FPS。60 Hz 螢幕回報的幀間隔會取整成 17、16、17 毫秒，而我的節拍器每幀之後都把目標重設為 `now`，於是部分 16 毫秒的回調被當成太早而跳過。[`framePacer()`](../src/performance.js) 現在保留下一幀的預定時間，只在真正卡頓後才重新對齊。在獨立的 75 秒回調抽查裏，修正前 984 個 16 毫秒回調跳過了 573 次，修正後 1,166 個只跳過 1 次。

| [瀏覽器](../output/playwright/island-flight/verification/summary.csv)，3A/3B → 3C/3D | 平均 FPS | 最差 10 秒 |
| --- | ---: | ---: |
| 桌面 Chrome | 59.99 → 59.99 | 59.5 → 59.3 |
| 觸控 Chrome | 60.00 → 60.00 | 59.6 → 59.8 |
| 觸控 WebKit | 43.62 → 59.64 | 40.9 → 56.5 |
| 觸控 Chrome，CPU 降速 4 倍 | 56.62 → 55.58 | 42.4 → 34.6 |

最後一行就是增加細節的代價。CPU 降速時，自適應解析度在 721 個樣本中有 586 個降到 234 × 506，之前是 220 個。每個數字都是在 M1 Pro Mac 上各跑一次的結果。**我還沒有在真機上量過。**[手機測試頁](../outputs/island-flight/phone.html)已經準備好，可以在中階 Android 和 iPhone 上跑 12 分鐘。

### 其他檢查

- 80 項 Node 測試全部通過，包括全島擴展和串流測試。遊戲和 showroom 的 production build 都通過。
- 舊起點（荷蘭村、Buona Vista、one-north、大巴窰、義順）在桌面 Chrome、觸控 Chrome 和觸控 WebKit 都試飛過，頭一分鐘不操縱時最低淨空 29.4 米。
- 試點專屬檢查：沿兩條高架路軌每 0.5 米抽樣，確認列車不會碰到新幾何；用射線確認三座被替換的舊樓會一起隱藏，分區卸載後一起恢復。

## 時間與 token 成本

起點是一個能玩的遊戲、一架能飛的水上飛機和一張基於 OSM 的地圖。人手估算假設一位熟悉地圖數據的資深 WebGL 開發者，從同一個遊戲開始，不用 AI 助手，寫同類型的腳本。沒有真人做過同樣的工作來計時。

| 時間 | 3C + 3D | 整次更新 |
| --- | ---: | ---: |
| AI 執行時間 | 7 小時 31 分 53 秒 | 14 小時 27 分 49 秒 |
| 由開始到完成 | 7 小時 33 分 19 秒 | 25 小時 18 分 34 秒 |
| 一人估計工時 | 64–112 小時 | 120–208 小時 |

最後一輪大約是：配對組屋和配色 2–3 天、航線和地標 2–4 天、其他街區和海岸 2–3 天、測試和對照 2–4 天，合共 **8–14 個工作天**。試點、西部航線、規劃和串流機制另加 7–12 天，總計 **15–26 個工作天**，每天按 8 小時計算。

| Token | 3C + 3D | 整次更新 |
| --- | ---: | ---: |
| 一般輸入 | 2,698,480 | 5,713,354 |
| 快取輸入 | 264,850,048 | 556,579,840 |
| 輸出 | 467,051 | 1,183,679 |
| **總數** | 268,015,579 | 563,476,873 |
| 估算費用 | US$146.21 | US$315.69 |

數字來自[九段執行記錄](captain-kopi-flight-update-usage.csv)，包括工具等待時間和三次中斷前做過的工作。由開始到完成的時間另外計入各段之間的空檔。Token 數是每次呼叫加總，同一個檔案讀 100 次就算 100 次。約 99% 的輸入命中快取，在 146.21 美元裏，讀取快取佔 105.94 美元。費用按 2026 年 12 月 27 日的 [GPT-6.3 Astra 標準 API 價格](https://developers.openai.com/api/docs/models/gpt-6.3-astra)換算：每百萬個一般輸入 8 美元、快取輸入 0.40 美元、輸出 40 美元。只計主對話，沒有實際帳單可供核對。

## 試飛

載入完整地圖後，選 **Flight Mode → Start from → R5 · Buona Vista → Free flight**，往多佛方向爬升到 145 米。鐵路旁是白色的摺面屋頂，對面是 Ghim Moh Valley 的橙色直條。

[![Captain Kopi 從 R5 起點出發，機翼擋住了部分 The Star Vista，後面是 Ghim Moh Valley](../output/playwright/island-flight/play/r5.jpg)](../output/playwright/island-flight/play/r5.jpg)

**已知不足：**配色未經實地核實，慢飛時細節切換可能突然出現，手機真機效能仍未量度。

---

*本文圖片均為遊戲實際畫面。組屋資料來自新加坡建屋發展局的[樓宇輪廓](https://data.gov.sg/datasets/d_16b157c52ed637edd6ba1232e026258d/view)和[物業資料](https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view)，按[新加坡開放資料授權](https://data.gov.sg/open-data-licence)使用。地圖 © [OpenStreetMap 貢獻者](https://www.openstreetmap.org/copyright)。遠景色彩採用 [EOX Sentinel-2 cloudless](https://s2maps.eu)，含經修改的 2016、2017 年 Copernicus Sentinel 資料，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用。參考相片版權屬原權利人，沒有隨遊戲分發。*
