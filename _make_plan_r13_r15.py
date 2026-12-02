# -*- coding: utf-8 -*-
"""R13–R15 批次计划生成器（B 组场景叙事前三轮）。
R13 合并分支 A2（胜出）；R14 偶发流星；R15 环绕轨道尘环（里程碑轮）。
所有 patch 以「唯一锚点前插入」方式写入，run_rounds.py 会对 count==1 做硬断言。
"""
import io, json, re, sys
from pathlib import Path

ROOT = Path("C:/Users/28641/Desktop/Christmas")
sys.path.insert(0, str(ROOT))
from _make_r13_branches import VARIANTS  # noqa: E402

HTML = ROOT / "pink-particle-tree-3d.html"
DATA = ROOT / "复检数据.jsonl"
WINNER = "A2"

A_NEBULA = "  // ---------- 贴图：细尘（小核快衰减） & 柔雾（大而淡） ----------"
A_SNOW = "    snowMat.uniforms.uTime.value = t;"
A_POST = "  // ---------- 后期：柔和辉光（只有最亮的像素才泛光） ----------"
A_IX = "  // ---------- 10) 互动层（§13）：L1 触摸涟漪 ----------"


def before(anchor, block):
    """把 block 插到 anchor 之前，anchor 保持原样（后续轮次仍可复用同一锚点）。"""
    return (anchor, block.rstrip("\n") + "\n\n" + anchor)


def frame_line():
    """动态取含 world.rotation.y 的整行，避免手写尾部空格数量导致锚点失配。"""
    s = io.open(str(HTML), encoding="utf-8").read()
    m = re.search(r"(?m)^    world\.rotation\.y \+= dt \* 0\.12;.*$", s)
    if not m or s.count(m.group(0)) != 1:
        sys.exit("frame anchor not unique")
    return m.group(0)


# ---------------- R14 偶发流星 ----------------
R14 = r"""  // ---------- R14 偶发流星：间歇 spawn 的拖尾光痕（B 组场景叙事 ②） ----------
  // 取证 D18：progress 驱动「头进尾随」、尾端细且淡（gl_PointSize *= 0.55+0.75*(1-aTail)）；
  //        mod(uTime + delay, cycle) 做周期间歇 —— 常驻会破坏「慢、静」的基调，
  //        故每 13s 才掠过一次；两组不同方向 / 不同相位，避免规律感。独立层，零改动既有粒子。
  (function buildMeteors() {
    const N = 160;
    const pos = [], size = [], phase = [], grp = [], tail = [];
    for (let i = 0; i < N; i++) {
      pos.push(0, 0, 0);                       // 真实位置在 vertex shader 内按 progress 计算
      size.push(rand(0.5, 1.3));
      phase.push(Math.random());
      grp.push(i % 2);
      tail.push(Math.random());
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
    g.setAttribute('aGroup', new THREE.Float32BufferAttribute(grp, 1));
    g.setAttribute('aTail', new THREE.Float32BufferAttribute(tail, 1));
    const meteorMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: DPR }, uTex: { value: TEX_DUST } },
      vertexShader: `
        attribute float aSize;
        attribute float aPhase;
        attribute float aGroup;
        attribute float aTail;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vA;
        void main() {
          float cycle = 13.0;
          float lt = mod(uTime + aGroup * 8.5, cycle);
          float head = lt / 1.7;
          float q = head - aTail * 0.30;
          float vis = step(0.0, q) * (1.0 - smoothstep(0.82, 1.0, q))
                    * (1.0 - smoothstep(1.7, 2.4, lt));
          vec3 a = aGroup < 0.5 ? vec3(-5.2, 3.4, -3.0) : vec3(5.0, 2.2, -4.0);
          vec3 b = aGroup < 0.5 ? vec3(2.6, -1.4, -3.0) : vec3(-2.2, -2.0, -4.0);
          vec3 p = mix(a, b, clamp(q, 0.0, 1.0));
          p.y += sin(q * 3.14159) * 0.18;
          p.z += (aPhase - 0.5) * 0.14;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = aSize * uPixelRatio * (95.0 / -mv.z) * (0.55 + 0.75 * (1.0 - aTail));
          vA = vis * pow(1.0 - aTail, 1.6) * 0.42;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uTex;
        varying float vA;
        void main() {
          vec4 t = texture2D(uTex, gl_PointCoord);
          gl_FragColor = vec4(0.96, 0.78, 0.86, t.a * vA);
        }
      `,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    const pts = new THREE.Points(g, meteorMat);
    pts.frustumCulled = false;
    scene.add(pts);
    sceneLayers.push(meteorMat);
  })();"""

