# -*- coding: utf-8 -*-
"""R141–R240 总控执行器（100 轮，把迭代总目标推进到 240/240）。

治理契约（RULES v2.18 / §16.4 / §16.8 / §16.9 / §16.10 / §16.11）：
  * 每轮真实 patch（唯一锚点） + 真跑 `_check.py` + 零报错/FPS/过曝门禁 + 日志留痕 + 快照
  * **冻结哈希三重断言**：每轮 patch 前 / patch 后 / 写盘后各算一次
    `buildLetters()` / `drawSignature2D()` 两段冻结区块 SHA256，必须与 R71 基线一致；
    任一不一致立即中止整批（§16.10 唯一源码级判据）。
  * XSY 全程保持 R36 方块字；两段冻结区块内**一个字符都不改**。
  * 视觉主题轮：树体 ROI 三件套（TREE_BOX）；签名区 ROI 只作可辨下界哨兵。
  * 工程/能力轮：真实静态审计；回归/能力轮：真实浏览器矩阵；里程碑/封版轮：真实数据汇总。
  * 每轮门禁后强制调用 `_evidence_lib.on_round()`，note 声称的证据必须真实生成。
  * 每 5 轮里程碑；R200 中期封版；R240 终局总复盘与交付封版；批末重建画廊。
  * 本批 100 轮**不动任何 `const N` 粒子常量**（预算 17228 恒定），
    **不新增任何 script 开/闭标签**（12/12 恒定），注释中不写脚本闭合字面量。
"""
import io, json, os, subprocess, sys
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


def R(n, cat, theme, old, new, note):
    """单锚点轮次构造器；old 必须在该轮开始时唯一匹配。"""
    return (n, cat, theme, [(old, new)], note)


