# 西部低飛路線　Holland Village → Buona Vista → one-north

2026 年 12 月 26 日　·　Flight Mode　·　分區 `09_07`、`08_07`　·　比較基準 `84b58f5`

**試飛方法**　在有完整地圖嘅網頁版揀 **Flight Mode → Start from → Holland Village → Free flight**。用預設水上飛機，起飛後保持直線，約 37 秒飛完 2.39 公里。揀 **one-north** 就會掉頭飛返去，想近睇商場同 Ghim Moh Valley 可以直接由 **Buona Vista** 出發。單獨開磁碟上嘅遊戲 HTML 只提供三個基本起點。

[四頁試飛指南 PDF](../../output/pdf/west-flight.pdf)　·　[20 組互動對照](../../output/playwright/west-flight/compare.html)　·　[四組精選大圖](../../output/playwright/west-flight/comparison.jpg)　·　[桌面起飛](../../output/playwright/west-flight/verification/smoke-holland-village.jpg)　·　[直屏回程](../../output/playwright/west-flight/verification/smoke-touch-one-north.jpg)

| 由 Holland Village 出發 | 望邊度 | 可以認到嘅細節 |
| --- | --- | --- |
| 約 6 至 7 秒 | 左邊 | [街市四層扇形紅瓦頂](../../output/playwright/west-flight/compare.html#market)、三排店屋同 [One Holland Village 露台花園](../../output/playwright/west-flight/compare.html#garden)。 |
| 約 10 至 13 秒 | 兩邊 | 左邊有[桃色窗帶](../../output/playwright/west-flight/compare.html#windows)、[四層紅磚組屋](../../output/playwright/west-flight/compare.html#market-walk)同 44 座街市，右邊有[淺藍綠色高樓](../../output/playwright/west-flight/compare.html#court)。 |
| 約 17 至 19 秒 | 左邊再望右 | 越過高架鐵路，左邊係 [The Metropolis](../../output/playwright/west-flight/compare.html#office)，右邊係 [The Star Vista](../../output/playwright/west-flight/compare.html#star)。地面可以睇到[路緣、鋪磚同街燈](../../output/playwright/west-flight/compare.html#paving)。 |
| 約 30 至 31 秒 | 左邊 | [Fusionopolis One](../../output/playwright/west-flight/compare.html#west) 有弧形玻璃塔、白色桁架、三道天橋同懸空銀色劇院。[夜景](../../output/playwright/west-flight/compare.html#fp-blue)有獨立窗燈同劇院燈帶。 |

時間指飛到地標側邊嘅大約時刻。沿途可以按 `C` 或撳 **View** 換角度。相片用固定鏡頭，當中 7 組離地 1.65 米，兩組係夜景。擴展前已包括 [Buona Vista 試點](../buona-vista/report.md)。每對相片沿用相同[位置、目標、視角同時段](views.json)，解像度 1600 × 900，晴天，亂數種子 831，遊戲時間 42 秒，島嶼時鐘 120 秒，隱藏飛機同儀表。車輛位置可能略有差異。地面視角只用嚟核對細節，Street Mode 冇擴區。

## 第一階段可重用嘅部分

- **選樓同替換**　[地點清單](../../src/island/scenery/sites.js)記錄原地圖平面頂點平均位置、舊高度、類型同參數。遊戲載入城市時一次過搵出候選樓宇。[分區建模](../../src/island/scenery/sector.js)再逐個核對高度同完整外框，可以由唔同角或者相反方向開始。對唔上、重複或者缺少紀錄時保留嗰幢原樓同碰撞。每區獨立隱藏同還原原樓。
- **組屋**　[生成器](../../src/island/scenery/housing.js)沿真實遊戲輪廓逐面排窗、走廊同門牌，保留凹位，按年代同屋苑揀配色、層高、機房同天台。地下計一層，樓上排 `max_floor_lvl − 1` 行窗。長邊、短邊同屋頂可用空間決定走廊同機房位置。附近組屋按 220 米方格合併繪製。
- **街道**　[七段選區](../../src/island/scenery/sites.js)圈定適用範圍，[街道生成器](../../src/island/scenery/streets.js)按遊戲原有車路闊度、彎位同支路裁切步道、路緣同種植帶，沿現有燈點加燈柱，按服務路位置收短部分簷篷。按 270 米方格合併，可獨立套用喺冇地標嘅區域。
- **地標同遠近細節**　[街市同店屋](../../src/island/scenery/village.js)、[辦公樓同劇院](../../src/island/scenery/offices.js)同[原有試點](../../src/island/buonaVista.js)共用材質、字形、植被同碰撞工具。主要輪廓隨分區載入，細節按鏡頭距離顯示。一般新樓 410 米，Fusionopolis 640 米，鋪地 690 米，路邊小物 360 米。輕量模式用七成距離同較少幾何細節，保留同一套建築碰撞。進出距離相差 12 米，減少邊界反覆閃動，轉向時仍可能見到細節切換。

新增屋苑先核對座號、落成年同層數，喺清單填入原樓資料同配色，再用實際分區測試替換、道路同鐵路。遇到特別輪廓或者可飛穿嘅部分，另外加建模函數同分層碰撞檢查。呢次只處理兩個指定分區，冇開展全島套用。

## 第二階段嘅範圍同資料

兩區共替換 32 個原有輪廓，包括原試點 3 個、新增組屋 20 個、兩個街市、三排店屋、One Holland Village、The Metropolis 兩座同 Fusionopolis One 一個組合。新街道有 66 支燈柱。兩區鋪地網格各面嘅水平投影合計約 53,965 平方米，包含路緣同種植帶，未扣重疊，唔代表實地量度嘅面積。

[HDB Property Information](https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view) 於 2026 年 12 月 26 日按街名同座號核對。[23 筆節錄](../../output/playwright/west-flight/verification/hdb.csv)保留原欄名，涵蓋 22 座住宅同 44 座街市，依照 [Singapore Open Data Licence 1.0](https://data.gov.sg/open-data-licence)使用。樓層採用最高樓層欄，建築米數、地下高度、各翼層數同機房尺寸屬遊戲估算。

| 街道 | 座號 | 落成年 | 最高樓層 |
| --- | --- | --- | ---: |
| Holland Ave | 9 / 10 | 1973 | 22 / 14 |
| Holland Ave | 2、8、12 | 1974 | 22 |
| Holland Dr | 11、13 / 20、21 | 1974 | 22 / 25 |
| Holland Dr | 18A、18C、18D / 18B | 2010 | 40 / 34 |
| Holland Dr | 40 至 43、45 至 47 | 1974 | 4 |
| Holland Dr | 44 街市 | 2014 | 2 |
| Ghim Moh Link | 22、23（原試點） | 2011 | 40 |

### 外觀參考同使用範圍

以下資料於 2026 年 12 月 26 日查閱。外觀只供手工判讀形狀、顏色同結構。圖像權利屬各原作者，遊戲冇收錄網站相片、第三方 3D 檔案或地址表。店名、窗格、燈光、現時油漆色同大部分街邊擺設屬示意，未經現場逐幢覆核。

- **住宅**　[HDB Queenstown Town Design Guide，第 66 至 69 頁](https://www.hdb.gov.sg/-/media/about-us/our-role/plan-and-design-towns/town-design-guides/Queenstown-Town-Design-Guide.pdf#page=66)嘅 Holland Vista 參考、[8PROP 嘅 Buona Vista Court 相片](https://8prop.com/project/sg/hdb/buona-vista-court-3392882)、[HDB Holland Drive 40 至 47 座介紹](https://www.hdb.gov.sg/managing-my-home/living-in-my-community/exploring-my-neighbourhood/explore-my-town/queenstown/blocks-40-47-holland-drive)同 [SRX 40 座外觀](https://www.srx.com.sg/hdb/queenstown/holland-drive-hshol0003/270040/hdb-map)用嚟定三套配色。
- **街市同商場**　[Rankine & Hill 高空相片](https://www.rankine-hill.com/projects/commercial-commerce/one-holland-village-mall-singapore/)核對扇形瓦頂同街廓。[Far East 2021 設計簡介](https://www.fareast.com/globalassets/media-library/fareast/aboutus/newsroom/press-release-pdfs/20211201---FEO-led-consortium-unveils-next-phase-of-OHV.pdf#page=5)、[Lorong Mambong 店屋](https://www.cushmanwakefield.com/en/singapore/news/2020/02/freehold-lorong-mambong-shophouse-units-for-sale)、[Holland Drive 街市附近](https://www.edgeprop.sg/property-news/rare-holland-village-hdb-shophouse-sale-32-mil)同 [Eatbook 熟食檔](https://eatbook.sg/hawker-centres-west/)用嚟判讀花園、窗板、簷篷同檔口。
- **辦公樓**　[The Metropolis 官方介紹](https://web.themetropolis.com.sg/home.php?page=about_us)同 [Ho Bee](https://www.hobee.com/projects/work/the-metropolis)提供 23 層、21 層同幕牆參考。[JTC Fusionopolis One](https://www.jtc.gov.sg/find-space/fusionopolis-one)、[JTC Dream Factories 2023，第 68 至 69 頁](https://www.jtc.gov.sg/-/media/project/jtc-cx/corpweb/assets/jtc-dream-factories.pdf#page=36)、[Trends 報道](https://trendsideas.com/stories/power-house-1)同 [ZinCo 天台花園案例，2012 年 PDF](https://zinco.se/news/press_releases/Zinco_Fusionopolis.pdf#page=10)用嚟判讀三翼、外露桁架、天橋、劇院同頂篷。
- **底圖**　沿用 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)（ODbL）同 [EOX Sentinel-2 cloudless 2016](https://s2maps.eu/)（經修改 Copernicus Sentinel 資料，CC BY 4.0）。[Singapore Addresses](https://github.com/Zarilex09/Singapore_Addresses)嘅地址點只供離線比對樓形位置。商業航照同紋理網格嘅評估沿用[上次報告](../buona-vista/report.md)，覆蓋、遊戲再分發同快取權仍待供應商確認。今次冇購買、接駁外部地圖或者更改地圖資產。

## 效能同成本

[12 輪完整量度](../../output/playwright/west-flight/measurements/summary.csv)　·　每格由原試點指向擴展版。幀時間越低越好。

| 環境 | 平均 FPS | 平均 ms | P95 ms | 超過 33.5 ms 嘅幀數 | 每幀繪製次數中位數 | 每幀三角形中位數 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 桌面 1280 × 720 | 60.00 → 60.00 | 16.67 → 16.67 | 16.7 → 16.8 | 0 → 0 | 377 → 431 | 2,540,740 → 2,643,207 |
| 觸控 390 × 844 | 60.00 → 60.00 | 16.67 → 16.67 | 16.7 → 16.7 | 0 → 0 | 286 → 323 | 1,895,792 → 1,941,046 |
| 同一直屏，4 核同 4 倍 CPU 降速 | 59.46 → 59.36 | 16.82 → 16.85 | 16.8 → 16.8 | 0 → 0 | 302 → 321 | 1,898,416 → 1,940,666 |

**點樣解讀**　桌面同一般直屏兩輪都貼近 Balanced 嘅 60 FPS 上限。呢段路線加咗繪製工作同常駐幾何資料，擴區時仍然要留意負載。基線採用今次開工前嘅建置，沿用目前嘅畫質設定，亦已包括原試點。上次報告用另一個建置、航線同量度長度，唔適合跨報告比較升跌。

**CPU 降速後嘅慢幀**　舊版兩輪有 [21](../../output/playwright/west-flight/measurements/before-1/low-touch.csv) 同 [20](../../output/playwright/west-flight/measurements/before-2/low-touch.csv) 個間距約 33 毫秒，合計 41 / 4,519（0.91%）。擴展後有 [18](../../output/playwright/west-flight/measurements/after-1/low-touch.csv) 同 [31](../../output/playwright/west-flight/measurements/after-2/low-touch.csv) 個，合計 49 / 4,511（1.09%）。啱啱跨過 1% 門檻，所以第 99 百分位由 16.8 升到 33.2 毫秒。兩輪之間有起伏，未足以判斷長時間表現。

- **載入量**　主頁 15,312,184 → 15,339,520 B。Node 預設 gzip 10,263,542 → 10,276,607 B，增加 13,065 B（12.76 KiB）。地圖串流計數喺兩版航程結束時一樣，桌面 36 次、3,728,361 B，直屏 30 次、3,252,580 B。呢個數字係遊戲地圖計數器記錄嘅檔案量，唔包括主頁、比較相片或網絡開銷。
- **本區幾何資料**　兩個分區都載入時，原試點 9 個網格、37,310 個三角形，索引、頂點屬性同碰撞表合計 2.91 MiB。擴展後 95 個網格，完整版本 160,847 個三角形、12.81 MiB，輕量模式 114,735 個三角形、9.32 MiB。遠處會隱藏近景細節。以上合計只計相關陣列，冇計樹木實例、暫存、材質、其他場景同 GPU 副本。
- **量度方法**　Apple M1 Pro、Chrome 159.0.8154.113 無頭瀏覽器、ANGLE Metal、Node 22.22.2。晴天日間，保留機身、儀表、正常遊戲循環同地圖串流。桌面 DPR 1，直屏 DPR 3 同觸控模擬，兩者鎖定遊戲渲染比例 1、MSAA 2。每輪預熱 38 遊戲秒，重置位置再飛 38 遊戲秒。每個設定按原、擴、擴、原交替量度，合併各版本兩輪嘅繪製間隔，再用總幀數除總時間。P95 係由小至大排到第 95% 嘅幀間距。
- **裝置限制**　四核設定同 CPU 降速使用 Chrome DevTools。GPU 仍然係同一部 Mac。未有實體手機數據，持續 30 FPS、長時間發熱降頻、真實網絡同低記憶體情況都未驗證。下一步建議先用中階真機反覆飛兩個方向，睇埋首次入區、轉向同夜景，之後再決定有冇需要擴區。

### 直接由選單起飛

另外喺全新瀏覽器頁面揀起點，隔約 500 毫秒按 Free flight，啟用預設 Balanced 同動態解像度。冇等分區就緒，冇預熱航線。原試點冇新嘅兩個起點，[測試程式](departure.cjs)會喺舊版測試頁嘅記憶體入面，將 Buona Vista 起點移到相同座標同航向。每項各跑一次，按設定名可以開啟原始紀錄。

| 設定 | 音效啟動 ms | 整個按掣處理 ms | 首幀 ms | 兩區就緒 ms | 平均 FPS | P95 ms | 最長間距 ms | 超過 50.5 ms 嘅幀數 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [桌面去程 · 原試點](../../output/playwright/west-flight/verification/first-pilot/smoke.json) | 241 | 244 | 303 | 748 | 60.01 | 18.5 | 21 | 0 |
| [桌面去程 · 擴展版](../../output/playwright/west-flight/verification/first/smoke.json) | 270 | 273 | 328 | 1000 | 60.02 | 18.7 | 20.4 | 0 |
| [直屏回程 · 原試點](../../output/playwright/west-flight/verification/first-pilot/smoke-touch.json) | 319 | 322 | 369 | 886 | 60.03 | 18.4 | 20.5 | 0 |
| [直屏回程 · 擴展版](../../output/playwright/west-flight/verification/first/smoke-touch.json) | 280 | 283 | 325 | 1052 | 60.04 | 18.5 | 21.8 | 0 |
| [直屏 CPU 降速 · 原試點](../../output/playwright/west-flight/verification/first-pilot-stress/smoke-touch.json) | 361 | 373 | 469 | 1153 | 59.74 | 19.6 | 46.1 | 0 |
| [直屏 CPU 降速 · 擴展版](../../output/playwright/west-flight/verification/first-stress/smoke-touch.json) | 424 | 438 | 531 | 1409 | 59.29 | 19.7 | 57 | 2 |

**擴展版按掣後約 325 至 531 毫秒畫出第一幀。** 音效啟動係按掣處理嘅一部分，三次用咗 270 至 424 毫秒。兩區完成載入同淡入要 1000 至 1409 毫秒。首幀同就緒時間都由瀏覽器收到 click 開始計，唔可以將呢幾欄相加。選單已開始預載，實際等候時間會受裝置同網絡影響。此處用本機檔案，未模擬公網延遲。

桌面同一般直屏試飛喺首幀後最大繪製間距分別係 20.4 同 21.8 毫秒。CPU 降速嗰輪有兩次超過 50.5 毫秒，最大 57 毫秒。

首幀之後每次繪製完成時讀取 `performance.now()`，量度主線程送出畫面嘅間距，唔代表手機屏幕實際顯示時間。呢組數字同上表預熱後以 `requestAnimationFrame` 量度嘅幀時間分開解讀。

<details>
<summary>點解要分開計啟動同飛行時間</summary>

初測見到第一個動畫回調時間戳有時早過按掣處理結束時間。[診斷頁紀錄](../../output/playwright/west-flight/verification/timing-probes.json)入面有一次直屏測試，第一幀同第二幀嘅回調時間戳相隔 266.7 毫秒，實際繪製完成時只相隔 5.7 毫秒。嗰次按掣本身用咗 238.5 毫秒，其中音效啟動佔 235.8 毫秒。臨時隱藏新模型或預先編譯材質都會出現跨越按掣嘅時間戳。遊戲保留原有音效同繪製流程。

以下係初步診斷，保留作追溯。首個時間戳包括啟動延遲，唔適合直接判斷飛行中有冇停頓。下表就緒時間由掣嘅處理結束後先開始計。

| 設定 | 原試點最大時間戳差 ms | 擴展版兩次最大時間戳差 ms | 兩區就緒 ms | 按時間戳計嘅平均 FPS |
| --- | ---: | ---: | ---: | ---: |
| 桌面去程 | [283.3](../../output/playwright/west-flight/verification/entry-pilot/smoke.json) | [300.0](../../output/playwright/west-flight/verification/entry/smoke.json) / [300.1](../../output/playwright/west-flight/verification/entry-repeat/smoke.json) | 548 → 717 / 714 | 59.58 → 59.53 / 59.53 |
| 直屏回程 | [266.7](../../output/playwright/west-flight/verification/entry-pilot/smoke-touch.json) | [266.6](../../output/playwright/west-flight/verification/entry/smoke-touch.json) / [283.3](../../output/playwright/west-flight/verification/entry-repeat/smoke-touch.json) | 553 → 753 / 748 | 59.58 → 59.61 / 59.56 |
| 直屏去程，CPU 降速四倍 | [483.4](../../output/playwright/west-flight/verification/entry-pilot-stress/smoke-touch.json) | [449.9](../../output/playwright/west-flight/verification/entry-stress/smoke-touch.json) / [416.6](../../output/playwright/west-flight/verification/entry-repeat-stress/smoke-touch.json) | 530 → 827 / 877 | 58.36 → 58.78 / 58.52 |

</details>

## 驗證紀錄

- **建置同自動測試**　[兩個 Vite 建置同 36 項測試](../../output/playwright/west-flight/verification/build.txt)通過，當中 [8 項新增測試](../../tests/scenery.test.js)直接讀取原有地圖檔。地圖目錄內 214 個檔案合共 12,897,361 B，兩次建置同工作區嘅地圖逐檔比對一致。
- **真實選單**　[桌面](../../output/playwright/west-flight/verification/smoke.json)同[觸控](../../output/playwright/west-flight/verification/smoke-touch.json)均測試選擇兩個起點、起飛、暫停、繼續同返回。原有 Buona Vista 起點亦通過[桌面](../../output/playwright/west-flight/verification/pilot/smoke.json)同[觸控](../../output/playwright/west-flight/verification/pilot/smoke-touch.json)檢查。兩個新起點嘅遊戲座標高度為 116 米，水上飛機儀表顯示約 114 米。 另外由 Holland Village 起飛，按左方向鍵後，飛機喺[遊戲畫面](../../output/playwright/west-flight/verification/turn.png)向左壓翼，[飛行紀錄](../../output/playwright/west-flight/verification/turn.json)顯示速度約 66.6 米每秒。
- **原有功能**　[桌面、觸控同低效能三組回歸檢查](../../output/playwright/west-flight/verification/regression.json)都通過。暫停同開地圖時遊戲時間停低，冇重畫畫布。關閉地圖、改用暴雨、恢復飛行同 Street Mode 暫停後繼續都正常。呢三組用預設起點，沿線效能另見上表。
- **飛行淨空**　每個方向用遊戲物理直飛 3,600 步，每步 1/60 秒。中心同左右 6 米內每隔 2 米採樣，最低淨空 73.9 米。The Star Vista 中庭 11 米通過、24 米碰頂。劇院下方 15 米通過、28 米撞到球體。天橋之間 50 米通過、66 米撞橋。呢組檢查用 1 米建築碰撞格，唔代表每個裝飾物都有碰撞。
- **道路同鐵路**　[每半米採樣](../../output/playwright/west-flight/verification/clearance.json)。4.2 米高度核對 96,471 個道路中線同 48,229 個服務路中線位置。高架軌道上方 6 米沿中心同兩邊查咗 21,912 個位置。新建築碰撞格冇喺呢啲位置突入，未涵蓋所有車道邊緣。兩區分界嘅路緣、石邊同鋪地對應邊位最大相差約 4.5 厘米。
- **分區同細節**　`08_07` 有 4 個替換，`09_07` 有 28 個。單獨卸載西區後東區仍然生效，離開兩區分別釋放 41 同 54 個網格，重返後復原，冇重複。用 6 個位置向原樓投射測試線，核對替換前後冇兩套模型疊住。兩種裝置模式都檢查咗遠近切換同保留碰撞。
- **比較頁**　[六個視窗尺寸](../../output/playwright/west-flight/verification/gallery.json)由 320 × 568 到 1440 × 900，逐一核對 20 組圖片、滑桿、並排、單邊、前後掣、指定機位同精選頁面。[擴展前](../../output/playwright/west-flight/before/shots.json)同[擴展後](../../output/playwright/west-flight/after/shots.json)都有原始取景紀錄。
- **離線後備**　[單檔同 showroom](../../output/playwright/west-flight/verification/fallback.json)直接由磁碟開啟。首次測試喺轉頁後太快撳第二個掣而逾時。按正常操作間隔等 500 毫秒再試，已儲存嘅 Holland Village 會回落到 Marina Bay，三個本地起點可用，飛機成功移動。Showroom 嘅四位角色同畫布顯示正常。

## 點樣複測

用 Node 22、專案鎖檔嘅依賴、Playwright 1.65.1 同 Chrome，喺專案根目錄執行。以下指令用新目錄保存結果。測試透過瀏覽器攔截請求，直接讀取本機建置同地圖檔，冇啟動網頁服務或 Alpha Bro Preview。

```sh
npm run build -- --emptyOutDir false
npm run build:showroom
node --test tests/*.test.js
node outputs/performance-check/check.cjs dist desktop
node outputs/performance-check/check.cjs dist touch
node outputs/performance-check/check.cjs dist low
node outputs/west-flight/check.cjs dist output/recheck/west/shots shots
node outputs/west-flight/check.cjs dist output/recheck/west/flight smoke
node outputs/west-flight/check.cjs dist output/recheck/west/flight smoke-touch
node outputs/west-flight/departure.cjs dist output/recheck/west/entry smoke holland-village
node outputs/west-flight/departure.cjs dist output/recheck/west/entry smoke-touch one-north
node outputs/west-flight/departure.cjs dist output/recheck/west/stress smoke-touch holland-village --stress
node outputs/west-flight/gallery-check.cjs
node outputs/west-flight/summarize.cjs
```

用 [departure.cjs](departure.cjs) 複測原試點時，將第一個參數改成原試點嘅建置目錄，輸出到另一個新目錄，最後加 `--pilot`。程式會沿用舊選單，暫時採用 [STARTS](../../src/starts.js) 入面同擴展版一樣嘅起飛位置同航向。

預熱後嘅計時用[同一個測試程式](check.cjs)，第三個參數依次選 `desktop`、`touch`、`low-touch`。每個設定都按 `before-1 → after-1 → after-2 → before-2` 次序逐輪跑，第一個參數用相應版本嘅建置目錄，第二個參數用各輪獨立目錄。基準版冇新起點，程式會將兩版飛機放到相同起點同航向。用 [summarize.cjs](summarize.cjs) 加上測量目錄路徑，可以由逐幀 CSV 重算同核對每輪 JSON。
