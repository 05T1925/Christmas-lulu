# -*- coding: utf-8 -*-
"""v2.11 规则/知识台账升级（独立 .py 落盘，避免 shell 嵌套三引号解析失败）"""
import io
from pathlib import Path
ROOT = Path("C:/Users/28641/Desktop/Christmas")

def read(n):
    return io.open(str(ROOT / n), encoding="utf-8").read()

def write(n, s):
    io.open(str(ROOT / n), "w", encoding="utf-8").write(s)

def append(n, s):
    with io.open(str(ROOT / n), "a", encoding="utf-8") as f:
        f.write(s)

# ---------------- RULES.md ----------------
s = read("RULES.md")
assert s.count("> 当前版本：**v2.10**") == 1
s = s.replace("> 当前版本：**v2.10**", "> 当前版本：**v2.11**", 1)

SEC2 = """- **跨批次环境级 FPS 基线漂移（v2.11 / R26–R30 教训）**：趋势证伪不仅要复测新版本多次，**还必须在同一时刻、同一环境复测一个旧稳定版作为锚点**。若旧版同环境也下降、且新旧比值接近 1，判为 headless / 系统调度级漂移，禁止按数字砍粒子或开插修轮。实测 R26–R30 主线 FPS 55–65（历史 161–164），同环境复测 `round-25` 仅 63、`round-30` 58、比值 0.92 → 不开插修轮；540×960@DPR1.75 单独复测 51/60/50（中位 51 ≥ 45），证伪连续 8 上下文矩阵里的 27 为累积负载。
- **视觉主题轮双证据（v2.11 / R29 教训）**：新增边缘 / 纹理 / 粒子形态类改动，除「基线 + 候选 + 修复」主观拼图外，**必须产出客观高频能量**（相邻像素梯度均值，全图 + 关键局部区域）。若量化方向与声称的视觉效果相反，判**方案失败**，必须开插修轮回滚或重做，不得以「`over%` / `meanLuma` 全绿」通过。R29 羽化声称「更柔」，实测高频能量 `+19.15%`（全图）/ `+20.21%`（XSY 区）、字样局部放大后更碎更锐 → R31 回滚。
- **跨视口回归矩阵门禁（v2.11 / R30 教训）**：多视口 / DPR 回归不只查零报错、9:16 与 FPS，**须以 §10.4 `meanLuma` 舒适区 4–12 为门禁**。R30 矩阵暴露 360×640 小视口 `19.42~21.66` 超标，根因是 `gl_PointSize` 像素尺寸固定、视口越小覆盖率越高。**采样口径**：矩阵截图在 `wait 6000` 后（t≈6s），`_check.py` 静态截图在 `wait + FPS 2s` 后（t≈8s，§2 v2.8），二者只做**同口径前后对比**，不混进主线曲线。

"""
anchor = "**v1.1 变更理由**："
assert s.count(anchor) == 1
s = s.replace(anchor, SEC2 + anchor, 1)

SEC4_OLD = "- **独立元素归属**：署名 / UI 类元素不得挂在会自转或缩放的父组下；先判断「它该不该随主体动」，再决定父节点（R11 缺陷）\n"
SEC4_NEW = SEC4_OLD + "- **渲染分辨率倍率与粒子点尺寸倍率解耦（v2.11 / R31）**：`RENDER_DPR` 供 `renderer` / `composer` 的真实像素比，`DPR` 专供所有材质 `uPixelRatio`（`gl_PointSize`）；新增全局变量一律顶部 `let x = 1.0` 提前声明，`layout()` 每次重算。禁止把一个倍率同时用于「清晰度」与「粒子视觉尺度」，否则跨视口亮度不可控，且 composer 初始化处易静默失配。\n"
assert s.count(SEC4_OLD) == 1
s = s.replace(SEC4_OLD, SEC4_NEW, 1)