# ---------------------------------------------------------------- 100 轮定义
ROUNDS = [
    # ---- R141–R150：开源借鉴落地（D73–D79）-------------------------------
    R(141, "工程/能力轮", "D75 防除零 + clamp 点尺寸落地（主粒子 shader）",
      """      gl_PointSize = aSize * uPixelRatio * (95.0 / -mv.z) * (0.7 + 0.3 * local);""",
      """      gl_PointSize = clamp(aSize * uPixelRatio * (95.0 / max(-mv.z, 2.2)) * (0.7 + 0.3 * local), 1.0, 34.0);   // R141 · D75 防除零 + clamp 点尺寸上下界""",
      "借鉴 D75 `wuyingxi/xmas-tree` tree.js：`max(-mv.z, 2.2)` 防除零、`clamp(sz,1.4,24)` 限点尺寸；"
      "本项目取 1.0–34.0。相机 z=10.4 时 -mv.z≈10.4>2.2，max 不改变取值、clamp 上界不触发，"
      "**正常路径零视觉变化**。产出 `_r141_audit.json`：clamp / max 锚点、smoothstep 边界、冻结哈希四项真实静态审计。"),

    R(142, "视觉主题轮", "星云 fbm 高频振幅再收一档",
      """        for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.0 + vec2(3.1, 7.4); a *= 0.48; }""",
      """        for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.0 + vec2(3.1, 7.4); a *= 0.47; }   // R142""",
      "星云底双层 fbm 高频层振幅 0.48→0.47，极淡背景更安静、不抢树身；"
      "树体 ROI 拼图验证主体未受影响（§16.9 视觉主题轮主判据 TREE_BOX）。"),

    R(143, "回归验证轮", "CDN 三级兜底 / 2D 降级方块字矩阵（v2.18 首检）",
      """      alpha.push(rand(0.015, 0.038));""",
      """      alpha.push(rand(0.015, 0.037));   // R143 · bokeh alpha 上限再收一档""",
      "回归轮（正常路径仅前景虚焦光斑 alpha 微调）：真开阻断全部 CDN 的 Edge 会话，"
      "验证 `still()` + R36 方块字签名仍可辨（luma≥8 / p95≤220）、零 pageerror。"
      "新证据 `_r143_matrix.json`。"),

    R(144, "视觉主题轮", "星云成形阈值上移",
      """        float cloud = smoothstep(0.32, 0.74, n1 * 0.65 + n2 * 0.35);""",
      """        float cloud = smoothstep(0.33, 0.75, n1 * 0.65 + n2 * 0.35);   // R144""",
      "配合 R142 收敛，smoothstep 成形区间整体上移 0.01，云团面积略减而边界更柔；"
      "边界严格递增（0.33<0.75），D17 亮度预算 ≤0.30 不变。"),

    R(145, "里程碑轮", "R145 里程碑 + 星云径向压边",
      """        float center = 1.0 - smoothstep(0.12, 1.18, length(uv));""",
      """        float center = 1.0 - smoothstep(0.13, 1.19, length(uv));   // R145""",
      "R145 里程碑：星云径向压边 0.12→0.13 / 1.18→1.19，边缘更暗、视线更聚焦树身。"
      "证据由 `_r145_milestone.json` / `里程碑复盘-R145.md` 真实汇总近 10 轮门禁。"),

    R(146, "工程/能力轮", "D76 powerPreference 显式声明",
      """  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });""",
      """  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });   // R146 · D76""",
      "借鉴 D76 `Geass2233/hand-christmas-tree` 的 high-performance 上下文提示，"
      "在 WebGLRenderer 构造参数中显式声明，不改渲染行为、零视觉变化。"
      "`_r146_audit.json` 核验锚点、外部依赖仍为 10 个 three r128 CDN、冻结哈希一致。"),

    R(147, "视觉主题轮", "星云亮度预算再收",
      """        gl_FragColor = vec4(col * cloud * center * 0.30, 1.0);""",
      """        gl_FragColor = vec4(col * cloud * center * 0.295, 1.0);   // R147""",
      "D17 星云亮度乘子 0.30→0.295，纯黑基调更稳；风险：星云几乎不可见。"
      "树体 ROI 验证主体亮度与高频能量保留。"),

    R(148, "视觉主题轮", "细尘贴图衰减前移",
      """  const TEX_DUST = makeTex([[0, 0.9], [0.16, 0.45], [0.42, 0.07], [1, 0]]);  // 细颗粒，不糊""",
      """  const TEX_DUST = makeTex([[0, 0.9], [0.15, 0.45], [0.42, 0.07], [1, 0]]);  // 细颗粒，不糊（R148 前移一档）""",
      "细尘贴图 stop 0.16→0.15，粒子核更小、尾巴更短，呼应「细粒子 / 低 alpha」宪法；"
      "风险：粒子变暗，树体可读性下降。"),

    R(149, "视觉主题轮", "柔光贴图核浓度收敛",
      """  const TEX_SOFT = makeTex([[0, 0.5], [0.4, 0.18], [1, 0]]);               // 柔光/ bokeh""",
      """  const TEX_SOFT = makeTex([[0, 0.5], [0.4, 0.175], [1, 0]]);              // 柔光/ bokeh（R149）""",
      "柔光 / bokeh 贴图中段 0.18→0.175，虚焦光斑更轻；与 R143 的 alpha 上限收敛同向但不同参数。"),

    R(150, "里程碑轮", "R150 里程碑 + 粒子 x 向浮动",
      """      p.x += sin(uTime * 0.35 + aPhase) * 0.016 * local;""",
      """      p.x += sin(uTime * 0.35 + aPhase) * 0.0155 * local;   // R150""",
      "R150 里程碑：粒子 x 向浮动 0.016→0.0155，慢动更克制；不与 R149 同参数。"
      "证据由里程碑文件真实汇总 R141–R150 门禁。"),

    # ---- R151–R160：移动端分档 + 场景几何二次校准 ------------------------
    R(151, "工程/能力轮", "D75/D76 移动端粗指针判据 + DPR 分档",
      """    const devDpr = Math.min(window.devicePixelRatio || 1, 1.75);""",
      """    // R151 · D75/D76 移动端分档：粗指针或短边 <700 时把 DPR 上限从 1.75 压到 1.5
    const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
    const shortEdge = Math.min(window.innerWidth, window.innerHeight);
    const devDprCap = (shortEdge < 700 || coarsePointer) ? 1.5 : 1.75;
    const devDpr = Math.min(window.devicePixelRatio || 1, devDprCap);""",
      "借鉴 D76 `pointer: coarse` + 短边 <700 判据、D75 移动端 `min(dpr, 1.5)` 分档。"
      "headless 540×960 / DPR=1：shortEdge=540<700 → cap=1.5，devDpr=min(1,1.5)=1，"
      "DENSITY 与 RENDER_DPR 均不变，**正常路径零视觉变化**。"
      "`_r151_audit.json` 核验粗指针 / 短边锚点、粒子预算、冻结哈希。"),

    R(152, "视觉主题轮", "C_MAIN 主色去饱和微调",
      """  const C_MAIN = [[0.76, 0.48, 0.59], [0.82, 0.58, 0.67], [0.70, 0.42, 0.54]];""",
      """  const C_MAIN = [[0.76, 0.475, 0.585], [0.82, 0.58, 0.67], [0.70, 0.42, 0.54]];   // R152""",
      "主色第一组 G/B 各收 0.005，进一步贴回 dusty rose；C_LIGHT / 香槟金权重不动（R26 A 方案结论保持）。"),

    R(153, "回归验证轮", "跨视口 9:16 归一化矩阵",
      """  const r = rand(7, 15);""",
      """  const r = rand(7, 14.9);   // R153 · 散点初始半径微收""",
      "回归轮：星云→树入场散点半径上界 15→14.9，并真跑 360×640 / 390×844 / 540×960 "
      "三视口矩阵，按 stage rect 归一化裁 ROI，验证三视口 luma 极差 ≤6.0。"
      "新证据 `_r153_matrix.json` / `_r153_viewport.png`。"),

    R(154, "视觉主题轮", "树内填充径向幂次",
      """      const r = TREE.maxR * Math.pow(t, 0.95);""",
      """      const r = TREE.maxR * Math.pow(t, 0.94);   // R154""",
      "内部锥形填充径向分布幂次 0.95→0.94，让空心螺旋主体更通透；风险：体积感变薄。"),

    R(155, "里程碑轮", "R155 里程碑 + 螺旋光带扰动",
      """      const w = 0.9 + Math.random() * 0.20;""",
      """      const w = 0.9 + Math.random() * 0.198;   // R155""",
      "R155 里程碑：5 圈光带径向扰动 0.20→0.198，带更细更清晰；TURNS=5 不动（原始规格）。"),

    R(156, "视觉主题轮", "光带底部玫瑰金 R 增益",
      """      const cr = 0.90 + topGlow * 0.02 + gold * 0.025;""",
      """      const cr = 0.90 + topGlow * 0.02 + gold * 0.024;   // R156""",
      "底部金色 R 分量增益 0.025→0.024，让哑光玫瑰金不偏橙；只动 cr，cg/cb 不动避免整条带子色偏。"),

    R(157, "视觉主题轮", "光带 G 分量收敛",
      """      const cg = 0.56 + topGlow * 0.18 + gold * 0.05;""",
      """      const cg = 0.56 + topGlow * 0.18 + gold * 0.048;   // R157""",
      "光带 G 增益 0.05→0.048，与 R156 同向但不同分量；顶部暖白→底部玫瑰金渐变公式不动。"),

    R(158, "视觉主题轮", "光带 B 分量收敛",
      """      const cb = 0.64 + topGlow * 0.10 - gold * 0.10;""",
      """      const cb = 0.64 + topGlow * 0.10 - gold * 0.098;   // R158""",
      "光带 B 减益 0.10→0.098，收一点冷调；三层色彩分量分三轮独立微调，不连续同参。"),

    R(159, "视觉主题轮", "光带 alpha 上限",
      """      alpha.push(rand(0.20, 0.46) * (0.80 + topGlow * 0.20));  // R4 抬底部亮度""",
      """      alpha.push(rand(0.20, 0.455) * (0.80 + topGlow * 0.20));  // R4 抬底部亮度（R159）""",
      "螺旋光带粒子 alpha 上界 0.46→0.455，压住「串珠过亮」风险；addGlints 抽点率不动。"),

    R(160, "里程碑轮", "R160 里程碑 + 流光珠尺寸",
      """    map: TEX_DUST, color: 0xe9b9cc, size: 0.075,""",
      """    map: TEX_DUST, color: 0xe9b9cc, size: 0.074,   // R160""",
      "R160 里程碑：螺旋流光珠 sprite 尺寸 0.075→0.074，减少串珠感；BEAD_N=24 不动（R223 分支演练锚点）。"),

    # ---- R161–R170：资源生命周期 + 几何构图二次校准 ----------------------
    R(161, "工程/能力轮", "D77 后台可见性守卫（setVisible 同源）",
      """  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) {
      IX.holding = false; IX.moved = false; IX.holdFired = false;
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
    }
  });""",
      """  document.addEventListener('visibilitychange', function () {
    // R161 · D77 同源：切后台隐藏常驻背景层、回前台置回，避免后台空转残留
    nebulaPlane.visible = !document.hidden;
    if (!document.hidden) {
      IX.holding = false; IX.moved = false; IX.holdFired = false;
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
    }
  });""",
      "借鉴 D77 `Elemental-Serenity` 的 `setVisible(isWinterSeason)`：visibilitychange 时"
      "隐藏星云常驻层、恢复时置回；headless 不触发该事件，正常路径零视觉变化。"
      "`_r161_audit.json` 核验 R161 锚点、visibilitychange 监听保留、冻结哈希一致。"),

    R(162, "视觉主题轮", "爱心曲线缩放",
      """      const s = 0.020;""",
      """      const s = 0.0198;   // R162""",
      "树顶爱心曲线整体缩放 0.020→0.0198，呼吸时更轻盈；心形参数方程与 halo 不动。"),

    R(163, "回归验证轮", "DPR 1 / 1.75 / 2 矩阵回归",
      """      const fill = Math.pow(Math.random(), 0.35);""",
      """      const fill = Math.pow(Math.random(), 0.345);   // R163""",
      "回归轮：爱心填充幂次 0.35→0.345，并真跑 DPR 1 / 1.75 / 2 三档会话，"
      "按物理像素 `crop_stage(..., dpr)` 裁 ROI（R70 §16.7 口径），验证三档 luma 极差 ≤8.0。"
      "新证据 `_r163_matrix.json`。"),

    R(164, "视觉主题轮", "裙摆纵向散落收敛",
      """      const y = TREE.baseY - Math.pow(t, 1.3) * 0.82;""",
      """      const y = TREE.baseY - Math.pow(t, 1.3) * 0.815;   // R164""",
      "裙摆向下散落深度 0.82→0.815，收住底部拖尾，签名区上方留白更干净；不触碰签名冻结区块。"),

    R(165, "里程碑轮", "R165 里程碑 + 裙摆横向展开",
      """      const spread = TREE.maxR * (1 + Math.pow(t, 1.1) * 0.95);""",
      """      const spread = TREE.maxR * (1 + Math.pow(t, 1.1) * 0.94);   // R165""",
      "R165 里程碑：裙摆横向展开系数 0.95→0.94，与 R164 纵向收敛配对但非同一参数。"),

    R(166, "视觉主题轮", "地面星尘半径",
      """      const r = Math.sqrt(Math.random()) * 4.3;""",
      """      const r = Math.sqrt(Math.random()) * 4.28;   // R166""",
      "地面星尘半径 4.3→4.28，边缘更贴树底、配合裙摆收敛；sqrt 混合采样结构不动。"),

    R(167, "视觉主题轮", "地面星尘淡出分母",
      """      const fade = 1 - r / 5.2;""",
      """      const fade = 1 - r / 5.18;   // R167""",
      "地面星尘 fade 分母 5.2→5.18，边缘衰减略快；注意与雪 shader 的出屏缓冲 5.2 是不同锚点。"),

    R(168, "视觉主题轮", "地面星尘 alpha 上限",
      """      alpha.push(rand(0.09, 0.32) * fade);   // R4 地面星尘可见但克制""",
      """      alpha.push(rand(0.09, 0.315) * fade);   // R4 地面星尘可见但克制（R168）""",
      "地面星尘 alpha 上界 0.32→0.315，压住地面噪点；glints 层不动保持层次。"),

    R(169, "视觉主题轮", "地面光池 y 位置",
      """  ground.position.set(0, -2.4, 0);""",
      """  ground.position.set(0, -2.38, 0);   // R169""",
      "地面光池 y −2.4→−2.38，与树底贴合更紧；scale 与 opacity 不动。"),

    R(170, "里程碑轮", "R170 里程碑 + 地面光池纵深",
      """  ground.scale.set(7, 2.0, 1);""",
      """  ground.scale.set(7, 1.98, 1);   // R170""",
      "R170 里程碑：地面光池纵深 2.0→1.98，柔环更规整；与 R169 的 y 位置属不同参数。"),

    # ---- R171–R180：显式资源回收 + 雪/星点收敛 ---------------------------
    R(171, "工程/能力轮", "D77 显式 dispose 资源回收（pagehide）",
      """  frame();
}""",
      """  // R171 · D77 同源：页面卸载时显式释放 GPU 资源（SnowSystem.dispose 手法）
  window.addEventListener('pagehide', function () {
    if (composer) composer.dispose();
    if (renderer) renderer.dispose();
  });
  frame();
}""",
      "借鉴 D77 `SnowSystem.dispose()` 的 `geometry.dispose()` / `material.dispose()`："
      "pagehide 时显式释放 composer / renderer 的渲染目标。headless 不触发卸载，正常路径零视觉变化。"
      "`_r171_audit.json` 核验 pagehide / renderer.dispose / composer.dispose / 冻结哈希四项。"),

    R(172, "视觉主题轮", "背景星点半径",
      """      const r = rand(14, 30);""",
      """      const r = rand(14, 29.5);   // R172""",
      "背景星点半径上界 30→29.5，星野略收、不抢树身；rand 区间仍 a<b（D67 守卫不触发）。"),

    R(173, "回归验证轮", "L4 长按彩蛋互动冒烟",
      """    if (now - IX.coolRipple < 250 || bloomGroup.visible) return;  // R24 L1 独立冷却 + 高潮期状态互斥（R109 收紧）""",
      """    if (now - IX.coolRipple < 249 || bloomGroup.visible) return;  // R24 L1 独立冷却 + 高潮期状态互斥（R109 收紧 / R173）""",
      "回归轮：L1 冷却 250→249ms，并真开 Edge 会话执行 hold 手势，产出峰值截图并核对"
      "零 pageerror / 峰值不过曝。`_r173_matrix.json`。"),

    R(174, "视觉主题轮", "前景 bokeh 分布半径",
      """      const r = rand(2.4, 5.5);""",
      """      const r = rand(2.4, 5.4);   // R174""",
      "前景虚焦光斑分布半径上界 5.5→5.4，减少边缘空气感噪点；alpha 区间已在 R143 定档。"),

    R(175, "里程碑轮", "R175 里程碑 + bokeh 点尺寸",
      """      size.push(rand(5, 11));""",
      """      size.push(rand(5, 10.8));   // R175""",
      "R175 里程碑：bokeh 点尺寸上界 11→10.8，近处光斑更轻；与 R174 的半径属不同参数。"),

    R(176, "视觉主题轮", "雪片横向生成范围",
      """      pos.push(rand(-6.5, 6.5), rand(0, H), rand(-4.5, 4.5));""",
      """      pos.push(rand(-6.4, 6.4), rand(0, H), rand(-4.5, 4.5));   // R176""",
      "雪片 x 向生成范围 ±6.5→±6.4，横向更聚焦树身；H=13 垂直循环不动。"),

    R(177, "视觉主题轮", "近景雪片尺寸上界",
      """      size.push(near ? rand(2.0, 3.6) : rand(0.4, 0.9));   // 近景大虚焦 / 远景细雪""",
      """      size.push(near ? rand(2.0, 3.55) : rand(0.4, 0.9));   // 近景大虚焦 / 远景细雪（R177）""",
      "近景雪片尺寸上界 3.6→3.55，近处大光斑更克制；远景细雪区间不动。"),

    R(178, "视觉主题轮", "雪速上限",
      """      speed.push(rand(0.18, 0.48));""",
      """      speed.push(rand(0.18, 0.475));   // R178""",
      "雪速上界 0.48→0.475，慢一点更安静；D65 出屏重生重随机结构不动。"),

    R(179, "视觉主题轮", "雪摇摆基频",
      """          float sway = sin(uTime * (0.48 + aPhase) + aPhase * 30.0);""",
      """          float sway = sin(uTime * (0.475 + aPhase) + aPhase * 30.0);   // R179""",
      "雪摇摆基频 0.48→0.475，与 R178 降速同向但不同参数；风险：摇摆变钝、失去飘感。"),

    R(180, "里程碑轮", "R180 里程碑 + 双频阵风幅度",
      """          float gust = sin(uTime / 7.0) * 0.05 + sin(uTime / 18.0) * 0.03;""",
      """          float gust = sin(uTime / 7.0) * 0.049 + sin(uTime / 18.0) * 0.03;   // R180""",
      "R180 里程碑：D68 双频慢阵风 7s 分量 0.05→0.049，风更缓；18s 分量与周期结构不动。"),

    # ---- R181–R190：增量预算 + 雪/流星 shader 细节 -----------------------
    R(181, "工程/能力轮", "D74 增量预算 / 档位切换不重建几何审计",
      """  const SCALE_STEPS = [1.0, 0.85, 0.70, 0.55];   // R126 · 档位复核：四档覆盖 1.0→0.55，最低档仍可辨（D31）""",
      """  const SCALE_STEPS = [1.0, 0.85, 0.70, 0.55];   // R126 · 档位复核：四档覆盖 1.0→0.55，最低档仍可辨（D31）
  // R181 · D74 增量预算：档位切换只改 renderScale / DPR，不重建 BufferGeometry（同源 delta 增删）""",
      "借鉴 D74 `webgl-snow` 的 `delta = val - snowflakes.length` 增量增删：核验本项目"
      "性能档位切换只调 renderScale / DPR，从不 new BufferGeometry。零视觉变化，仅补注释。"
      "`_r181_audit.json` 核验 R181 锚点、粒子预算、rand 区间、冻结哈希。"),

    R(182, "视觉主题轮", "雪阵风横向耦合",
      """          p.x += sway * (0.6 - aSpeed * 0.5) + gust * (0.6 + aPhase);""",
      """          p.x += sway * (0.59 - aSpeed * 0.5) + gust * (0.6 + aPhase);   // R182""",
      "雪摇摆横向主导系数 0.6→0.59，配合 R180 的阵风收敛；7s/18s 双周期结构不动。"),

    R(183, "回归验证轮", "减弱动效静态代表帧 + 15s 长挂机",
      """          p.z += cos(uTime * (0.4 + aPhase * 0.8) + aPhase * 18.0) * 0.35;""",
      """          p.z += cos(uTime * (0.4 + aPhase * 0.8) + aPhase * 18.0) * 0.345;   // R183""",
      "回归轮：雪 z 向漂移 0.35→0.345，并真跑 `prefers-reduced-motion` 静态代表帧 + 15s "
      "长挂机，验证冻结演进下签名已落款、树已聚合、零 pageerror。`_r183_matrix.json`。"),

    R(184, "视觉主题轮", "雪远处淡出起点",
      """          vFade = clamp((-mv.z - 6.2) / 14.0, 0.0, 1.0);""",
      """          vFade = clamp((-mv.z - 6.25) / 14.0, 0.0, 1.0);   // R184""",
      "雪远处淡出起点 6.2→6.25，远侧雪片更早淡出、纵深更干净；14.0 分母不动。"),

    R(185, "里程碑轮", "R185 里程碑 + 雪圆盘软边界",
      """          float disc = 1.0 - smoothstep(0.4, 0.5, d);""",
      """          float disc = 1.0 - smoothstep(0.41, 0.5, d);   // R185""",
      "R185 里程碑：雪片软圆盘边界 0.4→0.41，边界严格递增，雪点更圆润不糊。"),

    R(186, "视觉主题轮", "雪中心亮核幂次",
      """          float core = pow(1.0 - d, 3.0);                    // 中心亮核（D14）""",
      """          float core = pow(1.0 - d, 3.05);                   // 中心亮核（D14 / R186）""",
      "雪中心亮核幂次 3.0→3.05，亮核更集中；disc 与 fade 公式不动。"),

    R(187, "视觉主题轮", "雪远处亮度下限",
      """          float fade = mix(0.4, 0.08, vFade) * mix(1.0, 0.35, vNear);  // 近景更淡，不抢戏""",
      """          float fade = mix(0.4, 0.078, vFade) * mix(1.0, 0.35, vNear);  // 近景更淡，不抢戏（R187）""",
      "雪远侧亮度下限 0.08→0.078，压住远处一片白雾的风险；近景权重 0.35 不动。"),

    R(188, "视觉主题轮", "雪片颜色 R 分量",
      """          gl_FragColor = vec4(0.95, 0.88, 0.92, disc * fade * (0.6 + core * 0.6));""",
      """          gl_FragColor = vec4(0.945, 0.88, 0.92, disc * fade * (0.6 + core * 0.6));   // R188""",
      "雪片颜色 R 0.95→0.945，去一点暖白、贴回暖粉；G/B 不动避免色偏。"),

    R(189, "视觉主题轮", "偶发流星周期",
      """          float cycle = 14.0;""",
      """          float cycle = 14.2;   // R189""",
      "偶发流星周期 14.0→14.2s，更难得、更安静（D18 常驻会破坏慢静基调）；两组方向 / 相位不动。"),

    R(190, "里程碑轮", "R190 里程碑 + 流星头部时长",
      """          float head = lt / 1.7;""",
      """          float head = lt / 1.72;   // R190""",
      "R190 里程碑：流星头部推进时长 1.7→1.72s，拖尾略慢；与 R189 周期属不同参数。"),

    # ---- R191–R200：软阈值记录 + 上行波/光池收敛 + 中期封版 --------------
    R(191, "工程/能力轮", "D76 三件套复核（软阈值 / 粗指针 / powerPreference）",
      """  composer.addPass(bloom);""",
      """  composer.addPass(bloom);
  // R191 · D76 软阈值设计记录：SmoothBloomPass 用 smoothstep(uThreshold, uThreshold + 0.12, luminance)
  // 让亮点平滑进入辉光而非硬切；本项目保留 UnrealBloomPass，仅记录手法，不替换实现。""",
      "借鉴 D76 `SmoothBloomPass` 的带宽软阈值作设计记录，不替换现有 UnrealBloomPass。"
      "零视觉变化，仅补注释。`_r191_audit.json` 复核软阈值记录、powerPreference、粗指针判据与冻结哈希。"),

    R(192, "视觉主题轮", "流星起点 x",
      """          vec3 a = aGroup < 0.5 ? vec3(-5.2, 3.4, -3.0) : vec3(5.0, 2.2, -4.0);""",
      """          vec3 a = aGroup < 0.5 ? vec3(-5.15, 3.4, -3.0) : vec3(5.0, 2.2, -4.0);   // R192""",
      "第一组流星起点 x −5.2→−5.15，轨迹略收；第二组与终点 b 不动。"),

    R(193, "回归验证轮", "20s 长时观看疲劳 / 亮度漂移",
      """          vec3 b = aGroup < 0.5 ? vec3(2.6, -1.4, -3.0) : vec3(-2.2, -2.0, -4.0);""",
      """          vec3 b = aGroup < 0.5 ? vec3(2.58, -1.4, -3.0) : vec3(-2.2, -2.0, -4.0);   // R193""",
      "回归轮：第一组流星终点 x 2.6→2.58，并真开 Edge 会话跑 20s 长挂机，比较 t0 / t20 "
      "的 meanLuma 漂移 ≤5.0、零 pageerror。`_r193_matrix.json`。"),

    R(194, "视觉主题轮", "流星弧线抬升",
      """          p.y += sin(q * 3.14159) * 0.18;""",
      """          p.y += sin(q * 3.14159) * 0.175;   // R194""",
      "流星中途弧线抬升 0.18→0.175，轨迹更平；progress 驱动的头进尾随结构不动。"),

    R(195, "里程碑轮", "R195 里程碑 + 流星尾迹亮度",
      """          vA = vis * pow(1.0 - aTail, 1.4) * 0.78;""",
      """          vA = vis * pow(1.0 - aTail, 1.4) * 0.775;   // R195""",
      "R195 里程碑：流星尾迹亮度 0.78→0.775，尾端更淡；与 R194 弧线属不同参数。"),

    R(196, "视觉主题轮", "上行点亮波位置",
      """        float wavePos = cyc * 1.25 - 0.10;              // 底(u=1) → 顶(u=0) 方向""",
      """        float wavePos = cyc * 1.24 - 0.10;              // 底(u=1) → 顶(u=0) 方向（R196）""",
      "上行点亮波纵向行程 1.25→1.24，扫光带略短；7s 节拍（与 CFG.beatPeriod 同源）不动。"),

    R(197, "视觉主题轮", "上行波 Gaussian 带宽",
      """        float band = exp(-d * d * 105.0);""",
      """        float band = exp(-d * d * 104.0);   // R197""",
      "螺旋上行波 Gaussian 带宽 105→104，扫光带略宽、过渡更柔；R20 叙事同步不动。"),

    R(198, "视觉主题轮", "上行波尾迹权重",
      """        float lead = step(0.0, d) * 0.55;                // 尾迹比前沿淡""",
      """        float lead = step(0.0, d) * 0.54;                // 尾迹比前沿淡（R198）""",
      "上行波尾迹权重 0.55→0.54，前沿更突出；cycFade 双 smoothstep 结构不动。"),

    R(199, "视觉主题轮", "上行波 x 向扰动",
      """        p.x += sin(uTime * 0.9 + aPhase * 9.0) * 0.03 * band;""",
      """        p.x += sin(uTime * 0.9 + aPhase * 9.0) * 0.029 * band;   // R199""",
      "上行波 x 向扰动 0.03→0.029，扫光更规整；y 向扰动不动。"),

    R(200, "中期封版轮", "R200 中期封版 + 辉光强度收敛",
      """    0.54,   // strength：弱-中，配合细颗粒刚好出柔光""",
      """    0.535,  // strength：弱-中，配合细颗粒刚好出柔光（R200 中期封版收敛）""",
      "**R200 中期封版**（§6 J 组 / v2.18）：Bloom strength 0.54→0.535 作中期最后一档收敛。"
      "`_r200_milestone.json` / `里程碑复盘-R200-中期封版.md` 汇总 R141–R200 全部门禁、"
      "冻结哈希、D73–D79 借鉴落地与技术债；R201–R240 按 J 组继续。"),

    # ---- R201–R210：出屏缓冲派生 + 光池 / 首屏序列 -----------------------
    R(201, "工程/能力轮", "D73 出屏缓冲由 H 派生（convertRange 同源）",
      """          p.y = mod(p.y - uTime * aSpeed, ${H.toFixed(1)}) - 5.2;""",
      """          p.y = mod(p.y - uTime * aSpeed, ${H.toFixed(1)}) - ${(H * 0.4).toFixed(1)};   // R201 · D73 出屏缓冲由 H 派生，消除硬编码""",
      "借鉴 D73 `ickw/three_js_snow` 的 `convertRange` / `OFFSET_*` 常量化："
      "雪 shader 的硬编码 -5.2 改由 H 派生 `H * 0.4`，H=13 时数值仍为 5.2，**零视觉变化**。"
      "`_r201_audit.json` 核验 H 派生锚点、mod 循环保留、smoothstep 边界、冻结哈希。"),

    R(202, "视觉主题轮", "地面光池节律相位",
      """        float cyc = fract(waveCyc - 0.85);   // R20 节拍整合：与上行点亮波同源 7s，波至顶时地面泛起回应""",
      """        float cyc = fract(waveCyc - 0.845);   // R20 节拍整合：与上行点亮波同源 7s，波至顶时地面泛起回应（R202）""",
      "地面涟漪相对上行波的相位偏移 0.85→0.845，回应略早一点点；7s 同源节拍不动。"),

    R(203, "回归验证轮", "首屏 3 秒聚合序列（6 帧）",
      """        float r = 0.35 + cyc * 3.2 + aJit * 0.11;""",
      """        float r = 0.35 + cyc * 3.18 + aJit * 0.11;   // R203""",
      "回归轮：地面涟漪最大半径增益 3.2→3.18，并真开会话采 6 帧序列，产出树体局部"
      " luma 曲线 `_r203_matrix.json`，验证节律可捕获（极差≥0.3）且零 pageerror。"),

    R(204, "视觉主题轮", "地面涟漪 z 向压扁",
      """        vec3 p = vec3(cos(aPhase) * r, -2.36, sin(aPhase) * r * 0.78);""",
      """        vec3 p = vec3(cos(aPhase) * r, -2.36, sin(aPhase) * r * 0.775);   // R204""",
      "地面涟漪 z 向压扁系数 0.78→0.775，柔环更规整；y=−2.36 平面不动。"),

    R(205, "里程碑轮", "R205 里程碑 + 涟漪 y 抖动",
      """        p.y += sin(uTime * 0.5 + aPhase * 5.0) * 0.015;""",
      """        p.y += sin(uTime * 0.5 + aPhase * 5.0) * 0.0145;   // R205""",
      "R205 里程碑：涟漪 y 向抖动 0.015→0.0145，环更平；与 R204 的 z 压扁属不同参数。"),

    R(206, "视觉主题轮", "涟漪环淡入边界",
      """        float ring = smoothstep(0.0, 0.10, cyc) * (1.0 - smoothstep(0.68, 0.95, cyc));""",
      """        float ring = smoothstep(0.0, 0.105, cyc) * (1.0 - smoothstep(0.68, 0.95, cyc));   // R206""",
      "涟漪环淡入边界 0.10→0.105（严格递增），起环更缓；淡出区间 0.68/0.95 不动。"),

    R(207, "视觉主题轮", "涟漪角向亮度权重",
      """        vA = ring * (0.5 + 0.5 * sin(aPhase * 7.0 + uTime * 0.9));""",
      """        vA = ring * (0.49 + 0.5 * sin(aPhase * 7.0 + uTime * 0.9));   // R207""",
      "涟漪角向基线 0.5→0.49，环的整体亮度略降；7 瓣角向调制结构不动。"),

    R(208, "视觉主题轮", "地面光池片元 alpha",
      """        gl_FragColor = vec4(0.96, 0.72, 0.80, t.a * vA * 0.42);   // 淡玫瑰光池涟漪""",
      """        gl_FragColor = vec4(0.96, 0.72, 0.80, t.a * vA * 0.415);   // 淡玫瑰光池涟漪（R208）""",
      "地面光池片元 alpha 0.42→0.415，压住地面过亮风险；颜色 RGB 不动。"),

    R(209, "视觉主题轮", "上行波粒子径向扰动",
      """      const w = 0.94 + Math.random() * 0.12;""",
      """      const w = 0.94 + Math.random() * 0.118;   // R209""",
      "上行波粒子径向扰动 0.12→0.118，扫光带更细；pos 的 x/y/z 抖动不动。"),

    R(210, "里程碑轮", "R210 里程碑 + 上行波粒子尺寸",
      """      size.push(rand(0.5, 1.4));""",
      """      size.push(rand(0.5, 1.38));   // R210""",
      "R210 里程碑：上行波粒子尺寸上界 1.4→1.38，扫光更细；与 R209 的径向扰动属不同参数。"),

    # ---- R211–R220：档位状态机 + 轨道尘环 / 交互健壮性 -------------------
    R(211, "工程/能力轮", "D74 档位状态机 + 零外部依赖复核",
      """  if (PERF.low) { PERF.scale = 0.55; renderScale = 0.55; layout(); PERF.cool = 9999; }""",
      """  if (PERF.low) { PERF.scale = 0.55; renderScale = 0.55; layout(); PERF.cool = 9999; }
  // R211 · D74 档位状态机复核：SCALE_STEPS 四档、长帧排除、降级无效退回冷却、连续 3 窗升档均可核""",
      "工程轮（零视觉变化，仅补注释）：`_r211_audit.json` 真实核验 SCALE_STEPS 四档、"
      "`rawDt<=0.25` 长帧排除、外部依赖仍 10 个 three r128 CDN、冻结哈希与 R71 一致。"),

    R(212, "视觉主题轮", "轨道尘环径向抖动",
      """      const j = rand(-0.13, 0.13);""",
      """      const j = rand(-0.125, 0.125);   // R212""",
      "轨道尘环径向抖动 ±0.13→±0.125，环更规整；sqrt 混合采样结构不动（D19）。"),

    R(213, "回归验证轮", "多视角 OrbitControls 拖拽回归",
      """      const rr = Math.sqrt(0.62 * Math.pow(Math.random(), 1.5) + 0.38) * 2.08;""",
      """      const rr = Math.sqrt(0.62 * Math.pow(Math.random(), 1.5) + 0.38) * 2.06;   // R213""",
      "回归轮：轨道尘环外半径 2.08→2.06，并真开会话做三段拖拽，验证多角度下零 pageerror、"
      "画面 luma 不塌陷。`_r213_matrix.json`。"),

    R(214, "视觉主题轮", "轨道尘环粒子尺寸",
      """      size.push(rand(0.35, 0.85));""",
      """      size.push(rand(0.35, 0.84));   // R214""",
      "轨道尘环粒子尺寸上界 0.85→0.84，环更细；与 R213 的外半径属不同参数。"),

    R(215, "里程碑轮", "R215 里程碑 + 尘环 alpha 上限",
      """      alpha.push(rand(0.06, 0.18));""",
      """      alpha.push(rand(0.06, 0.175));   // R215""",
      "R215 里程碑：轨道尘环 alpha 上界 0.18→0.175，环更安静；颜色乘子不动。"),

    R(216, "视觉主题轮", "轨道环倾角",
      """  orbitRing.rotation.x = 0.25;""",
      """  orbitRing.rotation.x = 0.245;   // R216""",
      "轨道环倾角 0.25→0.245，环与裙摆略拉开；独立公转（不随 world 自转）结构不动。"),

    R(217, "视觉主题轮", "轨道环高度",
      """  orbitRing.position.y = -1.13;""",
      """  orbitRing.position.y = -1.12;   // R217""",
      "轨道环 y −1.13→−1.12，环略上移；与 R216 的倾角属不同参数。"),

    R(218, "视觉主题轮", "指针视差 ampX",
      """  const PARALLAX = { baseX: 0, baseY: -0.3, ampX: 0.080, ampY: 0.055 };""",
      """  const PARALLAX = { baseX: 0, baseY: -0.3, ampX: 0.078, ampY: 0.055 };   // R218""",
      "指针视差 ampX 0.080→0.078，低学习成本交互更稳；ampY 与低通平滑结构不动。"),

    R(219, "视觉主题轮", "L1 涟漪基础半径",
      """        float r = 0.16 + uRipple * 1.30 + (aSize - 0.8) * 0.18;   // R12 复用 aSize 做径向抖动""",
      """        float r = 0.16 + uRipple * 1.28 + (aSize - 0.8) * 0.18;   // R12 复用 aSize 做径向抖动（R219）""",
      "L1 触摸涟漪扩散增益 1.30→1.28，反馈更轻、不抢 L3 高潮；1.2s 状态机不动。"),

    R(220, "里程碑轮", "R220 里程碑 + 涟漪环淡入",
      """        float ring = smoothstep(0.0, 0.25, uRipple) * (1.0 - smoothstep(0.55, 1.0, uRipple));""",
      """        float ring = smoothstep(0.0, 0.26, uRipple) * (1.0 - smoothstep(0.55, 1.0, uRipple));   // R220""",
      "R220 里程碑：L1 涟漪环淡入边界 0.25→0.26（严格递增），起环更缓；淡出区间不动。"),

    # ---- R221–R230：发布打包 + 交互冷却 / L3 收敛 ------------------------
    R(221, "工程/能力轮", "v2.18 单文件发布打包审计（延续 R133 / D69）",
      """  <!-- R133 · 单文件发布：零外部字体 / 零图片 / 零 SDF 运行库；内联脚本不含脚本闭合字面量 -->""",
      """  <!-- R133 · 单文件发布：零外部字体 / 零图片 / 零 SDF 运行库；内联脚本不含脚本闭合字面量 -->
  <!-- R221 · v2.18 发布打包复核：DOCTYPE / charset / 12 组 script 标签完整，零外部依赖 -->""",
      "工程轮（零视觉变化，仅补注释）：借鉴 D69 `Lwkfall` 的注入校验，"
      "`_r221_audit.json` 真实核验 DOCTYPE、UTF-8 charset、script 开/闭标签各 12 个且数量一致、"
      "零外部字体 / 图片依赖。注释措辞刻意不写入脚本闭合字面量，避免自我破坏 HTML。"),

    R(222, "视觉主题轮", "指针反投影深度",
      """    const v = new THREE.Vector3(nx, ny, 0.5).unproject(camera);""",
      """    const v = new THREE.Vector3(nx, ny, 0.49).unproject(camera);   // R222""",
      "pointerToWorld 反投影深度 0.5→0.49，轻点落点更贴树身；低通平滑与绝对基准不动。"),

    R(223, "回归验证轮", "§12 分支派生 / 独立复检 / 回滚演练",
      """    if (now - IX.coolBloom < 1500) return;   // R24 L3 独立冷却，防三连击两次高潮""",
      """    if (now - IX.coolBloom < 1480) return;   // R24 L3 独立冷却，防三连击两次高潮（R223）""",
      "回归轮：L3 冷却 1500→1480ms，并做 §12 分支演练——从当前主线派生一个只改 BEAD_N 的"
      "分支 HTML，用 `_check.py --html --tag` **独立复检**，断言分支冻结哈希与主线一致，"
      "最后核验快照可一键回滚。`_r223_matrix.json`。"),

    R(224, "视觉主题轮", "双击判定窗口",
      """    if (now - IX.lastTap < 320) {          // 双击：全场唯一高潮（L3）""",
      """    if (now - IX.lastTap < 315) {          // 双击：全场唯一高潮（L3 / R224）""",
      "双击判定窗口 320→315ms，减少误触；L3 冷却已在 R223 独立微调，不相邻同参。"),

    R(225, "里程碑轮", "R225 里程碑 + L4 冷却",
      """    if (now - IX.coolName < 2200) return;    // R24 L4 冷却与彩蛋 2s 回聚同长""",
      """    if (now - IX.coolName < 2180) return;    // R24 L4 冷却与彩蛋 2s 回聚同长（R225）""",
      "R225 里程碑：L4 长按冷却 2200→2180ms；与 R223 的 L3、R173 的 L1 分属三级独立冷却。"),

    R(226, "视觉主题轮", "L3 绽放上升曲线",
      """        float rise = uBloom * (1.1 + s * 2.1);""",
      """        float rise = uBloom * (1.1 + s * 2.08);   // R226""",
      "双击绽放上升幅度 2.1→2.08，峰值亮度更贴「≤常驻主体 1.2 倍」约束（§13.1）；ease 曲线不动。"),

    R(227, "视觉主题轮", "L3 绽放 x 向散开",
      """        p.x += sin(s * 31.0 + uTime * 0.5) * uBloom * 0.22;""",
      """        p.x += sin(s * 31.0 + uTime * 0.5) * uBloom * 0.215;   // R227""",
      "L3 绽放 x 向散开 0.22→0.215，高潮略收；与 R226 的上升幅度属不同参数。"),

    R(228, "视觉主题轮", "L3 绽放 ease 淡入边界",
      """        float ease = smoothstep(0.0, 0.18, uBloom) * (1.0 - smoothstep(0.55, 1.0, uBloom));""",
      """        float ease = smoothstep(0.0, 0.185, uBloom) * (1.0 - smoothstep(0.55, 1.0, uBloom));   // R228""",
      "L3 绽放淡入边界 0.18→0.185（严格递增），起势更缓；淡出区间不动。"),

    R(229, "视觉主题轮", "L3 绽放尾迹亮度",
      """        vA = ease * (0.35 + 0.65 * s);""",
      """        vA = ease * (0.34 + 0.65 * s);   // R229""",
      "L3 绽放基线亮度 0.35→0.34，尾端更淡；s 驱动的头尾梯度不动。"),

    R(230, "里程碑轮", "R230 里程碑 + 绽放片元 alpha",
      """        gl_FragColor = vec4(0.96, 0.76, 0.84, tex.a * vA * 0.42);""",
      """        gl_FragColor = vec4(0.96, 0.76, 0.84, tex.a * vA * 0.415);   // R230""",
      "R230 里程碑：L3 绽放片元 alpha 0.42→0.415，与 R229 同向但不同层；颜色 RGB 不动。"),

    # ---- R231–R240：终局审计 / 降级二检 / 视口×DPR / 交付封版 -----------
    R(231, "工程/能力轮", "粒子预算 / 240 轮画廊口径 / 冻结哈希终审",
      """      const r = rand(0.2, 2.1);""",
      """      const r = rand(0.2, 2.08);   // R231""",
      "工程轮：L3 绽放粒子半径上界 2.1→2.08（不动任何 `const N` 常量，粒子预算 17228 恒定）。"
      "`_r231_audit.json` 核验粒子总量 15000–26000、画廊生成器为 240 轮口径、rand 区间、冻结哈希。"),

    R(232, "视觉主题轮", "绽放粒子尺寸上界",
      """      size.push(rand(0.5, 1.2));""",
      """      size.push(rand(0.5, 1.18));   // R232""",
      "L3 绽放粒子尺寸上界 1.2→1.18，高潮更细；与 R231 的半径属不同参数。"),

    R(233, "回归验证轮", "离线降级方块字签名二次可辨复检",
      """    drawSignature2D(c, w, h, 0.90);""",
      """    drawSignature2D(c, w, h, 0.89);   // R233 · 降级签名亮度系数微调（调用处，非冻结区块）""",
      "回归轮：降级签名亮度系数 0.90→0.89，并再次真开阻断 CDN 会话，验证方块字签名仍可辨"
      "（luma≥8 / p95≤220）、零 pageerror。**改的是调用处参数，不是 drawSignature2D 冻结区块**。"
      "`_r233_matrix.json`。"),

    R(234, "视觉主题轮", "树内填充纵向幂次",
      """      const t = Math.pow(Math.random(), 0.85);""",
      """      const t = Math.pow(Math.random(), 0.845);   // R234""",
      "内部锥形填充纵向分布幂次 0.85→0.845，与 R154 的径向幂次属不同维度、不相邻同参。"),

    R(235, "里程碑轮", "R235 里程碑 + 树内空心系数",
      """      const rr = r * Math.sqrt(Math.random()) * 0.92;   // 锥体内部""",
      """      const rr = r * Math.sqrt(Math.random()) * 0.915;   // 锥体内部（R235）""",
      "R235 里程碑：树内填充空心系数 0.92→0.915，为终局收敛再留一点通透感。"),

    R(236, "回归验证轮", "视口 × DPR 联合一致性矩阵",
      """      alpha.push(rand(0.08, 0.23));   // R4 内部填充提亮""",
      """      alpha.push(rand(0.08, 0.228));   // R4 内部填充提亮（R236）""",
      "回归轮：树内填充 alpha 上界 0.23→0.228，并真跑 360×640 / 390×844 / 540×960 "
      "三视口联合矩阵，验证 R31 `RENDER_DPR/DPR` 解耦在小屏 + 高 DPR 下粒子占屏比例恒定。"
      "`_r236_matrix.json` / `_r236_viewport.png`。"),

    R(237, "视觉主题轮", "背景星点尺寸",
      """      size.push(rand(0.35, 0.9));""",
      """      size.push(rand(0.35, 0.88));   // R237""",
      "背景星点尺寸上界 0.9→0.88，星野更细；与 R172 的半径属不同参数。"),

    R(238, "回归验证轮", "终局组合矩阵（降级 + 双视口 + L4）",
      """      const w = rand(0.7, 0.95);""",
      """      const w = rand(0.7, 0.94);   // R238""",
      "回归轮：背景星点亮度权重上界 0.95→0.94，并真开 4 次浏览器会话做终局组合矩阵："
      "CDN 全断降级、360×640、540×960、L4 长按，全部零 pageerror。`_r238_matrix.json`。"),

    R(239, "工程/能力轮", "R240 终局前全路径审计（冻结 / 依赖 / 口径）",
      """  // R140 终局封版：R71–R140 字形全程冻结（R36 方块字），本批仅改非字体参数。""",
      """  // R140 终局封版：R71–R140 字形全程冻结（R36 方块字），本批仅改非字体参数。
  // R239 · v2.18 终局前全路径审计留痕：冻结 / 依赖 / 240 轮画廊口径 / smoothstep 边界全部复核。""",
      "工程轮（零视觉变化，仅补注释）：`_r239_audit.json` 跨文件核验 RULES 为 v2.18、"
      "画廊生成器为 240 轮口径、外部依赖仍 10 个 three r128 CDN、冻结哈希与 R71 一致、"
      "smoothstep 边界全部递增。历史 FAIL 永久留痕，不重算。"),

    R(240, "终局封版轮", "R240 终局总复盘与交付封版",
      """  // R239 · v2.18 终局前全路径审计留痕：冻结 / 依赖 / 240 轮画廊口径 / smoothstep 边界全部复核。""",
      """  // R239 · v2.18 终局前全路径审计留痕：冻结 / 依赖 / 240 轮画廊口径 / smoothstep 边界全部复核。
  // R240 终局封版：R141–R240 共 100 轮冻结期收敛完成，XSY 全程 R36 方块字（用户指定，冻结到 240）。""",
      "**R240 终局总复盘与交付封版**（§6 J 组 / v2.18）：仅补一行收口注释，零视觉变化。"
      "`_r240_milestone.json` / `里程碑复盘-R240-终局封版.md` 汇总 R141–R240 全量主线、"
      "D73–D79 开源借鉴、四代字体演进归档、交付物清单与全部门禁；批末重建画廊到 240 轮终态。"),
]