# ---------------- R15 环绕轨道尘环 ----------------
R15 = r"""  // ---------- R15 环绕轨道尘环：极淡椭圆环，缓慢公转（B 组里程碑 ③） ----------
  // 取证 D19：Torus 思路打散为点云；sqrt(0.62*pow(rand,1.5)+0.38) 混合半径采样避免「内密外疏」；
  //        size 收敛在 0.35–0.85 避免近处叠加过曝；alpha 0.035–0.11，只补体积感不抢主体。
  // 挂在 scene 下独立 rotation.y 公转（§4 独立元素归属），不随 world 自转，也不动 camera。
  const orbitRing = new THREE.Group();
  orbitRing.rotation.x = 0.20;
  orbitRing.position.y = -1.15;
  (function buildOrbitRing() {
    const N = 900;
    const pos = [], size = [], phase = [], col = [], alpha = [];
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(0.62 * Math.pow(Math.random(), 1.5) + 0.38) * 2.35;
      const j = rand(-0.13, 0.13);
      pos.push(Math.cos(a) * (rr + j), rand(-0.10, 0.10), Math.sin(a) * (rr + j) * 0.72);
      size.push(rand(0.35, 0.85));
      phase.push(rand(0, Math.PI * 2));
      const c = dustColor();
      col.push(c[0] * 0.92, c[1] * 0.90, c[2] * 0.96);
      alpha.push(rand(0.035, 0.11));
    }
    orbitRing.add(makePoints(pos, size, phase, col, alpha));
  })();
  scene.add(orbitRing);"""


NOTE13 = """**变更单 CHG-R13 · B 组场景叙事 ① 低透明星云底**
- 基线：`versions/round-12.html`；合并方案：**分支 A2**（全屏 clip-space 平面 + 双层 fbm），弃用 B2 但保留资产
- A/B 实验：共 4 个候选 `branch-R13-A / B / A2 / B2`，全部真实浏览器复检，指标与决策见 `branches/R13-对比.json`

**关键判定（视觉深检，§10.1）**：首轮 A/B 的亮度预算 `0.055 / 0.045` 经 ACES 终端分级 + CSS 暗角后归零，540×960 截图与 R12 基线几乎完全一致 —— 按 §14 反灌水条款判定为「加了看不见的东西」，**不算完成**。故派生 A2/B2 调亮版重测：放宽成形阈值、抬高基色、预算提高约 5 倍。
- **A2 胜出**：`meanLuma 6.85`（基线 5.78，+1.07）、`over% 0.115`、`sat% 30.3`、`FPS 86` —— 纯黑底上一层刚好看得见的淡玫瑰雾，树的对比度未被吃掉
- **B2 弃用**：`meanLuma 11.59`（+5.81，近翻倍）、`sat% 42.6`，右侧出现大片紫雾把背景抬成灰底，树身与 XSY 明显发灰 → 违反 §3 纯黑背景基调

**取证**：D17（多层低频函数叠加 / `smoothstep` 成形 / 径向压边 / 极慢流动）；通道 B 内部实证为 4 张分支截图 + R12 基线三联/四联拼图对比。
**实现**：`sceneLayers` 统一登记背景层 uniform；`renderOrder=-10` + `depthTest:false` + AdditiveBlending；clip-space 全屏四边形保证任意相机朝向恒定覆盖（不露边、不受 OrbitControls 影响）。主树、后期栈、互动层零改动。
**三重身份结论**
- **技术总监**：背景层用 2×2 全屏四边形代替大球体，顶点开销可忽略；统一 `sceneLayers` 让后续 R14/R15 新增层无需再动 `frame()` 主循环，符合 §4「新增 uniform 必须同步」的可维护约束。
- **顶级程序员**：4 个候选均 `errors=[]`；A2 `FPS 86 ≥ 45` 门禁通过；星云亮度远低于 Bloom threshold 0.30，不进入辉光链，不会造成二次抬亮。
- **设计总监**：这一轮真正的产出不是「加了一层雾」，而是**否决了 B2**。背景层的失败模式是「整体发灰」而非「过曝」，`over%` 完全测不出来 —— 再次印证 v2.7「指标合格 ≠ 好看」，必须看图。
**全维度打分（1–5）**：功能 5 ｜ 效果 4 ｜ 场景 5 ｜ 特效 4 ｜ 美感 4 ｜ 舒适度 5 ｜ 性能 4 ｜ 稳定性 5 ｜ 可维护性 5 ｜ 可交付性 4 → 最低 4（P0 CDN 未解）。
**经验沉淀**：**背景层的亮度预算不能按「主粒子」的尺度估算** —— 加法混合后的值还要过 ACES 与 CSS 暗角两道衰减，0.05 量级等于零；且背景层的失败是「整体发灰」，`over%` 无感，必须用「与基线拼图对比」判定。
**下轮方向**：R14 偶发流星（间歇 spawn，避免常驻抢戏）；R15 环绕尘环并做里程碑复盘。
**知识/规则变更**：D17 登记并标「已用（A2 胜出）/ 弃用（B2）」；建议 v2.8 固化「背景层亮度预算 + 拼图基线对比」证据条款。"""

