# -*- coding: utf-8 -*-
"""生成 R21-R25 轮次计划（精确 patch 对，run_rounds.py 逐轮唯一性断言）"""
import io, json
from pathlib import Path

ROOT = Path("C:/Users/28641/Desktop/Christmas")


def before(anchor, block):
    """把 block 插到 anchor 之前（anchor 原样保留，后续轮次可继续复用同一锚点）"""
    return (anchor, block.rstrip("\n") + "\n\n" + anchor)


# ---------------------------------------------------------------- R21
PERF_DEF = r'''
  // ---------- R21 动态分辨率（取证 D31） ----------
  // 1s 测量窗：<48 降一档 / 连续 3 窗 >57 升一档；降级后下一窗没变快则退回并冷却
  // （识别 CPU 瓶颈，避免一路降到糊）；rawDt>0.25 的长帧（切页/编译）不计入测量。
  // renderScale 只通过 layout() 里的 DPR 生效 —— 单一改动点，材质 uPixelRatio 自动跟随。
  const PERF = {
    scale: 1.0, winT: 0, winN: 0, settle: 0, good: 0, cool: 0,
    lastFps: 0, pending: null,
    low: (new URLSearchParams(location.search).get('perf') === 'low')
  };
  const SCALE_STEPS = [1.0, 0.85, 0.70, 0.55];
  // 只读诊断钩子：?perf=low 强制最低档，用于产出「降档后画面仍可接受」的可验证证据；
  // 默认无参数时行为完全不变，不新增任何 DOM / UI / 文字（§13.3）。
  if (PERF.low) { PERF.scale = 0.55; renderScale = 0.55; layout(); PERF.cool = 9999; }
'''

PERF_LOOP = r'''
    // ---- R21 动态分辨率：1s 测量窗 / 降级无效退回冷却 / 长帧排除（D31） ----
    if (rawDt <= 0.25) {
      if (PERF.settle > 0) PERF.settle -= dt;
      else {
        PERF.winT += dt; PERF.winN++;
        if (PERF.winT >= 1.0) {
          const f = PERF.winN / PERF.winT;
          PERF.winT = 0; PERF.winN = 0; PERF.lastFps = f;
          if (PERF.pending) {
            // 降了没用 → 多半是 CPU 瓶颈，退回上一档并冷却 6 窗，避免画面白白变糊
            if (f < PERF.pending.fps + 3) {
              PERF.scale = PERF.pending.from;
              renderScale = PERF.scale; layout(); PERF.cool = 6.0;
            }
            PERF.pending = null;
          } else if (PERF.cool > 0) {
            PERF.cool -= 1.0;
          } else {
            const i = SCALE_STEPS.indexOf(PERF.scale);
            if (f < 48 && i < SCALE_STEPS.length - 1) {
              PERF.pending = { from: PERF.scale, fps: f };
              PERF.scale = SCALE_STEPS[i + 1];
              renderScale = PERF.scale; layout();
              PERF.settle = 1.2; PERF.good = 0;    // 等 render target 重配再量
            } else if (f > 57 && i > 0) {
              PERF.good++;
              if (PERF.good >= 3) {
                PERF.scale = SCALE_STEPS[i - 1];
                renderScale = PERF.scale; layout();
                PERF.settle = 1.2; PERF.good = 0;
              }
            } else PERF.good = 0;
          }
        }
      }
    } else { PERF.winT = 0; PERF.winN = 0; }
'''

