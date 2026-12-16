# XSY · 银白极光雪景开发与更新规划

更新日期：2026-12-16 · 持续开发中

**已推送的功能版本：第 22 阶段 [`cdba903`](https://github.com/05T1925/Christmas-lulu/commit/cdba903ba346abe7181d943b7f1e636a22bf3a91)。下一正式迭代为「无字拆信」，须以本提交为基线另行交接和实施，尚未计入主线功能。** 文档提交可以晚于功能版本。代码同步不代表网站已部署。

本规划只跟踪 [Vite 入口](index.html) 和 [Three.js 场景](src/scene) 的功能阶段。旧版 Pink Christmas 的 R 编号、研究轮次与本表的阶段号独立。原有落款保持 `A WINTER LETTER / XSY / Merry Christmas`；阅读卡单独显示 `FOR TreeTree`。

## 已推送的功能阶段

| 阶段与提交日期 | 默认体验变化 | 版本与实图 | 历史验证记录 |
| --- | --- | --- | --- |
| 18 · 2026-12-14 | 霜枝替代连续螺旋的主导造型，加入银刻冰窗；全景推进，回到树景前退出。 | [4fc9b10](https://github.com/05T1925/Christmas-lulu/commit/4fc9b109b03f3ca394c9ae8020b5ad6afdcc7d13) · [手机前后对照](artifacts/reviews/phase-18/contact-sheets/default-before-after-390.png) | [145 场景，0 断言失败](artifacts/reviews/phase-18/delivery.json) |
| 19 · 2026-12-15 | 树边雪晶可直接点开，返回时恢复完整祝福；改用垂枝扇面、竖屏双列控件。 | [35ea9fc](https://github.com/05T1925/Christmas-lulu/commit/35ea9fcea0c9558adc26120ccec9cc0c8e8402e2) · [点雪与返回](artifacts/reviews/phase-19/snow-journey-390.png) | [148 场景，0 断言失败](artifacts/reviews/phase-19/delivery.json) |
| 20 · 2026-12-15 | 双雪流中途可换向，靠近后显出晶枝，树脚新增短影和断续雪脊。修复过渡缩放点不到雪晶、阅读卡挡住按键。 | [ea33c03](https://github.com/05T1925/Christmas-lulu/commit/ea33c03b40e1ef75a5ef147fa483f10850ca4da0) · [雪流](artifacts/reviews/phase-20/flow-390-13.4.png) · [冰窗](artifacts/reviews/phase-20/ice-390-native-2.png) · [接地](artifacts/reviews/phase-20/ground-390-tree-0.png) | [156 场景，0 断言失败](artifacts/reviews/phase-20/delivery.json) · [18 条命中路径](artifacts/reviews/phase-20/transition.json) · [20 组阅读检查](artifacts/reviews/phase-20/reading-hits.json) |
| 21 · 2026-12-16 | 远景呈现折幕极光，靠近同一片雪晶可顺序读出 X、S、Y。支持六尖单读、晶芯重读，明信片区分不同刻字状态。 | [8671a03](https://github.com/05T1925/Christmas-lulu/commit/8671a038e90771a4c3fcd777a134358cabda8731) · [显影顺序](artifacts/reviews/phase-21/order-390.png) · [极光对照](artifacts/reviews/phase-21/veil-390-tree-0.png) | [168 场景，0 断言失败](artifacts/reviews/phase-21/delivery.json) · [导出记录](artifacts/reviews/phase-21/letter-exports.json) |
| 22 · 2026-12-16 | 聚字后以细弧和短句邀请拆信；条件补光、按方向限制微距平移、六尖独立定位、保倍率归中、镜头接管与移动中保存。 | [cdba903](https://github.com/05T1925/Christmas-lulu/commit/cdba903ba346abe7181d943b7f1e636a22bf3a91) · [点读路径](artifacts/reviews/phase-22/reading/journey.png) · [邀请对照](artifacts/reviews/phase-22/reading/invites.png) | [176 场景，0 断言失败](artifacts/reviews/phase-22/delivery.json) · [独立审核](docs/reviews/第二十二阶段独立审核.md) · [五分钟长测](artifacts/reviews/phase-22/timing/soak-5min.json) |

各阶段报告是审核交接时的快照，其中的 Git 状态描述生成时刻。后续推送以本表和 [主线历史](https://github.com/05T1925/Christmas-lulu/commits/main/) 为准，不回写历史报告。表内场景数来自各版既有审核，不能直接比较视觉质量。仓库保留关键对照和摘要，不收录全部本地重跑文件。

## 下一正式迭代：无字拆信

功能基线：`cdba903`。该阶段须在第 22 阶段推送确认后单独交接，当前不代表已在 `main` 生效。

| 项目 | 要求 |
| --- | --- |
| 唯一改动 | 删除「轻点拆信」四个字及其专属命中代理；仅涉及 `index.html`、`src/style.css`、`src/core/LetterInvitation.js`、`src/core/Experience.js`、`src/core/Interaction.js` 五个运行文件。 |
| 保持不变 | 金色双弧、暖芯雪晶、原 22 CSS px 点击半径、条件补光、六尖定位、晶芯重播、返回快照及其他全部交互和视觉效果。 |
| 不新增 | 替代文字、箭头、图标、新动画、常驻提示或研究候选功能。 |
| 验收选择 | `formed+arc`，无参数首页默认生效；重点验证旧文字位置不再误开雪晶、真实晶体仍可点击、新旧同帧仅文字及阴影消失。 |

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
