Original prompt: 呢3个都处理下吧

## 2026-12-25 · 街道模式负载

按 “Please apply the same improvements to street mode” 复查街道模式。原构建在滨水区静止 4 秒共绘制 206 帧，场景矩阵更新 515 次。期间街景反射探针未拍摄，但为探针整理了 206 次树木实例。用同一段滨水步行路线复测各档，并单独检查车辆和任务计时。

街道和飞行共用三档帧率与输出像素上限，各自保存选择。街道的多帧合成按所选帧率调节绘制比例，切换画质会重建固定阴影并重置画面历史。低功耗目标 30 帧，角色选择页限 30 帧。

街道各相机复用同一份世界矩阵，按需准备探针树木，离开飞行场景时移除飞机、航线、特效和已加载岛块。复查静止画面时 99 帧共 99 次场景矩阵更新，探针未拍摄时没有额外整理树木。初轮小屏检查发现 320×568 和 720×540 的天气控件遮住标题，已压缩短屏布局。

Balanced 和 Low power 在环境光稳定后复用间接光照，时间或天气变化会触发重新计算。实测晴天收敛后 2 秒内不再绘制光照切片，切换暴雨后恢复计算并再次收敛。驾驶和碰撞仍逐帧模拟。街景远处的背景交通分批更新，近处阴影每帧重绘。

M1 Pro 上[低功耗滨水步行复测](outputs/street-load/README.md)持续 5 分钟，共 9,010 帧，均值 30.00 帧，最长采样帧间隔为 33.5 毫秒，暂停时无新帧。早期版本在系统高负载期间出现过 2.43 秒的长帧，原因未确定。没有 M6 的温度或风扇数据。

以同一路线前 3 分钟作比较，低功耗档的 Chrome CPU 用时减少 45.1%，每秒绘制调用减少 57.5%。Balanced 平均 60 帧，Chrome CPU 用时减少 21.3%。见[逐窗口记录](outputs/street-load/windows.csv)与[浏览器回归检查](outputs/street-load/regression.csv)。游戏和展示页构建、15 个 Node 测试、52 个浏览器采样检查通过。移动端触控事件只在可取消时调用 preventDefault。

## 2026-12-25 · 持续飞行负载复测

针对飞行约两分钟后仍然发热、风扇噪声增大的反馈，新增飞行画质选项。默认 Balanced 上限 60 帧，Low power 上限 30 帧，Full detail 保留原桌面画质上限并解除飞行限帧。飞行准备页和暂停页均可切换。下方此前的测试记录保留作历史对照。

[实测报告](outputs/flight-load/README.md)和[逐窗口数据](outputs/flight-load/windows.csv)涵盖 5 次各 3 分钟的飞行和最终构建的一次 5 分钟复测。M1 Pro 上两次 Low power 对比中，Chrome 使用的 CPU 时间分别减少约 45% 和 52%，每秒绘制调用减少约 60%。两次第三分钟均维持约 30 帧。最终构建 5 分钟均值为 29.79 帧，最长帧间隔 250 毫秒。仍有偶发长帧，整机 GPU 读数受其他工作负载影响。尚无 M6 实机温度、功耗或风扇转速数据。

## 渲染优化复核

首页 3D 动画限至约 20 帧/秒。暂停时停止游戏帧循环，调整时间、天气或窗口大小可重绘，地图仍处理输入与加载。飞行仅调节内部渲染比例，保留固定 `?scale=` 和街道的多帧合成。轻量模式缩小阴影、反射、雨滴镜头、树木和建筑细节的渲染预算。

## 最终构建实测

[24 个场景窗口](outputs/performance-check/scenes.csv)均通过[浏览器回归脚本](outputs/performance-check/check.cjs)。下表统计每秒产生新 3D 画面的次数，依据 Three.js 渲染计数变化判断。飞行和街道的暂停各采样约 4 秒，期间游戏时间也保持不变。地图保留交互，三组均未绘制 3D 场景。