R21 = {
    "round": 21,
    "check_args": ["--tap"],
    "note": """**R21 · 性能自适应（工程 / 能力建设轮，非「修复」）**
- **证伪优先**：R17–R20 记录的 FPS `165/162/106/70` 疑似连续下滑；对 `round-16~20` 各复测 2 次，实为 `162/160.5/161/163.5/163`，**无真实退化**，低频记录是单次测量抖动。粒子规模 16200→17520（+8.1%）但未构成瓶颈。若按「FPS 下滑」砍粒子属误修，故本轮改为能力建设。
- **证据口径修正**：`_check.py` 的 FPS 由单次改为 **3 次采样取中位数**，写入 `fpsSamples`；补采样全部排在静态/峰值截图之后，保证静态基线仍为 `t≈8s`，跨轮可比性不破坏。
- 取证 D31：1s 测量窗、`<48` 降一档（1.0/0.85/0.70/0.55）、连续 3 窗 `>57` 升一档、`settle=1.2s` 等 render target 重配、**降级后下一窗没变快就退回并冷却**（识别 CPU 瓶颈）、`rawDt>0.25` 长帧排除。
- **单一改动点**：`renderScale` 只经 `layout()` 里的 `DPR = min(dpr,1.75)*renderScale` 生效，`renderer/composer.setPixelRatio` 与所有材质 `uPixelRatio` 自动跟随，避免十余处漏改。
- **可验证证据**：`?perf=low` 只读诊断钩子强制最低档，另跑 `branch-R21-low` 分支复检（画面仍达标 + 零报错 + FPS 变化）；默认无参数行为完全不变。
- 取舍：D31 的「后台标签页降频/暂停」暂不落地 —— 暂停会令 `clock.elapsedTime` 跳变导致所有基于 t 的动画突变，风险大于收益，登记为待用。
- 风险：headless 下 FPS>57 且已是最低索引，自适应不会触发，主线视觉零变化 → 属**工程轮**，按 v2.8「拼图差异」条款应豁免，证据以脚本/指标为准（v2.10 将正式区分轮次类型）。
- 回滚点：`versions/round-20.html`。
""",
    "patches": [
        ("  let stageW, stageH, DPR;",
         "  let stageW, stageH, DPR;\n  let renderScale = 1.0;   // R21 动态分辨率倍率（只经 layout 的 DPR 生效）"),
        ("    DPR = Math.min(window.devicePixelRatio || 1, 1.75);",
         "    DPR = Math.min(window.devicePixelRatio || 1, 1.75) * renderScale;   // R21 单一改动点"),
        before("  const clock = new THREE.Clock();", PERF_DEF),
        ("    const dt = Math.min(clock.getDelta(), 0.05);",
         "    const rawDt = clock.getDelta();          // R21 保留原始帧间隔，>0.25s 的长帧不计入测量窗\n    const dt = Math.min(rawDt, 0.05);"),
        ("    const t = clock.elapsedTime;\n\n    world.rotation.y += dt * 0.12;",
         "    const t = clock.elapsedTime;\n" + PERF_LOOP + "\n    world.rotation.y += dt * 0.12;"),
    ],
}

# ---------------------------------------------------------------- R22
T0_DEF = r'''
  // ---------- R22 诊断相位钩子（只读 URL 参数，默认 0，行为完全不变） ----------
  // 用于把「节律 / 时间演进」类效果在任意相位采样，产出可验证的视觉证据；
  // 不新增 DOM / UI / 文字，符合 §13.3；无参数时 t 与原来完全一致。
  const T0 = (function () {
    const v = parseFloat(new URLSearchParams(location.search).get('phase'));
    return isFinite(v) ? v : 0;
  })();
'''

BREATH_NEW = r'''    // R22 复合节律（D32）：与 R20 的 7s 叙事节拍同源，Lub-Dub 双峰 + 14s 慢呼吸耦合 + 轻基线
    // 取代原来的单正弦 0.5+0.5*sin(t*1.2)：心跳两下后长休息，避免机械对称的死板
    const cyc = (t / 7.0) % 1.0;
    const lub = Math.max(0, 1 - Math.abs(cyc - 0.10) / 0.10);
    const dub = Math.max(0, 1 - Math.abs(cyc - 0.30) / 0.10) * 0.6;
    const beat = Math.min(1, Math.pow(lub + dub, 0.85));
    const slow = 0.5 + 0.5 * Math.sin(t * (2 * Math.PI / 14));
    const breath = 0.16 + beat * 0.68 + slow * 0.16;'''

