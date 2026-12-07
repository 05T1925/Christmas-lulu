# -*- coding: utf-8 -*-
"""R72–R140 总控执行器（69 轮，把迭代总目标推进到 140/140）。

治理契约（RULES v2.16 / §16.4 / §16.5 / §16.8 / §16.9）：
  * 每轮真实 patch（唯一锚点） + 真跑 `_check.py` + 零报错/FPS/过曝门禁 + 日志留痕 + 快照
  * **冻结哈希断言**：每轮 patch 前后各算一次 `buildLetters()` / `drawSignature2D()`
    两段冻结区块 SHA256，必须完全一致；任一不一致立即中止整批（§16.9 可执行保证）。
  * 每轮 note 自动追加「字形未变（冻结哈希不变）」声明；XSY 全程保持 R36 方块字。
  * 视觉主题轮：树体 ROI 三件套（TREE_BOX），**不再**用签名区 ROI 判树体（§16.9）。
  * 签名区 ROI 降级为「冻结校验哨兵」，69 轮每轮产出 `_rNN_frozen.json`。
  * 工程/能力轮：真实静态审计；回归/能力轮：真实浏览器矩阵；里程碑/封版轮：真实数据汇总。
  * 每轮门禁后强制调用 `_evidence_lib.on_round()`，note 声称的证据必须真实生成，失败即停。
  * 每 5 轮里程碑；R100 中期封版；R140 终局总复盘与交付封版；批末重建画廊。
"""
import io, json, os, re, shutil, subprocess, sys, statistics
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HTML = ROOT / "pink-particle-tree-3d.html"
DATA = ROOT / "复检数据.jsonl"
LOG = ROOT / "迭代日志.md"
VER = ROOT / "versions"
env = dict(os.environ)
env["PYTHONIOENCODING"] = "utf-8"
PY = sys.executable

import _evidence_lib as EV


def read(p):
    return io.open(str(p), encoding="utf-8").read()


def write(p, s):
    io.open(str(p), "w", encoding="utf-8").write(s)


def append(p, s):
    with io.open(str(p), "a", encoding="utf-8") as f:
        f.write(s)


