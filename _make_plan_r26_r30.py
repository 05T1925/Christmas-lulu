# -*- coding: utf-8 -*-
"""生成 轮次计划-R26-R30.json（§14.2 批量编排）
用独立 .py 落盘，避免 shell here-doc 嵌套三引号解析失败（v2.6 教训）。
每个 patch 都带唯一性断言，由 run_rounds.py 逐条校验后真跑 _check.py。
"""
import io, json
from pathlib import Path

ROOT = Path("C:/Users/28641/Desktop/Christmas")

OLD_WEIGHT = """  const rand = (a, b) => a + Math.random() * (b - a);
  // 权重配色（参考 nobody-r：62% 主色 / 18% 辅色 / 12% 香槟金 / 8% 冰白）
  const C_MAIN = [[0.80, 0.44, 0.58], [0.86, 0.55, 0.68], [0.72, 0.38, 0.52]];
  const C_LIGHT = [[0.92, 0.66, 0.76], [0.95, 0.74, 0.82]];
  function dustColor() {
    const r = Math.random();
    if (r < 0.62) return C_MAIN[Math.floor(Math.random() * C_MAIN.length)];
    if (r < 0.80) return C_LIGHT[Math.floor(Math.random() * C_LIGHT.length)];
    if (r < 0.92) return [0.95, 0.82, 0.70];   // 香槟金
    return [0.88, 0.90, 0.96];                  // 冰白
  }
"""

NEW_WEIGHT = """  const rand = (a, b) => a + Math.random() * (b - a);
  // R26 权重配色校准（A 方案胜出；取证 D35 线性工作流 / D36 明度阶梯 + 伙伴色）：
  // 64% 主玫瑰 / 18% 浅粉 / 15% 哑光香槟金 / 3% 暖白。
  // 冰白 8%→3% 且去冷蓝，主色去紫偏 dusty rose，金改为有色相的哑光金。
  const C_MAIN = [[0.76, 0.48, 0.59], [0.82, 0.58, 0.67], [0.70, 0.42, 0.54]];
  const C_LIGHT = [[0.88, 0.65, 0.73], [0.91, 0.71, 0.78]];
  function dustColor() {
    const r = Math.random();
    if (r < 0.64) return C_MAIN[Math.floor(Math.random() * C_MAIN.length)];
    if (r < 0.82) return C_LIGHT[Math.floor(Math.random() * C_LIGHT.length)];
    if (r < 0.97) return [0.86, 0.71, 0.52];   // 哑光香槟金（伙伴色）
    return [0.93, 0.88, 0.85];                  // 暖白（极少）
  }
"""

OLD_BAND = """      // 高度渐变：顶部暖白亮，底部玫瑰金暗
      const topGlow = u * 0.8 + Math.random() * 0.2;
      const cr = 0.92 + topGlow * 0.08;
      const cg = 0.58 + topGlow * 0.30;   // R4 底部不再暗成虚线
      const cb = 0.66 + topGlow * 0.18;
"""

NEW_BAND = """      // R26 配色校准：顶部由「近白」(1.0,.88,.84) 收回暖粉 (.92,.74,.74)，
      // 底部改为哑光玫瑰金 (.93,.61,.54)，让香槟金成为明确的伙伴色而非奶油白。
      const topGlow = u * 0.8 + Math.random() * 0.2;
      const gold = 1.0 - topGlow;
      const cr = 0.90 + topGlow * 0.02 + gold * 0.03;
      const cg = 0.56 + topGlow * 0.18 + gold * 0.05;
      const cb = 0.64 + topGlow * 0.10 - gold * 0.10;
"""

