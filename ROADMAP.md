# XSY · 银白极光雪景开发与更新规划

更新日期：2026-12-17 · 持续开发中

**第 23 阶段「无字拆信」已通过独立复检并推送至 `main`：[`79d132c`](https://github.com/05T1925/Christmas-lulu/commit/79d132cc0cd53968eccf6a1f6ac9d71fc7f5424e)。第 24 阶段可以从 24a 开始开发，三项功能均未合入。** 文档另行提交；本轮未部署网站。

本规划只跟踪 [Vite 入口](index.html) 和 [Three.js 场景](src/scene) 的功能阶段。旧版 Pink Christmas 的 R 编号、研究轮次与本表的阶段号独立。原有落款保持 `A WINTER LETTER / XSY / Merry Christmas`；阅读卡单独显示 `FOR TreeTree`。

## 已推送的功能阶段

| 阶段与提交日期 | 默认体验变化 | 版本与实图 | 历史验证记录 |
| --- | --- | --- | --- |
| 18 · 2026-12-14 | 霜枝替代连续螺旋的主导造型，加入银刻冰窗；全景推进，回到树景前退出。 | [4fc9b10](https://github.com/05T1925/Christmas-lulu/commit/4fc9b109b03f3ca394c9ae8020b5ad6afdcc7d13) · [手机前后对照](artifacts/reviews/phase-18/contact-sheets/default-before-after-390.png) | [145 场景，0 断言失败](artifacts/reviews/phase-18/delivery.json) |
| 19 · 2026-12-15 | 树边雪晶可直接点开，返回时恢复完整祝福；改用垂枝扇面、竖屏双列控件。 | [35ea9fc](https://github.com/05T1925/Christmas-lulu/commit/35ea9fcea0c9558adc26120ccec9cc0c8e8402e2) · [点雪与返回](artifacts/reviews/phase-19/snow-journey-390.png) | [148 场景，0 断言失败](artifacts/reviews/phase-19/delivery.json) |
| 20 · 2026-12-15 | 双雪流中途可换向，靠近后显出晶枝，树脚新增短影和断续雪脊。修复过渡缩放点不到雪晶、阅读卡挡住按键。 | [ea33c03](https://github.com/05T1925/Christmas-lulu/commit/ea33c03b40e1ef75a5ef147fa483f10850ca4da0) · [雪流](artifacts/reviews/phase-20/flow-390-13.4.png) · [冰窗](artifacts/reviews/phase-20/ice-390-native-2.png) · [接地](artifacts/reviews/phase-20/ground-390-tree-0.png) | [156 场景，0 断言失败](artifacts/reviews/phase-20/delivery.json) · [18 条命中路径](artifacts/reviews/phase-20/transition.json) · [20 组阅读检查](artifacts/reviews/phase-20/reading-hits.json) |
| 21 · 2026-12-16 | 远景呈现折幕极光，靠近同一片雪晶可顺序读出 X、S、Y。支持六尖单读、晶芯重读，明信片区分不同刻字状态。 | [8671a03](https://github.com/05T1925/Christmas-lulu/commit/8671a038e90771a4c3fcd777a134358cabda8731) · [显影顺序](artifacts/reviews/phase-21/order-390.png) · [极光对照](artifacts/reviews/phase-21/veil-390-tree-0.png) | [168 场景，0 断言失败](artifacts/reviews/phase-21/delivery.json) · [导出记录](artifacts/reviews/phase-21/letter-exports.json) |
| 22 · 2026-12-16 | 聚字后以细弧和短句邀请拆信；条件补光、按方向限制微距平移、六尖独立定位、保倍率归中、镜头接管与移动中保存。 | [cdba903](https://github.com/05T1925/Christmas-lulu/commit/cdba903ba346abe7181d943b7f1e636a22bf3a91) · [点读路径](artifacts/reviews/phase-22/reading/journey.png) · [邀请对照](artifacts/reviews/phase-22/reading/invites.png) | [176 场景，0 断言失败](artifacts/reviews/phase-22/delivery.json) · [独立审核](docs/reviews/第二十二阶段独立审核.md) · [五分钟长测](artifacts/reviews/phase-22/timing/soak-5min.json) |
| 23 · 2026-12-17 | 默认聚字后只显示金色双弧。移除文字及专属热区，保留暖芯、22 CSS px 点击半径、补光、归中与返回。 | [79d132c](https://github.com/05T1925/Christmas-lulu/commit/79d132cc0cd53968eccf6a1f6ac9d71fc7f5424e) · [横屏对照](artifacts/reviews/phase-23-399e7fd/arc/before-after.png) · [小屏](artifacts/reviews/phase-23-399e7fd/arc/320x568-C.png) | [预检 177](artifacts/reviews/phase-23-399e7fd/attempts/preflight-02/delivery.json) · [正式 178，0 断言失败](artifacts/reviews/phase-23-399e7fd/delivery.json) · [独立复检](artifacts/reviews/phase-23-independent/audit.json) |

各阶段报告是审核交接时的快照，其中的 Git 状态描述生成时刻。后续推送以本表和 [主线历史](https://github.com/05T1925/Christmas-lulu/commits/main/) 为准，不回写历史报告。表内场景数来自各版既有审核，不能直接比较视觉质量。仓库保留关键对照和摘要，不收录全部本地重跑文件。

## 第 23 阶段复检与第 24 阶段起点

第 23 阶段以 `399e7fd` 为审核基线，仅五个运行文件改变（+10 / −33）。[冻结清单](artifacts/reviews/phase-23-399e7fd/freeze.json)与独立重建的 19 份产物一致，主包 `index-BQ0CaSa7.js`。下一窗口从同步后的 `main` 接续，确认 43 份运行输入的 SHA-256 为 `e31f831cc0a91a3c34f26aee751ea5bcd747930cfc5fbc934016d94a955fd166`。计算规则：`src/`、`public/` 全部文件及 `index.html`、`package.json`、`package-lock.json`、`vite.config.js`，按相对路径排序，连续写入每项路径、一个零字节、文件原始字节。

- **解除同步暂缓的依据**：[844×390 原生合成](artifacts/reviews/phase-23-399e7fd/attempts/composite-844-01/records/report.json)按 A/B/C/C/B/A 预定顺序取得 12 张原生图，哈希相同；6 张屏幕首图的 15 对比较符合原标准。完整预检与正式审查中，旧纯弧与新默认均 10/10 逐字节一致。此前 `arc-01`、`preflight-01` 在设备像素 (439,657) 的蓝通道曾出现 34→33 和 33→34 的反向差异，原失败记录保留，原因未定。
- **独立跟踪雪流**：旧包 13.4 秒回访的[预检第五读](artifacts/reviews/phase-23-399e7fd/attempts/preflight-02/motion/844-22-11-reads.json)有四个通道差一级，多数哈希相同。[正式回读](artifacts/reviews/phase-23-399e7fd/motion/844-22-11-reads.json)与首轮一致，不代表异常已修复。
- **性能边界**：[正式长测](artifacts/reviews/phase-23-399e7fd/timing/soak-5min.json) 303.365 秒，P95 为 16.7 ms，前台无超过 50 ms 的间隔；[新版首页鼠标首击](artifacts/reviews/phase-23-399e7fd/timing/input-23-home-mouse-toggle.json)仍有 55.8 ms 长动画帧与释放重叠。原交接 50.1 ms 前台间隔与 52 ms 长任务、历史长帧仍待查，不作因果推断。

## 第 24 阶段：先保证保存，再完善近景

**已放行 24a 开发，非上线许可。** 三步分别保留构建、截图、实际下载和可撤回差异；上一项通过复检再推进下一项。

| 顺序 | 目标 | 重点验证 |
| --- | --- | --- |
| 24a | 近景自适应落款、字体异常恢复 | 8 种画幅 × 3 个倍率 × 7 个位置，包含 540×298 对准上方 X；三行祝福不遮晶体、不裁字、不改变用户镜头。[四类字体阻断](artifacts/reviews/phase-23-399e7fd/arc/font-parity.json)现为两版均 0/4 保存成功，需验证降级保存、迟到字体和缓存刷新。 |
| 24b | 晶芯银刻 XSY | 沿用三尖显影进度；验证单读退场、重读、减动和正常尺寸可读性，不新增热区。 |
| 24c | 二三级自然轻霜 | 同一版本下比较无新增侧枝、蕨枝和轻霜；优先保留刻字可读性、冰窗留白和原入口。 |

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