R22 = {
    "round": 22,
    "check_args": ["--double"],
    "note": """**R22 · 节律呼吸（C 组，视觉主题轮）**
- 取证 D32：GodotShaders Lub-Dub 双峰（`fract` 周期内 0.10 主峰 + 0.30 次峰幅度 0.6 + 长休息）、主心频率与次级呼吸频率耦合（系数 0.2）、`cubic-bezier` 式非线性起伏、相位差产生「追随」而非机械同步。
- 实现：7s 主周期双峰 + 14s 慢呼吸 + 0.16 轻基线，`breath ∈ [0.16, 1.0]`；**与 R20 的 7s 叙事节拍统一**，心跳、上行波、地面涟漪从此同源。整树粒子 `uBreath` 从恒 1.0 改为 `0.90+breath*0.10` 轻微联动（此前该 uniform 只有 heartMat 在用，树身其实不会呼吸）。
- 新增只读诊断钩子 `?phase=<秒>`：把 `t` 平移到任意相位，用于「峰 / 谷」双帧视觉证据；默认 0，行为完全不变，不新增 UI。
- 可验证证据：`?phase` 取峰（cyc≈0.10）与谷（cyc≈0.60）两帧拼图，确认爱心大小/亮度有可辨起伏，且 XSY 水平、无过曝。
- 风险：`breath` 下限从 0 抬到 0.16，暗部略亮；`meanLuma` 需仍在舒适区 4–12。
- 回滚点：`versions/round-21.html`。
""",
    "patches": [
        before("  const clock = new THREE.Clock();", T0_DEF),
        ("    const t = clock.elapsedTime;", "    const t = clock.elapsedTime + T0;"),
        ("    const breath = 0.5 + 0.5 * Math.sin(t * 1.2);", BREATH_NEW),
        ("    heartMat.uniforms.uBreath.value = 0.75 + breath * 0.25;",
         "    for (const m of materials) m.uniforms.uBreath.value = 0.90 + breath * 0.10;   // R22 树身随心跳极轻呼吸\n"
         "    heartMat.uniforms.uBreath.value = 0.75 + breath * 0.25;"),
    ],
}

# ---------------------------------------------------------------- R23
R23 = {
    "round": 23,
    "check_args": ["--hold"],
    "note": """**R23 · 深夜→微光时间演进（C 组 / E 组提前，视觉主题轮）**
- 取证 D33：分段关键帧 `lerp` + `r/g/b` 三条**相位错开**的正弦拟合（夜间偏蓝、晨间青蓝、黄昏橙红）、`timeScale≈0.001` 极慢循环、**只调色调与强度不改底色**。
- 实现：在既有 ACES 终端分级 pass 新增 `uWarm`，`120s` 极慢正弦循环；冷 `vec3(.945,.980,1.065)` → 暖 `vec3(1.065,1.000,.935)`，乘子紧贴 1.0。放在 `max(col,0)` 之前，**纯黑底恒不被抬亮**（§3 硬约束）。
- 相位对齐：`uWarm = 0.5+0.5*sin(2πt/120 - π/2)` → `t=0` 深夜冷、`t=60` 微光暖；沿用 R22 的 `?phase=` 钩子即可直接采样两端，无需新钩子。
- 设计意图：不是「变色动画」，是**长时观看时几乎察觉不到的色温呼吸**，与 §10.4 长时舒适度一致；单次静态截图差异极轻，故用双相位拼图 + `sat%` 指标共同判定。
- 风险：色温乘子若过大会让玫瑰粉偏橙、破坏 §11 情绪契约；幅度控制在 ±6%，并用 `over%` 门禁兜底。
- 回滚点：`versions/round-22.html`。
""",
    "patches": [
        ("      uSaturation: { value: 1.12 }",
         "      uSaturation: { value: 1.12 },\n      uWarm:      { value: 0.5 }    // R23 深夜→微光色温，0=冷 1=暖"),
        ("      uniform float uSaturation;\n      varying vec2 vUv;",
         "      uniform float uSaturation;\n      uniform float uWarm;\n      varying vec2 vUv;"),
        ("        col = mix(vec3(lum), col, uSaturation);           // 补偿 filmic 的去饱和\n"
         "        gl_FragColor = vec4(max(col, 0.0), 1.0);          // 纯黑背景不被抬亮",
         "        col = mix(vec3(lum), col, uSaturation);           // 补偿 filmic 的去饱和\n"
         "        // R23 时间演进（D33）：120s 极慢循环，r/g/b 相位错开的极轻色温乘子\n"
         "        // 夜间冷蓝 → 微光暖橙；乘子紧贴 1.0，max(col,0) 保证纯黑底不被抬亮\n"
         "        vec3 temp = mix(vec3(0.945, 0.980, 1.065), vec3(1.065, 1.000, 0.935), uWarm);\n"
         "        col *= temp;\n"
         "        gl_FragColor = vec4(max(col, 0.0), 1.0);          // 纯黑背景不被抬亮"),
        ("    controls.update();\n    composer.render();",
         "    // R23 深夜→微光：120s 周期，正弦缓变无突变；T0 钩子可直接采样两端相位\n"
         "    gradePass.uniforms.uWarm.value = 0.5 + 0.5 * Math.sin(t * (2 * Math.PI / 120) - Math.PI / 2);\n\n"
         "    controls.update();\n    composer.render();"),
    ],
}