# ---------------------------------------------------------------- 69 轮定义
# (round, category, theme, patches, note)
# patches: [(old, new)]，old 必须在该轮开始时唯一匹配；严禁触碰两段冻结区块。
ROUNDS = [
    (72, "工程/能力轮", "R71 回退遗留注释一致性修复",
     [("    // R51 · 降级路径同样用书法签名（杜绝方块字回潮）：CDN 全断时 2D canvas 沿贝塞尔\n"
       "    // 铺细粒子，带起粗收细笔锋与唯一花饰；零外部字体依赖，与主线同源手法（D53–D58）。\n"
       "    drawSignature2D(c, w, h, 0.92);",
       "    // R72 · 降级签名与主线同源：CDN 全断时 2D canvas 用 R36 位图采样方块字点阵\n"
       "    // 铺粒子，零外部字体依赖。R71 已回退方块字，本轮修正遗留的书法措辞（取证诚实性）。\n"
       "    drawSignature2D(c, w, h, 0.92);")],
     "R71 精确回退后，降级调用处 L1359–1360 仍写「书法签名 / 贝塞尔 / D53–D58」，"
     "与已改为位图采样方块字的实现不符——属 §16.7 取证诚实性瑕疵。本轮只改这两行注释，"
     "零视觉变化；产出 `_r72_audit.json` 六项真实静态审计（含冻结哈希与 R71 基线一致）。"),

    (73, "视觉主题轮", "星云 fbm 振幅收敛",
     [("for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.0 + vec2(3.1, 7.4); a *= 0.5; }",
       "for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.0 + vec2(3.1, 7.4); a *= 0.48; }")],
     "星云底双层 fbm 的高频层振幅 0.50→0.48，让极淡背景更安静、不抢树身；"
     "风险：星云几乎消失，纯黑底更空。树体 ROI 拼图验证主体未受影响。"),

    (74, "视觉主题轮", "星云成形阈值上移",
     [("float cloud = smoothstep(0.30, 0.72, n1 * 0.65 + n2 * 0.35);",
       "float cloud = smoothstep(0.32, 0.74, n1 * 0.65 + n2 * 0.35);")],
     "配合 R73 收敛，把 smoothstep 成形区间整体上移 0.02，云团面积略减而边界更柔；"
     "守卫「纯黑基调不被抬亮」（D17 亮度预算 ≤0.30 不变）。"),

    (75, "里程碑轮", "R75 里程碑 + 星云径向压边",
     [("float center = 1.0 - smoothstep(0.10, 1.15, length(uv));",
       "float center = 1.0 - smoothstep(0.12, 1.18, length(uv));")],
     "R75 里程碑：星云径向压边 0.10→0.12 / 1.15→1.18，边缘更暗、视线更聚焦树身。"
     "证据由 `_r75_milestone.json` / `里程碑复盘-R75.md` 真实汇总近 10 轮门禁。"),

    (76, "视觉主题轮", "细尘贴图衰减前移",
     [("const TEX_DUST = makeTex([[0, 0.9], [0.18, 0.45], [0.45, 0.07], [1, 0]]);  // 细颗粒，不糊",
       "const TEX_DUST = makeTex([[0, 0.9], [0.16, 0.45], [0.42, 0.07], [1, 0]]);  // 细颗粒，不糊")],
     "细尘贴图 stop 从 0.18/0.45 前移到 0.16/0.42，粒子核更小、尾巴更短，"
     "呼应「细粒子 / 低 alpha」宪法；风险：粒子变暗，树体可读性下降。"),

    (77, "视觉主题轮", "浅粉伙伴色收敛",
     [("const C_LIGHT = [[0.88, 0.65, 0.73], [0.91, 0.71, 0.78]];",
       "const C_LIGHT = [[0.88, 0.64, 0.72], [0.91, 0.70, 0.77]];")],
     "把 18% 浅粉的 G/B 分量各收 0.01，进一步去奶油白、贴回 dusty rose；"
     "主色 C_MAIN 与香槟金权重不动（R26 A 方案胜出结论保持）。"),

    (78, "回归验证轮", "CDN 三级兜底 / 2D 降级签名矩阵",
     [("for (var i = 0; i < 4200; i++) {",
       "for (var i = 0; i < 4300; i++) {")],
     "回归轮（正常路径零视觉变化）：降级 2D 树密粒子 4200→4300，"
     "并真开阻断全部 CDN 的 Edge 会话，验证 `still()` + 方块字签名仍可辨、零 pageerror。"
     "新证据 `_r78_matrix.json`。"),

    (79, "视觉主题轮", "聚合弧线幅度收敛",
     [("p += normalize(aScatter + 0.0001) * arc * 0.6;",
       "p += normalize(aScatter + 0.0001) * arc * 0.55;")],
     "入场「星云→树」的中途外鼓弧线 0.60→0.55，聚合更贴近直线、少一点甩动感；"
     "静态 t≈8s 已聚合完成，主要影响前 4.5s 观感，树体 ROI 验证终态不变形。"),

    (80, "里程碑轮", "R80 里程碑 + 粒子浮动幅度",
     [("p.x += sin(uTime * 0.35 + aPhase) * 0.018 * local;",
       "p.x += sin(uTime * 0.35 + aPhase) * 0.016 * local;")],
     "R80 里程碑：粒子 x 向浮动 0.018→0.016，慢动更克制。与 R79 的弧线收敛配对，"
     "不连续两轮调同一参数（R79 调 arc，R80 调 p.x）。"),

    (81, "视觉主题轮", "树内填充密度微调",
     [("const N = Math.round(3800 * DENSITY);   // R28 密度预算",
       "const N = Math.round(3700 * DENSITY);   // R28 密度预算")],
     "内部锥形填充 3800→3700，为空心螺旋主体让出一点通透感；"
     "风险：体积感变薄。D68 面积预算思路：只微调常量，不动 DENSITY 阈值（留给 R121）。"),

    (82, "视觉主题轮", "螺旋光带宽度扰动收敛",
     [("const w = 0.9 + Math.random() * 0.22;",
       "const w = 0.9 + Math.random() * 0.20;")],
     "5 圈光带的径向扰动 0.22→0.20，带更细更清晰；保持 TURNS=5 不动（原始规格）。"
     "风险：带太细失去「若有若无」的柔感。"),

    (83, "视觉主题轮", "光带底部玫瑰金收敛",
     [("const cr = 0.90 + topGlow * 0.02 + gold * 0.03;",
       "const cr = 0.90 + topGlow * 0.02 + gold * 0.025;")],
     "底部金色的 R 分量增益 0.03→0.025，让哑光玫瑰金不偏橙、与暖粉过渡更顺；"
     "只动 cr，cg/cb 不动，避免整条带子色偏。"),

    (84, "视觉主题轮", "流动亮珠数量",
     [("const BEAD_N = 26;", "const BEAD_N = 24;")],
     "螺旋流光珠 26→24，减少「串珠感」、更安静；BEAD_N 同时是 R114 分支演练的锚点，"
     "该轮已改为正则取值，不依赖此处的具体数字。"),

    (85, "里程碑轮", "R85 里程碑 + 树顶爱心粒子",
     [("const N = 460;", "const N = 440;")],
     "R85 里程碑：树顶爱心粒子 460→440，呼吸时更轻盈；爱心曲线方程与 halo 不动，"
     "只减采样点数。"),

    (86, "视觉主题轮", "裙摆纵向散落收敛",
     [("const y = TREE.baseY - Math.pow(t, 1.3) * 0.85;",
       "const y = TREE.baseY - Math.pow(t, 1.3) * 0.82;")],
     "裙摆向下散落深度 0.85→0.82，收住底部拖尾，让签名区上方留白更干净；"
     "不触碰签名区块（冻结）。"),

    (87, "视觉主题轮", "地面星尘半径",
     [("const r = Math.sqrt(Math.random()) * 4.4;",
       "const r = Math.sqrt(Math.random()) * 4.3;")],
     "地面星尘半径 4.4→4.3，边缘更贴树底、配合 R86 的裙摆收敛；"
     "fade 公式 `1 - r / 5.2` 保持不变。"),

    (88, "回归验证轮", "跨视口 9:16 归一化矩阵",
     [("const camera = new THREE.PerspectiveCamera(45, 9 / 16, 0.1, 100);",
       "const camera = new THREE.PerspectiveCamera(44, 9 / 16, 0.1, 100);")],
     "回归轮：FOV 45→44（主体略放大一点点），并真跑 360×640 / 390×844 / 540×960 "
     "三视口矩阵，按 stage rect 归一化裁 ROI，验证三视口 luma 极差 ≤6.0。"
     "新证据 `_r88_matrix.json` / `_r88_viewport.png`。"),

    (89, "视觉主题轮", "前景 bokeh 数量",
     [("const N = 60;", "const N = 58;")],
     "前景虚焦光斑 60→58，减少空气感噪点；bokeh 的 alpha 0.015–0.04 区间不动（留给 R90）。"),

    (90, "里程碑轮", "R90 里程碑 + bokeh alpha 上限",
     [("alpha.push(rand(0.015, 0.04));", "alpha.push(rand(0.015, 0.038));")],
     "R90 里程碑：bokeh alpha 上限 0.04→0.038，进一步压住「近处一片白雾」的风险；"
     "与 R89 的数量收敛配对但非同一参数。"),

    (91, "视觉主题轮", "雪片下落速度上限",
     [("speed.push(rand(0.18, 0.5));", "speed.push(rand(0.18, 0.48));")],
     "雪速上限 0.50→0.48，慢一点更安静；D65「出屏重生重随机」的既有结构不动。"),

    (92, "视觉主题轮", "雪片摇摆频率",
     [("float sway = sin(uTime * (0.5 + aPhase) + aPhase * 30.0);",
       "float sway = sin(uTime * (0.48 + aPhase) + aPhase * 30.0);")],
     "雪摇摆基频 0.50→0.48，与 R91 的降速同向但不同参数；"
     "风险：摇摆变钝、失去「飘」的感觉。"),

    (93, "视觉主题轮", "D68 双频慢阵风（雪的季相）",
     [("          p.x += sway * (0.6 - aSpeed * 0.5);\n"
       "          p.z += cos(uTime * (0.4 + aPhase * 0.8) + aPhase * 18.0) * 0.35;",
       "          // R93 · D68 双频慢阵风：7s / 18s 两个慢周期叠加，风不突变。\n"
       "          float gust = sin(uTime / 7.0) * 0.05 + sin(uTime / 18.0) * 0.03;\n"
       "          p.x += sway * (0.6 - aSpeed * 0.5) + gust * (0.6 + aPhase);\n"
       "          p.z += cos(uTime * (0.4 + aPhase * 0.8) + aPhase * 18.0) * 0.35;")],
     "借鉴 D68 `nordicsnow` 的 `windGust = baseWind + sin(t/7000)*0.05 + sin(t/18000)*0.03`："
     "在雪 shader 内加 7s / 18s 双频阵风，幅度 0.05 / 0.03，按 aPhase 分粒错开，"
     "风缓慢起伏而非恒定或突变。**只改雪 shader，不碰任何字体区块**；"
     "风险：阵风让雪片横向漂移过大。"),

    (94, "回归验证轮", "DPR 1 / 1.75 / 2 矩阵回归",
     [("          vFade = clamp((-mv.z - 6.0) / 14.0, 0.0, 1.0);",
       "          vFade = clamp((-mv.z - 6.2) / 14.0, 0.0, 1.0);")],
     "回归轮：雪的远处淡出起点 6.0→6.2，并真跑 DPR 1 / 1.75 / 2 三档会话，"
     "按物理像素 `crop_stage(..., dpr)` 裁 ROI（R70 §16.7 口径修正），"
     "验证三档 luma 极差 ≤8.0。新证据 `_r94_matrix.json`。"),

    (95, "里程碑轮", "R95 里程碑 + 流星周期",
     [("float cycle = 13.0;", "float cycle = 14.0;")],
     "R95 里程碑：偶发流星周期 13s→14s，更难得、更安静（D18「常驻会破坏慢静基调」）；"
     "两组方向 / 相位错开的结构不动。"),

    (96, "视觉主题轮", "上行点亮波带宽",
     [("float band = exp(-d * d * 110.0);", "float band = exp(-d * d * 105.0);")],
     "螺旋上行波的 Gaussian 带宽 110→105，扫光带略宽、过渡更柔；"
     "7s 节拍（与 CFG.beatPeriod 同源）不动，避免打断 R20 的叙事同步。"),

    (97, "视觉主题轮", "地面光池涟漪半径",
     [("float r = 0.35 + cyc * 3.3 + aJit * 0.12;",
       "float r = 0.35 + cyc * 3.2 + aJit * 0.11;")],
     "地面涟漪最大半径增益 3.3→3.2、抖动 0.12→0.11，柔环更规整；"
     "与上行波同源的 `fract(waveCyc - 0.85)` 节拍不动。"),

    (98, "视觉主题轮", "环绕轨道尘环半径",
     [("const rr = Math.sqrt(0.62 * Math.pow(Math.random(), 1.5) + 0.38) * 2.10;",
       "const rr = Math.sqrt(0.62 * Math.pow(Math.random(), 1.5) + 0.38) * 2.08;")],
     "轨道尘环外半径 2.10→2.08，收一点体积感、不与裙摆抢空间；"
     "sqrt 混合采样（D19 避免内密外疏）的结构不动。"),

    (99, "工程/能力轮", "D67 参数范围校验落地",
     [("const rand = (a, b) => a + Math.random() * (b - a);",
       "  // R99 · D67 参数范围校验：入参须 a<=b，反向区间直接抛错（开发期可诊断）。\n"
       "  const rand = (a, b) => { if (a > b) throw new RangeError('rand: a>b'); return a + Math.random() * (b - a); };")],
     "工程轮（正常路径零视觉变化）：借鉴 D67 `isNumberInRange` / `RangeError`，"
     "给全局 `rand()` 加入参守卫。真实静态审计预先扫描 59 处 `rand(a,b)` 调用确认无反向区间，"
     "故守卫不会触发；`_r99_audit.json` 同时校验 14 处 smoothstep 边界递增。"),

    (100, "中期封版轮", "R100 中期封版 + 辉光强度收敛",
     [("0.55,   // strength：弱-中，配合细颗粒刚好出柔光",
       "0.54,   // strength：弱-中，配合细颗粒刚好出柔光")],
     "**R100 中期封版**（§6 v2.15 目标扩展）：Bloom strength 0.55→0.54 作中期最后一档收敛。"
     "`_r100_milestone.json` / `里程碑复盘-R100-中期封版.md` 汇总 R71–R100 全部门禁、"
     "冻结哈希、技术债与 R101–R140 路线；执行器另在日志追加中期封版结论。"),

    (101, "视觉主题轮", "L1 触摸涟漪 alpha",
     [("gl_FragColor = vec4(0.95, 0.70, 0.81, t.a * vA * 0.55);",
       "gl_FragColor = vec4(0.95, 0.70, 0.81, t.a * vA * 0.52);")],
     "轻点涟漪的片元 alpha 0.55→0.52，让 L1 反馈更轻、不抢 L3 高潮；"
     "涟漪 1.2s 扩散 / 冷却 250ms 的状态机不动。"),

    (102, "工程/能力轮", "D67 触摸 pointer 超时释放",
     [("  function onDown(e) {\n"
       "    IX.downX = e.clientX; IX.downY = e.clientY; IX.downT = performance.now();\n"
       "    IX.moved = false; IX.holding = true; IX.holdFired = false;\n"
       "  }",
       "  // R102 · D67：触摸设备 pointerup 不可靠，非 mouse 指针用短超时主动释放 holding，\n"
       "  // 避免「幽灵手势」让互动状态永久悬挂（与 R35 visibilitychange 清理同源）。\n"
       "  let pointerIdleTimeout = null;\n"
       "  function releasePointerIdle() {\n"
       "    if (pointerIdleTimeout) { clearTimeout(pointerIdleTimeout); pointerIdleTimeout = null; }\n"
       "  }\n"
       "  function onDown(e) {\n"
       "    releasePointerIdle();\n"
       "    IX.downX = e.clientX; IX.downY = e.clientY; IX.downT = performance.now();\n"
       "    IX.moved = false; IX.holding = true; IX.holdFired = false;\n"
       "    if (e.pointerType && e.pointerType !== 'mouse') {\n"
       "      pointerIdleTimeout = setTimeout(function () {\n"
       "        IX.holding = false; pointerIdleTimeout = null;\n"
       "      }, 1200);\n"
       "    }\n"
       "  }"),
      ("  function onUp(e) {\n    IX.holding = false;",
       "  function onUp(e) {\n    releasePointerIdle();\n    IX.holding = false;"),
      ("  canvas.addEventListener('pointercancel', function () {\n    IX.holding = false;",
       "  canvas.addEventListener('pointercancel', function () {\n    releasePointerIdle();\n    IX.holding = false;")],
     "工程轮（鼠标路径零视觉变化）：借鉴 D67 `pointerIdleTimeout` —— 触摸设备 `pointerup` "
     "不总派发，非 mouse 指针按下 1.2s 后主动清 `IX.holding`，并在 onUp / pointercancel "
     "统一 `releasePointerIdle()`。不新增任何 UI / 文字。`_r102_audit.json` 四项真实静态审计。"),

    (103, "视觉主题轮", "L3 绽放上升曲线",
     [("float rise = uBloom * (1.1 + s * 2.2);", "float rise = uBloom * (1.1 + s * 2.1);")],
     "双击绽放的上升幅度系数 2.2→2.1，峰值亮度更贴「≤常驻主体 1.2 倍」约束（§13.1）；"
     "慢进慢出的 ease 曲线不动。"),

    (104, "回归验证轮", "L4 长按彩蛋互动冒烟",
     [("}, 520);", "}, 500);")],
     "回归轮：长按判定 520ms→500ms，并真开 Edge 会话执行 `hold` 手势，"
     "产出峰值截图并核对零 pageerror / 峰值不过曝。`_r104_matrix.json`。"),

    (105, "里程碑轮", "R105 里程碑 + 指针视差幅度",
     [("const PARALLAX = { baseX: 0, baseY: -0.3, ampX: 0.085, ampY: 0.055 };",
       "const PARALLAX = { baseX: 0, baseY: -0.3, ampX: 0.080, ampY: 0.055 };")],
     "R105 里程碑：视差 ampX 0.085→0.080，低学习成本交互更稳；"
     "低通平滑 + 绝对基准（不累积漂移）的结构不动。"),

    (106, "工程/能力轮", "D68 dt 长帧钳制收紧",
     [("const dt = Math.min(rawDt, 0.05);",
       "const dt = Math.min(rawDt, 0.045);   // R106 · D68 同源：长帧钳制收紧，切页回前台不跳变")],
     "工程轮：借鉴 D68 `dt = Math.min(0.033, …)` 的思路，把本项目 0.05 收到 0.045。"
     "正常 60fps 帧（dt≈0.0167）完全不受影响，只让长帧/切页回前台的跳变更小；"
     "FPS 测量仍用原始 `rawDt`，不受影响。`_r106_audit.json` 校验续帧分支 ≥2 处。"),

    (107, "视觉主题轮", "L4 名字散开回聚强度",
     [("letterMat.uniforms.uGather.value *= (1 - k * 0.82);",
       "letterMat.uniforms.uGather.value *= (1 - k * 0.80);")],
     "L4 长按彩蛋的聚合度压低系数 0.82→0.80，散开略轻、回聚更稳。"
     "**仅改交互动态系数，未改字形 / 未改 buildLetters 区块**（§16.8 允许的不改字形优化）。"),

    (108, "回归验证轮", "减弱动效 + 15s 长挂机",
     [("uContrast:   { value: 1.06 },", "uContrast:   { value: 1.05 },")],
     "回归轮：终端 ACES 对比 1.06→1.05，并真跑 `prefers-reduced-motion` 静态代表帧 + "
     "15s 长挂机，验证冻结演进下签名已落款、树已聚合、零 pageerror。"
     "新证据 `_r108_matrix.json`。"),

    (109, "工程/能力轮", "互动状态机冷却 / 滞环审计",
     [("if (now - IX.coolRipple < 260 || bloomGroup.visible) return;  // R24 L1 独立冷却 + 高潮期状态互斥",
       "if (now - IX.coolRipple < 250 || bloomGroup.visible) return;  // R24 L1 独立冷却 + 高潮期状态互斥（R109 收紧）")],
     "工程轮（零视觉变化）：L1 冷却 260→250ms，并产出 `_r109_audit.json` 逐条静态核对"
     "三级独立冷却、L3 冷却、L4 冷却与高潮期状态互斥（R24 + D64 续帧哲学）。"),

    (110, "里程碑轮", "R110 里程碑 + L3 冷却",
     [("if (now - IX.coolBloom < 1600) return;   // R24 L3 独立冷却，防三连击两次高潮",
       "if (now - IX.coolBloom < 1500) return;   // R24 L3 独立冷却，防三连击两次高潮")],
     "R110 里程碑：L3 冷却 1600→1500ms；与 R109 的 L1 冷却属不同参数、且不相邻同参微调。"),

    (111, "视觉主题轮", "深夜→微光色温乘子",
     [("vec3 temp = mix(vec3(0.945, 0.980, 1.065), vec3(1.065, 1.000, 0.935), uWarm);",
       "vec3 temp = mix(vec3(0.948, 0.980, 1.060), vec3(1.060, 1.000, 0.940), uWarm);")],
     "120s 极慢色温循环的两端乘子各收 0.005，冷端不泛蓝、暖端不泛橙，"
     "乘子仍紧贴 1.0 且 `max(col,0)` 保证纯黑底不被抬亮（R23 约束）。"),

    (112, "回归验证轮", "视口 × DPR 联合一致性矩阵",
     [("camera.position.set(0, 0.4, 10.5);", "camera.position.set(0, 0.4, 10.4);")],
     "回归轮：相机 z 10.5→10.4（主体极轻微放大），并真跑 360×640 / 390×844 / 540×960 "
     "三视口联合矩阵，验证 R31 `RENDER_DPR/DPR` 解耦在小屏 + 高 DPR 下粒子占屏比例恒定。"
     "`_r112_matrix.json` / `_r112_viewport.png`。"),

    (113, "工程/能力轮", "D68 横竖屏切换重算舞台",
     [("  if (window.visualViewport) window.visualViewport.addEventListener('resize', layout);   // R33 微信 WebView 地址栏伸缩时同步重算 9:16",
       "  if (window.visualViewport) window.visualViewport.addEventListener('resize', layout);   // R33 微信 WebView 地址栏伸缩时同步重算 9:16\n"
       "  window.addEventListener('orientationchange', layout);   // R113 · D68 同源：横竖屏切换后重算舞台")],
     "工程轮：借鉴 D68 `ResizeObserver(() => { resize(); seed(); })` 的「视口变化后重算」思路，"
     "补 `orientationchange → layout()`。正常竖屏零视觉变化。"
     "`_r113_audit.json` 核验 dvh / viewport-fit / overscroll / visualViewport / orientationchange 五件套。"),

    (114, "回归验证轮", "§12 分支派生 / 独立复检 / 回滚演练",
     [("orbitRing.rotation.x = 0.26;", "orbitRing.rotation.x = 0.25;")],
     "回归轮：轨道环倾角 0.26→0.25，并做 §12 分支演练——从当前主线派生一个只改 BEAD_N 的"
     "分支 HTML，用 `_check.py --html --tag` **独立复检**，同时断言分支的冻结哈希与主线一致，"
     "最后核验快照可一键回滚。新证据 `_r114_matrix.json`。"),

    (115, "里程碑轮", "R115 里程碑 + 轨道环高度",
     [("orbitRing.position.y = -1.15;", "orbitRing.position.y = -1.13;")],
     "R115 里程碑：轨道环 y −1.15→−1.13，环与裙摆略拉开；独立公转（不随 world 自转）结构不动。"),

    (116, "视觉主题轮", "OrbitControls 最近距离",
     [("controls.minDistance = 6;", "controls.minDistance = 6.2;")],
     "环绕最近距离 6→6.2，避免用户双指放大贴到粒子里看到「大圆点」；"
     "低学习成本交互仍是拖拽即转，无 UI / 文字。"),

    (117, "回归验证轮", "离线降级方块字签名二次复检",
     [("drawSignature2D(c, w, h, 0.92);", "drawSignature2D(c, w, h, 0.90);")],
     "回归轮：降级签名亮度系数 0.92→0.90，并再次真开阻断 CDN 会话，"
     "验证方块字签名仍可辨（luma≥8 / p95≤220）、零 pageerror。"
     "**改的是调用处参数，不是 drawSignature2D 冻结区块**。`_r117_matrix.json`。"),

    (118, "工程/能力轮", "离线零依赖审计",
     [("var timer = setTimeout(function () { s.remove(); loadSeq(urls, i + 1, done); }, 4000);",
       "var timer = setTimeout(function () { s.remove(); loadSeq(urls, i + 1, done); }, 3800);   // R118 · 兜底等待略收紧，仍留 3.8s 给慢网")],
     "工程轮：unpkg 串行补载的单模块超时 4000→3800ms，正常路径（主 CDN 可用）零变化。"
     "`_r118_audit.json` 真实清点 10 个 three r128 CDN、零字体文件 / 零图片 / 零 SDF 运行库，"
     "并确认 unpkg 备源与 `still()` 降级入口仍在。"),

    (119, "视觉主题轮", "电影感暗角收敛",
     [("background: radial-gradient(ellipse at 50% 44%, rgba(0,0,0,0) 46%, rgba(0,0,0,0.75) 100%);",
       "background: radial-gradient(ellipse at 50% 44%, rgba(0,0,0,0) 48%, rgba(0,0,0,0.72) 100%);")],
     "CSS 暗角透明区 46%→48%、边缘压暗 0.75→0.72，视线更聚焦树身又不过度压黑四角；"
     "纯黑底与 9:16 居中布局不动。"),

    (120, "里程碑轮", "R120 里程碑 + 阻尼系数",
     [("controls.dampingFactor = 0.06;", "controls.dampingFactor = 0.055;")],
     "R120 里程碑：OrbitControls 阻尼 0.06→0.055，拖拽停手后余韵略长、更柔；"
     "与 R116 的最近距离属不同参数。"),

    (121, "视觉主题轮", "D68 面积粒子预算阈值",
     [("DENSITY = (stageW * stageH * devDpr * devDpr > 1200000) ? 0.82 : 1.0;",
       "DENSITY = (stageW * stageH * devDpr * devDpr > 1250000) ? 0.80 : 1.0;")],
     "借鉴 D68 `target = floor((w*h)/8000 * intensity)`：把 R28 的面积阈值 1.20e6→1.25e6、"
     "低档密度 0.82→0.80，让高端机少降一档、低端机更省。"
     "540×960 × DPR1.75² ≈ 1.59e6 仍走 0.80 档，静态截图口径一致，可比对。"),

    (122, "回归验证轮", "20s 长时观看疲劳 / 亮度漂移",
     [("uExposure:   { value: 0.98 },   // R5 亮度回升至舒适区",
       "uExposure:   { value: 0.97 },   // R5 亮度回升至舒适区")],
     "回归轮：终端曝光 0.98→0.97，并真开 Edge 会话跑 20s 长挂机，"
     "比较 t0 / t20 的 meanLuma 漂移 ≤5.0、零 pageerror，验证长时观看不漂移、不累积过曝。"
     "`_r122_matrix.json`。"),

    (123, "回归验证轮", "首屏 3 秒聚合序列（6 帧）",
     [("spin: 0.12, orbit: 0.045, gatherDur: 4.5,",
       "spin: 0.115, orbit: 0.045, gatherDur: 4.2,")],
     "回归轮：自转 0.12→0.115、聚合时长 4.5→4.2s，让「星云→树」更早成形；"
     "`signDelay / signDur` 保持不动（避开签名时序）。真开会话采 6 帧序列，"
     "产出树体局部 luma 曲线 `_r123_matrix.json`，验证节律可捕获且零 pageerror。"),

    (124, "视觉主题轮", "Lub-Dub 心跳次峰权重",
     [("const dub = Math.max(0, 1 - Math.abs(cyc - 0.30) / 0.10) * 0.6;",
       "const dub = Math.max(0, 1 - Math.abs(cyc - 0.30) / 0.10) * 0.58;")],
     "复合节律的第二峰权重 0.60→0.58，心跳两下后长休息更明显、少一点机械对称；"
     "7s 节拍与 14s 慢呼吸耦合结构不动。"),

    (125, "里程碑轮", "R125 里程碑 + 呼吸配比",
     [("const breath = 0.16 + beat * 0.68 + slow * 0.16;",
       "const breath = 0.16 + beat * 0.66 + slow * 0.18;")],
     "R125 里程碑：心跳项 0.68→0.66、慢呼吸项 0.16→0.18，整体幅度守恒、"
     "把一点权重从「跳」挪给「呼吸」，更安静。"),

    (126, "工程/能力轮", "性能档位状态机审计",
     [("const SCALE_STEPS = [1.0, 0.85, 0.70, 0.55];",
       "const SCALE_STEPS = [1.0, 0.85, 0.70, 0.55];   // R126 · 档位复核：四档覆盖 1.0→0.55，最低档仍可辨（D31）")],
     "工程轮（零视觉变化，仅补注释）：`_r126_audit.json` 真实核验 SCALE_STEPS、"
     "`rawDt<=0.25` 长帧排除、降级无效退回冷却、连续 3 窗升档四处状态机要点（R21 / D31）。"),

    (127, "视觉主题轮", "爱心呼吸幅度",
     [("heartGroup.scale.setScalar((1 + breath * 0.09) * appear);",
       "heartGroup.scale.setScalar((1 + breath * 0.085) * appear);")],
     "树顶爱心呼吸缩放 0.09→0.085，与 R125 的「更安静」同向；"
     "halo opacity 与 `lookAt(camera)` 不动。"),

    (128, "回归验证轮", "多视角 OrbitControls 拖拽",
     [("controls.maxPolarAngle = Math.PI * 0.72;", "controls.maxPolarAngle = Math.PI * 0.71;")],
     "回归轮：最大极角 0.72π→0.71π，收一点俯视角避免看到树底穿帮；"
     "并真开会话做三段拖拽，验证多角度下零 pageerror、画面 luma 不塌陷。"
     "`_r128_matrix.json`。"),

    (129, "工程/能力轮", "粒子预算 / 资源清点",
     [("const N = Math.round(2800 * DENSITY);   // R28 密度预算",
       "const N = Math.round(2750 * DENSITY);   // R28 密度预算")],
     "工程轮：地面星尘 2800→2750，并产出 `_r129_audit.json` 真实统计全部 `const N` 常量、"
     "addGlints / THREE.Points 数量，确认 69 轮微调后粒子总量仍在 15000–26000 预算内、"
     "冻结哈希与 R71 一致。"),

    (130, "里程碑轮", "R130 里程碑 + 光带密度",
     [("const N = Math.round(4600 * DENSITY);   // R28 密度预算",
       "const N = Math.round(4500 * DENSITY);   // R28 密度预算")],
     "R130 里程碑：螺旋光带 4600→4500，为终局收敛再留一点余量；"
     "TURNS=5 与顶部暖白→底部玫瑰金的渐变公式不动。"),

    (131, "视觉主题轮", "Bloom 半径最终收敛",
     [("0.65,   // radius：与参考项目一致的柔光晕",
       "0.63,   // radius：与参考项目一致的柔光晕")],
     "辉光半径 0.65→0.63，柔光晕更贴粒子、少一点「糊成一片」；"
     "与 R100 的 strength 0.54、R137 的 threshold 0.31 组成终局三参数收敛。"),

    (132, "视觉主题轮", "ACES 饱和补偿最终收敛",
     [("uSaturation: { value: 1.12 },", "uSaturation: { value: 1.10 },")],
     "filmic 去饱和的补偿 1.12→1.10，dusty rose 更哑光、不艳；"
     "uExposure 0.97 / uContrast 1.05 已在 R122 / R108 定档，不重复调。"),

    (133, "工程/能力轮", "单文件发布打包注入校验",
     [("<title>Pink Christmas · XSY</title>",
       "<title>Pink Christmas · XSY</title>\n"
       "  <!-- R133 · 单文件发布：零外部字体 / 零图片 / 零 SDF 运行库；内联脚本不含脚本闭合字面量 -->")],
     "工程轮（零视觉变化）：借鉴 D69 `Lwkfall` 的 `lib.includes('</script')` 注入校验，"
     "`_r133_audit.json` 真实核验 `<script` / 闭合标签各 12 个且数量一致、DOCTYPE 与 charset 完整、"
     "零外部字体 / 图片依赖。注释措辞刻意不写入脚本闭合字面量，避免自我破坏 HTML。"),

    (134, "视觉主题轮", "去噪：树内 glints 密度",
     [("addGlints(world, pos, 0.004, [3, 5], [0.15, 0.35]);",
       "addGlints(world, pos, 0.0035, [3, 5], [0.15, 0.35]);")],
     "终局去噪：树内填充的十字星芒抽点率 0.004→0.0035，减少「亮片感」；"
     "爱心 / 光带 / 地面的 glints 不动，保持层次。"),

    (135, "里程碑轮", "R135 里程碑 + 爱心 glints",
     [("addGlints(heartGroup, pos, 0.015, [2.5, 4], [0.15, 0.3]);",
       "addGlints(heartGroup, pos, 0.014, [2.5, 4], [0.15, 0.3]);")],
     "R135 里程碑：爱心专属星芒 0.015→0.014，与 R134 去噪同向但不同层；"
     "不连续两轮调同一参数。"),

    (136, "工程/能力轮", "全路径字体依赖 + 冻结哈希终审",
     [("  // R3 色彩分级：终端 ACES filmic 曲线 + 对比/饱和微调",
       "  // R3 色彩分级：终端 ACES filmic 曲线 + 对比/饱和微调（R136 复核：r128 无 OutputPass，终端分级必需）")],
     "工程轮（零视觉变化，仅补注释）：`_r136_audit.json` 核验主线 `Arial Black` 恰好 3 处"
     "（注释 / 主线声明 / 降级声明）、书法级 `STROKES` 清零、冻结哈希与 R71 基线一致；"
     "历史快照 / 分支按 §12 原样保留，不参与运行时判定。"),

    (137, "回归验证轮", "终局组合矩阵（降级 + 双视口 + L4）",
     [("0.30    // threshold：只有亮点参与",
       "0.31    // threshold：只有亮点参与")],
     "回归轮：Bloom threshold 0.30→0.31（参与辉光的门槛略升），并真开 4 次浏览器会话做"
     "终局组合矩阵：CDN 全断降级、360×640、540×960、L4 长按，全部零 pageerror。"
     "`_r137_matrix.json`。"),

    (138, "工程/能力轮", "审阅画廊重建 + 140 轮口径终检",
     [("const N = 420, H = 13;", "const N = 400, H = 13;   // R138 · 雪片预算复核，长时观看更安静")],
     "工程轮：雪片 420→400（粒子预算复核），并**真实运行** `build_gallery.py` 重建审阅画廊，"
     "`_r138_audit.json` 核验卡片数覆盖已跑轮次、header 为 140 轮口径、"
     "R71+ 标「回归 R36 方块字」。批末 R140 后会再重建一次到终态。"),

    (139, "视觉主题轮", "终局最后一档：深度雾起点",
     [("float fog = 1.0 - smoothstep(7.0, 15.0, -mv.z);",
       "float fog = 1.0 - smoothstep(7.5, 15.0, -mv.z);")],
     "终局最后一档视觉微调：粒子深度衰减起点 7.0→7.5，远侧粒子少压一点暗、"
     "环绕时前后层次更自然；`mix(0.72, 1.0, fog)` 的亮度回升区间不动。"),

    (140, "终局封版轮", "R140 终局总复盘与交付封版",
     [("  // ---------- 动画 ----------",
       "  // ---------- 动画 ----------\n"
       "  // R140 终局封版：R71–R140 字形全程冻结（R36 方块字），本批仅改非字体参数。")],
     "**R140 终局总复盘与交付封版**（§6 v2.15 目标扩展）：仅补一行收口注释，零视觉变化。"
     "`_r140_milestone.json` / `里程碑复盘-R140-终局封版.md` 汇总全量主线、四代字体演进归档、"
     "交付物清单与全部门禁；执行器另在日志追加终局封版结论，批末重建画廊到 140 轮终态。"),
]


