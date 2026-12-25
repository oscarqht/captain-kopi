# 采样方法与证据索引

[评估报告](report.zh.md) · [逐窗口数据](comparison.csv) · [切换耗时](transitions.csv) · [内部尺寸变化](resizes.csv)

## 测了什么

2026-12-25 在 `bro-performance-audit` 测试。采样时与本地 `main` 同为 `02d464172a79b43b5698cddcf34de464295be796`。各 JSON 的 `start` 和 `end` 为 UTC 时间。

| 原始记录 | CSS 视口 | DPR | CDP CPU 倍率 | 用途 |
|---|---|---:|---:|---|
| [desktop](raw/desktop.json) | 1280×720 | 1 | 1 | 桌面 |
| [fullhd](raw/fullhd.json) | 1920×1080 | 1 | 1 | 高分辨率压力样本 |
| [slow](raw/slow.json) | 1280×720 | 1 | 4 | 降低页面 CPU 速度，沿用同一块 GPU |
| [touch](raw/touch.json) | 390×844 | 3 | 1 | Chromium 移动视口、粗指针和触控输入 |
| [soak](raw/soak.json) | 1280×720 | 1 | 1 | 单页多次换起点，观察随时间的变化 |
| [repeat](raw/repeat.json) | 1280×720 | 1 | 1 | 观察到后台 GPU 负载变化后重测桌面 |

- Apple M1 Pro，10 个逻辑核心，16 GiB 统一内存，macOS 27.0.1。使用独立的无头 Chrome 159.0.8154.113，WebGL 2 经 ANGLE Metal 运行。每档启动新浏览器，串行执行。保留默认动态分辨率、音频、预告片缩略视频和天气渐变。没有强制 GC、手动驱动帧或改写引擎方法。
- Node 22.22.2、npm 10.9.7、Vite 8.4.5、Three.js 0.188.0、Playwright 1.65.1。游戏单文件 15,270,651 字节，SHA-256 为 `d21d9f91e40420f123fb71a717d0743e1c2af64cdfac4385e8143fab088f7b3a`。展厅单独构建，不加入游戏采样。全岛目录有 214 个文件共 12,897,361 字节，其中 192 个近区。
- Playwright 拦截测试域名的请求，用本地 `dist` 文件回应，包括 Worker 的地图请求。这样能走全岛加载流程，避免直接打开 HTML 只得到基础地图。拦截有额外开销，浏览器 HTTP 缓存被禁用。地图字节按游戏清单累计，含重复请求，不能视作公网流量。冷启动含本地文件传送、解析、预热及轮询等待，截止于首页和 `__kopi` 可用。

## 固定场景顺序