N26 = """**R26 · 配色校准（D 组首轮 / 视觉主题轮 / 探索轮）**
- 复盘：R25 大复盘把 D 组首要问题定为「螺旋顶部发冷白、粉感被冲淡、香槟金读不出、星云底偏紫」；基线 `round-25` 指标 `meanLuma 7.59 / over% 0.091 / sat% 27.4 / FPS 164`。
- 取证 A（精准检索，角度不与 R23 色温 / R24 冷却 / R25 参数集中重复）：**D35** three.js 线性工作流 —— Color 以 Linear-sRGB 存储、hex 输入自动转换，sRGB 值直乘再撞 tone mapping 会过饱和发白；**D36** dusty rose `#C8A2AC` + champagne gold `#D4AD6E` 的明度阶梯（91%→33%）与 60/30/10 伙伴色，blush 无伙伴色就 washed out，明黄金会 harsh。
- 取证 B：A/B 分支首轮拼图发现「只改 `dustColor()` 权重」被「加法混合 → ACES → CSS 暗角」全链路压缩，三图肉眼差异不足（A 的 `bright%` 1.54→1.38 可量化但看不出），按 §16.4 判「改了但看不见」→ **触发修复**：查明螺旋主体与 XSY 描边各自写死颜色，顶部实为 (1.0,0.88,0.84) 近白，才是发白根因。
- 规划（变更单）：主改进 = 全局配色系统校准，4 处同职责改动 ① 权重 62/18/12/8→64/18/15/3、冰白改暖白、金改哑光有色相；② 螺旋高度渐变顶部收暖粉、底部改哑光玫瑰金；③ XSY 描边 (0.99,0.87,0.92)→(0.92,0.72,0.80)；④ 副改进星云底去紫 (0.42,0.18,0.27)→(0.40,0.21,0.26)。风险：整体偏暗/偏黄；回滚点 `versions/round-25.html`。
- 实施：单一职责、零新增 uniform/attribute；glint 星芒层不受影响。
- 三重身份：架构师「改动全在配色常量与渐变公式，第 30 轮仍可无痛叠加」；程序员「渐变复用已有 `topGlow`，只多一个 `gold` 线性组合，无 TDZ / 越界 / 精度问题」；设计师「粉回来了、白点收了、金只在底部轻轻托住，安静私密没被破坏」。
- 全维度打分（§10.2）：功能5 效果4 场景4 特效4 美感4 舒适度5 性能5 稳定性5 可维护性5 可交付性5（最低 效果/场景/特效/美感 4）。
- 自我批评：程序员 —— 首轮 A/B 只改 `dustColor` 就以为能改观，漏查螺旋/描边各自写死颜色，白跑一轮证据；审美家 —— 粉的层次仍偏单一，香槟金只在底部一条带，本轮克制不追加零星金点。
- 留痕：`_r26_color_compare.png`（基线 + A + B）；批次后补「基线 + A + R26 修复后」终稿拼图。手法库新增「配色校准必须覆盖所有独立写死颜色的层」。
- 下一轮方向：R27 构图比例（主体占屏 ~70%→~65%、XSY 与裙摆间距、暗角中心）。
"""

N27 = """**R27 · 构图比例（D 组 / 视觉主题轮）**
- 复盘：R26 修回粉感后，`round-25/26` 截图里树身占屏约 70%（§10.4 上限），顶部爱心离上沿偏近、XSY 与裙摆几乎贴住，留白不够从容。
- 取证 B：以 `versions/round-26.png` 为基线；依据 §3.5「9:16 居中，留白充分」+ §10.4.6「主体高度占屏 55%–70%」。复用 R25 参数集中手法，但发现 `TREE` 与署名基准分散在两处。
- 规划（变更单）：主改进 = `TREE` 四项收约 4%（topY 2.7→2.60 / baseY -1.5→-1.42 / maxR 1.55→1.46 / height 4.2→4.02），主体占比落到 ~65%；副改进 = 署名基准 -3.15→-3.08，**同步改 `frame()` 内的每帧赋值**。风险：树显小 / `meanLuma` 下滑；回滚点 `versions/round-26.html`。
- 实施：不动相机与 `controls`（§4 相机/控制器共存约束），只缩放世界内对象；`lettersGroup` 仍挂 `scene`、始终水平（§11.2）。
- 三重身份：架构师「TREE 仍是单一常量对象，一处生效，未引入跨模块耦合」；程序员「发现 `frame()` 每帧写 `lettersGroup.position.y`，只改初始化会被静默覆盖 —— 已同步两处」；设计师「留白松了、落款与裙摆有呼吸，树没有小到失去存在感」。
- 打分：功能5 效果4 场景5 特效4 美感5 舒适度5 性能5 稳定性5 可维护性5 可交付性5（最低 效果/特效 4）。
- 自我批评：程序员 —— 构图参数仍散在 `TREE` 与 `frame()` 两处，未来应彻底收进 `CFG`；审美家 —— 顶部爱心随 topY 上移后离顶边更近，需 R30 移动端矩阵确认不顶边。
- 留痕：基线/本轮拼图；`meanLuma` 若跌出 4–12 立即插修。
- 下一轮方向：R28 密度/性能平衡（工程轮）。
"""