| 测试环境 | 首页 | 飞行 | 飞行暂停 | 暴风雨恢复 | 街道 | 街道暂停 | 街道恢复 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 桌面 1280×720 | 19.9 | 60 | 0 | 60 | 60 | 0 | 60 |
| 触控模拟 390×844，DPR 3 | 19.9 | 60 | 0 | 60 | 60 | 0 | 60 |
| 低配模拟 1280×720，4 逻辑核 | 19.9 | 32.5 | 0 | 58.3 | 60 | 0 | 60 |

低配组仅在晴天飞行阶段施加 4 倍 CPU 限速。另一次同档独立加压测得 24.7 帧/秒，最长间隔 66.7 ms。两轮分别在开始飞行时、起飞约 650 毫秒后加压，结果有波动。触控模拟仍使用桌面 GPU。短时测试没有覆盖手机实机、持续热降频、实际功耗、温度或风扇转速。后续可在目标设备上连续飞行半小时，分段比较慢帧、温度与功耗。

## 画质取舍

- 以触屏等低精度指针为主，或浏览器报告逻辑核数不超过 4、内存不超过 4 GB、最大纹理尺寸低于 8192，满足其中一项即启用轻量模式。设备信息缺失时不按该项判定。显式指定的 `?scale=` 优先于自动分辨率。
- 轻量模式把默认输出像素比上限从 1.5 调至 1，飞行抗锯齿从 4 倍调至 2 倍，单块阴影图上限为 2048。雨滴折射画面宽高各缩至 75%。飞行反射与舷窗交替更新，远景树木和建筑细节提前简化。高像素密度屏幕上细线会变软，快速转向时水面倒影可能慢一帧。
- 普通桌面在飞行内部比例降到 80% 或以下时也会减少远景细节和反射更新。菜单降频与暂停时间不参与调档。街道任务自动结算时补一次暂停更新，让音效和天气停止推进。

## 飞行降档对照

同机、1280×720、Chrome 开发者协议将 CPU 放慢 3 倍。两次均在自由飞行开始约 650 毫秒后加压，记录约 9.4 秒。监听主画布宽高属性，按逐帧时间戳计算帧间隔。

| 指标 | 原版 02d4641 | 优化后 |
| --- | ---: | ---: |
| 场景降档次数 | 4 | 2 |
| 画布宽高属性写入次数 | 16 | 0 |
| 每帧平均绘制调用 | 1,122 | 851 |
| 平均帧率 | 33.2 | 37.3 |
| P95 帧间隔 | 33.4 ms | 33.4 ms |
| 至少 50 ms 的间隔 | 3 | 3 |

[降档数据与固定比例对照](outputs/performance-check/flight.csv)记录了每次降档后的下一帧。旧版此次也未重现历史的 83–117 ms 峰值，不能断言已消除卡顿。主画布和反射纹理在自动降档时保持尺寸，内部场景和深度等纹理仍会调整，显存节省可能小于原来的全局降档。

## 验证方法

Apple M1 Pro，Chrome 159.0.8154.113，Playwright 1.65.1，Node 22.22.2。浏览器拦截请求，直接返回本地生产文件和地图资源。游戏及展示页生产构建、4 项单元测试均通过。另用键盘测试更换视角、暂停中切换时间与天气、调整窗口、恢复飞行及街道行走。桌面游戏锁定指针，回归脚本使用 P 暂停，触控使用屏幕按钮。

在能加载 Playwright 且已安装 Chrome 的环境运行以下命令。复测使用独立构建目录时，把最后三行的 `dist` 替换为该目录。

```sh
npm run build
npm run build:showroom
node --test tests/performance.test.js
node outputs/performance-check/check.cjs dist desktop
node outputs/performance-check/check.cjs dist touch
node outputs/performance-check/check.cjs dist low
```

![生产构建中切入自由飞行并操控飞机](outputs/performance-check/flight.jpg)

## Buona Vista 飞行场景试点

