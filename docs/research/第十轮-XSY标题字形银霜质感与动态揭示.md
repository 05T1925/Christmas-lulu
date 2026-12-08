# 第十轮：XSY 主标题的字形、银霜质感与动态揭示

> 日期：2026-12-08。本文在第三阶段并行开发期间独立整理，不修改其实现和任务范围。
>
> 研究问题：能否让主题大字 XSY 更有美感、动态感、高级感和质感，同时保持清晰、克制、适合作为私人礼物。
>
> 隐私约定：公开作品与研究材料只使用 `XSY`，不写收礼者中文全名。

## 0. 本轮核心结论

可以，而且主要提升不应来自更多 Bloom 或更剧烈的运动。

推荐方向：

**Cinzel 大写骨架 + 高密度银霜细粒 + 轮廓方向光 + X→S→Y 有序聚合 + 一次窄扫光 + 永久稳定落版。**

这里的“永久”指页面保持最终作品，不是无限循环动效。

需要同时满足：

1. 字形有个性，但 X/S/Y 不能被误读。
2. 粒子有轮廓与内部层次，不是均匀 LED 点阵。
3. 动感集中在揭示过程，完成后停止扰动。
4. 扫光只发生一次，不能无限循环。
5. Merry Christmas 保持花体辅助层级，不与 XSY 争夺主标题。
6. 低动态直接显示最终作品，真实 DOM 继续保留 For XSY。

## 1. 本地字体实渲染对照

材料：

- `artifacts/references/round10/xsy-type-material-study.html`
- `artifacts/references/round10/xsy-type-material-study.png`

三种字体均使用真实本地字体文件，采用相同高分辨率文字采样、相近点径、固定种子和同一虚拟光源，不加入 Bloom。

| 字体 | 本地画面观察 | 优点 | 风险 | 建议 |
| --- | --- | --- | --- | --- |
| Inter Tight 450 | 字形紧凑、现代、清楚 | 小屏与斜线稳定，和现有 Inter 体系一致 | 作为私人主标题略普通，仪式感不足 | 保留作小字、微观字母和稳妥回退 |
| Cinzel 450 | 大写比例舒展，衬线与端点明确 | 更有碑刻、礼服和私人徽记气质，适合轮廓亮边 | 字高不足或内部太暗时，X 可能像 A，Y 的分叉会消失 | **主标题首选候选** |
| Cormorant 500 | 更柔美，S 曲线有编辑贺卡气质 | 与花体祝福容易共存 | 高反差细线在运动和小屏下更容易断裂、爬行 | 保留为备选，不作为默认动态字形 |

本地结果只代表本次采样与视口，不证明某字体在所有尺寸下都可读。

### 字体来源与许可

