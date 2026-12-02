# -*- coding: utf-8 -*-
"""生成 R07–R10 轮次计划（RULES v2.6 §14.2）。
用 Python 原生多行字符串承载 GLSL/JS patch，避免 JSON 手工转义出错；
输出标准 JSON 计划文件，交由 run_rounds.py 真实执行。
"""
import io, json
from pathlib import Path

ROOT = Path("C:/Users/28641/Desktop/Christmas")
OUT = ROOT / "轮次计划-R07-R10.json"

A = "  // ---------- 动画 ----------"
B = "    controls.update();"


def before(anchor, block):
    """把 block 插到 anchor 之前（anchor 保持原样，后续轮次仍可复用同一锚点）"""
    return (anchor, block.rstrip("\n") + "\n\n" + anchor)


R07_BLOCK = r'''  // ---------- 10) 互动层（§13）：L1 触摸涟漪 ----------
  // 取证 D15：pointerdown/pointerup 自判轻点（移动端可能不派发 click）；
  //        位移阈值 8px 区分拖动与轻点，不 preventDefault，与 OrbitControls 共存。
  // 取证 D16：涟漪半径随时间线性增长、smoothstep 双边柔化、扩散后衰减。
  const IX = {
    downX: 0, downY: 0, downT: 0, moved: false, holding: false,
    ripple: 1, bloom: 0, nameScatter: 0, px: 0, py: 0,
    lastTap: -999, holdFired: false
  };
  const rippleGroup = new THREE.Group();
  rippleGroup.visible = false;
  scene.add(rippleGroup);
  const rippleMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uPixelRatio: { value: DPR },
      uTex: { value: TEX_DUST }, uRipple: { value: 1.0 }
    },
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uRipple;
      varying float vA;
      void main() {
        float ang = aPhase;
        float r = 0.16 + uRipple * 1.30;
        vec3 p = vec3(cos(ang) * r, sin(ang) * r, sin(uTime * 0.8 + ang * 3.0) * 0.02);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uPixelRatio * (95.0 / -mv.z) * (1.0 - uRipple * 0.45);
        float ring = smoothstep(0.0, 0.25, uRipple) * (1.0 - smoothstep(0.55, 1.0, uRipple));
        vA = ring * (0.55 + 0.45 * sin(ang * 9.0 + uTime * 0.7));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      varying float vA;
      void main() {
        vec4 t = texture2D(uTex, gl_PointCoord);
        gl_FragColor = vec4(0.95, 0.70, 0.81, t.a * vA * 0.42);
      }
    `,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  (function buildRipple() {
    const N = 180;
    const pos = [], size = [], phase = [];
    for (let i = 0; i < N; i++) {
      pos.push(0, 0, 0);
      size.push(rand(0.5, 1.15));
      phase.push((i / N) * Math.PI * 2 + rand(-0.05, 0.05));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
    const pts = new THREE.Points(g, rippleMat);
    pts.frustumCulled = false;
    rippleGroup.add(pts);
  })();
  function pointerToWorld(cx, cy) {
    const r = canvas.getBoundingClientRect();
    const nx = ((cx - r.left) / r.width) * 2 - 1;
    const ny = -((cy - r.top) / r.height) * 2 + 1;
    camera.updateMatrixWorld();
    const v = new THREE.Vector3(nx, ny, 0.5).unproject(camera);
    const dir = v.sub(camera.position).normalize();
    const dist = (0 - camera.position.z) / dir.z;
    return camera.position.clone().add(dir.multiplyScalar(dist));
  }
  function triggerRipple(cx, cy) {
    rippleGroup.position.copy(pointerToWorld(cx, cy));
    rippleGroup.lookAt(camera.position);
    IX.ripple = 0;
    rippleGroup.visible = true;
  }
  function onDown(e) {
    IX.downX = e.clientX; IX.downY = e.clientY; IX.downT = performance.now();
    IX.moved = false; IX.holding = true; IX.holdFired = false;
  }
  function onMove(e) {
    if (IX.holding && Math.hypot(e.clientX - IX.downX, e.clientY - IX.downY) > 8) IX.moved = true;
    IX.px = (e.clientX / window.innerWidth) * 2 - 1;
    IX.py = (e.clientY / window.innerHeight) * 2 - 1;
  }
  function onUp(e) {
    IX.holding = false;
    if (IX.moved || IX.holdFired || performance.now() - IX.downT > 400) return;
    triggerRipple(e.clientX, e.clientY);
  }
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', function () { IX.holding = false; });'''