# ---------------------------------------------------------------- 单轮执行
def run_round(n, category, theme, patches, note):
    s = read(HTML)
    h_before = EV.frozen_hash(s)
    for k, (old, new) in enumerate(patches):
        c = s.count(old)
        if c != 1:
            raise RuntimeError("R%02d patch %d matched %d times: %r" % (n, k, c, old[:90]))
        s = s.replace(old, new, 1)
    # §16.9：patch 后立刻断言两段冻结区块哈希不变，失败即中止整批
    h_after = EV.frozen_hash(s)
    if h_before != h_after:
        raise RuntimeError("R%02d FROZEN VIOLATION: before=%s after=%s" %
                           (n, h_before, h_after))
    write(HTML, s)
    # 写盘再读一次，确保 CRLF 往返没有改变冻结区块
    if EV.frozen_hash() != h_before:
        raise RuntimeError("R%02d FROZEN VIOLATION after disk write" % n)

    full_note = (note + "\n\n> **字形未变（冻结哈希不变）**：本轮仅改非字体参数；"
                 "`buildLetters()` / `drawSignature2D()` 两段冻结区块 SHA256 与轮前一致，"
                 "见 `_r%02d_frozen.json`（§16.9）。" % n)
    cmd = [PY, "_check.py", str(n), "6000", "note"]
    r = subprocess.run(cmd, input=full_note, text=True, encoding="utf-8",
                       capture_output=True, cwd=str(ROOT), env=env)
    if r.returncode != 0:
        raise RuntimeError("R%02d _check.py failed: %s" % (n, r.stderr[-900:]))
    m = json.loads(r.stdout.strip())
    if m["errors"] or m["fps"] < 45 or m["over%"] >= 0.5:
        raise RuntimeError("R%02d GATE FAIL: %s" % (n, json.dumps(m, ensure_ascii=False)))
    append(LOG, "\n> 轮次类别：**%s** ｜ 主题：%s ｜ 冻结哈希 `%s…` 轮前轮后一致\n" %
           (category, theme, h_before["buildLetters"][:12]))
    ev_files = EV.on_round(n, category, m)
    print("R%03d OK  fps=%-3s luma=%-5s over%%=%-6s  %-28s [证据 %d 份]" %
          (n, m["fps"], m["meanLuma"], m["over%"], theme[:28], len(ev_files)))
    sys.stdout.flush()
    return m


