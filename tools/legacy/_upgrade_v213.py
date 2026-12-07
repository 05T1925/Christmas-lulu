# -*- coding: utf-8 -*-
"""v2.13 治理收口：R37–R40 字体重构批次。

含一处诚实修正：书写序列证据只支持「沿笔画顺序先后聚合到位」，
不支持「钢笔式连续运笔」，日志/规则措辞据此对齐。
"""
import io
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def read(n):
    return io.open(str(ROOT / n), encoding="utf-8").read()


def write(n, s):
    io.open(str(ROOT / n), "w", encoding="utf-8").write(s)


def append(n, s):
    with io.open(str(ROOT / n), "a", encoding="utf-8") as f:
        f.write(s)


# ---------------- RULES.md ----------------
s = read("RULES.md")
if "当前版本：**v2.13**" in s:
    print("SKIP: already v2.13")
    raise SystemExit(0)
assert s.count("> 当前版本：**v2.12**") == 1
s = s.replace("> 当前版本：**v2.12**", "> 当前版本：**v2.13**", 1)

SEC2 = """- **视觉主题轮必须产出局部 ROI 证据（v2.13 / R38 教训）**：签名、文字、图标等小面积元素改动会被大面积背景稀释——R37 全局 `meanLuma 7.64→7.61` 几乎不变，R38 三分支 7.43–8.00 全部达标，据此完全无法判优劣。必须同时给出**局部 ROI 亮度 + 高频能量 + 2× 放大拼图**三件套，并设**局部可辨下界**（本项目 XSY ROI luma ≥ 8）；否则按 §16.4「改了但看不见」判废。R38-B 局部 13.97（比基线低 24%）正是靠 ROI 才发现偏暗。
- **动效机制措辞必须与证据对齐（v2.13 / R39 教训）**：声称「逐笔书写」须有**空间顺序证据**（序列帧里前段笔画先到位、后段仍为未聚合粒子云）；若证据只显示「按笔画顺序先后聚合到位」，日志与规则不得升格为「连续运笔」。R39 序列 F4 帧 X 已成形 / S 仍为粒子云 / Y 未到位，故定性为「沿笔画顺序先后聚合到位」，并在治理复盘中修正 R39 轮次 note 的表述。
- **文本 / 字体类改造零外部依赖（v2.13 / R37 教训）**：优先程序化笔画路径，不引入 `.woff` 字体文件、字体 CDN 或 SDF 运行库（守住 R32 三级兜底 / R33 微信 WebView 的 P0 成果）。借鉴开源仓库须**实读源码**并在台账登记仓库 URL 与 star 数，不得把搜索摘要当源码（D45–D49）。

"""
anchor = "**v1.1 变更理由**："
assert s.count(anchor) == 1
s = s.replace(anchor, SEC2 + anchor, 1)

SEC4_ANCHOR = "- **降级 canvas 与 WebGL canvas 必须物理隔离（v2.12 / R32）**"
assert s.count(SEC4_ANCHOR) == 1
i = s.index(SEC4_ANCHOR); j = s.index("\n", i)
SEC4_ADD = ("\n- **`aPhase` 复用为笔画顺序通道（v2.13 / R37）**：`VERT` 已有 `seed = fract(aPhase * 0.159)`，"
            "把 `aPhase` 设为笔画归一化弧长 `u * 6.0` 即可零 shader 改动地让 `uGather` 按笔画顺序聚合。"
            "字体形态改造不得破坏 `lettersGroup` 脱离 `world` 自转的层级（R11）与 L4 长按彩蛋对 `letterMat.uGather` 的依赖。")
s = s[:j] + SEC4_ADD + s[j:]