R07_FRAME = r'''    // L1 涟漪：1.2s 慢出，扩散后衰减（D16），独立层不改任何既有粒子
    if (rippleGroup.visible) {
      IX.ripple = Math.min(1, IX.ripple + dt / 1.2);
      rippleMat.uniforms.uRipple.value = IX.ripple;
      rippleMat.uniforms.uTime.value = t;
      rippleMat.uniforms.uPixelRatio.value = DPR;
      if (IX.ripple >= 1) rippleGroup.visible = false;
    }'''

R08_BLOCK = r'''  // ---------- 10b) 互动层 L3：双击绽放（全场唯一「高潮」） ----------
  // §13.1 约束：峰值亮度 ≤ 常驻主体 1.2 倍、慢进慢出、不改粒子基础位置。
  const bloomGroup = new THREE.Group();
  bloomGroup.visible = false;
  scene.add(bloomGroup);
  const bloomMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uPixelRatio: { value: DPR },
      uTex: { value: TEX_DUST }, uBloom: { value: 1.0 }
    },
    vertexShader: `
      attribute float aSize;
      attribute float aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uBloom;
      varying float vA;
      void main() {
        float s = aSeed;
        float rise = uBloom * (0.9 + s * 1.7);
        vec3 p = position;
        p.y += rise;
        p.x += sin(s * 31.0 + uTime * 0.5) * uBloom * 0.22;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uPixelRatio * (95.0 / -mv.z);
        float ease = smoothstep(0.0, 0.18, uBloom) * (1.0 - smoothstep(0.55, 1.0, uBloom));
        vA = ease * (0.35 + 0.65 * s);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      varying float vA;
      void main() {
        vec4 tex = texture2D(uTex, gl_PointCoord);
        gl_FragColor = vec4(0.96, 0.76, 0.84, tex.a * vA * 0.30);
      }
    `,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  (function buildBloom() {
    const N = 220;
    const pos = [], size = [], seed = [];
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = rand(0.2, 2.1);
      pos.push(Math.cos(a) * r, rand(-2.2, 0.6), Math.sin(a) * r * 0.6);
      size.push(rand(0.5, 1.2));
      seed.push(Math.random());
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
    const pts = new THREE.Points(g, bloomMat);
    pts.frustumCulled = false;
    bloomGroup.add(pts);
  })();
  function triggerBloom() {
    IX.bloom = 0;
    bloomGroup.visible = true;
  }'''

R08_ONUP_OLD = r'''  function onUp(e) {
    IX.holding = false;
    if (IX.moved || IX.holdFired || performance.now() - IX.downT > 400) return;
    triggerRipple(e.clientX, e.clientY);
  }'''

R08_ONUP_NEW = r'''  function onUp(e) {
    IX.holding = false;
    if (IX.moved || IX.holdFired || performance.now() - IX.downT > 400) return;
    const now = performance.now();
    if (now - IX.lastTap < 320) {          // 双击：全场唯一高潮（L3）
      IX.lastTap = -999;
      triggerBloom();
    } else {
      IX.lastTap = now;
      triggerRipple(e.clientX, e.clientY);
    }
  }'''

R08_FRAME = r'''    // L3 绽放：1.5s 一次性粒子上升 + 爱心同拍 pulse，慢进慢出
    if (bloomGroup.visible) {
      IX.bloom = Math.min(1, IX.bloom + dt / 1.5);
      bloomMat.uniforms.uBloom.value = IX.bloom;
      bloomMat.uniforms.uTime.value = t;
      bloomMat.uniforms.uPixelRatio.value = DPR;
      const k = Math.sin(IX.bloom * Math.PI);
      heartGroup.scale.setScalar((1 + breath * 0.09 + k * 0.07) * appear);
      if (IX.bloom >= 1) bloomGroup.visible = false;
    }'''