def seal(n, label, text):
    append(LOG, "\n---\n\n### %s · %s\n\n%s\n" % ("R%03d" % n, label, text))


def done_rounds():
    """从 复检数据.jsonl 读取已完成的主线轮次（断点续跑时重建 results）。"""
    if not DATA.exists():
        return {}
    rows = [json.loads(l) for l in io.open(str(DATA), encoding="utf-8") if l.strip()]
    return {r["round"]: r for r in rows
            if not r.get("branch") and 72 <= r.get("round", 0) <= 140}


def main():
    cov = EV.coverage_check()
    print("coverage:", json.dumps(cov, ensure_ascii=False), flush=True)
    assert len(ROUNDS) == 69, "ROUNDS must be 69, got %d" % len(ROUNDS)
    assert [r[0] for r in ROUNDS] == list(range(72, 141)), "round numbers not 72..140"
    h0 = EV.frozen_hash()
    print("frozen baseline:", {k: v[:12] for k, v in h0.items()}, flush=True)

    # 断点续跑：--from N 跳过已完成轮次，results 从 jsonl 重建，保证批末 metrics 仍为全 69 轮
    start = 72
    if "--from" in sys.argv:
        start = int(sys.argv[sys.argv.index("--from") + 1])
    assert 72 <= start <= 140, "--from must be in 72..140"
    results = {k: v for k, v in done_rounds().items() if k < start}
    print("resume from R%03d, preloaded %d round(s)" % (start, len(results)), flush=True)

    for (n, cat, theme, patches, note) in ROUNDS:
        if n < start:
            continue
        results[n] = run_round(n, cat, theme, patches, note)
        if n == 100:
            seal(100, "R100 中期封版结论",
                 "R71–R100 共 30 轮（含 R71 已完成回退）全部真实 patch + 真跑 + 门禁 + 证据留痕；"
                 "XSY 自 R71 起保持 R36 方块字，冻结哈希全程不变。"
                 "中期未覆盖技术债：真机微信 X5 WebView、长时发热降频。后半程 R101–R140 按 §6 I 组继续。")
        if n == 140:
            seal(140, "R140 终局封版结论",
                 "R71–R140 共 70 轮（用户字面「再跑 70 轮到 140」）全部完成；"
                 "R100 中期封版、R140 终局封版各产出独立复盘。"
                 "四代 XSY 方案全部归档可回滚，主线字形为用户指定的 R36 方块字。"
                 "批末重建审阅画廊到 140 轮终态。")

    print("=== 69 ROUNDS DONE ===", flush=True)
    write(ROOT / "_r72_r140_round_metrics.json",
          json.dumps(results, ensure_ascii=False, indent=2))
    subprocess.run([PY, "build_gallery.py"], cwd=str(ROOT), env=env, check=True)
    print("=== GALLERY REBUILT TO R140 ===", flush=True)
    # 终态冻结哈希复核
    assert EV.frozen_hash() == h0, "FINAL FROZEN HASH MISMATCH"
    print("=== FINAL FROZEN HASH OK ===", flush=True)


if __name__ == "__main__":
    main()
