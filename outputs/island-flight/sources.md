# 場景資料同製作方法

查閱日期為 2026 年 12 月 26 日。相片只用嚟觀察外形、比例、色系同材質，版權歸各攝影師及原發佈者。未標日期嘅相片按查閱日記錄。遊戲同對照相簿都冇收錄網站相片、航拍圖、街景、第三方模型或地址工作簿。幾何、字形、材質同燈光都由遊戲程式生成。

## 地址、樓層同地圖

- Contains information from [HDB Existing Building](https://data.gov.sg/datasets/d_16b157c52ed637edd6ba1232e026258d/view) (Housing & Development Board, 6 Nov 2026) and [HDB Property Information](https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view) (Housing & Development Board, 8 Oct 2026), made available under the [Singapore Open Data Licence](https://data.gov.sg/open-data-licence). 樓層取自 `max_floor_lvl`，同一座可以有唔同翼高。年份取自 `year_completed`，唔代表翻新或重髹年份。資料集連結同署名已經喺遊戲內。
- [Zarilex09 / Singapore_Addresses](https://github.com/Zarilex09/Singapore_Addresses) 嘅 OneMap 歷史地址表只用作獨立核對。郵編、座號、街名同點落喺樓形之內四項都要符合。未確認第三方再發佈權，唔分發原表、地址點或抄錄座標。遊戲冇呼叫 OneMap。
- 城市、樓形、道路、海岸、車站同路軌沿用遊戲地圖，© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)，Geofabrik 2026-12-01。原有遠景色彩來自 [EOX Sentinel-2 cloudless](https://s2maps.eu)，含 2016、2017 年經修改嘅 Copernicus Sentinel 資料，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。詳見[地圖授權](../../public/island/LICENSE.txt)。公開分發前需再核對合併資料嘅署名、授權相容性同衍生資料庫提供方式。

## 八個車站附近嘅地標

用原樓嘅位置、高度、面積、頂點數同一條有方向嘅外牆邊做比對。只加臨街面同合適嘅上蓋，保留商場主體、上層退台、車站同接駁通道。外牆係低飛辨認用嘅風格化版本，冇複製標誌，亦冇逐個入口還原。翻新同相片之間可以有差異。

| 航線 | 圖像或建築參考 | 採用特徵 |
| --- | --- | --- |
| R1 | [Junction 8](https://www.channelnewsasia.com/singapore/junction-8-mall-in-bishan-2-community-clubs-in-ang-mo-kio-among-places-visited-covid-19-cases-while-infectious-5650641) | 石色開孔牆、彩色燈帶 |
| R2 | [Sun Plaza](https://www.businesstimes.com.sg/companies-markets/koh-brothers-heeton-unveil-sun-plaza-after-makeover) | 金色框同拱形入口 |
| R3 | [Tampines Mall](https://www.dorsetthotels.com/dorsett-changi-city-singapore/explore/dorsett-changi-city-singapore-shop.html) · [CICT 年報](https://investor.cict.com.sg/newsroom/20250324_065943_C38U_PUMURLKNP43EMT54.1.pdf#page=45) | 直肋、藍字同橫向飾帶 |
| R4 | [Compass One](https://www.channelnewsasia.com/today/brand-spotlight/no-favourites-mum-and-dad-get-their-fair-share-celebrations-compass-one-5530831) | 白色橫紋、階梯形中段 |
| R5 | [The Clementi Mall](https://theclementimall.com/about-us/) · [《海峽時報》外觀相](<https://cassette.sphdigital.com.sg/image/straitstimes/c2ef7e0fc5b1fc8fe84b38a90e01a287c8dc70f54be1772d8bfdec6c2ef80c56>) · [SPH REIT 年報](https://links.sgx.com/FileOpen/SPH%20REIT%20Annual%20Report%202021%20SGX.ashx?App=Announcement&FileID=688180#page=48) | 深灰外框、彩色玻璃 |
| R6 | [Jurong Point](https://getoccupi.com/malls/jurong-point) | 白色層板、紅字同上蓋 |
| R7 | [West Mall](https://www.tripadvisor.es/Attraction_Review-g294265-d11611811-Reviews-West_Mall-Singapore.html) · [翻新後資料](https://thesmartlocal.com/read/west-mall/) | 石色柱、深色玻璃開間 |
| R8 | [Queenstown Public Library](https://www.homeanddecor.com.sg/design/experience-the-tanglin-halt-margaret-drive-heritage-tour) · [URA 保育記錄](https://www.ura.gov.sg/conservation/find-a-building/conservation-portal/qnstl-00001/) | 連續拱窗同波浪形女兒牆 |

## 配色同街道參考

[街道色板](../../tools/island/paint.js)優先用有對照嘅街道。其他地方按市鎮、街名同座號段選色，令同一街廓有連貫性。個別座號有參考相，唔代表同街全部大廈今日都係呢隻色。[樓身細節](../../src/island/scenery/estateDetails.js)會按年代、樓層同樓形安排窗格、樓梯間、走廊、天台同座號。相片年份、背光同翻新都會影響判斷。

| 範圍 | 相片參考 | 觀察重點 |
| --- | --- | --- |
| R1 | [Bishan Street 13](https://www.srx.com.sg/hdb/bishan/bishan-street-13-hsbis0005) · [Ang Mo Kio Avenue 10](https://www.srx.com.sg/hdb/ang-mo-kio/ang-mo-kio-avenue-10-hsang0002/560415/hdb-map) | 米白、酒紅框、氧化紅直條 |
| R2 | [Woodlands Ring Road](https://www.srx.com.sg/hdb/woodlands/woodlands-ring-road-hswoo0047/730660) · [Sembawang Drive](https://www.srx.com.sg/hdb/sembawang/sembawang-drive-hssem0005/750470/floor-plans) · [Sembawang Drive 476 座](https://8prop.com/project/sg/hdb/blk-476-sembawang-drive-3392805) | 藍白同淡黃分區 |
| R3 | [Tampines Street 81](https://www.srx.com.sg/hdb/tampines/tampines-street-81-hstam0052/520821/floor-plans) · [Bedok North Street 3](https://www.srx.com.sg/hdb/bedok/bedok-north-street-3-hsbed0015/460535/floor-plans) · [Pasir Ris Street 71](https://8prop.com/project/sg/hdb/blk-749-pasir-ris-street-71-3394923) | 粉紅、磚紅、米色分帶 |
| R4 | [Punggol Waterway Terraces](https://www.8prop.com/project/sg/mixed-hdb/waterway-terraces-i-3392511) · [Sengkang Rivervale Drive](https://www.srx.com.sg/hdb/sengkang/rivervale-drive-hsriv0008/542190) · [Hougang Avenue 8](https://www.srx.com.sg/hdb/hougang/hougang-avenue-8-hshou0009) · [Watertown Punggol Singapore](https://www.fareast.com/en/newsroom/reads/revitalising-the-north-east) | 白牆、嫩綠欄河、粉紅同深紅低層 |
| R5 | [Clementi Avenue 3](https://8prop.com/project/sg/mixed-hdb/blk-427-clementi-avenue-3-3397241) · [Jurong East Street 21](https://8prop.com/project/sg/mixed-hdb/blk-238-jurong-east-street-21-3393150) | 淺綠窗帶、紅白橫紋 |
| R6 | [Jurong West Street 65](https://www.srx.com.sg/hdb/jurong-west/jurong-west-street-65-hsjur0062/643658) | 鮭紅、灰藍同白色框 |
| R7 | [Bukit Batok West Avenue 8](https://8prop.com/project/sg/mixed-hdb/blk-177-bukit-batok-west-avenue-8-3402026) · [Choa Chu Kang Crescent](https://www.srx.com.sg/hdb/choa-chu-kang/choa-chu-kang-crescent-hscho0050/680657) | 紅色直條、奶黃端牆 |
| R8 | [Stirling Road Queenstown](https://www.srx.com.sg/hdb/queenstown/stirling-road-hssti0004/hdb-listings) · [Redhill Close Singapore](https://remembersingapore.org/2011/12/08/old-neighbourhood-redhill-close/) | 赭色、淺色牆身。Redhill 舊照只作年代參考 |
| 其他街區 | [Marine Terrace Marine Parade](https://www.srx.com.sg/hdb/marine-parade/marine-terrace-hsmar0018/440006) · [Kallang Whampoa Drive](https://www.srx.com.sg/hdb/kallang-whampoa/whampoa-drive-hswha0001) · [Geylang Circuit Road](https://www.srx.com.sg/hdb/geylang/circuit-road-hscir0002/370052) · [Toh Yi Drive](<https://www.hbptc.org.sg/wp-content/uploads/2025/02/HBPTC-Dec-2024_Jan-2025-Newsletter.pdf#page=3>) | 灰藍走廊、米白、紅灰色方格 |

### 相片可以支持到邊個範圍

[覆蓋圖](../../output/playwright/island-flight/coverage.html#housing)每座附有遊戲配色同依據。合計 6,017 座、468 條街、26 組色板。當中 1,469 座用 58 條街嘅指定色板，4,548 座按市鎮、街名同座號段估色。前一類有同街參考，都未逐座核實。樓層同座號來自獨立嘅地址配對，唔靠相片估算。

**有指定翻新範圍嘅街道**　參照 Holland–Bukit Panjang Town Council 嘅 [Talk of the Town，2024 年 12 月至 2025 年 1 月，第 2、3 頁](<https://www.hbptc.org.sg/wp-content/uploads/2025/02/HBPTC-Dec-2024_Jan-2025-Newsletter.pdf#page=2>)。用完工後嘅相，按圖說列明嘅座號範圍套色。字母後綴按主座號判斷，冇延伸到同街其他樓。今次配對到 70 座。

| 街道 | 參考範圍 | 製作重點 |
| --- | --- | --- |
| Gangsa Road | 101–129 | 白底、走廊矮牆兩端分組嘅黃綠紅藍三角形。示範相係 113 座，遊戲對照揀同一批嘅 [111 座](../../output/playwright/island-flight/compare.html#gangsa-111) |
| Petir Road、Pending Road | 201–233 | 白色柱同粉色橫帶 |
| Segar Road | 465–484 | 米色同深灰窗框 |
| Bukit Panjang Ring Road、Senja Road | 613–624 | 白框、灰藍色端牆 |
| Ghim Moh Road、Ghim Moh Link | 7–15、29–33 | 橙黃窗帶同藍綠色直條 |
| Clementi Avenue 6 | 201–206 | 淺灰藍窗帶 |
| Clementi Avenue 4 | 301–310、315–320 | 前一批淡綠，後一批粉紅。中間嘅 311B 仍然用市鎮估色 |

**舊樓**　參考 National Heritage Board 嘅 [Tiong Bahru Heritage Trail，第 27、46–47 頁](<https://www.roots.gov.sg/-/media/Roots/Files/tiong-bahru-heritage-trail/nhb_tiong-bahru-heritage-trail_2018.pdf?hash=CEE127E71F15924212FACAB38A03F59D2492C132&la=en#page=29>)。Tiong Poh Road 借用 81 座磚紅色牆面，Lim Liak Street 按戰後組屋淺色走廊處理。呢批喺原有市區，只改端牆、簷邊同座號。Toh Yi Drive 嘅紅灰色系參考上面市鎮會刊第 3 頁嘅 21 座。

**按座號段估算**　以下係另外 25 條街、725 座嘅色板來源。連結指向 SRX、8PROP 同 99.co 嘅街道或單座頁面。相片屬原攝影師或刊登者，網頁其後可以更新或移除。觀察只涵蓋外牆，冇匯入單位資料或樓層圖。

| 參考街道或座號 | 遊戲套色範圍 | 座數 | 日光下嘅主要色系 |
| --- | --- | ---: | --- |
| [Bedok Reservoir Road · 613A](<https://www.srx.com.sg/hdb/bedok/bedok-reservoir-road-hsbed0018/471613>) | 600–699 | 29 | 白色牆面、黃色端牆同墨綠窗眉 |
| [Bishan Street 12](<https://www.srx.com.sg/hdb/bishan/bishan-street-12-hsbis0004/hdb-map>) | 100–199 | 38 | 米灰色牆同淡黃側板 |
| [Buangkok Crescent](<https://www.srx.com.sg/hdb/hougang/buangkok-crescent-hsbua0013/floor-plans>) | 900–999 | 22 | 灰白牆身同低層啡黃色窗帶 |
| [Choa Chu Kang Avenue 4](<https://www.srx.com.sg/hdb/choa-chu-kang/choa-chu-kang-avenue-4-hscho0004/floor-plans>) | 400–499 | 21 | 米白牆面、金黃直帶同暗紅橫線 |
| [Fajar Road · 407](<https://www.99.co/singapore/sale/property/407-fajar-road-hdb-PK9kQAj95k2fbGGJBY7tKA>) | 400–499 | 28 | 白色外牆、淺黃走廊 |
| [Hougang Avenue 1 · 101](<https://www.srx.com.sg/hdb/hougang/hougang-avenue-1-hshou0001/530101/hdb-map>) | 100–199 | 36 | 白柱、橙黃窗帶同淡黃低層 |
| [Jurong West Street 41 · 476](<https://www.srx.com.sg/hdb/jurong-west/jurong-west-street-41-hsjur0033/640476/floor-plans>) | 400–499 | 24 | 白牆、下層淡粉同酒紅色 |
| [Jurong West Street 61](<https://www.srx.com.sg/hdb/jurong-west/jurong-west-street-61-hsjur0057>) | 600–699 | 29 | 淺黃側板同墨綠樓梯間 |
| [Jurong West Street 64 · 668C](<https://www.srx.com.sg/hdb/jurong-west/jurong-west-street-64-hsjur0060/643668>) | 600–699 | 39 | 淡杏端牆同紅色窗眉 |
| [Jurong West Street 81 · 840](<https://www.srx.com.sg/hdb/jurong-west/jurong-west-street-81-hsjur0043/640840/hdb-map>) | 800–899 | 42 | 白框、淺杏走廊同橙色直帶 |
| [Jurong West Street 91 · 952](<https://www.srx.com.sg/hdb/jurong-west/jurong-west-street-91-hsjur0044/640952/floor-plans>) | 900–999 | 34 | 白色框同成行紅磚格 |
| [Pasir Ris Drive 6 · 468](<https://8prop.com/project/sg/hdb/blk-468-pasir-ris-drive-6-3399509>) | 400–499 | 25 | 白色外牆同淡紫窗格 |
| [Pasir Ris Street 11 · 109](<https://8prop.com/project/sg/hdb/blk-109-pasir-ris-street-11-3393249>) | 100–199 | 37 | 淡綠上層同藍綠下層 |
| [Pasir Ris Street 21 · 246](<https://8prop.com/project/sg/hdb/blk-246-pasir-ris-street-21-3401193>) | 200–299 | 40 | 灰白牆面、玫瑰紅直帶 |
| [Potong Pasir Avenue 1 · 130](<https://www.99.co/singapore/hdb/130-potong-pasir-avenue-1-ad9SkJmQ3Rx8HBDyDTGtXEd7>) | 100–199 | 27 | 粉紅側板同紅橙窗帶 |
| [Woodlands Crescent · 787E](<https://www.srx.com.sg/hdb/woodlands/woodlands-crescent-hswoo0048/735787>) | 700–799 | 21 | 湖水綠直帶同橙黃窗下牆 |
| [Woodlands Drive 14 · 508](<https://www.srx.com.sg/hdb/woodlands/woodlands-drive-14-hswoo0040/730508/floor-plans>) | 500–599 | 22 | 白色露台、天藍線腳 |
| [Woodlands Drive 16 · 587](<https://www.srx.com.sg/hdb/woodlands/woodlands-drive-16-hswoo0041/730587/floor-plans>) | 500–599 | 24 | 淺綠同綠色窗眉 |
| [Woodlands Drive 50 · 895C](<https://www.srx.com.sg/hdb/woodlands/woodlands-drive-50-hswoo0043/732895>) | 800–899 | 32 | 淺藍窗帶同白色框架 |
| [Woodlands Street 41 · 402](<https://www.srx.com.sg/hdb/woodlands/woodlands-street-41-hswoo0020/730402>) | 400–499 | 21 | 白柱、蜜黃低層同米色上層 |
| [Woodlands Street 82 · 879](<https://www.srx.com.sg/hdb/woodlands/woodlands-street-82-hswoo0022/730879/hdb-map>) | 800–899 | 20 | 紅磚端牆同湖藍色框 |
| [Woodlands Street 83 · 868](<https://www.srx.com.sg/hdb/woodlands/woodlands-street-83-hswoo0023/730868>) | 800–899 | 23 | 深色側翼、綠同紅色邊線 |
| [Yishun Street 11 · 156](<https://www.srx.com.sg/hdb/yishun/yishun-street-11-hsyis0014/760156/hdb-map>) | 100–199 | 29 | 紅磚端牆同淺藍間隔 |
| [Yishun Street 21 · 232](<https://www.srx.com.sg/hdb/yishun/yishun-street-21-hsyis0015/760232>) | 200–299 | 27 | 奶白樓身、淺橙窗帶同紅色柱 |
| [Yishun Street 61 · 611](<https://www.srx.com.sg/hdb/yishun/yishun-street-61-hsyis0018/760611/hdb-listings/rent>) | 600–699 | 35 | 磚色窗牆、白框同桃色橫帶 |

### 其他建築、地面同海岸

- [URA 店屋結構](https://www.ura.gov.sg/conservation/conservation-resources/understanding-the-shophouse/)、[Joo Chiat 保育區](https://www.ura.gov.sg/conservation/find-a-building/conservation-portal/jooch-00227/) 同 [Joo Chiat shophouses](https://sg.style.yahoo.com/11-best-food-spots-along-080051232.html) 用嚟睇五腳基、灰泥線腳同百葉窗。店屋沿道路方向分間，唔會為咗裝飾改闊車路。
- [JTC Space @ Tuas](https://www.jtc.gov.sg/find-space/jtc-space--tuas) 同 [Tuas JTC warehouse](https://property.jll.com.sg/industrial-lease/singapore/west-zone/36-tuas-road-sgp-p-001873) 用嚟睇大跨度金屬上蓋同裝卸口。天窗、光伏板同門閘按可用屋頂空間生成，唔代表每間工廠實際安裝咗同一配置。
- [JTC 裕廊島工業海岸相](<https://www.jtc.gov.sg/-/media/project/jtc-cx/corpweb/assets/find-land/estates/jurong-island/jurong-island-card_840x632.jpg?h=632&hash=52999D43246D218AE1F5380DF853BA9E&iar=0&w=840>) 用嚟觀察白灰色圓筒外殼、深淺色頂蓋同外圈。遊戲按工業輪廓嘅圓度推斷造型，避開有共用外牆、道路衝突或樓形不規則嘅位置。跨分區嘅 48 個圓筒只重做外殼，其餘 1,486 個加上頂蓋同相應碰撞高度。形狀同顏色只作視覺參考，並無逐個核實設施用途。
- [NParks East Coast Park](https://www.nparks.gov.sg/visit/parks/park-detail/east-coast-park)、[海灘生境](https://biodiversitysg.nparks.gov.sg/our-ecosystems/coastal-and-marine-habitats/sandy-beaches-in-singapore/)、[Bishan–Ang Mo Kio Park](https://pcn.nparks.gov.sg/explore-park-connectors/bishan-ang-mo-kio-park/)、[Jurong Lake Gardens boardwalk](https://mothership.sg/2019/04/lakeside-garden/) 同 [East Coast Park cycling paths beach](https://www.visitsingapore.com/travel-tips/travelling-to-singapore/itineraries/solo-travel-to-singapore-guide/budget-travel-singapore/) 用嚟睇海邊步道、單車徑、草邊同岸線。海岸材質使用現有距岸、綠地同地面遮罩。路徑用途由地圖嘅線寬推斷。

## 離線重建

喺新工作目錄放入官方 GeoJSON（`existing.json`）、CSV（`property.csv`）同上面嘅 `New_output.xlsx`（本機名 `check.xlsx`）。由專案根目錄執行，以下 `$WORK` 指向嗰個目錄。今次用 Node 22.22.2、Shapely 2.1.2、NumPy 1.26.1 同 openpyxl 3.1.2。遊戲運行唔需要 Python。

```sh
node tools/island/bake_hdb.js export "$WORK"
python3 tools/island/match_hdb.py "$WORK"
node tools/island/bake_hdb.js bake "$WORK"
cmp "$WORK/hdbLots.json" src/data/hdbLots.json
```

1. [輸出遊戲樓形](../../tools/island/bake_hdb.js)時分開記錄主城、近景同遠景，略過已由鐵路或機場取代嘅主城輪廓。
2. [交叉比對](../../tools/island/match_hdb.py)按兩表各自唯一、完全相同而且至少三個座號嘅集合連結街道。13,509 個輪廓、13,392 筆物業資料得出 594 對街道同 10,604 筆住宅候選。遊戲同官方樓形要互為首選，交集除以聯集至少 65%，雙方次選都要低過 15%。只用至少一平方米嘅交集做比較。排除無效、多面、內洞或架空樓形。
3. 今次實際配對到 7,440 筆。再做郵址、版本、坡度、邊界、舊高度、單一擁有者同[道路及鐵路淨空](../../tools/island/clearance.js)檢查。3,164 筆配對不足，461 筆高度有疑問，244 筆喺保留核心區，63 筆地址未確認，336 筆太近分區邊界，68 筆有坡度風險，69 筆屬試點範圍，134 筆接近車路，48 筆未確認唯一擁有者。呢啲都保留原處理。
4. 其餘 5,924 筆做近距離替換，另 93 筆只加外牆。清單記錄地圖版本、遊戲樓形特徵、座號、樓層、落成年份、色板同商業用途標記。原始比對表留喺本機。資料版本改變要重做全區驗證。

| 檔案 | 呢次版本嘅 SHA-256 |
| --- | --- |
| existing.json | `b5b588623f3a18cbb4f97777a3cfe057fe5c6558d998a062e8d4c347142f5a71` |
| property.csv | `d528ea2d6fc3f57ab4c8199ed15ea5eaac0109fe659e09ef91910dfe417af2eb` |
| check.xlsx | `86c82fb0ac76399a8ba39ac4902346e4fff67bb13b91cc60b80879c3e4196022` |
| hdbLots.json | `a7d4866d03b9f400b2060baca0941ba8a665e7e73e38ba484006b8a8f6c60f94` |