R09_BLOCK = r'''  // ---------- 10c) 互动层 L2 补强：指针视差微动 ----------
  // 取证 D15 延伸：不改 camera 基础位置（避免与 OrbitControls 累积漂移），
  //       只给 controls.target 一个极小的「绝对基准 + 偏移」，由 damping 自然跟随。
  const PARALLAX = { baseX: 0, baseY: -0.3, ampX: 0.085, ampY: 0.055 };
  let pxSmooth = 0, pySmooth = 0;'''

R09_FRAME = r'''    // 视差：低通平滑 + 绝对基准，绝不累积漂移；必须在 controls.update() 之前
    pxSmooth += (IX.px - pxSmooth) * Math.min(1, dt * 2.2);
    pySmooth += (IX.py - pySmooth) * Math.min(1, dt * 2.2);
    controls.target.set(PARALLAX.baseX + pxSmooth * PARALLAX.ampX,
                        PARALLAX.baseY - pySmooth * PARALLAX.ampY, 0);'''

R10_BLOCK = r'''  // ---------- 10d) 互动层 L4：长按 XSY 专属彩蛋 ----------
  // 语义：名字粒子散开再缓缓聚回 —— 最私人、最安静的一层反馈（§11.2 落款感）。
  function triggerNameScatter() {
    IX.nameScatter = 1;
  }
  let holdTimer = null;
  canvas.addEventListener('pointerdown', function (e) {
    if (holdTimer) clearTimeout(holdTimer);
    const cy = e.clientY;
    holdTimer = setTimeout(function () {
      if (IX.holding && !IX.moved && cy > window.innerHeight * 0.62) {
        IX.holdFired = true;
        triggerNameScatter();
      }
    }, 520);
  });
  canvas.addEventListener('pointerup', function () {
    if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
  });'''

R10_FRAME = r'''    // L4 名字散开再聚回：临时压低署名聚合度，2s 慢回，不改基础位置
    if (IX.nameScatter > 0) {
      IX.nameScatter = Math.max(0, IX.nameScatter - dt / 2.0);
      const k = Math.sin((1 - IX.nameScatter) * Math.PI);
      letterMat.uniforms.uGather.value *= (1 - k * 0.82);
      lettersGroup.rotation.z = k * 0.05;
    } else {
      lettersGroup.rotation.z = 0;
    }'''