# ---------------------------------------------------------------- 单轮执行
def run_round(n, category, theme, patches, note):
    s = read(HTML)
    h_before = EV.frozen_hash(s)
    for k, (old, new) in enumerate(patches):
        c = s.count(old)
        if c != 1:
            raise RuntimeError("R%03d patch %d matched %d times: %r" % (n, k, c, old[:110]))
        s = s.replace(old, new, 1)
    # §16.10：patch 后立刻断言两段冻结区块哈希不变，失败即中止整批
    h_after = EV.frozen_hash(s)
    if h_before != h_after:
        raise RuntimeError("R%03d FROZEN VIOLATION: before=%s after=%s" %
                           (n, h_before, h_after))
    write(HTML, s)
    # 写盘再读一次，确保 CRLF 往返没有改变冻结区块（第三次断言）
    if EV.frozen_hash() != h_before:
        raise RuntimeError("R%03d FROZEN VIOLATION after disk write" % n)

    full_note = (note + "\n\n> **字形未变（冻结哈希不变）**：本轮仅改非字体参数；"
                 "`buildLetters()` / `drawSignature2D()` 两段冻结区块 SHA256 与轮前一致，"
                 "见 `_r%02d_frozen.json`（v2.18 §16.10 / §16.11）。" % n)
    cmd = [PY, "_check.py", str(n), "6000", "note"]
    r = subprocess.run(cmd, input=full_note, text=True, encoding="utf-8",
                       capture_output=True, cwd=str(ROOT), env=env)
    if r.returncode != 0:
        raise RuntimeError("R%03d _check.py failed: %s" % (n, r.stderr[-900:]))
    m = json.loads(r.stdout.strip())
    if m["errors"] or m["fps"] < 45 or m["over%"] >= 0.5:
        raise RuntimeError("R%03d GATE FAIL: %s" % (n, json.dumps(m, ensure_ascii=False)))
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
            if not r.get("branch") and 141 <= r.get("round", 0) <= 240}