- [Cinzel · Google Fonts](https://fonts.google.com/specimen/Cinzel) / [OFL](https://raw.githubusercontent.com/google/fonts/main/ofl/cinzel/OFL.txt)
- [Inter Tight · Google Fonts](https://fonts.google.com/specimen/Inter+Tight) / [OFL](https://raw.githubusercontent.com/google/fonts/main/ofl/intertight/OFL.txt)
- [Cormorant Garamond · Google Fonts](https://fonts.google.com/specimen/Cormorant+Garamond) / [OFL](https://raw.githubusercontent.com/google/fonts/main/ofl/cormorantgaramond/OFL.txt)

三者均为 SIL OFL 1.1。正式采用时仍需随字体保留版权与许可证，子集化或修改不能移除义务。

本轮字体只进入本地 `artifacts/references/round10/fonts/`，没有加入生产依赖或公开网站。

## 2. 粒子质感：从“点阵字”到“银霜微雕”

### 2.1 轮廓与内部不要共享同一亮度规则

当前第二阶段已经使用轮廓加密和内部较低 alpha，这是正确基础。下一步可增加：

- 轮廓点：略亮、稍密，负责清楚边缘。
- 内部点：更安静，保留完整字腔与笔画体积。
- 极小星芒：只出现在极少数轮廓点，不能均匀分布。
- 暖色：只作个别香槟色闪点，主体仍为银白。

### 2.2 用字形方向产生“倒角”，而不是随机明暗

可在一次离屏采样时，根据遮罩左右、上下 alpha 差分估计局部轮廓方向：

- 左右差分提供法线 X；
- 上下差分提供法线 Y；
- 与固定虚拟光方向做点积；
- 得到每个轮廓点的方向性亮度。

这样同一侧边缘会共同变亮，形成“被一束光照到”的微雕感。比每颗粒子独立随机闪烁更稳定，也更接近材质。

不需要为此引入真实 3D 字体、挤出几何或完整 PBR。

### 2.3 光带只照亮既有粒子

定向扫光不是额外一条覆盖文字的白色矩形，而是：

- 根据粒子最终屏幕 X 坐标计算与扫光中心的距离；
- 只提高光带附近既有轮廓点和少量星点的亮度；
- 光带宽度保持窄；
- 扫光离开后回到原来的银霜明暗；
- 不永久提高名字整体曝光。

禁止无限循环 shimmer、周期性强光、彩虹渐变和整字闪烁。

## 3. 动态叙事：名字如何到来

本地分镜：

- `artifacts/references/round10/xsy-title-motion-storyboard.html`
- `artifacts/references/round10/xsy-title-motion-storyboard.png`
- `artifacts/references/round10/xsy-title-final-detail.png`

六个时间切片：

| 切片 | 动作 | 设计目的 |
| --- | --- | --- |
| 00 SOURCE | 粒子来自同一片雪晶/雪场 | 建立来源，不从空气凭空生成 |
| 01 X ARRIVES | X 先聚合，S/Y 仍在风场 | 建立阅读顺序和期待 |
| 02 X → S → Y | S、Y 错峰跟上 | 产生句读，而非全屏同时出现 |
| 03 NAME COMPLETE | 三个字母完整、停止扰动 | 先保证可读 |
| 04 ONE LIGHT | 一次窄光掠过轮廓 | 确认银霜材质 |
| 05 STILLNESS | 扫光退出，Merry Christmas 稳定 | 把安静留给名字与礼物 |

### 推荐初始节奏，不是机械标准

- 来源停留约 0.5–0.8 秒；
- 聚合约 2.2–3.0 秒；
- 完整名字先稳定约 0.6–1.0 秒；
- 扫光约 0.5–0.8 秒；
- 之后保持最终锁版，不再自动重播。

字母错峰可以使用 `aLetter` 或等价顺序属性，不能只靠完全随机的 `aPhase` 模拟“有序”。

### 一次重要失败教训

初版动态分镜把标题缩得太小、内部点太暗时：

- X 的交叉区域变弱，容易读成 A；
- Y 的分叉消失，容易读成 I；
- 衬线越精致，越容易在错误尺寸下破坏主骨架。

放大实际字高、拉开字距并提高内部细粒后，X/S/Y 才恢复明确。这说明最终验收不能只看桌面大图，也不能把轮廓发光当作字体可读性的替代品。

## 4. 外部证据与可复用边界

| 编号 | 来源 | 可支持的结论 | 限制 |
| --- | --- | --- | --- |
| R10-01 A/研究 | [RIT Croatia · Temporal Typography 2024](https://www.rit.edu/croatia/sites/rit.edu.croatia/files/docs/Temporal%20typography%20-%20The%20impact%20of%20animation%20speed%20and%20interpolation%20on%20information%20transmission%20efficiency%2C%20Dolic%20et%20al.%2C%202024.pdf) | 更精细的 Bézier 插值有助于控制信息传递；速度偏快有主观吸引力 | 样本仅 18–30 岁，速度留存差异不显著；不能推出“越快越好” |
| R10-02 A/研究摘要 | [VRVis · Text Reading Speed and 3D Particle Visualizations](https://www.vrvis.at/en/news-events/events/186-evaluating-text-reading-speed-in-vr-scenes-and-3d-particle-visualizations-ieee-vr-2024-best-paper) | 临界印刷尺寸、分辨率、朝向和粒子遮挡会影响阅读 | VR 研究不能直接给 2D 手机字号阈值 |
| R10-03 A/PubMed | [Uetsuki et al. · Dynamic Text Reading](https://pubmed.ncbi.nlm.nih.gov/28861021/) | 动态文字存在个体相关的合适呈现速率 | 实验中的约 6 字母/秒不是 XSY 聚字时长公式 |
| R10-04 B/组件实例 | [Particle Text](https://cojeev.com/ui/docs/particle-text/) | 粒子文字可提供暂停、重播，并保留可读 DOM、低动态和后台静止 | 组件的 API 与视觉不能直接证明当前项目质量或许可复用 |
| R10-05 A/W3C | [WCAG · Animation from Interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html) | 非必要交互动效应可关闭 | 自动播放与暂停还需结合既有 Pause/Stop/Hide 处理 |
| R10-06 B/本地实渲染 | 本轮字体与分镜材料 | 直接显示三种字体、粒子层次、错峰和扫光在当前设计中的效果 | 静态切片不是视频、真机或性能证明 |

未采用搜索中无直接证据的“高级模板参数”“万能粒子数量”“固定阅读秒数”等营销式建议。

## 5. 对现有 NameReveal 的后续建议

以下是审核参考，不要求第三阶段窗口中途改任务：

1. 字体加载完成后才采样；若 Cinzel 失败，回退到当前 Inter，不采样错误字体。
2. 记录最终实际字体、字重、字距和字体尺寸。
3. 采样时输出 `aLetter`、`aEdge`、可选 `aLight`/`aNormal`，仍只读取一次像素。
4. 将随机相位用于路径差异，将字母顺序用于时间错峰，二者不要混为一谈。
5. 聚字末段逐步减小弧线和扰动，完成后完全停止。
6. 扫光由独立时间参数控制，不与 `nameGather` 强耦合。
7. 最终粒子保留银霜层次，DOM 继续提供 For XSY。
8. 低动态直接呈现最终字体与 Merry Christmas，不播放聚合或扫光。
9. 如果 Cinzel 的小屏实测不如当前 Inter，应保留现有字体，不以“更华丽”为理由降级可读性。

## 6. 审美与动效验收增补

### 字体

- 390×844、360×800 和桌面分别检查 X 交叉、S 曲线、Y 分叉和衬线。
- 让未参与开发的人直接读出三个字母，不提供答案。
- 检查 XSY 与 Merry Christmas 的字号、字距、基线和垂直留白。
- 主标题与花体必须属于同一礼物，不像两套模板叠加。

### 动态

- 连续帧证明 X 先于 S、S 先于 Y，而不是仅随机相位看起来有先后。
- 名字首次完整可读的时间点单独记录。
- 完整后固定 ROI 的像素应趋于稳定；背景雪不能污染名字稳定性判断。
- 扫光仅出现一次，10 秒后不得自动重复。
- 暂停、后台、低动态和重播/返回不能遗留扫光或半成品字形。
- 录屏尾帧必须同时包含清晰 XSY 与 Merry Christmas。

### 质感

- 比较无 Bloom 的原始字形，确认结构本身成立。
- 再逐步加入 Bloom，不能把断笔或误读掩盖成光团。
- 检查轮廓方向光是否有共同方向，不是随机闪烁。
- 检查内部填充是否保留字腔，不过密粘连。
- 不增加真实挤出文字、金属 PBR、复杂 3D 字体或无限扫光。

## 7. 推荐决策

### 当前首选

**Cinzel 450 左右的 XSY 主标题候选 + 现有 Inter 微观字 + Pinyon Script 的 Merry Christmas。**

三者职责不同：主标题、微缩字母、花体祝福。正式采用前仍需手机实测和真实场景截图。

### 动态策略

**有序聚合一次、稳定阅读、窄扫光一次、永久落版。**

### 保留回退

如果 Cinzel 在手机或录屏中失去 X/Y 骨架，则使用 Inter/Inter Tight 完成主标题，不牺牲名字识别。

### 当前否决

- 永久粒子躁动、整字呼吸、周期扫光；
- 金属彩虹、强故障、字形爆炸、过度 3D 挤出；
- 只看静态图就宣称动态高级；
- 为采用新字体而忽略许可证、加载失败与低动态。

本轮资料、字体和分镜均为本地研究材料；第三阶段正在进行的实现、样式和配置改动保持原样。