1. 首页就绪后等 3 秒。采首页 10 秒、飞行选择页 4 秒。默认黄昏金色时段、晴天、水上飞机，从滨海湾自由起飞，不输入方向。起飞后等 1.2 秒，采 12 秒。暂停采 8 秒，打开大地图采 6 秒。
2. 从暂停页回到选择页，等风暴强度到 3 后再等 0.6 秒，同起点再次飞行 12 秒。退出后进街道选择页，把天气恢复至晴，等强度归零。自由探索开始后等 1.6 秒，在鱼尾狮公园出生点原地观察 10 秒，暂停 8 秒，回首页 5 秒。街道仍可能有雨滴残留，见 [lens.js 第 136–142 行](../../src/lens.js#L136)。没有连续驾驶或人工操纵的输入延迟测试。
3. 限速和触控样本再切到樟宜机场，选择页 3 秒，起飞后等 1.2 秒，连续采 4 段各 12 秒。独立的 soak 样本从第 1 步的选择页直接进入 10 轮滨海湾与樟宜交替起飞。每轮在选择页采 3 秒，起飞后等 1.2 秒采 24 秒，暂停再换起点。按同地点比较不同轮次。天气、交通、闪电及后台负载均有波动。
4. 最后一轮樟宜暂停后，保持机位，依次把浏览器视口设为 1280×720、1920×1080、1280×720。每次等 3.2 秒再采 8 秒，保留自动调节。回首页进街道，分别在自由探索和 Bay Lap 按住 W 各 6 秒，记录位置及是否在车内。
5. desktop 与 touch 在风暴与街道窗口结束后截图。截图不计入窗口，可能影响下一次切换。桌面使用点击和 P 键暂停，触控档用轻触按钮暂停，选择项通过浏览器下拉控件操作。首轮触控在暂停面板出现后，自动化工具仍等待原按钮完成点击并超时。[这份中断记录](touch-partial.json)单独保留，未计入汇总。重采时只触摸一次暂停键，计时捕获[游戏在按下时分发的 keydown](../../src/touch.js#L31)。

## 怎样读数据

| 字段 | 口径 |
|---|---|
| `windows[].dt` 与 `t0/t1` | 相邻 requestAnimationFrame 时间戳的差，以 0.1 ms 记录。帧率为间隔数除以实际窗口秒数。P95 取升序第 ⌈0.95 × N⌉ 项。≥33 ms 约跨两次 60 Hz 刷新，≥50 ms 单列。rAF 无法证明帧已呈现到屏幕。 |
| `counts` | 每个间隔记录绘制调用、提交三角形、Three.js render 计数增量、地图剩余任务、累计请求数。第 3 项大于零算一次 3D 帧。大地图无新渲染时将残留计数归零。各通道会重复提交几何体，调用数与三角形数均不等于独立物件数。 |
| `changes` 与 `long` | 首项记录初值，之后记录已完成的间隔数、主目标宽高和界面。调整后下一间隔取 `dt[j]`。长任务为浏览器 Long Tasks API 的开始时刻和时长，单位 ms。调整前后 25 ms 内开始的任务单列，只判断时间相邻。窗口之间的切换和调整不会出现在此表。 |
| `a/b` | 窗口前后 CDP 快照。Chrome CPU 为两端都存在的该浏览器进程 CPU 秒增量之和除以墙钟秒，100% 约一核。GPU 进程列也是 CPU 时间。主线程占比来自 TaskDuration，含等待可能，限速时不等于硬件占用。 |
| `gpuBefore/gpuPct/gpuAfter` | macOS ioreg 的 Device Utilization %，约每秒一次，浏览器启动前与关闭后各取 5 点。包含所有应用，短窗口存在滞后。没有游戏专属 GPU 计时、瓦数、结温、风扇转速或声压数据。 |
| `heap` 与 `before/after` | Runtime.getHeapUsage 的 usedSize 和 backingStorageSize 各自换算为 MiB。后者含 ArrayBuffer 等后备存储。两者不代表整页或 GPU 常驻内存。纹理、几何体、着色程序来自 renderer.info，主目标尺寸和 MSAA 是引擎请求值。 |
| `transitions` | 捕获 click 或 keydown 到其后第一、第二次 rAF 回调实际执行的毫秒数，同时核对目标界面。未包括手指按下至 click 的等待，也未等 GPU 或显示器完成。触控暂停有 3 次在监听到按键时已经完成界面切换，起止状态相同，保留在原始记录中，排除出耗时表。单次结果不当作分位数。 |
| `map` | 游戏内置累计请求、字节、失败、取消和 Worker 作业耗时。耗时包括读取、解码及处理，作业可并行，不能相加当作主线程停顿。 |

## 代码与估算依据

| 环节 | 当前行为与可验证的推断 |
|---|---|
| 启动 | [main.js 43–64](../../src/main.js#L43) 在首页前创建城市、角色并加载街道资产。[297–331 行](../../src/main.js#L297) 预绘载具与角色卡片，还编译并演练街道。历史载具切换记录支持保留有实际收益的预热。 |
| 场景切换 | [首次起飞](../../src/main.js#L122) 会启动[音频上下文](../../src/audio.js#L14)、显示岛屿并开始绘制飞行仪表。[街道入口](../../src/street/index.js#L114) 会切换物件，调整阴影图并调用 [light.open](../../src/street/light.js#L134)。灯光每轮 9 层 × 6 面，默认先计算两轮，共 108 次切片绘制。这些操作都是排查对象，未分离各自耗时。 |
| 动态尺寸 | [main.js 209–222](../../src/main.js#L209) 约每 1.6 秒判断一次。飞行和首页平均帧时超过 23 ms 才降档，最低倍率 0.6，回升要低于 13.5 ms 且经过等待。正常 60 Hz 下平均 16.7 ms，很难自动恢复。街道把每边新绘比例调到 0.5–1，[历史帧](../../src/street/cinema.js#L87)仍按输出尺寸保存。[post.resize](../../src/post.js#L188) 会同时重设多张目标，锁定的 Three.js 0.188.0 在 RenderTarget.setSize 改尺寸时调用 dispose。 |
| 阴影 | [env.js 145–188](../../src/env.js#L145) 和[目标格式](../../src/env.js#L236)与样本一致。按 RGBA8 及 4 字节深度各一份，飞行 8192 × 4096 × 8 约 256 MiB，街道 9216 × 3072 × 8 约 216 MiB。两种模式切换共用目标，不能相加。若每级改为 2048，分别约 64 和 96 MiB。忽略驱动对齐、压缩及临时副本，均为容量估算。 |
| 反射与后处理 | [主循环](../../src/main.js#L267)在飞行和首页每帧绘制[水面镜像](../../src/ground.js#L239)。飞行 HUD 舷窗隔帧刷新。街道近水才启用镜像，与较远动态阴影交错更新，[环境探针](../../src/street/probe.js#L3)通常移动 26 米后逐面刷新。[后处理](../../src/post.js#L204)包含环境遮蔽、云、曝光、辉光。街道增加时域重建，风暴增加降水、模糊和[镜头水滴](../../src/lens.js#L141)。 |
| 地图与物件 | [island/index.js](../../src/island/index.js#L15) 限制近区槽位为桌面 24、触控小屏 14，加载半径分别 3700、2500 米。地图块最多 3 个并发，机场等请求另计。[调度](../../src/island/index.js#L143)约每 220 ms 规划，主线程每帧至少执行一项，约 1.5 ms 后不再取下一项，单项仍可能超时。[地面纹理](../../src/ground.js#L227)每层基础数据约 2 MiB，未含多级纹理。 |
| 密度 | [小屏识别](../../src/main.js#L60)依赖粗指针和屏幕短边。岛屿[车辆上限](../../src/island/cars.js#L87)从 2200 降至 900，单近区树木参数从 9000 降至 4500。街道已有[遮挡剔除](../../src/street/unseen.js#L8)。历史街道记录给出平均跳过 1932 个远物件中的 1581 个，不能将这个旧值当作本次实测。 |

## 复核与重采

从仓库根目录用 Node 即可重算表格。汇总脚本会检查构建哈希一致、错误和地图失败、帧时间总和、渲染状态与场景。以下命令只输出到终端。

```sh
audit=outputs/performance-audit
for table in comparison transitions resizes; do
  node "$audit/summarize.cjs" "$audit/raw" "$table"
done
```

重采请在同一提交的干净副本执行，使用已装稳定版 Chrome 的机器。Playwright 单独安装到临时目录，记录写新目录。原始采样中仅 desktop、touch 传入可选截图目录。计时会随环境改变。

```sh
npm ci --include=dev --no-audit --no-fund
npm run build
npm run build:showroom
shasum -a 256 dist/index.html
audit=outputs/performance-audit
run=$(mktemp -d)
npm install --prefix "$run" --no-audit --no-fund playwright@1.65.1
export NODE_PATH="$run/node_modules"
for profile in desktop fullhd slow soak touch repeat; do
  case "$profile" in
    desktop|touch) node "$audit/measure.cjs" "$profile" "$run/raw" "$run/shots" ;;
    *) node "$audit/measure.cjs" "$profile" "$run/raw" ;;
  esac
done
node "$audit/summarize.cjs" "$run/raw"
```

[采样脚本](measure.cjs) · [统计脚本](summarize.cjs) · [相同构建哈希前缀的历史记录](../guide/verification.txt) · [历史全岛记录](../island/verification.txt) · [历史街道记录](../street/browser-verification.txt) · [历史触控记录](../touch/touch-verification.txt) · [历史载具切换记录](../loading-and-switching-verification.txt)