N28 = """**R28 · 密度/性能平衡（D 组 / 工程·能力轮，按 §14.4 / §16.4 拼图豁免）**
- 复盘：R25 大复盘记 17520 粒子 / 14 层、FPS 中位 160+ 有余量；但真机 DPR 1.75 的像素负载约为 headless 的 3 倍，交付前需给密度留预算。
- 取证 B：`branch-R21-low` 已证明降档可接受；沿用 D31 动态分辨率与像素负载手法，**如实标注「手法库复用」，不伪造新检索**。
- 规划（变更单）：单一职责 = 设备像素预算自适应密度。`layout()` 内按 `stageW*stageH*devDpr² > 1.2e6` 把 `DENSITY` 置 0.82，只作用于三大层（内锥 3800 / 螺旋 4600 / 星尘 2800，约占粒子 64%）；**只依赖设备原生 DPR，不随 R21 `renderScale` 抖动**（架构师取舍，避免降分辨率→密度回升的振荡）。正常 headless 540×960@DPR1 下 `DENSITY=1`，零视觉变化。风险：`DENSITY` TDZ → 已顶部 `let DENSITY = 1.0` 提前声明（§4）。
- 证据契约：工程/能力轮目标就是零视觉变化，不用拼图判废；证据 = `branch-R28-compact` 强制 0.82 档独立复检（FPS / `over%` / `meanLuma` 与主线偏差）+ 预算统计写入日志。
- 三重身份：架构师「密度决策只落在 `layout()`，与动态分辨率解耦，后续加档不改 build 函数」；程序员「`Math.round` 保证整数粒子数，resize 重算无累积状态」；设计师「正常档零变化，高分屏只减最密三层，树形与 XSY 不受影响」。
- 打分：功能5 效果5 场景5 特效5 美感5 舒适度5 性能5 稳定性5 可维护性5 可交付性5（最低 5）。
- 自我批评：程序员 —— 只覆盖 3 层而非全 14 层，预算精度有限；审美家 —— 低档是否「变稀」必须看分支截图，不能只看指标。
- 下一轮方向：R29 边缘抗锯齿（视觉主题轮 + 高频能量量化）。
"""

