# XSY · 银白极光雪景开发与更新规划

更新日期：2026-12-17 · 持续开发中

**24A「明信片落款避让与字体恢复」已按独立补验结论推送至 `main`：[`172a1d9`](https://github.com/05T1925/Christmas-lulu/commit/172a1d9dd55a31799ee9dfc3e53a773a5bff0612)。下一项为 24B 晶芯微刻；24B、24C 均未合入。** 原正式失败保留，见下方放行依据。本轮未部署网站。

本规划只跟踪 [Vite 入口](index.html) 和 [Three.js 场景](src/scene) 的功能阶段。旧版 Pink Christmas 的 R 编号、研究轮次与本表的阶段号独立。原有落款保持 `A WINTER LETTER / XSY / Merry Christmas`；阅读卡单独显示 `FOR TreeTree`。

## 独立体验分支

2026-12-21 · `experience/winter-interactive` 从主线 `ccc35bd` 分出，仅记录可独立检出的体验源码。下面的编号不属于正式阶段，不覆盖主线 24B 的验收条件。未合并，未部署。

| 体验 | 功能提交 | 从哪里开始 |
| --- | --- | --- |
| 01 | [96094c1](https://github.com/05T1925/Christmas-lulu/commit/96094c1618e2777b794ac21c722e115f8980329b) | 月照雪岭、极光折帘与回看最近一张 |
| 02 | [d34cf09](https://github.com/05T1925/Christmas-lulu/commit/d34cf09ba6f054d04c184093d4ff702033f793b2) | 双面卡、双景图、树顶星芒和雪地回光 |
| 03 | [8b00b05](https://github.com/05T1925/Christmas-lulu/commit/8b00b0550b4339e3e38402461310a01048e33d55) | 暮蓝雪谷、雪松枝层、菜单及机位召回 |
| 04 | [b438867](https://github.com/05T1925/Christmas-lulu/commit/b4388670e43092b48874668bab1c6c5441f4960a) | 暮夜切换、林间暖窗和风雪声 |
| 05 | [5a61851](https://github.com/05T1925/Christmas-lulu/commit/5a618512dd16f2fefba0af0548c0098655c6d40c) | 穿林、拂霜与窗前摄影 |
| 06 | [dae46f5](https://github.com/05T1925/Christmas-lulu/commit/dae46f5a0b55cc3df8f5f9b2d8fc70d0b17cc87e) | 桌面拆信、重读和独立信笺导出 |
| 07 | [4ba789c](https://github.com/05T1925/Christmas-lulu/commit/4ba789c561ced7ade9bee1cd45af0eda43d218ee) | 树下与桌信两处入口、交互星空 |
| 08 | [c1f48bc](https://github.com/05T1925/Christmas-lulu/commit/c1f48bc56748342e10accebc59137eacdcb52b9f) | 冰湖、涟漪、独立星空与湖景摄影 |
| 09 | [e3036a4](https://github.com/05T1925/Christmas-lulu/commit/e3036a4ea06b5161ac610ad6e24454774b3cb4a1) | 蹄印寻踪、雪岸小鹿、鼻息与原位返回；在该提交运行 `?view=shore` |
| 09G | [ee95d11](https://github.com/05T1925/Christmas-lulu/commit/ee95d1159944c54515826167e0059fb8a0410cdd) | 金毛幼犬、爪印、歪头招呼和雪岸摄影；直达 `?view=shore` |
| 10B | [0ce8b16](https://github.com/05T1925/Christmas-lulu/commit/0ce8b168ff080a2bfba95a021f34356ac7121e88) | 22 关节自然陪伴、触感分层慢抚、接雪、共星五画幅安全区与雪坡微晶闪/枝雪/合批流星；直达 `?view=shore` / `?view=snow` / `?view=together` |
| 10C | [58a64c9](https://github.com/05T1925/Christmas-lulu/commit/58a64c9350ce76c9c9b7b139aeaecc8daa8eb4bd) | 冰湖次表面冰裂纹与拨水星芒折射、木屋石烟囱炉火炊烟与冷谷轻雾、共星极光垂丝、微风拂耳与毕宿五映眸；直达 `?view=lake` / `?view=together` |
| 10D | [8b23551](https://github.com/05T1925/Christmas-lulu/commit/8b23551e971139ceb12e4f66bdb4b76bde651800) | 主树雪松极光冷银轮廓光与针叶冰晶微闪、树冠螺旋星息、3D 雪原钻石微晶与冰溪透光、木屋擦霜融冰金边与壁炉暖息；直达 `?zoom=tree&sky=night` / `?visit=cabin&sky=night` |
| 10E | [d888c5b](https://github.com/05T1925/Christmas-lulu/commit/d888c5b8bb76ba82f273278968085c0215fe3723) | 树顶八芒柔冕与星晕呼吸、极光下缘电离亮边与暗空微银河、冰湖拨水岸冰回光与前景冷月松霜；直达 `?zoom=tree&sky=night` / `?view=lake` / `?view=together` |
| 10F | [da12764](https://github.com/05T1925/Christmas-lulu/commit/da12764469759ba325ba7e380fbf6c4dc010f3fa) | 毕宿五四芒光学星尖、昴星团反射星云雾晕、金牛座星脉流光、鼻尖旋转六瓣雪晶、木屋台灯浮尘与树聚散双色流光；直达 `?view=snow` / `?view=together` / `?visit=cabin&sky=night` |

同步复核：01–05 的构建文件逐项匹配本地交付物；06–10F 公开快照使用示例正文和系统字体，逐版构建结果一致，不等于原信纸的像素复刻。09、09G、10B–10F 在公开构建上均完成了 Chrome 模拟回归，10F 三轮完整进出 P50/P95/Max 均保持 16.7–16.8 ms 且资源与监听基线完全回落。未跑物理移动真机或长时间验收。

## 已推送的功能阶段

| 阶段与提交日期 | 默认体验变化 | 版本与实图 | 历史验证记录 |
| --- | --- | --- | --- |
| 18 · 2026-12-14 | 霜枝替代连续螺旋的主导造型，加入银刻冰窗；全景推进，回到树景前退出。 | [4fc9b10](https://github.com/05T1925/Christmas-lulu/commit/4fc9b109b03f3ca394c9ae8020b5ad6afdcc7d13) · [手机前后对照](artifacts/reviews/phase-18/contact-sheets/default-before-after-390.png) | [145 场景，0 断言失败](artifacts/reviews/phase-18/delivery.json) |
| 19 · 2026-12-15 | 树边雪晶可直接点开，返回时恢复完整祝福；改用垂枝扇面、竖屏双列控件。 | [35ea9fc](https://github.com/05T1925/Christmas-lulu/commit/35ea9fcea0c9558adc26120ccec9cc0c8e8402e2) · [点雪与返回](artifacts/reviews/phase-19/snow-journey-390.png) | [148 场景，0 断言失败](artifacts/reviews/phase-19/delivery.json) |
| 20 · 2026-12-15 | 双雪流中途可换向，靠近后显出晶枝，树脚新增短影和断续雪脊。修复过渡缩放点不到雪晶、阅读卡挡住按键。 | [ea33c03](https://github.com/05T1925/Christmas-lulu/commit/ea33c03b40e1ef75a5ef147fa483f10850ca4da0) · [雪流](artifacts/reviews/phase-20/flow-390-13.4.png) · [冰窗](artifacts/reviews/phase-20/ice-390-native-2.png) · [接地](artifacts/reviews/phase-20/ground-390-tree-0.png) | [156 场景，0 断言失败](artifacts/reviews/phase-20/delivery.json) · [18 条命中路径](artifacts/reviews/phase-20/transition.json) · [20 组阅读检查](artifacts/reviews/phase-20/reading-hits.json) |
| 21 · 2026-12-16 | 远景呈现折幕极光，靠近同一片雪晶可顺序读出 X、S、Y。支持六尖单读、晶芯重读，明信片区分不同刻字状态。 | [8671a03](https://github.com/05T1925/Christmas-lulu/commit/8671a038e90771a4c3fcd777a134358cabda8731) · [显影顺序](artifacts/reviews/phase-21/order-390.png) · [极光对照](artifacts/reviews/phase-21/veil-390-tree-0.png) | [168 场景，0 断言失败](artifacts/reviews/phase-21/delivery.json) · [导出记录](artifacts/reviews/phase-21/letter-exports.json) |
| 22 · 2026-12-16 | 聚字后以细弧和短句邀请拆信；条件补光、按方向限制微距平移、六尖独立定位、保倍率归中、镜头接管与移动中保存。 | [cdba903](https://github.com/05T1925/Christmas-lulu/commit/cdba903ba346abe7181d943b7f1e636a22bf3a91) · [点读路径](artifacts/reviews/phase-22/reading/journey.png) · [邀请对照](artifacts/reviews/phase-22/reading/invites.png) | [176 场景，0 断言失败](artifacts/reviews/phase-22/delivery.json) · [独立审核](docs/reviews/第二十二阶段独立审核.md) · [五分钟长测](artifacts/reviews/phase-22/timing/soak-5min.json) |
| 23 · 2026-12-17 | 默认聚字后只显示金色双弧。移除文字及专属热区，保留暖芯、22 CSS px 点击半径、补光、归中与返回。 | [79d132c](https://github.com/05T1925/Christmas-lulu/commit/79d132cc0cd53968eccf6a1f6ac9d71fc7f5424e) · [横屏对照](artifacts/reviews/phase-23-399e7fd/arc/before-after.png) · [小屏](artifacts/reviews/phase-23-399e7fd/arc/320x568-C.png) | [预检 177](artifacts/reviews/phase-23-399e7fd/attempts/preflight-02/delivery.json) · [正式 178，0 断言失败](artifacts/reviews/phase-23-399e7fd/delivery.json) · [独立复检](artifacts/reviews/phase-23-independent/audit.json) |
| 24A · 2026-12-17 | 近景落款按真实字形避开雪晶，字体异常时恢复保存，无解时明确提示。 | [172a1d9](https://github.com/05T1925/Christmas-lulu/commit/172a1d9dd55a31799ee9dfc3e53a773a5bff0612) · [横屏对准 X](artifacts/reviews/phase-24/24a/print/compare-540-max-0.png) · [平板居中](artifacts/reviews/phase-24/24a/print/compare-768-max-center.png) | [正式中止](artifacts/reviews/phase-24/24a/verification.json) · [补验](artifacts/reviews/phase-24/24a/attempts/audit-tail-01/report.json) · [放行决定](artifacts/reviews/phase-24a-independent/audit.json) |

各阶段报告是审核交接时的快照，其中的 Git 状态描述生成时刻。后续推送以本表和 [主线历史](https://github.com/05T1925/Christmas-lulu/commits/main/) 为准，不回写历史报告。表内场景数来自各版既有审核，不能直接比较视觉质量。仓库保留关键对照和摘要，不收录全部本地重跑文件。

## 第 23 阶段复检与第 24 阶段起点

第 23 阶段以 `399e7fd` 为审核基线，仅五个运行文件改变（+10 / −33）。[冻结清单](artifacts/reviews/phase-23-399e7fd/freeze.json)与独立重建的 19 份产物一致，主包 `index-BQ0CaSa7.js`。此版作为 24A 的历史对照，43 份运行输入的 SHA-256 为 `e31f831cc0a91a3c34f26aee751ea5bcd747930cfc5fbc934016d94a955fd166`。计算规则：`src/`、`public/` 全部文件及 `index.html`、`package.json`、`package-lock.json`、`vite.config.js`，按相对路径排序，连续写入每项路径、一个零字节、文件原始字节。

- **解除同步暂缓的依据**：[844×390 原生合成](artifacts/reviews/phase-23-399e7fd/attempts/composite-844-01/records/report.json)按 A/B/C/C/B/A 预定顺序取得 12 张原生图，哈希相同；6 张屏幕首图的 15 对比较符合原标准。完整预检与正式审查中，旧纯弧与新默认均 10/10 逐字节一致。此前 `arc-01`、`preflight-01` 在设备像素 (439,657) 的蓝通道曾出现 34→33 和 33→34 的反向差异，原失败记录保留，原因未定。
- **独立跟踪雪流**：旧包 13.4 秒回访的[预检第五读](artifacts/reviews/phase-23-399e7fd/attempts/preflight-02/motion/844-22-11-reads.json)有四个通道差一级，多数哈希相同。[正式回读](artifacts/reviews/phase-23-399e7fd/motion/844-22-11-reads.json)与首轮一致，不代表异常已修复。
- **性能边界**：[正式长测](artifacts/reviews/phase-23-399e7fd/timing/soak-5min.json) 303.365 秒，P95 为 16.7 ms，前台无超过 50 ms 的间隔；[新版首页鼠标首击](artifacts/reviews/phase-23-399e7fd/timing/input-23-home-mouse-toggle.json)仍有 55.8 ms 长动画帧与释放重叠。原交接 50.1 ms 前台间隔与 52 ms 长任务、历史长帧仍待查，不作因果推断。

## 第 24 阶段：先保证保存，再完善近景

**24A 已按补验放行。下一步仅放行 24B 开发，不是上线许可。** 从同步后的主线复核 [24A 冻结清单](artifacts/reviews/phase-24/24a/freeze.json)：44 份运行输入的 SHA-256 为 `6ce3257a9fb63a1d7825df6929647ed23e82598e2012d93f316827572366ff1c`，主包为 `index-_BdiOzqg.js`。构建对照用 `versions.build`，不回填原中止报告的空字段。

- **导出**：[逐图对照](artifacts/reviews/phase-24/24a/print/pairs.json)覆盖 8 个视口、3 档倍率、居中和六尖；近景墨迹入圆由 82/168 降至 0/168，最小净距 36.18 输出像素。8 张树景 PNG 不变。[字体阻断](artifacts/reviews/phase-24/24a/print/current-faults.json)由 0/4 恢复到 4/4；另验[迟到字体和缓存](artifacts/reviews/phase-24/24a/print/contracts.json)及[移动中保存](artifacts/reviews/phase-24/24a/print/moving.json)。
- **正式与补验分列**：预检 184 场景无失败。唯一正式批次记录 184 场景，[390 树景](artifacts/reviews/phase-24/24a/snow.json)首图 (119,651) 蓝通道 39→40，触发一项差异及一次长测前中止。原图差异保留，根因未定。相同冻结包[独立复测](artifacts/reviews/phase-24/24a/attempts/audit-crystal-01/snow.json) 18/18 严格一致；另补 21 组画面对照、6 张海报和 19 项子路径响应。经明确确认接受本次补验，不自动豁免后续失败。
- **性能**：[补充长测](artifacts/reviews/phase-24/24a/attempts/audit-tail-01/timing/soak-5min.json) 303.586 秒，P95 16.7 ms，时间轴覆盖 18,192/18,192。一次 50.1 ms 前台间隔与首次 F 和 65 ms 长动画帧重叠，未证实因果。实时截帧生成的分享图不同于固定公开封面，公开文件未变。

| 顺序 | 目标 | 重点验证 |
| --- | --- | --- |
| 24B | 晶芯银刻 XSY | 先读完最后一尖，再显现银刻。检查放大时字高不反向缩小、换尖与重读不中断跳亮、减动可静读、保存帧与画面一致。沿用原热区及树景资源预算。 |
| 24C | 二三级自然轻霜 | 24B 复检同步后再比较原版、蕨枝和轻霜。进入时不抢字，继续放大才看到副枝和短针；保留冰窗留白。 |

三步均保持无字双弧、六尖对准、条件补光、保倍率归中与返回。高清离屏重绘和视角相关反光留作独立实验。

## 后续候选与待查问题

以下方向持续跟踪，不设固定交付日期。

- **首次探索体验**：观察首次使用者能否独立发现点雪、读出 XSY、找到重读与返回。优先改最容易卡住的动作，不默认叠加常驻提示。
- **动效与设备表现**：分开测首页和审核入口、鼠标和触摸、触发和不触发聚散。第 18 阶段曾记录 1,216.7 ms 帧，根因仍未知。第 21 阶段[长测](artifacts/reviews/phase-21/timing/soak-5min.json)前台无超过 50 ms 的帧，但[首次输入短测](artifacts/reviews/phase-21/first-input.json)中首页鼠标组仍有 62.6 ms 和 50.9 ms 的长动画帧。第 22 阶段[长测](artifacts/reviews/phase-22/timing/soak-5min.json)整体稳定，但[ABBA 短测](artifacts/reviews/phase-22/timing/abba-6-phase22.json)仍有 83.3 ms 前台间隔与 77 ms Long Task、90.4 ms LoAF 重叠；61 帧显影另有 12 个亮度反转疑点。不同口径分开解读，没有复现不等于已修复。
- **设备与分享**：补充 iOS、Android、微信内浏览器的手势、安全区、长时发热和系统分享接收结果。当前浏览器模拟不能替代真机；线上 HTTPS、聊天卡片和离线副本仍未验证。

## 每阶段如何更新

1. **确定基线**：记录上一功能提交、当前远端分支和本轮目标。为每次对照保留独立输出，区分历史观察、同版本开关对照、独立旧构建。不要覆盖已经引用的历史证据。
2. **实现与交接**：开发端先做定点验证，再做适用的构建、交互和回归。说明默认采用项、未采用项、异常与未验证项。并行开发尚未交接时，不代为提交工作区改动。
3. **独立复检与提交**：复检端核实源版本、构建指纹、实际画面与异常。每个可独立回退的功能阶段单独提交；中文标题后写明修改原因、修改内容、相关说明、验证情况。只纳入明确路径及必要的公开证据，排除本地研究副本、学习笔记、个人会话和无关修改。
4. **同阶段推送**：复检通过后，由复检端在该阶段推送已核准的提交，不跨阶段积压。先确认远端可快进，不强推、不重写历史。按实际结果区分“开发中”“已提交待推送”“已推送”；失败时记录最后成功提交和待推范围，恢复前先核实远端。
5. **更新本表**：功能推送成功后补上提交链接、默认体验、证据和遗留问题，规划更新用独立的 `docs(roadmap)` 提交同步。交接时分别报告代码提交、远端同步及网站部署状态。部署、对外分享和发布另行确认。