SEC5_ANCHOR = "| 等价性判废用「同版本连续两帧噪声」作锚点，而非仅看跨版本 MAE | R34 / R36 + §2 v2.12 | ✅ 已用 |\n"
assert s.count(SEC5_ANCHOR) == 1
SEC5_NEW = SEC5_ANCHOR + """| 以三次贝塞尔笔画定义字形 + 折线弧长均匀重采样，替代 `fillText` / `getImageData` 位图填充采样 | R37 + D45 / D46 / D48 | ✅ 已用 |
| 法向铺粒子 + `w0→w1` 起粗收细实现笔锋；柔晕伴生层替代四邻域像素描边 | R37 + D46 | ✅ 已用 |
| 复用 `aPhase→seed` 既有通道实现按笔画顺序聚合，零 shader / 零粒子数改动 | R37 | ✅ 已用 |
| 视觉主题轮三件套：局部 ROI luma / hf_energy / 2× 放大拼图 + 局部可辨下界 | R38 + §2 v2.13 | ✅ 已用 |
| 分支选优用「融合」而非整包替换：只回灌胜出常量，保留基线的倾斜与花饰权重 | R38 | ✅ 已用 |
| 跨视口按 stage 9:16 归一化 ROI（非整幅截图比例）验证小面积元素可辨度 | R39 / R40 + §2 v2.13 | ✅ 已用 |
| 同脚本连续多上下文的 FPS 下滑，须在单上下文重跑证伪，且先确认补丁不改粒子数 | R38 + D39 | ✅ 已用 |
"""
s = s.replace(SEC5_ANCHOR, SEC5_NEW, 1)

SEC6_ANCHOR = "> 路线图是**方向不是军令状**"
assert s.count(SEC6_ANCHOR) == 1
SEC6_NEW = """> **E 组收口（v2.13）**：R37–R40 完成「开源仓库借鉴 + XSY 手写连笔字体重构 / A/B/C 分支选优回灌 / 书写入场节奏与跨视口可辨度 / E 组剩余回归与 R40 里程碑」。E 组实际占 **R32–R40 共 9 轮**（含 R36 插修轮），多视角叙事、深度走查、真机级长时舒适度已在 R39/R40 以 headless 证据覆盖，**R41 起进入 E 组尾部 / F 组交界**（时间演进回归、色彩最终校准前的收敛评估、动效节律库）。总轮数 100 不变；H 组「离线包」仍保留，P0 主源单点风险已在 R32 缓解。

""" + SEC6_ANCHOR
s = s.replace(SEC6_ANCHOR, SEC6_NEW, 1)

SEC7_ROW = """| v2.13 | R37–R40 完成开源取证与手写连笔签名重构；三处方法论教训：① 视觉主题轮必须产出局部 ROI 三件套并设可辨下界（R38 全局指标全绿但 B 方案局部偏暗 24%）；② 动效措辞须与空间证据对齐，「逐笔书写」修正为「沿笔画顺序先后聚合到位」（R39）；③ 文本/字体改造零外部依赖，借鉴开源须实读源码并登记 URL 与 star（D45–D49）。另记 R38 单上下文 FPS 133 证伪分支 C 的 106 | §2 +3 条；§4 +1 条（`aPhase` 顺序通道）；§5 手法库 +7 条；§6 记 E 组收口与 R41 顺延；§7 记版本；`参考资料.md` 登记 D50–D52；`迭代日志.md` 追加 v2.13 治理复盘（含措辞修正）；`里程碑复盘-R40.md` 补字体批次并更正 P0 状态；`回滚手册.md` 补 r37 / r38 / r40 |
"""
SEC7_ANCHOR = "\n\n---\n\n## 8. 中断恢复协议"
assert s.count(SEC7_ANCHOR) == 1
s = s.replace(SEC7_ANCHOR, "\n" + SEC7_ROW + SEC7_ANCHOR, 1)
write("RULES.md", s)
print("RULES.md -> v2.13")