SEC5_OLD = "| 趋势异常先证伪再插修、时间效果用「序列曲线 + 锁定对照」判定 | v2.10 §2 | ✅ 已用 |\n"
SEC5_NEW = SEC5_OLD + """| 配色校准必须盘点所有「独立写死颜色」的层（螺旋渐变、描边、星云底），只改权重函数会被「加法混合 → ACES → CSS 暗角」全链路压缩成零差异 | R26 A/B 视觉深检（D40） | ✅ 已用 |
| dusty rose `#C8A2AC` + champagne gold `#D4AD6E` 明度阶梯（91%→33%）与 60/30/10 伙伴色；blush 无伙伴色即 washed out，明黄金 harsh | D36 + R26 | ✅ 已用 |
| 局部色相收敛（去紫 / 去冷白）与权重校准同批落地，用 `sat%` 与 `bright%` 量化「粉感回来 / 白点减少」 | R26 | ✅ 已用 |
| 渲染倍率 `RENDER_DPR` 与粒子点尺寸倍率 `DPR` 解耦，单一改动点驱动全部 11 处 `uPixelRatio`，复用 R21 手法 | R31 + D37 | ✅ 已用 |
| 跨视口亮度归一化：粒子点尺寸 ∝ `stageH / 960`，任意 9:16 视口覆盖率恒定，小屏不再过亮 | R31（修复 R30 矩阵缺陷） | ✅ 已用 |
| 高频能量（相邻像素梯度均值）作边缘类改动的客观判据；方向相反即判方案失败并回滚 | R29 失败 / R31 回滚 + D38 | ✅ 已用 |
| 同环境复测「旧稳定版锚点」证伪跨批次 FPS 漂移，比只复测新版本更抗环境噪声 | R26–R30 + D39 | ✅ 已用 |
"""
assert s.count(SEC5_OLD) == 1
s = s.replace(SEC5_OLD, SEC5_NEW, 1)

SEC6_OLD = "> 路线图是**方向不是军令状**"
assert s.count(SEC6_OLD) == 1
s = s.replace(SEC6_OLD, """> **D 组收口（v2.11）**：R26–R30 完成配色校准（含 A/B 分支）/ 构图比例 / 密度性能平衡 / 边缘抗锯齿尝试 / 移动端复核；**R31 为视觉深检驱动的插修轮**（回滚 R29 失败羽化 + 跨视口亮度归一化）。D 组实际占 R26–R31 共 6 轮，**E 组顺延至 R32 起**，总轮数 100 不变。E 组「性能自适应降级」「深夜→微光时间演进」已由 R21 / R23 提前实现，届时改为回归验证。

""" + SEC6_OLD, 1)

SEC7_ROW = """| v2.11 | R26–R31 完成 D 组精修与收口；三处证据治理级教训：① 配色 A/B 首轮「指标全绿但拼图无差异」判废，追查出螺旋/描边各自写死颜色；② 主线 FPS 断崖经「同环境旧稳定版锚点」证伪为环境漂移；③ R29 羽化高频能量反向 +19% 判方案失败、R30 矩阵发现小屏过亮，按 §6 开 R31 插修轮修复 | §2 +3 条（锚点证伪 / 视觉主题轮双证据且方向相反即失败 / 跨视口矩阵 meanLuma 门禁）；§4 +1 条（渲染倍率与粒子倍率解耦）；§5 手法库 +7 条；§6 记 D 组收口与 E 组顺延 R32；§7 记版本；`参考资料.md` 登记 D35–D40；`里程碑复盘-R30.md` 补 R31 修正；`回滚手册.md` 补 r30/r31 |
"""
SEC7_ANCHOR = "\n\n---\n\n## 8. 中断恢复协议"
assert s.count(SEC7_ANCHOR) == 1
s = s.replace(SEC7_ANCHOR, "\n" + SEC7_ROW + SEC7_ANCHOR, 1)
write("RULES.md", s)
print("RULES.md -> v2.11")

