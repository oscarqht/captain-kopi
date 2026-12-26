# 大巴窰同義順 72 街嘅樓宇資料

[試飛同測試結果](report.md)　·　[56 座核對表](../../output/playwright/heartlands/verification/hdb.csv)　·　[鏡位對比](../../output/playwright/heartlands/compare.html)

## 點樣認樓

2026 年 12 月 26 日以[候選清單](../../output/playwright/island-rollout/batches.csv)逐座覆核。用街道全組座號搵唯一對應嘅 HDB 街道代碼，再核對座號、郵編同住宅用途。另用 [Singapore Addresses](https://github.com/Zarilex09/Singapore_Addresses) 嘅公開地址表喺本機查郵編同位置。56 個郵編都有相符地址點落喺對應嘅 HDB 輪廓內。地址表只用作覆核，冇將座標表打包。

每個 HDB 輪廓投影到遊戲座標後，取同遊戲底圖重疊最多嘅建築。交集面積除以聯集面積至少 0.65，次選低於 0.15。按遊戲原有輪廓建模，核對原高度、面積、頂點數、繪製來源同碰撞副本。大巴窰 2 巷 147 座同中路 177 座仍然貼近後勤車路，沿用原樓。其餘 54 座採用 HDB 嘅最高樓層、落成年份同商業用途標記。地下計一層，上面排「最高樓層減一」層窗戶或走廊。樓層高度、走廊朝向、窗格、冷氣機、機房同店招按輪廓同參考相概括。

## 相片同配色

核對表嘅 `visual_scope` 分為 39 座有對應座號嘅外牆相（block），2 座有局部相（partial），5 座參考同屋苑（estate），8 座借用附近外觀（nearby）。另有 2 座保留原狀（kept）。相片檔名同網頁標題唔一致時，唔憑頁名認樓。`photo_date` 只填對應座相片內嘅拍攝日期欄，空白代表無從確定。拍攝日期同翻油日期係兩回事。

下表係 [17 組遊戲配色](../../src/island/scenery/estateDetails.js)嘅出處。全部喺 2026 年 12 月 26 日查閱。配色按日光下嘅觀感估算，未核實各座最近一次翻油。相片版權屬原作者或權利人，僅用作視覺參考。遊戲同對比圖冇嵌入相片、街景截圖、商業模型或新增衛星圖。

| 色板 | 遊戲座號 | 實景依據同取捨 |
| --- | --- | --- |
| north | 109、111 | [8PROP · Toa Payoh North](https://8prop.com/project/sg/mixed-hdb/toa-payoh-north-3402002)，2022-07-21。淺牆、藍簷、走廊同藍色座號牌。 |
| view | 116、117、118、123，推算 98、103、104 | [8PROP · Toa Payoh View](https://beta.8prop.com/project/sg/mixed-hdb/toa-payoh-view-3394393)，2022-07-19。白牆配青藍窗帶，最後三座只參考附近長樓。 |
| linen | 150 | [SRX · 150](https://www.srx.com.sg/hdb/toa-payoh/lorong-1-toa-payoh-hslor0005/310150)，2022-06-18。可見米白山牆同黃底深色座號牌，長立面係推算。 |
| sapphire | 156 | [8PROP · Toa Payoh Sapphire](https://8prop.com/project/sg/hdb/toa-payoh-sapphire-3396086)，2022-07-29。沿弧形外牆分段排藍色同薄荷綠窗下板，保留白色直柱。 |
| jade | 157 | [8PROP · 157](https://8prop.com/project/sg/hdb/blk-157-lorong-1-toa-payoh-3393889)，2022-07-29。跟隨彎折輪廓，深淺青綠相間。 |
| lagoon | 158、159 | [8PROP · Toa Payoh Green](https://8prop.com/project/sg/mixed-hdb/toa-payoh-green-3400387)，2022-07-29。白底，藍黃短橫帶。 |
| orchid | 160 | [SRX · 160](https://www.srx.com.sg/hdb/toa-payoh/lorong-1-toa-payoh-hslor0005/310160/hdb-for-sale-for-rent)，2022-06-29。薰衣草色牆身、黃色直條。 |
| mist | 84、86、82A，推算 80、80A、80B、82、82B | [8PROP · 84](https://8prop.com/project/sg/hdb/blk-84-lorong-2-toa-payoh-3393384) 同 [82A](https://8prop.com/project/sg/hdb/blk-82a-lorong-4-toa-payoh-3401161)，2022-02-10。84 座只見到灰綠百葉同白色山牆。[86 座實景](https://8prop.com/project/sg/hdb/blk-86-lorong-2-toa-payoh-3393196)同日攝，沿窗格加窄紅直條，地下留白柱同深藍座號牌。另參考 [HDB 改善計劃嘅樓座分組](https://www.hdb.gov.sg/hip/b16/G34D/82a-toapayoh-lor-4)。 |
| palm | 99B、99C、101A、101B | [8PROP · Palm Spring](https://8prop.com/project/sg/mixed-hdb/toa-payoh-palm-spring-3399197)，2022-08-05。磚紅山牆、白色橫線、直排座號。 |
| towers | 146、152，推算 145 | [8PROP · Toa Payoh Towers](https://8prop.com/project/sg/hdb/toa-payoh-towers-3399616)，2022-07-29。白色直柱、藍灰窗帶同頂層機房。 |
| ivory | 56、60，推算 58 | [8PROP · Toa Payoh Vista](https://8prop.com/project/sg/mixed-hdb/toa-payoh-vista-3401214)，2022-08-04。偏白牆身，轉角加窄色帶。 |
| central | 175、178、179、183，推算 95、185 | [8PROP · Toa Payoh Central](https://8prop.com/project/sg/mixed-hdb/toa-payoh-central-3392572)，2022-02-10。高座藍綠窗帶加黃色直線，低座配陶色簷篷。 |
| horizon | 79A | [Stacked Homes · Central Horizon](https://stackedhomes.com/central-horizon-review/)。按整個屋苑嘅粉色、深色直帶同金色頂冠推算。 |
| ruby | 737 | [Homejourney · 737](https://www.homejourney.sg/properties/23f3e1f8-0291-466d-91ff-7af59e535047)。採用有座號嘅紅色樓梯塔、走廊橫帶同白牆，拍攝日期未明。 |
| spring | 738、744、745、746 | [8PROP · Nee Soon Central Spring](https://www.8prop.com/project/sg/mixed-hdb/nee-soon-central-spring-3401399)，2021-10-25。青藍橫帶，灰白塔身。 |
| green | 747、748、749、750、751、752、757 | [8PROP · Nee Soon Central Green](https://www.8prop.com/project/sg/mixed-hdb/nee-soon-central-green-3392328)，2021-10-25，另見 [757](https://8prop.com/project/sg/mixed-hdb/blk-757-yishun-street-72-3392645)，2021-10-26。淡藍外牆同樓梯間，低座加綠底座號牌。 |
| amber | 753、754 | [8PROP · 753](https://8prop.com/project/sg/hdb/blk-753-yishun-street-72-3397116) 同 [754](https://www.8prop.com/project/sg/hdb/blk-754-yishun-street-72-3395177)，2021-10-26。米白低座同深淺橙色橫帶。 |

**行人街同街角**　大巴窰 178、183 座之間嘅地磚分帶、花槽、雙頭燈、樹蔭同長櫈參照 [NeighbourhoodShop.sg](https://www.neighbourhoodshop.sg/blog/hdb-neighbourhood-shops-series-toa-payoh-town-centre-hdb-hub)、[PropNex · 183](https://www.propnex.com/res/listing-details/614538/183-toa-payoh-central) 同 [Mindtrip](https://mindtrip.ai/attraction/singapore/toa-payoh-central/at-VjIrEbaP)。義順 747、748 座嘅弧形店面參照 [Entree Kibbles 2021 年記錄](https://cavinteo.blogspot.com/2021/03/81-seafood-tze-char-yishun-block-747.html) 同[《聯合早報》2025 年 6 月 11 日報道](https://www.zaobao.com.sg/news/singapore/story20250611-6677574)。地磚節距、路燈位置、樹種同店舖內容係遊戲設計。

## 資料署名

Contains information from [HDB Existing Building](https://data.gov.sg/datasets/d_16b157c52ed637edd6ba1232e026258d/view) (6 Nov 2026) and [HDB Property Information](https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view) (8 Oct 2026), accessed on 26 December 2026 from data.gov.sg under the [Singapore Open Data Licence 1.0](https://data.gov.sg/open-data-licence).

遊戲底圖同樓宇輪廓 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。沿用 [EOX Sentinel-2 cloudless](https://s2maps.eu/) 嘅經修改 Copernicus Sentinel 2016、2017 年影像，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。詳見[原地圖來源及授權](../../public/island/LICENSE.txt)。