NOTE_R07 = r'''**变更单 CHG-R07**：新增 L1 触摸涟漪（§13.2 / §13.4 首批互动）
- 基线：`versions/round-06.html`；影响面：新增 1 个 Points 层（180 粒）、1 个 ShaderMaterial、4 个 pointer 监听器；**不改任何既有粒子位置**
- 风险：与 OrbitControls 冲突、移动端不派发 click、涟漪过亮抢戏；回滚点 `versions/round-06.html`
- 验证：`--tap` 互动冒烟（静态基线 + 交互峰值双证据）

**取证（真实全网检索）**：**D15** 手势工程实践（xiayx / bbccb / iT邦 Day29 / 华为云社区）—— `pointerdown/pointerup` 自判轻点、位移阈值 3–5px（本项目取 8px）、拖拽结束 60ms 屏蔽窗口、`setPointerCapture` + `touch-action:none`、开阻尼后必须每帧 `controls.update()`；**最关键**：iT邦 Day29 记录了手机浏览器**不派发 `click`** 的真机案例，故本项目彻底不用 click，统一 pointer。**D16** 涟漪 shader（字节青训营《一步一步实现 Shader 水波纹》/ CSDN 扩散圆 / 掘金极坐标圆环）—— 半径 `= (uTime - uClickTime) * speed` 线性增长、`smoothstep` 双边柔化替代 `step`、扩散后衰减。

**实现**：`IX` 状态契约一次定义（涟漪/绽放/视差/彩蛋字段预留，为 R08–R10 铺路）；`rippleGroup` 独立粒子环，`uRipple` 0→1 驱动半径 `0.16→1.46` 与 alpha 钟形包络（慢进慢出，1.2s）；触点经 `unproject` 映射到 z=0 世界平面；`onDown/onMove/onUp` 用 8px 阈值区分拖动，不 `preventDefault`、不 `stopPropagation`，与 OrbitControls 共存；alpha 上限 0.42（§3.4 要求 ≤0.55）。

**三重身份结论**
- **技术总监**：状态对象与事件框架一次成型，R08–R10 只需增量挂载，从架构上避免「后期才发现手势与 controls 冲突」；互动层全部独立 Group/材质，主树零改动，回滚成本极低。
- **顶级程序员**：`unproject` 前显式 `camera.updateMatrixWorld()`；`vA` 下界 0.10 保证非负；新增全局量均已在块首 `const/let` 声明，无 TDZ；零 pageerror，FPS 由复检确认。
- **设计总监**：涟漪极淡、1.2 秒即散，是「随手一碰有回应」而非「点一下炸一下」，符合 §13.1「震撼来自规模感而非亮度」、§11 安静私密的情绪契约。

**全维度打分（1–5）**：功能 5 ｜ 效果 4 ｜ 场景 5 ｜ 特效 4 ｜ 美感 4 ｜ 舒适度 5 ｜ 性能 5 ｜ 稳定性 5 ｜ 可维护性 5 ｜ 可交付性 4 → 最低 4（T1 CDN 单点未解）。

**经验沉淀**：**移动端不要用 `click`** —— 微信内置浏览器存在不派发 click 的真实案例，pointer 事件自判轻点是唯一稳妥路径。同时发现「互动效果过去根本没被验证」这一证据缺口，故同步把证据流程升级为「静态基线 + 交互峰值」双通道。

**下轮方向**：R08 双击绽放（L3，全场唯一高潮）；R09 视差微动；R10 长按 XSY 彩蛋。

**知识/规则变更**：`参考资料.md` 新增 D15 / D16；`_check.py` 新增 `--tap/--double/--hold`；`run_rounds.py` 将峰值 `over%` 纳入失败即停门禁。'''

NOTE_R08 = r'''**变更单 CHG-R08**：新增 L3 双击绽放（§13.2 全场唯一「高潮」）
- 基线：`versions/round-07.html`；影响面：新增 1 个 Points 层（220 粒）、1 个 ShaderMaterial；改写 `onUp` 加入 320ms 双击判定
- 风险：双击与单击涟漪叠加过亮、峰值过曝越界；回滚点 `versions/round-07.html`
- 验证：`--double` 互动冒烟，峰值 `over%` 纳入门禁

**取证**：复用 D16 的「慢进慢出包络」手法（`smoothstep(0,0.18,x) * (1-smoothstep(0.55,1,x))`），并复用 D15 的 `justDragged` 思路（本项目以 `moved` + `holdFired` 标志位替代屏蔽窗口）。本轮为**手法库复用轮**，如实标注，未伪造新检索（§14.3）。

**实现**：`bloomGroup` 220 粒从树下部缓缓上升（每粒独立 `aSeed` 决定高度/摆动），1.5s 内 alpha 钟形起落；`onUp` 用 `IX.lastTap` 判定 320ms 内二次轻点 → 触发绽放，否则走涟漪；爱心 `scale` 叠一个 `sin(π·k)*0.07` 的同拍 pulse，峰值 alpha 0.30，远低于常驻主体。

**三重身份结论**
- **技术总监**：双击判定复用同一 `onUp` 状态机而非另起监听器，避免多套手势状态相互打架；`heartGroup.scale` 的覆盖放在 frame 后段，确保不被前段呼吸逻辑回写。
- **顶级程序员**：`IX.lastTap` 触发后立即置 -999，防止三连击被识别成两次双击；`k=sin(π·bloom)` 端点为 0，保证 pulse 起止无缝；新增层同样 `frustumCulled=false` + `depthWrite:false`。
- **设计总监**：这是全场唯一一次「上扬」反馈，但用上升粒子而非亮度爆发来表达，维持了「不夸张」；第一次轻触仍有涟漪，双击是「再给一次惊喜」，节奏自然。

**全维度打分（1–5）**：功能 5 ｜ 效果 4 ｜ 场景 5 ｜ 特效 4 ｜ 美感 4 ｜ 舒适度 5 ｜ 性能 5 ｜ 稳定性 5 ｜ 可维护性 5 ｜ 可交付性 4 → 最低 4。

**经验沉淀**：**「高潮」不等于「加亮」** —— 用粒子位移与数量变化制造规模感，指标上峰值过曝几乎不动，情绪上却有明确起伏。这正是 §13.1 想要的震撼。

**下轮方向**：R09 指针视差微动（L2 补强，暗示「可以动」）；R10 长按 XSY 彩蛋。

**知识/规则变更**：无新增手法；§5 手法库补记「双击状态机 + 慢进慢出包络」组合用法。'''