# ---------------- 参考资料.md ----------------
r = read("参考资料.md")
D_ROWS = """| D35 | 文档/源码 | three.js Color Management 官方文档 + GitCode `blog.gitcode.com/d5bcd613148fb0e4e920965bad5c3321.html` + CSDN `blog.csdn.net/qq_41807261/article/details/163885037` + TrueSight `tsight.io/articles/20414977` | Color 以 **Linear-sRGB** 工作空间存储，hex/CSS 输入自动转换；sRGB 值直乘再撞 tone mapping 会过饱和/发白；工作空间线性、输出 sRGB（后期链末端 OutputPass）；`setHex(0x808080)` 启用 ColorManagement 后应读回 0.214 而非 0.5 | 已用（R26 配色校准的理论依据：近白高值经 ACES 仍偏白） | R26 |
| D36 | 配色参考 | colorswatches《Golden Hour Kiss》/ veilboard《Blush & Champagne Gold》/ colorswoop《Dusty Rose & Copper Field》/ color-hex《Roses and Gold》 | dusty rose `#C8A2AC`、champagne gold `#D4AD6E`、blush `#E8C4C0`、ivory `#FBF3EC`；**明度阶梯 91%→33%**；60/30/10 伙伴色权重；「blush 需要明确伙伴色才不 washed out」「明黄金 bright yellow gold 会 harsh」「rose gold / champagne gold 最讨喜」 | 已用（R26 权重 64/18/15/3、金改哑光、冰白改暖白） | R26 |
| D37 | 工程实践（复用） | D31 动态分辨率 + R21「单一改动点驱动全局」+ D30 参数集中 | 渲染倍率只经 `layout()` 一处生效、所有材质 `uPixelRatio` 自动跟随；设备像素预算与动态分辨率解耦，避免降级→密度回升振荡 | 已用（R28 密度预算 / R31 倍率解耦） | R28 / R31 |
| D38 | 着色器反例 | D28 飘雪 shader `smoothstep(0.4,0.5,d)` 边缘渐隐 + 本项目 R29 实测 | `gl_PointCoord` 圆形羽化若裁掉粒子外围 alpha，会把粒子**裁小变锐**而非变柔；十字星芒贴图需保留角部能量。R29 实测高频能量 `+19.15%` / XSY 区 `+20.21%`，字样颗粒化 | **弃用**（R29 方案失败，R31 回滚；保留为「反直觉」证据） | R29 / R31 |
| D39 | 回归方法（内部实证） | `_check_r30_matrix.py` / `_check_fps_falsify.py` / `_check_fps_dpr_recheck.py` | 4 视口 × 2 DPR 矩阵；**同环境旧稳定版锚点**证伪跨批次 FPS 漂移；连续多上下文会累积负载使 FPS 假性下滑；矩阵 t≈6s 与 `_check.py` t≈8s 采样口径不同，只做同口径前后对比 | 已用（R30 / R31） | R30 / R31 |
| D40 | 内部实证 | R26 A/B 视觉深检 `_r26_color_compare.png` / `_r26_final_compare.png` | 「加法混合 → ACES → CSS 暗角」全链路压缩下，仅改粒子权重函数的色值差异≈0；配色校准必须逐一盘点所有独立写死颜色的层（螺旋高度渐变、XSY 描边、星云底） | 已用（R26 修复轮） | R26 |
"""
D_ANCHOR = "\n## 源码级深读记录"
assert r.count(D_ANCHOR) == 1
r = r.replace(D_ANCHOR, "\n" + D_ROWS + D_ANCHOR, 1)
write("参考资料.md", r)
print("参考资料.md -> D35-D40")

# ---------------- 迭代日志.md ----------------
LOG = """

---

## 治理复盘 · v2.11 规则自迭代（R26–R31 批次收尾）

**本批把进度从 25/100 推到 31/100；最大价值不是新特效，是三次「差点被当成合格」的缺陷被证据拦下。**

1. **配色 A/B 首轮判废**：R26 按 §12 派生 A/B 两方案，只改 `dustColor()` 权重，指标 A `bright% 1.38` / B `meanLuma 7.14` 都在门禁内，但 `_r26_color_compare.png` 三图肉眼几乎无差异。按 §16.4 判「改了但看不见」，追查发现**螺旋主体、XSY 描边各自写死颜色**（顶部实为 (1.0,0.88,0.84) 近白），才把 R26 主线升级为「权重 + 螺旋渐变 + 描边 + 星云底」全局校准；`_r26_final_compare.png` 右图暖粉 / 香槟金层次肉眼可辨，`sat% 27.4→28.6`、`bright% 1.54→1.28`。
2. **FPS 断崖两度证伪**：R26–R30 主线 FPS 记录 55–65，远低于 R21–R25 的 161–164。按 v2.10 不直接砍粒子：`_fps_falsify.json` 同环境复测旧稳定版 `round-25` 仅 63（历史 164）、R30 58、比值 0.92 → **headless 环境级漂移**；`_fps_dpr_recheck.json` 单独复测 540×960@DPR1.75 为 51/60/50（中位 51 ≥ 45），证伪矩阵里 27 为连续 8 上下文累积负载。两处均不开插修轮、不动 R21 动态分辨率。
3. **R29 方案失败 + R30 矩阵发现真缺陷**：R29 羽化声称「更柔」，但 `_r29_edge.json` 高频能量 **+19.15%（全图）/ +20.21%（XSY 区）**，`_r29_edge_zoom.png` 字样更碎更锐 → 判失败；R30 多视口矩阵发现小屏 `meanLuma 19.42~21.66` 远超 §10.4 舒适区（粒子像素尺寸固定，视口越小覆盖率越高）。按 §6 开 **R31 插修轮**：回滚羽化 + 把 `RENDER_DPR` 与 `DPR` 解耦、粒子点尺寸 ∝ `stageH/960`。`_r31_matrix.json` 实测 360×640 `19.42→7.93`（-59.2%）、`21.66→8.35`（-61.4%）、390×844 `13.46→6.51`（-51.6%），跨视口区间 `[6.94,21.66]→[6.51,8.49]` 全入舒适区；`_r31_fix_compare.png` 视觉确认小屏不再过亮、XSY 恢复连贯。

**规则变更（v2.11）**：§2 +3 条（同环境旧稳定版锚点证伪 / 视觉主题轮主观拼图 + 客观高频能量双证据且方向相反即判失败 / 跨视口矩阵以 `meanLuma` 舒适区为门禁并注明采样时刻差异）；§4 +1 条（渲染倍率与粒子倍率解耦）；§5 手法库 +7 条；§6 记 D 组实际 R26–R31 收口、E 组顺延 R32；§7 记 v2.11。

**取证沉淀**：D35（three.js 线性工作流 / ColorManagement）、D36（dusty rose + champagne gold 明度阶梯与伙伴色）、D37（D31 复用与单一改动点）、D38（`gl_PointCoord` 羽化反例，弃用）、D39（跨视口矩阵与采样时刻语义）、D40（配色校准覆盖性）入 `参考资料.md`。

**专项证据**：`_r26_color_compare.png` / `_r26_final_compare.png` / `_r26_r30_compare.png`、`_r29_edge_zoom.png` + `_r29_edge.json`、`_r30_matrix.png` + `_r30_matrix.json`、`_r31_matrix.json` + `_r31_fix_compare.png`、`_fps_falsify.json` / `_fps_dpr_recheck.json`；可回滚分支 `branch-R26-A / B / branch-R28-compact`。全部 `errors=[]`。诊断产物按 §16.4 不入库，结论留在本日志。

**验收**：R26–R31 主线 `FPS 60/63/55/65/59/74`（环境漂移下仍 ≥45）、`over% 0.051–0.071`、峰值 `0.065–0.115`、`meanLuma 6.63–7.50` 全程舒适区；R30 里程碑自动生成；`审阅画廊.html` 覆盖 43 张快照 / 43 行指标。

**技术债更新**：P0 CDN 单点依赖仍按 §14.5 排 H 组；新增 **T6**「高分屏 540×960@DPR1.75 实测 FPS 51，贴近 45 门禁」与 **T7**「Bloom / CSS 暗角跨视口观感待真机确认」，排 E 组回归验证。

**进度**：主线 **31/100**（`r30` / `r31` tag）；下一批 R32 起 E 组深度体验。
"""
append("迭代日志.md", LOG)
print("迭代日志.md -> 治理复盘")