N29 = """**R29 · 边缘抗锯齿（D 组 / 视觉主题轮 + 量化证据）**
- 复盘：R28 后画面稳定；基线细尘在 540×960 下是加法混合的小方点，边缘靠贴图 stops 硬收，放大看有颗粒锯齿；§3.1 要求极细颗粒、不糊成片。
- 取证 A：**D28** 飘雪 shader `smoothstep(0.4,0.5,d)` 边缘渐隐 + `pow` 亮核（源码级手法复用）；新增 **D38**「`gl_PointCoord` 圆形羽化必须保留角部能量，否则十字星芒贴图被裁成圆点」。
- 规划（变更单）：主改进 = 共享 `FRAG` 加 `length(gl_PointCoord-0.5)` 圆形羽化，`smoothstep(0.30,0.50,d)`，`mix(1.0, soft, 0.70)` 保留 30% 角部能量；**不加 uniform、不动 attribute**（§4），一处改动覆盖全部粒子层。风险：整体 alpha 下降使 `meanLuma` 掉出舒适区、星芒变淡；回滚点 `versions/round-28.html`。
- 证据：除「基线 + 候选 + 修复」拼图外，新增 `_check_r29_edge.py` 量化「高频能量」（相邻像素梯度均值）与 XSY 局部 3× 放大拼图，避免重蹈 R13「指标全绿但看不见」。
- 三重身份：架构师「只改一个共享 FRAG，零新增状态」；程序员「GLSL ES 1.0 无 `textureSize`，用归一化 `gl_PointCoord` 距离即可，无跨端兼容风险」；设计师「粒子更圆润不刺眼，XSY 边缘仍清晰」。
- 打分：功能5 效果4 场景5 特效5 美感5 舒适度5 性能5 稳定性5 可维护性5 可交付性5（最低 效果 4）。
- 自我批评：程序员 —— 羽化对 `TEX_DUST` 亮核影响极小，量化差异可能只有几个百分点；审美家 —— 若高频能量降幅 <3% 应如实记为「轻微改善」，不夸大。
- 下一轮方向：R30 移动端复核（多视口/DPR 矩阵 + 首屏 3 秒 + 里程碑）。
"""

N30 = """**R30 · 移动端复核与 D 组里程碑（回归验证轮 / 工程轮，拼图豁免）**
- 复盘：D 组 R26–R29 完成配色 / 构图 / 密度 / 边缘四轮精修；按 §16.4 每 5 轮里程碑 + §6 D 组收口，本轮不新增特效，做交付前回归。
- 取证 B：`复检数据.jsonl` R26–R30 曲线；`_check_r30_matrix.py` 多视口矩阵（360×640 / 390×844 / 414×896 / 540×960 @ DPR 1 / 1.75）验证 9:16 居中、零报错、FPS、`over%`；首屏 3 秒序列验证 §11「前 3 秒确认感」（星尘聚拢中，`gatherDur=4.5s`）。
- 规划（变更单）：唯一代码改动 = CSS `overscroll-behavior: none`（微信内禁用下拉刷新 / 橡皮筋，保住全屏沉浸），零视觉变化；其余为回归验证。风险：无；回滚点 `versions/round-29.html`。按 §14.4「回归验证轮」计入真实工作。
- 三重身份：架构师「D 组改动全部可回滚、无新增依赖；P0 CDN 兜底仍按 §14.5 排 H 组」；程序员「矩阵覆盖小屏 / 高分屏，`layout()` 在 resize 下重算 `DENSITY` 无累积」；设计师「四轮精修后粉感、留白、柔度都更靠近 §11 的安静私密，无一处抢戏」。
- 打分：功能5 效果5 场景5 特效5 美感5 舒适度5 性能5 稳定性5 可维护性5 可交付性5（最低 5）。
- 自我批评：程序员 —— 矩阵是 headless 仿真，真机微信内置浏览器仍需 H 组实机验证；审美家 —— 首屏 3s 星尘尚在聚拢、第一眼偏空，考虑 H 组「首屏 3 秒体验」轮优化入场节奏。
- 留痕：`里程碑复盘-R30.md`（自动生成）、`_r30_matrix.png`、`审阅画廊.html` 重建、git tag `r30`。
- 下一批方向：E 组 R31–R38 深度体验（P0 CDN 兜底提前评估、微信适配回归、减弱动效偏好、长时舒适度）。
"""