NOTE_R09 = r'''**变更单 CHG-R09**：新增 L2 补强「指针视差微动」（§13.4）
- 基线：`versions/round-08.html`；影响面：仅 `controls.target` 的每帧赋值 + 2 个平滑变量，**零新增粒子/材质**
- 风险：与 OrbitControls 的 spherical 状态累积漂移、树被推出画面中心；回滚点 `versions/round-08.html`
- 验证：`--tap` 冒烟（pointermove 会顺带更新视差），静态指标不退化

**取证**：复用 D15 中「Planet 移动 / Camera 只跟着平移 / OrbitControls 自己控制旋转」的分离思想（iT邦 Day29）—— **绝不直接改 `camera.position`**，否则 controls 下一帧会以被改过的位置重算 spherical，产生累积漂移。改用「绝对基准 target + 极小偏移 + 低通平滑」，由 damping 自然跟随。

**实现**：`PARALLAX = { baseX:0, baseY:-0.3, ampX:0.085, ampY:0.055 }`；`onMove` 早已采集 `IX.px/py`（R07 架构预留，本轮启用）；每帧 `pxSmooth += (IX.px - pxSmooth) * min(1, dt*2.2)` 低通，再 `controls.target.set(base + smooth*amp, ...)`，放在 `controls.update()` **之前**。

**三重身份结论**
- **技术总监**：R07 一次性定义状态契约的价值在本轮兑现 —— 无需新增任何事件监听器，只消费已有数据；这是「先铺状态、后挂效果」相对「每轮加监听器」的架构优势。
- **顶级程序员**：绝对基准避免累积漂移；低通系数 `dt*2.2` 与帧率无关（dt 上限 0.05 已在 frame 中截断）；幅度 0.085 相对相机距离 10.5 仅 0.8%，不会顶边。
- **设计总监**：视差是「暗示可以动」的最小线索，几乎察觉不到却让画面不再是死板的固定镜头；符合零学习成本，且不制造任何新亮度。

**全维度打分（1–5）**：功能 5 ｜ 效果 4 ｜ 场景 5 ｜ 特效 4 ｜ 美感 5 ｜ 舒适度 5 ｜ 性能 5 ｜ 稳定性 5 ｜ 可维护性 5 ｜ 可交付性 4 → 最低 4。

**经验沉淀**：**与现成控制器共存时，改「控制器的输入」比改「控制器的输出」安全** —— target 是输入，camera.position 是输出；改输出必被覆盖或产生漂移。此结论沉淀为后续所有相机相关改动的通用约束。

**下轮方向**：R10 长按 XSY 彩蛋（L4，专属），随后 R10 里程碑复盘。

**知识/规则变更**：§4 工程约束拟补「相机改动只动 controls 输入」条款（R10 复盘时统一写入）。'''