# ---------------- 里程碑复盘-R30.md ----------------
MS = """

---

## R31 插修轮修正（v2.11 补记）

> 本文件由 `run_rounds.py` 在 R30 当时自动生成；以下为批次后视觉深检发现的问题与修复，结论以 `迭代日志.md` 治理复盘为准。

- **发现**：多视口矩阵（4 视口 × 2 DPR）零报错、9:16 全部保持、全部适配视口，但 `meanLuma` 在小视口 `19.42~21.66` 超出 §10.4 舒适区 4–12；R29 羽化使高频能量 `+19.15%`（全图）/ `+20.21%`（XSY 区），字样颗粒化。
- **证伪**：`_fps_falsify.json`（旧稳定版同环境 63 vs 历史 164）/ `_fps_dpr_recheck.json`（540×960@1.75 单独 51/60/50）两度复测，确认 FPS 下滑为 headless 环境级漂移与连续上下文累积负载，**非代码退化**。
- **修复**：R31 插修轮回滚羽化 + 渲染倍率 / 粒子倍率解耦（粒子点尺寸 ∝ `stageH/960`），复用 R21 单一改动点手法。
- **复验**：`_r31_matrix.json` — 跨视口 `meanLuma` 区间由 `[6.94, 21.66]` 收敛到 `[6.51, 8.49]`，全部入舒适区；`fpsMin 45`、零报错、9:16 保持。
- **采样口径**：矩阵截图在 `wait 6000` 后（t≈6s），`_check.py` 静态截图在 `wait + FPS 2s` 后（t≈8s，§2 v2.8），二者只做同口径前后对比，不混进主线曲线。
"""
append("里程碑复盘-R30.md", MS)
print("里程碑复盘-R30.md -> R31 补记")

# ---------------- 回滚手册.md ----------------
RB = """

---

## R26–R31 新增回滚点（v2.11）

- git tag `r30`：D 组 R26–R30 里程碑版（**插修轮之前**，小视口亮度尚未归一化的状态）。
- git tag `r31`：R31 插修轮后的当前主线（**推荐基线**）。
- 文件级：`versions/round-26.html` … `versions/round-31.html`；分支级 `versions/branch-R26-A.html` / `versions/branch-R26-B.html` / `versions/branch-R28-compact.html`。
- 若想恢复 R29 羽化方案（**不推荐**：高频能量 +19%、XSY 颗粒化）：`cp versions/round-29.html pink-particle-tree-3d.html`，复检后再决定。
- 回滚后仍须按 §16.3 跑 `python _check.py <轮次> 6000` 复检并追加「回滚轮」日志。
"""
append("回滚手册.md", RB)
print("回滚手册.md -> r30/r31")