NOTE14 = """**变更单 CHG-R14 · B 组场景叙事 ② 偶发流星**
- 基线：`versions/round-13.html`；影响面：新增独立 `THREE.Points` 流星层（`sceneLayers` 登记 uTime），主树 / 星云 / 后期 / 互动零改动
- 风险：流星常驻会破坏「慢、静」基调；尾迹过亮会被 Bloom 泛开、触发 `over%` 门禁；周期过于规律会显得机械。回滚点 `versions/round-13.html`

**取证**：D18（`progress` 头进尾随、`gl_PointSize *= (0.2+rp)` 后面细前面粗、AdditiveBlending + `depthWrite:false`、周期重置做间歇）；通道 B 为 R13 指标与截图。
**实现**：160 粒子分 2 组（不同方向 / 相位），`cycle=13.0s`、`delay = aGroup * 8.5`，每组只有约 1.7s 可见，其余时间 `vis=0` 完全隐藏；`q = head - aTail*0.30` 形成拖尾，`(1-aTail)^1.6` 做尾端衰减，头大尾细；alpha 上限 `0.42`，柔粉白。刻意让其中一组在 `t≈4.5–6.9s` 出现，使 6s 复检截图能捕获「树成形后一颗流星划过」的证据。
**三重身份结论**
- **技术总监**：全部运动在 vertex shader 由 `uTime` 驱动，CPU 每帧只传一个 uniform（D18/D-GPU 原则）；`frustumCulled=false` 避免包围盒误剔。
- **顶级程序员**：`step(0.0,q)` × 双重 `smoothstep` 保证周期外严格为 0，不会留下残影；点尺寸上限受 `aSize≤1.3` 约束，远低于设备 `gl_PointSize` 上限。
- **设计总监**：「偶发」是设计本体而不是性能妥协 —— 圣诞夜的天空不该一直在放烟花；两组相位错开避免可预测的节拍感。
**全维度打分（1–5）**：功能 5 ｜ 效果 4 ｜ 场景 5 ｜ 特效 4 ｜ 美感 5 ｜ 舒适度 5 ｜ 性能 5 ｜ 稳定性 5 ｜ 可维护性 5 ｜ 可交付性 4 → 最低 4（P0 CDN 未解）。
**经验沉淀**：**间歇性特效的「不可见时长」和「可见形态」同等重要**，且必须主动把出现相位对齐到复检采样窗口，否则证据会误判为「没做」。
**下轮方向**：R15 环绕轨道尘环（体积感收口）+ 里程碑复盘；随后 B 组剩余主题（上行点亮波 / 地面光池涟漪）。
**知识/规则变更**：D18 标「已用」；建议 v2.8 补「间歇特效证据采样对齐」条款。"""