# ---------------- 参考资料.md ----------------
r = read("参考资料.md")
if "| D50 |" not in r:
    D_ROWS = """| D50 | 内部实证 | `_r38_font_compare.png` / `_r38_font_metrics.json` / `复检数据.jsonl` 三条分支行 | 小面积元素改动会被全局指标稀释：R37 全局 `meanLuma 7.64→7.61`、R38 三分支 7.43–8.00 全绿，唯有局部 ROI 才区分开——R36 旧方块字 19.006 / R37 18.456 / A 19.376 / **B 13.970（偏暗 24%）** / C 18.356。选优判据须为「局部亮度不降 + hf 连续性 + 放大拼图可辨」 | 已用（R38 选优与弃用留痕） | R38 |
| D51 | 内部实证 | `_r39_writing_seq.png` / `_r39_r40_evidence.json` | 同页连续 7 帧序列局部 luma **1.293 → 18.609**；F0–F3 近乎全暗，F4 帧 X 已成形、S 仍为未聚合粒子云、Y 未到位 → 证明**沿笔画顺序先后聚合到位**，但不足以称「钢笔式连续运笔」。机制措辞据此修正 | 已用（R39 入场节奏 + 措辞修正） | R39 |
| D52 | 内部实证 | `_r40_viewport_font.png` / `_r39_r40_evidence.json` / `复检数据.jsonl` | 按 stage 9:16 归一化 ROI，360×640 / 390×844 / 540×960 签名局部 luma **17.771 / 17.349 / 17.341**（一致、小屏不暗）；20s 挂机、减弱动效、多视角拖拽、L4 长按彩蛋 8 项门禁全过。R38 单上下文 FPS 133 证伪连续第 3 上下文的 106（补丁不改粒子数） | 已用（R40 回归 + FPS 证伪） | R40 |
"""
    D_ANCHOR = "\n\n## 源码级深读记录"
    assert r.count(D_ANCHOR) == 1, "refs anchor not unique"
    r = r.replace(D_ANCHOR, "\n" + D_ROWS.rstrip("\n") + D_ANCHOR, 1)
    write("参考资料.md", r)
    print("参考资料.md -> D50-D52")
else:
    print("参考资料.md SKIP")