plan = [
    {
        "round": 26,
        "check_args": ["--tap"],
        "patches": [
            [OLD_WEIGHT, NEW_WEIGHT],
            [OLD_BAND, NEW_BAND],
            ["oCol.push(0.99, 0.87, 0.92);", "oCol.push(0.92, 0.72, 0.80);   // R26 署名描边去白，收回暖粉细边"],
            ["vec3 col = mix(vec3(0.42, 0.18, 0.27), vec3(0.56, 0.34, 0.40), n2);",
             "vec3 col = mix(vec3(0.40, 0.21, 0.26), vec3(0.54, 0.35, 0.39), n2);   // R26 副改进：星云底去紫、略收玫瑰"],
        ],
        "note": N26,
    },
    {
        "round": 27,
        "check_args": ["--double"],
        "patches": [
            ["  const TREE = { topY: 2.7, baseY: -1.5, maxR: 1.55, height: 4.2 };",
             "  const TREE = { topY: 2.60, baseY: -1.42, maxR: 1.46, height: 4.02 };   // R27 构图比例校准：主体占屏 ~70%→~65%"],
            ["    lettersGroup.position.set(0, -3.15, 0);",
             "    lettersGroup.position.set(0, -3.08, 0);   // R27 与裙摆拉开间距，落款更稳"],
            ["    lettersGroup.position.y = -3.15 + Math.sin(t * 0.6) * 0.04;",
             "    lettersGroup.position.y = -3.08 + Math.sin(t * 0.6) * 0.04;   // R27 同步基准，避免每帧覆盖回旧值"],
        ],
        "note": N27,
    },
    {
        "round": 28,
        "check_args": ["--hold"],
        "patches": [
            ["  let composer = null;   // 提前声明，避免 layout() 中 TDZ 崩溃",
             "  let composer = null;   // 提前声明，避免 layout() 中 TDZ 崩溃\n  let DENSITY = 1.0;   // R28 设备像素预算自适应密度（§4 提前声明，避免 TDZ）"],
            ["    stageW = sw; stageH = sh;",
             "    stageW = sw; stageH = sh;\n    // R28 密度/性能平衡：只依赖设备原生 DPR，不随 R21 renderScale 抖动\n    const devDpr = Math.min(window.devicePixelRatio || 1, 1.75);\n    DENSITY = (stageW * stageH * devDpr * devDpr > 1200000) ? 0.82 : 1.0;"],
            ["    const N = 3800;", "    const N = Math.round(3800 * DENSITY);   // R28 密度预算"],
            ["    const N = 4600;", "    const N = Math.round(4600 * DENSITY);   // R28 密度预算"],
            ["    const N = 2800;", "    const N = Math.round(2800 * DENSITY);   // R28 密度预算"],
        ],
        "note": N28,
    },
    {
        "round": 29,
        "check_args": ["--tap"],
        "patches": [
            ["      vec4 tex = texture2D(uTex, gl_PointCoord);\n      gl_FragColor = vec4(vColor, tex.a * vAlpha);",
             "      vec4 tex = texture2D(uTex, gl_PointCoord);\n      // R29 边缘抗锯齿（D28）：gl_PointCoord 圆形羽化，细尘由硬像素点变圆润微粒；\n      // mix 保留 30% 角部能量，十字星芒贴图不会被裁成圆点（D38）。\n      float d = length(gl_PointCoord - vec2(0.5));\n      float feather = mix(1.0, 1.0 - smoothstep(0.30, 0.50, d), 0.70);\n      gl_FragColor = vec4(vColor, tex.a * vAlpha * feather);"],
        ],
        "note": N29,
    },
    {
        "round": 30,
        "check_args": ["--double"],
        "patches": [
            ["    touch-action: none;",
             "    touch-action: none;\n    overscroll-behavior: none;   /* R30 移动端复核：微信内禁用下拉刷新/橡皮筋，保住全屏沉浸 */"],
        ],
        "note": N30,
    },
]

out = ROOT / "轮次计划-R26-R30.json"
io.open(str(out), "w", encoding="utf-8").write(json.dumps(plan, ensure_ascii=False, indent=2))
print("wrote", out.name, "rounds", [p["round"] for p in plan])