原版基线为 ae9f742，保留独立生产构建和原有 4 项单元测试结果。此环境默认跳过开发依赖，使用 `npm ci --include=dev`。只在飞行地图 08_07 分区处理 The Star Vista 和 Ghim Moh Link 22、23 座。三幢原楼均在内置建筑网格，分区另存碰撞轮廓。HDB Property Information 的两条记录均为 40 层。固定机位取证沿用生产页面和现有调试接口。

已用原版和试点各取一轮 1600×900 日间晴天截图。试点接管分区加载和释放时的网格切换，按外轮廓确认楼宇，保留行车及铁路。第一轮浏览器检查通过，地图库无失败请求。近看仍需改善中庭前地、植物轮廓和起飞时的机身遮挡。

2026-12-25 已完成本区试点。调整了起飞位置、开放中庭、露台和入口绿化，补齐 22、23 座窗带、走廊和天台，以及约 151 米的路缘和人行道。完整地图可从 Flight Mode → Start from → Buona Vista → Free flight 进入。直接打开文件时保留三个基本起点。固定地面机位只用于截图。

- 运行 `npm run build`、`npm run build:showroom` 和 `node --test tests/*.test.js`。两次生产构建逐文件相同，10 项测试通过。与原版相比，地图文件未变，主页面按 Node 默认 gzip 计算增加 8,034 字节。
- [取证脚本](outputs/buona-vista/check.cjs)在生产页面验证桌面和触控入口、暂停、中庭净空、原楼隐藏、细节距离和离区释放。60 秒无操作飞行最低净空 82 米。原有桌面、触控及低性能三套回归检查均通过。
- [13 组固定机位](output/playwright/buona-vista/compare.html)包括 1.65 米地面视角和夜景。[四页报告](output/pdf/buona-vista.pdf)和[来源、复测方法](outputs/buona-vista/report.md)列出参考、估算和限制。共 24 次计时。桌面后两轮受共享主机高负载干扰。触控模拟不等于手机实测，四倍 CPU 降速时两个版本均低于 30 FPS。扩大前需复核真机和近期外墙颜色。

2026-12-26　Phase 1 + 2. Extend only Flight Mode on the Holland Village → Buona Vista → one-north corridor. Keep the hand-built Star, both Ghim Moh towers and the existing comparison. Use the actual road vectors and building outlines, verified HDB counts and district references. No island-wide change, map service, purchase or gameplay change.

- Baseline 84b58f5 built in an isolated directory. 28 tests and the original Buona Vista desktop flight check passed. Both 08_07 and 09_07 contain matching base outlines and collision-only copies. Verified 20 additional residential blocks against HDB Property Information (Holland Ave and Holland Dr).
- The two sectors now own their model swaps, collision spans, road corridors and releases independently. City and map seeds stay intact. Three housing styles, village shophouses, two markets, One Holland Village, The Metropolis and Fusionopolis use the existing map worker and material layout.
- Tested both new starts by keyboard and touch. The touch pause event hides its target on pointerdown, so both harnesses now share the existing physical tap helper. Moved the flight line west after in-game inspection to keep landmarks clear of the aircraft. Refined edge joins at acute junctions, cut back the roof corner over a driveway and limited shop awnings near service lanes.
- Main and showroom production builds passed, with 214 unchanged map files. All 36 tests passed, including the real sector, seam, collision and road checks. Desktop, touch and low-end regressions passed, as did the disk fallback and the original Buona Vista start. The new starts clear the whole route in both directions with a minimum sampled margin of 73.9 m.
- [Flight guide](output/pdf/west-flight.pdf), [20 matched views](output/playwright/west-flight/compare.html) and [sources, limitations and retest steps](outputs/west-flight/report.md). Checked six viewer sizes. In 12 warm runs, the extension averaged 60 FPS on desktop and touch profiles and 59.36 FPS under 4× CPU throttling. Page gzip increased by 13,065 bytes without extra map transfers.
- Separate menu activation from frame delivery when checking startup. The first animation timestamp can precede audio initialization. Measured click to first submitted frame at 328 ms on desktop and 325 ms in touch emulation. The unprimed throttled flight had two intervals above 50.5 ms, peaking at 57 ms. Test sustained flight on a midrange physical phone before considering another district.