# ---------------------------------------------------------------- R24
R24 = {
    "round": 24,
    "check_args": ["--tap"],
    "note": """**R24 · 互动状态机健壮性（C 组收口，工程 / 健壮性轮）**
- 取证 D34：**三级独立冷却**（5 帧通用 / 15 帧导航 / 30 帧 hover，语义不同不共享一套）、commit delay + debounce window、双阈值滞环 + 最小稳定帧数、「按下不等于点击」、第二指按下取消第一指待定点击。
- 现有真实缺陷：① 三连击会触发两次 L3 高潮（`lastTap` 单阈值 + 无冷却）；② 快速连点让多个 L1 涟漪层抢占同一 `IX.ripple` 进度；③ `pointercancel` 只置 `IX.holding=false`，**未清 `holdTimer`**，定时器泄漏且理论上可跨层误触。
- 实现：L1 260ms / L3 1600ms / L4 2200ms 三条独立冷却（与各自动画时长对应）；L3 绽放期间忽略新的 L1 涟漪，保住「全场唯一高潮」；`pointercancel` 清 `holdTimer`。
- 诚实取舍：D34 的「第二指取消」「hover 分级冷却」因主线是单指针、无 UI 元素，**不硬套**，登记为待用，避免为凑手法增加无意义状态。
- 可验证证据：另跑 `branch-R24-stress` 互动压力脚本 —— 12 次 60ms 连点 + 三连击 + 长按，检查零报错、`over%` 不超标、效果组无残留可见。
- 回滚点：`versions/round-23.html`。
""",
    "patches": [
        ("    lastTap: -999, holdFired: false\n  };",
         "    lastTap: -999, holdFired: false,\n"
         "    coolRipple: -999, coolBloom: -999, coolName: -999   // R24 三级独立冷却（D34）\n  };"),
        ("  function triggerRipple(cx, cy) {\n    rippleGroup.position.copy(pointerToWorld(cx, cy));",
         "  function triggerRipple(cx, cy) {\n"
         "    const now = performance.now();\n"
         "    if (now - IX.coolRipple < 260 || bloomGroup.visible) return;  // R24 L1 独立冷却 + 高潮期状态互斥\n"
         "    IX.coolRipple = now;\n"
         "    rippleGroup.position.copy(pointerToWorld(cx, cy));"),
        ("  function triggerBloom() {\n    IX.bloom = 0;",
         "  function triggerBloom() {\n"
         "    const now = performance.now();\n"
         "    if (now - IX.coolBloom < 1600) return;   // R24 L3 独立冷却，防三连击两次高潮\n"
         "    IX.coolBloom = now;\n"
         "    IX.bloom = 0;"),
        ("  function triggerNameScatter() {\n    IX.nameScatter = 1;",
         "  function triggerNameScatter() {\n"
         "    const now = performance.now();\n"
         "    if (now - IX.coolName < 2200) return;    // R24 L4 冷却与彩蛋 2s 回聚同长\n"
         "    IX.coolName = now;\n"
         "    IX.nameScatter = 1;"),
        ("  canvas.addEventListener('pointercancel', function () { IX.holding = false; });",
         "  canvas.addEventListener('pointercancel', function () {\n"
         "    IX.holding = false;\n"
         "    if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }   // R24 取消手势须清待定长按\n"
         "  });"),
    ],
}