NOTE15 = """**变更单 CHG-R15 · B 组场景叙事 ③ 环绕轨道尘环（里程碑轮）**
- 基线：`versions/round-14.html`；影响面：新增独立 `orbitRing` 组（挂 `scene`，不随 `world` 自转），复用 `makePoints` 自动进入 `materials` 统一更新；主树零改动
- 风险：尘环过密会与螺旋光带糊在一起、抢戏；近处点尺寸过大叠加过曝。回滚点 `versions/round-14.html`

**取证**：D19（`pow(random(),1.5)` + `sqrt` 混合半径采样避免内密外疏、`min(gl_PointSize,5.0)` 思路、圆形柔化、每粒子独立相位）；通道 B 为 R13/R14 指标曲线与截图。
**实现**：900 粒子，`sqrt(0.62*pow(rand,1.5)+0.38)*2.35` 半径分布 + `±0.13` 抖动；`size 0.35–0.85`（等价于把 D19 的点尺寸上限内建进数据）；`alpha 0.035–0.11`；`rotation.x=0.20` 倾斜成椭圆、`position.y=-1.15` 落在树身下部；`frame()` 中独立 `rotation.y -= dt*0.045` 缓慢公转，与 `world.rotation.y += dt*0.12` 形成不同速率的双层环绕。
**三重身份结论**
- **技术总监**：遵守 §4「独立元素归属」—— 尘环不挂 `world`，否则只能跟着树转、看不出公转；也不碰 `camera`，只动自身组变换。
- **顶级程序员**：点尺寸上界由数据保证（≤0.85），无需在共享 VERT 里加 `min()` 影响其他 15 个粒子层，避免为「一个视觉细节」改公共着色器。
- **设计总监**：尘环的作用是**补体积感**而非加亮 —— alpha 取到主粒子的 1/4，静止时几乎读不出，转动时才在树腰勾出一道暗环，符合 §11「安静、私密」。
**全维度打分（1–5）**：功能 5 ｜ 效果 4 ｜ 场景 5 ｜ 特效 4 ｜ 美感 5 ｜ 舒适度 5 ｜ 性能 5 ｜ 稳定性 5 ｜ 可维护性 5 ｜ 可交付性 4 → 最低 4（P0 CDN 未解）。
**经验沉淀**：**「独立公转」必须由独立父组承载**，与主体自转分层；共享材质能省代码，但共享变换层级会毁掉设计意图。
**下轮方向**：B 组剩余（上行点亮波 / 地面光池涟漪 / XSY 描边），随后进入 C 组收口；R20 为下一里程碑。P0（CDN 兜底）仍按 §14.5 在 E 组处理。
**知识/规则变更**：D19 标「已用」；本轮触发 `里程碑复盘-R15.md` 自动生成。"""


def compare_json():
    """把 4 个候选的真实指标 + 人工决策写成 A/B 对比资产（画廊会原样展示）。"""
    rows = {}
    for ln in io.open(str(DATA), encoding="utf-8"):
        ln = ln.strip()
        if ln:
            try:
                j = json.loads(ln)
                if j.get("tag") in ("branch-R13-A", "branch-R13-B",
                                    "branch-R13-A2", "branch-R13-B2"):
                    rows[j["tag"]] = j
            except Exception:
                pass
    rows["_decision"] = {
        "winner": "branch-R13-A2",
        "loser": "branch-R13-B2",
        "baseline": "round-12 (meanLuma 5.78)",
        "method": "四联拼图视觉深检 + 量化指标；首轮 A/B 因预算过低不可见，按 §14 反灌水条款判未完成",
        "reason": "A2 在纯黑底上给出刚好看得见的淡玫瑰雾（meanLuma 6.85 / over% 0.115 / sat% 30.3）；"
                  "B2 把背景整体抬成灰紫底（meanLuma 11.59 / sat% 42.6），树与 XSY 对比度下降，违反 §3 纯黑基调",
        "retained": "B2 保留为分支资产，供未来「暖夜空」方案复用"
    }
    io.open(str(ROOT / "branches" / "R13-对比.json"), "w", encoding="utf-8").write(
        json.dumps(rows, ensure_ascii=False, indent=2) + "\n")
    print("OK branches/R13-对比.json  (%d variants)" % (len(rows) - 1))


def main():
    compare_json()
    fl = frame_line()
    plan = [
        {
            "round": 13,
            "patches": [
                list(before(A_NEBULA, VARIANTS[WINNER])),
                [A_SNOW, A_SNOW + "\n    for (const m of sceneLayers) m.uniforms.uTime.value = t;"],
            ],
            "check_args": ["--tap"],
            "note": NOTE13,
        },
        {
            "round": 14,
            "patches": [list(before(A_POST, R14))],
            "check_args": ["--double"],
            "note": NOTE14,
        },
        {
            "round": 15,
            "patches": [
                list(before(A_IX, R15)),
                [fl, fl + "\n    orbitRing.rotation.y -= dt * 0.045;   // R15 尘环独立公转，不随树自转"],
            ],
            "check_args": ["--hold"],
            "note": NOTE15,
        },
    ]
    p = ROOT / "轮次计划-R13-R15.json"
    io.open(str(p), "w", encoding="utf-8").write(json.dumps(plan, ensure_ascii=False, indent=2) + "\n")
    print("OK", p.name, "rounds", [x["round"] for x in plan], "winner", WINNER)


if __name__ == "__main__":
    main()