# ---------------- 迭代日志.md：治理复盘 + 措辞修正 ----------------
log = read("迭代日志.md")
if "## v2.13 治理复盘" not in log:
    append("迭代日志.md", """

---

## v2.13 治理复盘 · R37–R40 字体改造批次收口

- **触发**：用户「继续下一轮，去搜索相关开源仓库进行借鉴学习啊，同时能不能让 XSY 字体有美感一点，现在这种方正的实体字体就很普通、很不耐看、很土」。这是本会话第二次直接影响审美方向的明确反馈（第一次为「太刺眼太亮太丑」），按 §6 路线图在 E 组尾部插入一个**视觉主题轮 + 分支选优 + 回归**批次，总轮数 100 不变。
- **通道 A（真实执行）**：GitHub `search_repositories` 三次精准检索 + `get_file_contents` 四次源码实读，登记 **D45–D49**：`cmiscm/leonsans`(10,180★) `paths.js` 的 `getCubicBezierXYatT` / `bezierTangent` / `drawing[]`；`szimek/signature_pad`(12,084★) `bezier.ts` 的弧长近似与 `startWidth/endWidth`；`RelaxItsAryan/Particle-Text-Morphing` `script.js` 的 `900 … Arial` 位图采样（反例）；`Yasic/ParticleTextView`(1,325★)、`moleculemmeng020425/christmas-tree`(1,126★)、`Timo8848/gesture-Christmas_tree-3d_with_photo`(138★) 等方向复核。Troika / opentype.js 因需外部字体文件与运行库被**明确否决**，改程序化笔画，零新增网络请求。
- **R37 实施**：12 段三次贝塞尔定义 monoline cursive X–S–Y（引入牵丝 / X 出锋接 S / S 收笔接 Y / Y 左勾 / 底部上挑花饰）；折线弧长均匀重采样；法向铺 3 颗主线 + 隔点 1 颗柔晕伴生粒子（替代四邻域描边）；`w0→w1` 起粗收细笔锋；`aPhase = u*6.0` 复用 `seed=fract(aPhase*0.159)` 实现按笔画顺序聚合；暖粉→香槟流光；`x += y*0.16` 约 9° 右倾。`getImageData` 归零，粒子数由约 2.6 万降到约 3 千。零报错 / FPS 139 / 全局 meanLuma 7.61（与 R36 的 7.64 几乎一致）。
- **R38 选优（§12 / §16.4）**：派生 A（更斜 13° / 花饰 0.82）、B（克制 4° / 更淡 / 金更少）、C（香槟流光 + 笔宽 ×0.82）三分支，各自独立复检；`_r38_font_compare.png` 局部 2× 放大 + `_r38_font_metrics.json` ROI 量化。三分支全局指标全绿且几乎无差异，正是「全局指标稀释小面积元素」的实证。视觉判读：A 字母挤、花饰像 Logo；B 局部 luma 13.970 偏暗 24% 且失去手写味；**C 最精致、笔画不断裂、X/S/Y 清楚、局部亮度与基线持平**。决策为**融合**：只回灌 C 的三处常量，保留 R37 的倾斜与花饰权重。A/B 弃用但完整留痕可回滚。
- **诚实修正（措辞对齐）**：R39 轮次 note 曾写「一笔笔写出」。`_r39_writing_seq.png` 显示 F0–F3 近乎全暗、F4 帧 **X 已成形、S 仍为未聚合粒子云、Y 未到位**、F5/F6 渐完整——证据支持「**沿笔画顺序先后聚合到位**」，**不支持**「钢笔式连续运笔」。本复盘据此修正定性，并写入 §2 v2.13 新规：动效机制措辞必须有空间顺序证据，不得升格。R39 另把 `signDur 2.2→2.8`（旧整块浮现时代的节奏不再适用）。
- **R40 回归**：零 patch 的纯回归轮（不制造无意义改动凑数），`--hold` 验证 L4 长按彩蛋（峰值 over% 0.087 / meanLuma 5.44 / 零报错）。`_r39_r40_evidence.json` 八项门禁全过：书写序列 luma 1.293→18.609；跨视口 ROI luma 17.771 / 17.349 / 17.341（≥8 且一致）；减弱动效签名仍完整；多视角拖拽签名仍正面；20s 挂机零报错、FPS 中位达标。`里程碑复盘-R40.md` 自动生成。
- **FPS 证伪**：分支 C 报 106 FPS，但它只改颜色常量与笔宽、**粒子数不变**，且是同脚本连续第 3 个 Playwright 上下文；R38 由执行器单上下文重跑得 133 → 按 v2.11「环境级漂移」判为累积负载 / 测量抖动，不砍粒子、不动 R21 动态分辨率。
- **规则沉淀**：`RULES.md` → **v2.13**（§2 +3 条 / §4 +1 条 / §5 +7 条 / §6 记 E 组收口与 R41 顺延 / §7 记版本）；`参考资料.md` 登记 **D50–D52**；`里程碑复盘-R40.md` 补字体批次并更正「P0 仍为单点依赖」的过时模板（R32 已缓解）；`回滚手册.md` 补 r37 / r38 / r40。
- **技术债**：T10 真机暖屏下香槟流光色偏未覆盖（C 的 gold 指数 0.9 是 headless 安全上限）；T11 书写序列只证明「顺序聚合」，若未来要真「连续运笔」需改 `uGather` 为空间扫描函数，属 F 组候选；T9 真机微信 X5 内核与 10 分钟级发热 / 降频仍未覆盖。
- **下一轮方向**：R41 起 E 组尾部 / F 组交界 —— 时间演进回归、色彩最终校准前收敛评估、动效节律库；H 组离线包保留。
""")
    print("迭代日志.md -> v2.13 复盘")