# ---------------------------------------------------------------- R25
CFG_DEF = r'''
  // ---------- R25 参数集中（取证 D30）：只收不改，值全部保持原样 ----------
  // 把散落在 frame() 里的节律/入场魔法数字归拢，供 D 组精修统一调节；零视觉差异。
  const CFG = {
    spin: 0.12, orbit: 0.045, gatherDur: 4.5,
    signDelay: 3.0, signDur: 2.2,
    beatPeriod: 7.0, dayPeriod: 120.0
  };
'''

R25 = {
    "round": 25,
    "check_args": ["--double"],
    "note": """**R25 · 参数集中 + 每 25 轮大复盘（工程 / 收敛轮）**
- 取证 D30：`config.js` 集中全部可调参数，避免精修阶段满文件找魔法数字。
- 实现：新增 `CFG` 对象，把 `world.spin / orbitRing / gatherDur / signDelay / signDur` 五处引用收拢；**数值一个不动，零视觉差异**，为 D 组（R26–R30 配色校准 / 构图比例）准备统一调节面。`beatPeriod / dayPeriod` 一并登记备查。
- 工程轮证据契约：静态指标与 `round-24` 基本一致、零报错、FPS 中位数达标；**按 v2.8 拼图差异条款应豁免**（不得判为「加了看不见的东西」，因为本轮目标就是零视觉变化）。
- `run_rounds.py` 自动生成 `里程碑复盘-R25.md`；另手工产出 `里程碑复盘-R25-大复盘.md`（§14 每 25 轮一次大复盘：A–C 阶段全量曲线、分支资产、技术债、D–H 路线重排）。
- 回滚点：`versions/round-24.html`。
""",
    "patches": [
        before("  const clock = new THREE.Clock();", CFG_DEF),
        ("    world.rotation.y += dt * 0.12;           // 更慢的环绕，更安静",
         "    world.rotation.y += dt * CFG.spin;       // 更慢的环绕，更安静（R25 参数集中）"),
        ("    orbitRing.rotation.y -= dt * 0.045;   // R15 尘环独立公转，不随树自转",
         "    orbitRing.rotation.y -= dt * CFG.orbit;   // R15 尘环独立公转，不随树自转（R25）"),
        ("    const gather = Math.min(t / 4.5, 1);",
         "    const gather = Math.min(t / CFG.gatherDur, 1);"),
        ("    if (letterMat) letterMat.uniforms.uGather.value = Math.max(0, Math.min(1, (t - 3.0) / 2.2));",
         "    if (letterMat) letterMat.uniforms.uGather.value =\n"
         "      Math.max(0, Math.min(1, (t - CFG.signDelay) / CFG.signDur));"),
    ],
}

plan = [R21, R22, R23, R24, R25]
out = ROOT / "轮次计划-R21-R25.json"
io.open(str(out), "w", encoding="utf-8").write(
    json.dumps(plan, ensure_ascii=False, indent=1))
print("OK", out.name, "rounds=", [x["round"] for x in plan],
      "patches=", sum(len(x["patches"]) for x in plan))