2026-12-26　Phase 3A / 3B. Limit new Flight Mode scenery to the two agreed batches, with a sustained physical-phone 30 FPS check before any wider deployment.

- Baseline 9f0ec44 built in isolation and all 36 existing tests passed. The current Preview plan validates and is stopped. Use the repository's offline browser interception for production-page checks.
- Cross-checked all 56 candidates against the HDB property and building tables and a separate offline address workbook. Each postal point falls inside the matched HDB shape. Keep the original 147 Lorong 2 and 177 Central, flagged for service-lane review. The other 40 Toa Payoh blocks have collision-only copies. The 14 in Yishun require four near and ten far base owners.
- Added 40 Toa Payoh and 14 Yishun outlines, phased loading of 220 m building groups and 270 m street groups, two free-flight starts, and source-specific paint. The 178/183 pedestrian strip and the two curved entrances facing each other at 747/748 are local exceptions. Both map owners and fallback roofs switch within one upload.
- Development build verified by real mouse, keyboard and touch events in offline Chrome. Both starts stayed clear for 3,600 physics steps with probes across a 12 m span. The 54 rooftop probes, cancelled job cases, far-cell delay and three full unload/reload cycles passed. Repeated on the final lighting and paving build in Chrome and WebKit.
- The 600 s day/night course uses the aircraft physics for three banked turns. An initial run took the opposite turn near 180 degrees. The test pilot now breaks ties to the left. The matched desktop runs both averaged 59.99 FPS. The 4-core, 4× CPU-throttled touch simulation went from 58.40 to 58.38 FPS on the Mac GPU. Both read 10,319,077 bytes of map assets. All 32 measured passes in four new-build flights had full coverage at the closest one-second sample.
- Moved the overview readback to the map worker. Chrome and WebKit matched all 1,572,864 land and minimap samples. All 55 tests passed. Repeated game and showroom builds were byte-identical, with 214 unchanged map files. The game grew by 9,937 bytes using Node gzip.
- [Interactive block guide](output/playwright/heartlands/guide.html), [21 matched views](output/playwright/heartlands/compare.html) and [results and phone procedure](outputs/heartlands/report.md). The Mac WebKit simulation dipped to 23 FPS over one second at takeoff and eventually used 60% render width. No physical handsets were available. Keep 3C on hold pending sustained 30 FPS on both midrange Android and iPhone.

2026-12-26　Phase 3C / 3D. Extend the eight proposed routes, surrounding neighbourhoods and remaining residential, industrial, commercial and coastal scenery in Flight Mode.