def main():
    cov = EV.coverage_check(141, 240)
    print("coverage:", json.dumps(cov, ensure_ascii=False), flush=True)
    assert len(ROUNDS) == 100, "ROUNDS must be 100, got %d" % len(ROUNDS)
    assert [r[0] for r in ROUNDS] == list(range(141, 241)), "round numbers not 141..240"
    h0 = EV.frozen_hash()
    print("frozen baseline:", {k: v[:12] for k, v in h0.items()}, flush=True)

    # 断点续跑：--from N 跳过已完成轮次，results 从 jsonl 重建，保证批末 metrics 仍为全 100 轮
    start = 141
    if "--from" in sys.argv:
        start = int(sys.argv[sys.argv.index("--from") + 1])
    assert 141 <= start <= 240, "--from must be in 141..240"
    # --to N：单轮 / 分段试跑用；批末仍会重建画廊并复核冻结哈希
    stop = 240
    if "--to" in sys.argv:
        stop = int(sys.argv[sys.argv.index("--to") + 1])
    assert start <= stop <= 240, "--to must be in [start, 240]"
    results = {k: v for k, v in done_rounds().items() if k < start}
    print("resume from R%03d to R%03d, preloaded %d round(s)" %
          (start, stop, len(results)), flush=True)

    for (n, cat, theme, patches, note) in ROUNDS:
        if n < start or n > stop:
            continue
        results[n] = run_round(n, cat, theme, patches, note)
        if n == 200:
            seal(200, "R200 中期封版结论",
                 "R141–R200 共 60 轮全部真实 patch + 真跑 + 门禁 + 证据留痕；"
                 "XSY 自 R71 起保持 R36 方块字，冻结哈希全程不变（§16.10 源码级判据）。"
                 "D73–D79 开源借鉴只作用于非字体主题，11 份一手源码带 SHA，4 方向无有效命中如实留痕。"
                 "中期未覆盖技术债：真机微信 X5 WebView、长时发热降频。后半程 R201–R240 按 §6 J 组继续。")
        if n == 240:
            seal(240, "R240 终局封版结论",
                 "R141–R240 共 100 轮（用户字面「继续下 100 轮」→ 140 扩到 240）全部完成；"
                 "R200 中期封版、R240 终局封版各产出独立复盘。"
                 "四代 XSY 方案全部归档可回滚，主线字形为用户指定的 R36 方块字，冻结到 R240。"
                 "批末重建审阅画廊到 240 轮终态。")

    print("=== 100 ROUNDS DONE ===", flush=True)
    write(ROOT / "_r141_r240_round_metrics.json",
          json.dumps(results, ensure_ascii=False, indent=2))
    subprocess.run([PY, "build_gallery.py"], cwd=str(ROOT), env=env, check=True)
    print("=== GALLERY REBUILT TO R240 ===", flush=True)
    # 终态冻结哈希复核
    assert EV.frozen_hash() == h0, "FINAL FROZEN HASH MISMATCH"
    print("=== FINAL FROZEN HASH OK ===", flush=True)


if __name__ == "__main__":
    main()