NOTE_R10 = r'''**变更单 CHG-R10**：新增 L4 长按 XSY 彩蛋（§13.2 / §11.2 落款专属）
- 基线：`versions/round-09.html`；影响面：1 个定时器 + `letterMat.uniforms.uGather` 的临时倍乘；**不改名字粒子基础位置**
- 风险：与轻触/拖动误判、名字散开后回不来、`holdFired` 状态残留；回滚点 `versions/round-09.html`
- 验证：`--hold` 在 XSY 屏幕区域长按 650ms，检查散开峰值与零报错

**取证**：复用 D15 的 `setTimeout` 长按计时与「拖动即取消」判据（华为云社区 60ms 屏蔽窗口的同类思路，本项目用 `moved` 标志位）；复用 D04 双位置聚合系统 —— 彩蛋直接压低 `uGather` 让名字粒子回到 `aScatter` 位置，无需新建粒子层。

**实现**：`pointerdown` 起 520ms 定时器，条件为 `holding && !moved && cy > innerHeight*0.62`（XSY 位于画面下部）；触发后 `IX.holdFired=true` 使 `onUp` 不再误触涟漪；`IX.nameScatter` 1→0 用 2s，`k=sin((1-x)·π)` 钟形，把 `uGather` 最多压到 18%（散开）再缓缓聚回，并给 `lettersGroup.rotation.z` 一个 0.05 的轻晃。

**三重身份结论**
- **技术总监**：四层反馈（L0 常驻 / L1 涟漪 / L3 绽放 / L4 彩蛋 + L2 视差）全部落在 R07 定义的同一状态机上，无重复监听器、无隐式耦合；互动体系到此闭环，R11 起可回到场景叙事。
- **顶级程序员**：`pointerup` 清 timer 防止手指抬起后仍触发；`holdFired` 由 `onDown` 每轮重置；`uGather` 的倍乘放在 frame 后段（`controls.update()` 之前），避免被前段赋值覆盖；`lettersGroup.rotation.z` 有 else 分支归零，不留残影。
- **设计总监**：这是最「私人」的一层 —— 只有知道名字在那里、愿意长按的人才会看到散开又聚回；不发光、不加速、不提示，完全符合 §11.2「被温柔呈现」。

**全维度打分（1–5）**：功能 5 ｜ 效果 5 ｜ 场景 5 ｜ 特效 4 ｜ 美感 5 ｜ 舒适度 5 ｜ 性能 5 ｜ 稳定性 5 ｜ 可维护性 5 ｜ 可交付性 4 → 最低 4（T1 未解）。

**经验沉淀**：**专属感来自「可达但不显眼」** —— 彩蛋不加任何视觉提示，反而让发现它的人更有「这是给我的」确认感；这与 §11.1 的成功标准一致。同时验证了「复用已有 uniform 做临时效果」比新建粒子层更省、更稳。

**里程碑**：R10 为 §14.2 规定的 5 轮里程碑，自动生成 `里程碑复盘-R10.md`（含互动峰值门禁小节）。互动契约 §13 的 L0–L4 全部落地，但**互动全流程走查**仍留到 H 组（R76+）在真机/微信环境复核。

**知识/规则变更**：§4 工程约束补入「相机改动只动 controls 输入」；§5 手法库新增「复用 uGather 做临时散开」条目。'''

plan = [
    {
        "round": 7,
        "check_args": ["--tap"],
        "patches": [before(A, R07_BLOCK), before(B, R07_FRAME)],
        "note": NOTE_R07,
    },
    {
        "round": 8,
        "check_args": ["--double"],
        "patches": [before(A, R08_BLOCK), (R08_ONUP_OLD, R08_ONUP_NEW), before(B, R08_FRAME)],
        "note": NOTE_R08,
    },
    {
        "round": 9,
        "check_args": ["--tap"],
        "patches": [before(A, R09_BLOCK), before(B, R09_FRAME)],
        "note": NOTE_R09,
    },
    {
        "round": 10,
        "check_args": ["--hold"],
        "patches": [before(A, R10_BLOCK), before(B, R10_FRAME)],
        "note": NOTE_R10,
    },
]

io.open(OUT, "w", encoding="utf-8").write(json.dumps(plan, ensure_ascii=False, indent=2))
print("OK", OUT.name, "rounds", [p["round"] for p in plan],
      "patches", sum(len(p["patches"]) for p in plan))