- Rebuilt the pilot branch at ef4d5b6 and checked the existing 55 tests. Kept the repository Preview plan intact and used the offline browser harness against isolated production builds.
- The offline join checks the housing records, addresses, owner, footprint, height, neighbouring road and rail alignments. Rebuilt the compact register twice with the same result. Mapped 5,924 new HDB replacements and 93 façade-only city details. Kept the earlier pilots.
- Added R1–R8 on both maps plus dedicated departures for Tuas, Marine Drive, MacPherson and the coast. The same material and distance queue draw nearby pavements, roofs, canopies, cycle paths and station façades.
- Fixed road overlaps found by the raster audit, missing Z signage, and a pair of station fronts obscured by rail. Added tests for shared index ranges, rollback, street cuts and markings. Both production builds and 80 tests passed, including a regression for counting frames from the start of the first interval. Checked the four showroom models. With the island unavailable, verified the three local choices and flew from the bay.
- Checked the 12 full-map departures on Chrome and simulated touch in both Chrome and WebKit. Surveyed rooftop heights along the guide and tested turns and approaches with banked wings on all eight routes. Added five climb hints. Initial 12 m wing samples on the guided circuits improved from 7.6 to 16.5 m. Rechecked a missing far cell, unloading, Street Mode and the tour.
- Measured the full floatplane box at 13.49 m wide. Rechecked 80 flights per geometry profile with all four vehicles, a 1 m horizontal buffer and both map and heading projections. The lowest vertical margins were 7.41 m straight and 11.31 m following the guide. R5 and R6 had false overlaps in the corners of the map-aligned box. Verified the 12 straight departures independently against visible building triangles across 180 spans. The closest was R5, clear with 2.55 m of box padding.
- Checked all 192 sectors through the game worker on desktop and touch. Both visits matched all 11,272 occupied detail tiles and 1,085 empty tiles in the offline audits. Fixed roof seams, the WebKit map running under the controls, and route framing after rotation or clearing a search.
- The [12-minute measurements](outputs/island-flight/report.md) compare each profile to ef4d5b6. In light free flight a 60 Hz budget was skipping WebKit’s 16 ms ticks. Preserving the clock phase took the WebKit simulation from 41.79 FPS in the first expanded build to 59.64 FPS. With Chrome reporting four cores and a 4× CPU slowdown, the flight averaged 55.58 FPS with 34.6 FPS in the slowest ten seconds. Internal width was 234 px at 586 of 721 samples. Both were slower on this Chrome profile than the corresponding 3A/3B rates of 56.62 and 42.4 FPS.
- Recomputed the slowest one and ten seconds from integer millisecond timestamps including the first interval. Checked all 24 real-time departures from their traces. The first second of R1 on throttled Chrome had only 20 frames. Over ten seconds the lowest rates across departures were 51.2 FPS in throttled Chrome and 57.2 in WebKit.
- [44 matching pairs and 12 starts](output/playwright/island-flight/compare.html), [coverage by sector, street and block](output/playwright/island-flight/coverage.html) and [sources](outputs/island-flight/sources.md). Both browsers passed the comparison and lookup flow at 320, 390 and 1440 px. Physical phone performance remains unverified.

2026-12-27　Recorded sound. Replace the synthesised sounds of the game with takes chosen by ear from Seedance clips.

- Generated 62 clips in a new Video Flow project through its reviewed project chat, for 30.80 of a limit of 60. 60 were usable, one failed and one could not be confirmed, so its estimate is counted. 25 sounds use the chosen takes. The floatplane, the street car's engine, the chime and the bell keep their synthesised versions by choice.
- One MP3 per sound with its pieces listed in index.json. MP3 because Chromium builds without licensed codecs cannot decode AAC. Browsers shift MP3s by different amounts (Chrome 34.5 ms, WebKit 18 ms), so loops carry 0.1 s of themselves on either side and pieces have 0.12 s of silence between them.
- A recording that fails, or is not in place six seconds after the start, is replaced by the synthesised sound for good. The playthrough found the first line of a session starting before its voice was decoded; it now waits for up to 1.5 s, and the voice of whoever is speaking loads first. With the CPU slowed six times it started 0.59 s after the press.
- Levels were matched with offline renders of both versions on the same throttle curve. Voices, footsteps, landings and the car door had been close to inaudible and are 12 to 16 dB louder.
- The game page grew by 1.51 MB and the showroom is byte-identical. 96 tests passed, 16 of them new. Desktop and simulated touch playthroughs in Chrome and WebKit set off all 25 recordings from game events, and a Chrome run with every recording broken stayed synthesised without errors. [Measurements](outputs/game-audio/measurements.md), [clips and costs](outputs/game-audio/clips.md), [before and after](outputs/game-audio/before-after.mp4).

2026-12-28　Background music

- Both pause menus share a Background music checkbox. It defaults to on and saves the choice in `kopi.music`. A separate gain controls the band and its synthesised fallback even while the game loop is paused.
- All 98 tests and both builds passed. In the standalone Chromium build, switching off music in flight kept its gain at zero through master mute, resume and a reload into Street Mode. Tapping the checkbox in the street pause menu restored the quieter paused level, then normal volume on resume.