else:
    print("迭代日志.md SKIP")

# ---------------- 里程碑复盘-R40.md：补记 + 状态更正 ----------------
ms = read("里程碑复盘-R40.md")
if "## 补记 · R37–R40" not in ms:
    append("里程碑复盘-R40.md", """

## 补记 · R37–R40 字体改造批次（v2.13）

- 本里程碑的主线指标 R37–R40：`round-37` 139 FPS / 7.61、`round-38` 133 / 7.38、`round-39` 150 / 7.61、`round-40` 149 / 7.47，全部零报错、over% < 0.1、meanLuma 在 4–12 舒适区。
- **但本批次的关键结论不在全局指标**：XSY 从 Arial Black 方块字改为手写连笔签名后，全局 `meanLuma` 几乎不变（R36 7.64 → R37 7.61），三个字体分支 7.43–8.00 也全绿。真正区分方案的是 `_r38_font_compare.png` 的局部 ROI 拼图与 `_r38_font_metrics.json`：B 方案局部 luma 13.970（比基线 18.456 低 24%）被判偏暗弃用，C 方案 18.356 且笔画不断裂被选优。故 v2.13 §2 新增「视觉主题轮必须产出局部 ROI 三件套并设可辨下界」。
- 分支资产：`branches/R38-font-A.html`（更斜，弃用）、`-B`（克制偏暗，弃用）、`-C`（选优来源）；对应 `versions/branch-R38-A/B/C.png` 与 `复检数据.jsonl` 三条分支行，均可在审阅画廊按 branch 筛选回看。
- 回归证据：`_r39_writing_seq.png`（书写序列 luma 1.293→18.609）、`_r40_viewport_font.png`（360×640 / 390×844 / 540×960 局部 luma 17.771 / 17.349 / 17.341）、`_r39_r40_evidence.json`（8 项门禁 ALL_PASS）。
- **状态更正**：自动模板中「P0 仍为 CDN 单点依赖，按 §14.5 在 E 组处理」已过时 —— **R32 已实现主源 + unpkg 备用 + 2D 静态占位三级兜底**，主源单点风险已缓解；H 组「离线包」仍保留。真机微信 X5 内核与长时发热 / 降频（T9）仍未覆盖。
""")
    print("里程碑复盘-R40.md -> 补记")
else:
    print("里程碑复盘-R40.md SKIP")

# ---------------- 回滚手册.md ----------------
rb = read("回滚手册.md")
if "## R37–R40 字体改造批次" not in rb:
    append("回滚手册.md", """

## R37–R40 字体改造批次（v2.13）

- **推荐基线 `r40`**：XSY 为手写连笔签名（R37）+ R38-C 选优参数（更细笔锋 / 香槟流光）+ 2.8s 书写入场；E 组回归全部通过。
- 文件级快照：`versions/round-37.html` … `versions/round-40.html`；里程碑 tag `r40`。
- **完全回退到旧方块字**（字体改造前最后稳定版）：`cp versions/round-36.html pink-particle-tree-3d.html`。
- **只回退字体、保留 R38 之后工程能力**：`cp versions/round-37.html pink-particle-tree-3d.html`（R37 是未回灌 C 参数的初版手写签名），再按需重放 `轮次计划-R38-R40.json` 中的 R39/R40 部分。
- 字体分支单方案复看：`branches/R38-font-A.html`（更斜、字母挤）、`-B`（克制偏暗）、`-C`（选优来源）；独立复检命令 `python _check.py 37 6000 note --html branches/R38-font-C.html --tag branch-R38-C`。
- 回滚后仍须按 §16.3 跑 `python _check.py <轮次> 6000` 复检并追加「回滚轮」日志。
""")
    print("回滚手册.md -> 补记")
else:
    print("回滚手册.md SKIP")

print("v2.13 UPGRADE DONE")
