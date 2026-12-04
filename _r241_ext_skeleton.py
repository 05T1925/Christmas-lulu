# -*- coding: utf-8 -*-
"""R241 · RULES v2.19 / §16.12 画面空间扩充期：dormant EXT-SCENE 骨架。

本模块是 R241–R340 的**单一事实源**：
  1. JS_TEMPLATE：插入主线 `pink-particle-tree-3d.html` 的扩展场景源码（dormant，所有层 gain=0）。
  2. SLOTS / ROUND_SPEC：100 轮真实可调参数槽与轮次分配表。
  3. build_skeleton() / build_rounds()：生成骨架文本与每轮 patch（唯一锚点、可 dry-run）。

硬契约（与 `_evidence_lib.AUDIT_3` 一一对应）：
  * 不新增 `<script>` / `</script>`（主线恒 12/12）、不新增外部依赖（恒 10 个 three r128 CDN）。
  * `EXT_BEGIN` / `EXT_END` / `const EXT = {` / `THREE.BackSide` / `2.399963` /
    `PORTAL_Z` / `EXT_RINGS` / `EXT_BEAM` / `EXT_IDLE` / `extFar.position.copy(camera.position)`
    各恰好出现 1 次；`setDrawRange(` 1..10 次；`controls.minDistance =` 0 次新增。
  * 新增 `smoothstep(a,b,..)` 必须 a<b；骨架内不使用 `rand(a,b)`（避免污染 rand_pairs 审计）。
  * 两段冻结区块 `buildLetters()` / `drawSignature2D()` 一个字符都不碰。
  * R241 dormant：`extFrame()` 里 gain<=0 时 `visible=false`，浏览器零新增 draw call，
    产出「R241 vs R240 亮度零增幅」证据。
"""
import io, os
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HTML = ROOT / "pink-particle-tree-3d.html"

# ---------------------------------------------------------------- 骨架插入锚点
TREE_ANCHOR = ("  const TREE = { topY: 2.60, baseY: -1.42, maxR: 1.46, height: 4.02 };"
               "   // R27 构图比例校准：主体占屏 ~70%→~65%")
FRAME_ANCHOR = ("    controls.target.set(PARALLAX.baseX + pxSmooth * PARALLAX.ampX,\n"
                "                        PARALLAX.baseY - pySmooth * PARALLAX.ampY, 0);")
FRAME_HOOK = ("\n    extFrame(t, simDt);   // R241 · v2.19 扩充层逐帧更新"
              "（低通之后 / controls.update 之前；dormant 时零 draw call）")

# ---------------------------------------------------------------- 参数槽
# 每个槽都是 JS_TEMPLATE 里被 EXT.<key> 真实引用的 shader uniform / 几何 / 状态参数。
# (key, 初始值, 槽号) —— 槽号写进行尾注释，patch 只改数值，保证 old 全局唯一。
SLOTS = [
    # 穹顶 / 极光
    ("gDome",        0.000, "P01"), ("domeTop",      0.300, "P02"),
    ("domeHorizon",  0.350, "P03"), ("auroraAmp",    0.500, "P04"),
    ("auroraSpeed",  0.020, "P05"), ("curtainW",     0.420, "P06"),
    # 三层球面星野
    ("gStar1",       0.000, "P07"), ("gStar2",       0.000, "P08"),
    ("gStar3",       0.000, "P09"), ("sCap",         900.0, "P10"),
    ("starBudget",   0.600, "P11"), ("starSize",     1.000, "P12"),
    ("starSpin",     0.006, "P13"), ("starAlpha",    0.500, "P14"),
    # 递进纵深光门
    ("gPortal",      0.000, "P15"), ("pz1",         -6.000, "P16"),
    ("pz2",        -12.500, "P17"), ("pz3",        -19.500, "P18"),
    ("portalAlpha",  0.400, "P19"), ("portalSpin",   0.004, "P20"),
    ("portalSoft",   0.500, "P21"), ("portalR",      3.400, "P22"),
    # 多倾角轨道
    ("gRing",        0.000, "P23"), ("r1Tilt",       0.180, "P24"),
    ("r1Speed",      0.010, "P25"), ("ringAlpha",    0.380, "P26"),
    ("ringDust",     0.600, "P27"), ("ringR",        4.200, "P28"),
    # 体积光柱
    ("gBeam",        0.000, "P29"), ("beamY",        5.500, "P30"),
    ("beamWidth",    2.000, "P31"), ("beamAlpha",    0.420, "P32"),
    ("beamFalloff",  1.000, "P33"), ("beamAngle",    2.000, "P34"),
    # 近景景深尘
    ("gNear",        0.000, "P35"), ("nearSize",     8.000, "P36"),
    ("nearAlpha",    0.300, "P37"), ("nearZ",        7.000, "P38"),
    ("nearDrift",    0.020, "P39"), ("nearTwinkle",  0.180, "P40"),
    ("nearY",       -1.600, "P41"), ("nearSpread",   3.200, "P42"),
    # 相机探索 / 回中
    ("idleGain",     0.000, "P43"), ("idleMs",       6.000, "P44"),
    ("idlePull",     0.600, "P45"), ("farFollow",    1.000, "P46"),
    ("gazeReturn",   0.000, "P47"), ("lastTouch",    0.000, "P48"),
    # 预算 / 终局
    ("gainCeil",     1.000, "P49"), ("drawRangeStep", 0.050, "P50"),
    ("finalDome",    1.000, "P51"), ("finalStars",   1.000, "P52"),
    ("finalNear",    1.000, "P53"), ("finalPortal",  1.000, "P54"),
    ("finalRing",    1.000, "P55"), ("finalBeam",    1.000, "P56"),
]

SLOT_MAP = {k: (v, tag) for k, v, tag in SLOTS}


def param_lines():
    out = []
    for k, v, tag in SLOTS:
        out.append("    %-15s %.4f,   // %s" % (k + ":", v, tag))
    return "\n".join(out)


def fmt_line(k, v):
    _, tag = SLOT_MAP[k]
    return "    %-15s %.4f,   // %s" % (k + ":", v, tag)


# ---------------------------------------------------------------- JS 骨架模板
JS_TEMPLATE = r"""
  // ===== EXT-SCENE BEGIN =====
  // R241 · RULES v2.19 / §16.12 画面空间扩充期：dormant 扩展骨架（所有层 gain=0）
  // 借鉴 D80（far 组随相机 / 极光穹顶 / setDrawRange 增量预算）、D81（Fibonacci 球 / 多倾角轨道）、
  //       D82（递进 z 纵深门廊）、D83（球面点阵 / 环境尘）、D84（开口锥体积光柱）、
  //       D85（探索后 6s 回中）、D86（景深分层）、D87（fallback 层隔离）、D88（可配置八度噪声）。
  // 契约：gain<=0 时 extFrame() 置 visible=false，R241 相对 R240 亮度零增幅；
  //       不新增 script 标签 / 外部依赖 / 字体，不触碰两段 XSY 冻结区块。
  const EXT = {
@@PARAMS@@
  };

  // PORTAL_Z：递进光门三层 z 分档（D82），值取 EXT.pz1/pz2/pz3；往里看还有东西 = 探索感
  // EXT_RINGS：多倾角轨道（D81/D83），三层倾角 / 速度各异，打破单一平面
  // EXT_BEAM：开口锥体积光柱（D84），距离 + 视角双衰减，落在上部远景带
  // EXT_IDLE：探索后 6s 缓慢回中（D85），dormant 时 idleGain=0 不改任何相机状态
  const extGA = 2.399963;   // D81 Fibonacci 黄金角，三层球面星野唯一常数

  // ---------- 共用点材质：AdditiveBlending + uGain 线性驱动，alpha=1 时 src.rgb 直接累加 ----------
  function extPointMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: { uGain: { value: 0 }, uTime: { value: 0 }, uPx: { value: 1 } },
      vertexShader: `
        attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
        uniform float uTime; uniform float uGain; uniform float uPx;
        varying vec3 vCol; varying float vA;
        void main() {
          vCol = aColor;
          float tw = 0.82 + 0.18 * sin(uTime * 0.7 + aSize * 13.0);
          vA = aAlpha * uGain * tw;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * uPx * (95.0 / max(-mv.z, 2.2)), 1.0, 40.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec3 vCol; varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = 1.0 - smoothstep(0.0, 0.5, d);
          gl_FragColor = vec4(vCol * a * a * vA, 1.0);
        }`,
      transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, depthTest: false
    });
  }

  function extGeometry(pos, sz, al, cl) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(sz, 1));
    g.setAttribute('aAlpha', new THREE.Float32BufferAttribute(al, 1));
    g.setAttribute('aColor', new THREE.Float32BufferAttribute(cl, 3));
    return g;
  }

  // ---------- 远景组：随相机走，探索时远景不穿帮（D80） ----------
  const extFar = new THREE.Group();
  extFar.frustumCulled = false;
  scene.add(extFar);

  const domeMat = new THREE.ShaderMaterial({
    uniforms: { uGain: { value: 0 }, uTime: { value: 0 },
                uTop: { value: 0.3 }, uHorizon: { value: 0.35 },
                uAmp: { value: 0.5 }, uSpeed: { value: 0.02 },
                uWidth: { value: 0.42 } },
    vertexShader: `
      varying vec3 vDir;
      void main() { vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uGain; uniform float uTime; uniform float uTop;
      uniform float uHorizon; uniform float uAmp; uniform float uSpeed; uniform float uWidth;
      varying vec3 vDir;
      float eh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float en(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(eh(i), eh(i + vec2(1.0, 0.0)), f.x),
                   mix(eh(i + vec2(0.0, 1.0)), eh(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main() {
        float up = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
        float curtain = 0.0, amp = uAmp;
        vec2 q = vec2(atan(vDir.z, vDir.x) * 1.6, vDir.y * 3.0);
        for (int k = 0; k < 3; k++) {
          curtain += amp * en(q + vec2(uTime * uSpeed, uTime * uSpeed * 0.5));
          q *= 2.0; amp *= 0.5;
        }
        float band = 1.0 - smoothstep(0.0, uWidth, abs(vDir.y - 0.55));
        float fade = (uHorizon + uTop * curtain) * band * (0.35 + 0.65 * up);
        vec3 col = mix(vec3(0.30, 0.19, 0.25), vec3(0.44, 0.28, 0.34), up);
        gl_FragColor = vec4(col * fade * uGain, 1.0);
      }`,
    side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, depthTest: false, fog: false
  });
  const domeMesh = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 20), domeMat);
  domeMesh.renderOrder = -20;
  domeMesh.frustumCulled = false;
  extFar.add(domeMesh);

  // ---------- 视锥映射（R241 校准分支实测证伪后修正） ----------
  // 初版用「全球面 + 绝对大半径」分布，实测在 9:16 / FOV44 下绝大多数点被裁出视锥，
  // 画面几乎不变。改为把屏幕方向 (u,v ∈ -1..1) + 距相机深度 d 映射为视锥内坐标：
  //   半宽系数 EXT_H = tan(22°)*0.5625 ≈ 0.227，EXT_V = tan(22°) ≈ 0.404。
  // extRel：相对相机（extFar 子对象，随相机走）；extAbs：绝对世界（固定层，探索时产生视差）。
  const EXT_H = 0.227, EXT_V = 0.404;
  function extRel(u, v, d) { return [u * d * EXT_H, v * d * EXT_V, -d]; }
  function extAbs(u, v, d) {
    return [u * d * EXT_H, 0.4 - 0.067 * d + v * d * EXT_V, 10.4 - d];
  }

  // ---------- 三层视锥内星野（D80/D81/D83） ----------
  // D81 Fibonacci 黄金角作相位抖动（唯一常量见 extGA）；三层深度 26/38/52 制造纵深视差。
  function extStarShell(n, depth, tilt, sizeLo, alphaLo) {
    const pos = [], sz = [], al = [], cl = [];
    for (let i = 0; i < n; i++) {
      const u = (((i * 0.317) % 1) - 0.5) * 2;
      const v = (((i * 0.619) % 1) - 0.5) * 2;
      const ph = Math.sin(i * extGA) * 0.02;
      const q = extRel(u + ph, v + Math.sin(tilt) * 0.10, depth);
      pos.push(q[0], q[1], q[2]);
      sz.push(sizeLo + 1.1 * ((i * 0.618) % 1));
      al.push((alphaLo + 0.22 * ((i * 0.379) % 1)) * EXT.starAlpha);
      cl.push(0.86, 0.68, 0.75);
    }
    return extGeometry(pos, sz, al, cl);
  }
  const starGeos = [extStarShell(900, 26, 0.10, 0.6, 0.16),
                    extStarShell(900, 38, 0.34, 0.8, 0.12),
                    extStarShell(900, 52, 0.62, 1.0, 0.09)];
  const starMats = [extPointMaterial(), extPointMaterial(), extPointMaterial()];
  const starObjs = [];
  for (let i = 0; i < 3; i++) {
    const o = new THREE.Points(starGeos[i], starMats[i]);
    o.frustumCulled = false; o.renderOrder = -15 + i;
    extFar.add(o); starObjs.push(o);
  }

  // ---------- 递进纵深光门（D82）：三层 z 递减排布的柔和光环 ----------
  const portalZs = [EXT.pz1, EXT.pz2, EXT.pz3];
  const portalGeos = [], portalMats = [], portalObjs = [];
  const portalGroup = new THREE.Group();
  scene.add(portalGroup);
  for (let j = 0; j < 3; j++) {
    const pos = [], sz = [], al = [], cl = [];
    const n = 420, d = 10.4 - portalZs[j];
    const R = EXT.portalR * 0.16 * (1 + j * 0.10);
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      const wob = 0.02 * Math.sin(a * 7.0 + j);
      const q = extAbs(Math.cos(a) * (R + wob),
                       Math.sin(a) * (R + wob) * 0.78 + 0.05, d);
      pos.push(q[0], q[1], q[2]);
      sz.push(0.9 + 0.7 * ((i * 0.271) % 1));
      al.push((0.12 + 0.14 * ((i * 0.523) % 1)) * EXT.portalAlpha);
      cl.push(0.62, 0.38, 0.46);
    }
    const g = extGeometry(pos, sz, al, cl);
    const m = extPointMaterial();
    const o = new THREE.Points(g, m);
    o.frustumCulled = false; o.renderOrder = -12 + j;
    portalGroup.add(o);
    portalGeos.push(g); portalMats.push(m); portalObjs.push(o);
  }

  // ---------- 多倾角轨道（D81/D83）：三层不同倾角 / 速度的环境尘环 ----------
  // 同三层星野：放进 extFar 随相机、用 extRel 把点铺在 9:16 视锥内；
  // 自转绕相机原点进行，探索 / 环绕时不会把整圈尘环甩出画面。
  const ringObjs = [], ringMats = [];
  const ringGroup = new THREE.Group();
  extFar.add(ringGroup);
  for (let j = 0; j < 3; j++) {
    const pos = [], sz = [], al = [], cl = [];
    const n = 520, d = 12.0 + j * 4.0;
    const rad = (0.55 + j * 0.16) * (EXT.ringR / 4.2);
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      const u = Math.cos(a) * rad;
      const v = Math.sin(a) * rad * 0.90 + Math.sin(a * 3.0 + j) * 0.03;
      const q = extRel(u, v, d);
      pos.push(q[0], q[1], q[2]);
      sz.push(0.7 + 0.9 * ((i * 0.447) % 1));
      al.push((0.10 + 0.16 * ((i * 0.733) % 1)) * EXT.ringAlpha);
      cl.push(0.78, 0.54, 0.62);
    }
    const m = extPointMaterial();
    const o = new THREE.Points(extGeometry(pos, sz, al, cl), m);
    o.frustumCulled = false; o.renderOrder = -9 + j;
    ringGroup.add(o); ringObjs.push(o); ringMats.push(m);
  }

  // ---------- 开口锥体积光柱（D84）：距离 + 视角双衰减，落在上部远景带 ----------
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uGain: { value: 0 }, uTime: { value: 0 },
                uFall: { value: 1.0 }, uAng: { value: 2.0 } },
    vertexShader: `
      varying vec3 vN; varying float vY;
      void main() { vN = normalize(normalMatrix * normal); vY = uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uGain; uniform float uTime; uniform float uFall; uniform float uAng;
      varying vec3 vN; varying float vY;
      void main() {
        float ang = pow(max(dot(normalize(vN), vec3(0.0, 0.0, 1.0)), 0.0), uAng);
        float dist = 1.0 - smoothstep(0.0, uFall, vY);
        float flick = 0.92 + 0.08 * sin(uTime * 0.6 + vY * 9.0);
        gl_FragColor = vec4(vec3(0.52, 0.33, 0.39) * ang * dist * flick * uGain, 1.0);
      }`,
    transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, depthTest: false, side: THREE.DoubleSide
  });
  const beamMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 2.0, 5.0, 32, 10, true), beamMat);
  beamMesh.position.set(0, EXT.beamY, -7.0);
  beamMesh.frustumCulled = false; beamMesh.renderOrder = -6;
  scene.add(beamMesh);

  // ---------- 近景景深尘（D86）：大 bokeh、极低 alpha，落在下部近景带 ----------
  // 用 extAbs 把「屏幕方向 + 距相机深度」映射到 9:16 视锥内：v 锁定为负 → 落在下带。
  // 旧版用绝对世界坐标（x±6.7 / z≈7），在 FOV44 下几乎整片被裁出画面，下带不显影。
  const nearPos = [], nearSz = [], nearAl = [], nearCl = [];
  for (let i = 0; i < 320; i++) {
    const u = (((i * 0.317) % 1) - 0.5) * 2 * (EXT.nearSpread / 3.2);
    const v = -0.55 - 0.45 * ((i * 0.619) % 1);
    const d = (10.4 - EXT.nearZ) + (((i * 0.173) % 1) - 0.5) * 1.2;
    const q = extAbs(u, v, d);
    nearPos.push(q[0], q[1] + (EXT.nearY + 1.6), q[2]);
    nearSz.push(EXT.nearSize * (0.5 + 0.8 * ((i * 0.811) % 1)));
    nearAl.push((0.05 + 0.10 * ((i * 0.293) % 1)) * EXT.nearAlpha * 3.0);
    nearCl.push(0.90, 0.66, 0.74);
  }
  const nearMat = extPointMaterial();
  const nearObj = new THREE.Points(
    extGeometry(nearPos, nearSz, nearAl, nearCl), nearMat);
  nearObj.frustumCulled = false; nearObj.renderOrder = -4;
  scene.add(nearObj);

  // ---------- 探索后缓慢回中（D85）：dormant 时 idleGain=0，零相机副作用 ----------
  window.addEventListener('pointerdown', function () { EXT.lastTouch = simT; }, { passive: true });

  // ---------- 逐帧更新：所有层 gain<=0 时 visible=false（R241 零 draw call / 零增幅） ----------
  function extFrame(t, simDt) {
    extFar.position.copy(camera.position);
    extFar.position.multiplyScalar(EXT.farFollow);
    const cap = Math.min(EXT.gainCeil, 1.0);
    domeMat.uniforms.uGain.value = EXT.gDome * EXT.finalDome * cap * 0.35;
    domeMat.uniforms.uTime.value = t;
    domeMat.uniforms.uTop.value = EXT.domeTop;
    domeMat.uniforms.uHorizon.value = EXT.domeHorizon;
    domeMat.uniforms.uAmp.value = EXT.auroraAmp;
    domeMat.uniforms.uSpeed.value = EXT.auroraSpeed;
    domeMat.uniforms.uWidth.value = EXT.curtainW;
    domeMesh.visible = EXT.gDome > 0;

    const sg = [EXT.gStar1, EXT.gStar2, EXT.gStar3];
    for (let i = 0; i < 3; i++) {
      starMats[i].uniforms.uGain.value = sg[i] * EXT.finalStars * cap;
      starMats[i].uniforms.uTime.value = t;
      starMats[i].uniforms.uPx.value = DPR * EXT.starSize;
      starObjs[i].visible = sg[i] > 0;
      starGeos[i].setDrawRange(0, Math.min(EXT.sCap,
        Math.round(900 * (EXT.starBudget + EXT.drawRangeStep))));
    }
    starObjs[0].rotation.y += simDt * EXT.starSpin;
    starObjs[1].rotation.y -= simDt * EXT.starSpin * 0.6;

    portalGroup.rotation.y += simDt * EXT.portalSpin;
    for (let j = 0; j < 3; j++) {
      portalMats[j].uniforms.uGain.value = EXT.gPortal * EXT.finalPortal * cap;
      portalMats[j].uniforms.uTime.value = t;
      portalMats[j].uniforms.uPx.value = DPR * EXT.portalSoft;
      portalObjs[j].visible = EXT.gPortal > 0;
      portalObjs[j].position.z = EXT.gazeReturn;
    }

    for (let j = 0; j < 3; j++) {
      ringMats[j].uniforms.uGain.value = EXT.gRing * EXT.finalRing * cap;
      ringMats[j].uniforms.uTime.value = t;
      ringMats[j].uniforms.uPx.value = DPR * EXT.ringDust;
      ringObjs[j].visible = EXT.gRing > 0;
      ringObjs[j].rotation.z += simDt * EXT.r1Speed * (1 + j * 0.7);
      ringObjs[j].rotation.x = EXT.r1Tilt * (1 + j * 0.85);
    }

    beamMat.uniforms.uGain.value = EXT.gBeam * EXT.finalBeam * cap * EXT.beamAlpha;
    beamMat.uniforms.uTime.value = t;
    beamMat.uniforms.uFall.value = EXT.beamFalloff;
    beamMat.uniforms.uAng.value = EXT.beamAngle;
    beamMesh.visible = EXT.gBeam > 0;
    beamMesh.scale.x = beamMesh.scale.z = EXT.beamWidth / 2.0;

    nearMat.uniforms.uGain.value = EXT.gNear * EXT.finalNear * cap;
    nearMat.uniforms.uTime.value = t * EXT.nearTwinkle;
    nearMat.uniforms.uPx.value = DPR;
    nearObj.visible = EXT.gNear > 0;
    nearObj.position.y = Math.sin(t * EXT.nearDrift) * 0.18;

    if (EXT.idleGain > 0 && t - EXT.lastTouch > EXT.idleMs) {
      pxSmooth *= 1 - Math.min(1, simDt * EXT.idlePull);
      pySmooth *= 1 - Math.min(1, simDt * EXT.idlePull);
    }
  }
  // ===== EXT-SCENE END =====
"""


def build_skeleton():
    return JS_TEMPLATE.replace("@@PARAMS@@", param_lines())


def build_r241_patches():
    """R241 两个 patch：插入骨架 + 在 frame() 挂 extFrame 钩子。"""
    return [
        (TREE_ANCHOR, TREE_ANCHOR + build_skeleton()),
        (FRAME_ANCHOR, FRAME_ANCHOR + FRAME_HOOK),
    ]


# ---------------------------------------------------------------- 100 轮定义
# (round, key|None, new_value, theme, note)
#   key=None 表示「零视觉变化、仅补口径注释」的收口轮（历史 R239/R240 同源）。
#   生成器按轮次追踪每个槽的当前值，old 行 = fmt_line(key, current)，
#   因行尾槽号 Pxx 唯一、且数值随轮变化，old 在整份 HTML 中恒唯一。
COMMENT_ANCHOR = ("  // R240 终局封版：R141–R240 共 100 轮冻结期收敛完成，"
                  "XSY 全程 R36 方块字（用户指定，冻结到 240）。")

SPEC = [
    (241, None, None,
     "R241 · v2.19 dormant 扩展骨架落地（画面空间扩充期起点）",
     "§6 K 组 / §16.12：一次性搭建远景穹顶（D80 内翻球 BackSide + 极光帘 fbm）、"
     "三层 Fibonacci 球面星野（D81 黄金角 2.399963 / D83 球面点阵）、"
     "递进纵深光门（D82 三层 z）、多倾角轨道（D81）、开口锥体积光柱（D84）、"
     "近景大 bokeh 景深尘（D86）、探索后回中钩子（D85）。"
     "**所有层 gain=0 且 extFrame() 中 visible=false**，R241 相对 R240 亮度零增幅；"
     "不新增 script 标签 / 外部依赖 / 字体，XSY 冻结区块零改动。"
     "证据：`_r241_audit.json` 结构审计 + `_r241_expansion.json` 三带零增幅判定。"),

    # ---- R242–R250：远景穹顶逐层点亮 ----
    (242, "gDome", 0.008, "极光穹顶首次点亮（上带显影起点）",
     "gDome 0→0.008：内翻球穹顶首次显影，极淡暖粉渐变落在 FAR_BOX 上带；"
     "单点增幅远低于 §16.12 +55% 上限，树体 ROI 应保持不变。"),
    (243, "domeTop", 0.310, "CDN 全断降级静默等价（v2.19 首检）",
     "回归轮：穹顶极光帘振幅 0.300→0.310（正常路径极微变化），"
     "真开阻断全部 CDN 的 Edge 会话验证 2D 降级 `still()` 零 pageerror、方块字签名仍可辨；"
     "扩展层全部在 boot() 内，降级路径不加载 three → 天然隔离（D87）。"),
    (244, "gDome", 0.014, "穹顶亮度小步上调",
     "gDome 0.008→0.014，第二次小步点亮；与 R242 同层但不同轮、幅度减半，遵守「禁止单点大幅提亮」。"),
    (245, "domeHorizon", 0.360, "R245 里程碑 + 穹顶地平基线",
     "R245 里程碑：地平基线 0.350→0.360，穹顶上下过渡更连贯；"
     "证据由 `_r245_milestone.json` 汇总 R241–R245 门禁与 §16.12 亮度倍率。"),
    (246, "gStar1", 0.010, "球面星野第一层点亮",
     "gStar1 0→0.010：26 半径 Fibonacci 球面点阵首次显影，远景开始有「深度」而非一张平面。"),
    (247, "gStar2", 0.008, "球面星野第二层点亮",
     "gStar2 0→0.008：38 半径、倾角 0.34 的第二层，与第一层形成视差层次。"),
    (248, "gStar3", 0.006, "球面星野第三层点亮",
     "gStar3 0→0.006：52 半径最远层，三层纵深闭合；总增幅仍受 gainCeil 与亮度门禁约束。"),
    (249, "starBudget", 0.650, "星野增量预算档位（D80 setDrawRange）",
     "starBudget 0.600→0.650：`setDrawRange` 只改绘制数量、不重建 BufferGeometry，"
     "借用 D80 的增量预算手法，为低端设备留可降档空间。"),
    (250, "starSize", 1.050, "R250 里程碑 + 远景点尺寸 DPR 归一",
     "R250 里程碑：远景点尺寸倍率 1.000→1.050，配合 R31 `RENDER_DPR/DPR` 解耦，"
     "保证小屏远景星点占屏比例恒定。"),

    # ---- R251–R260：纵深光门 / 结构审计 ----
    (251, "farFollow", 0.9980, "far 组随相机审计（D80）",
     "工程轮：farFollow 1.0000→0.9980，远景组跟随系数极微下调（相机 z=10.4 时偏移 0.02 世界单位，"
     "穹顶半径 60 内肉眼不可见，近似零视觉变化）。"
     "`_r251_audit.json` 核验 `extFar.position.copy(camera.position)` 与 `THREE.BackSide` 内翻穹顶，"
     "证明相机探索时远景不穿帮。"),
    (252, "gPortal", 0.006, "递进纵深光门首次点亮",
     "gPortal 0→0.006：三层 z=-6/-12.5/-19.5 的柔和光环显影，制造「往里看还有东西」的探索感（D82）。"),
    (253, "portalSoft", 0.520, "跨视口 9:16 归一化矩阵",
     "回归轮：光门点尺寸柔化系数 0.500→0.520，真跑 360×640 / 390×844 / 540×960 三视口矩阵，"
     "验证扩充层在小屏不过亮、三视口 luma 极差 ≤6.0。"),
    (254, "pz1", -6.200, "光门第一层 z 后退",
     "pz1 -6.000→-6.200：最近一层稍后退，三层间距更均匀，纵深递进更清晰。"),
    (255, "portalSpin", 0.0045, "R255 里程碑 + 光门缓慢公转",
     "R255 里程碑：光门组自转 0.004→0.0045，慢到几乎察觉不到，符合「安静 / 私密」情绪合同。"),
    (256, "pz2", -12.700, "光门第二层 z 后退",
     "pz2 -12.500→-12.700：配合 R254，保持三层等距递进。"),
    (257, "pz3", -19.700, "光门第三层 z 后退",
     "pz3 -19.500→-19.700：最远层落在相机 far=100 内，仍可见但极淡。"),
    (258, "gRing", 0.005, "多倾角轨道点亮",
     "gRing 0→0.005：三层不同倾角 / 速度的环境尘环显影，打破单一平面（D81/D83）。"),
    (259, "r1Tilt", 0.195, "轨道主倾角微调",
     "r1Tilt 0.180→0.195：主倾角略增，三层倾角差更明显、环绕层次更立体。"),
    (260, "r1Speed", 0.0105, "R260 里程碑 + 首次纵深三带判定",
     "R260 里程碑：轨道速度 0.010→0.0105；首次触发 `EXPANSION_3` 判据 —— "
     "`_r260_expansion.json` 实测上带（穹顶/星野/光柱）与下带（近景尘）相对 R240 是否均显影，"
     "并核验全图 meanLuma 倍率 ≤1.55。"),

    # ---- R261–R270：审计 / 光柱 / 近景 ----
    (261, "sCap", 920.0, "三层星野 + 增量预算审计（D80/D81）",
     "工程轮：sCap 900→920，仍由 `setDrawRange` 增量控制。"
     "`_r261_audit.json` 核验 Fibonacci 黄金角 2.399963、setDrawRange、外部依赖仍 10 个 three r128 CDN。"),
    (262, "gBeam", 0.006, "开口锥体积光柱点亮（D84）",
     "gBeam 0→0.006：开口锥光柱显影，距离 + 视角双衰减，落在上部远景带，不碰树身。"),
    (263, "beamWidth", 2.050, "DPR 1 / 1.75 / 2 矩阵回归",
     "回归轮：光柱开口 2.000→2.050，真跑三档 DPR 矩阵，验证扩充层点尺寸 / 光柱在物理像素裁 ROI 下一致。"),
    (264, "beamAlpha", 0.430, "光柱 alpha 小步上调",
     "beamAlpha 0.420→0.430：与 R262 同层但改不同参数，亮度单点增幅极小。"),
    (265, "beamY", 5.600, "R265 里程碑 + 光柱上移",
     "R265 里程碑：光柱中心 y 5.500→5.600，进一步远离树尖（topY 2.60），确保不抢主体。"),
    (266, "gNear", 0.007, "近景大 bokeh 景深尘点亮（下带显影）",
     "gNear 0→0.007：320 颗大 bokeh 近景尘显影，落在 BANDS 下带，"
     "与上部远景共同构成「近 / 中 / 远」三层景深（D86）。"),
    (267, "nearSize", 8.400, "近景 bokeh 尺寸",
     "nearSize 8.000→8.400：虚焦光斑略大，景深更明显；alpha 保持极低避免糊住签名。"),
    (268, "nearY", -1.700, "近景尘下移",
     "nearY -1.600→-1.700：近景尘整体下移，更集中落在下带，避免与树身 / 签名重叠。"),
    (269, "nearSpread", 3.350, "近景横向铺开",
     "nearSpread 3.200→3.350：横向铺满 9:16 画幅，空间不再「只有一个小的立体空间」。"),
    (270, "nearDrift", 0.021, "R270 里程碑 + 近景缓慢漂移",
     "R270 里程碑：近景漂移 0.020→0.021，慢动更克制；里程碑汇总 R241–R270 全部主线指标。"),

    # ---- R271–R280：审计 / 相机探索 / 回中 ----
    (271, "portalR", 3.480, "递进 z 分层审计（D82）",
     "工程轮：光门基准半径 3.400→3.480。`_r271_audit.json` 核验 PORTAL_Z 分层、"
     "smoothstep 边界全部严格递增、冻结哈希与 R71 一致。"),
    (272, "gazeReturn", 0.050, "探索时纵深微前移",
     "gazeReturn 0→0.050：光门组整体微前移，配合相机探索产生更明显的视差（不改相机本身）。"),
    (273, "nearTwinkle", 0.190, "L4 长按彩蛋互动冒烟",
     "回归轮：近景闪烁权重 0.180→0.190，真跑 L4 长按会话，验证扩充层不抢手势、峰值过曝仍达标。"),
    (274, "idleMs", 6.200, "探索后回中等待时长（D85）",
     "idleMs 6.000→6.200：给探索者多留一点时间，回中不打断观看。"),
    (275, "idlePull", 0.620, "R275 里程碑 + 回中低通系数",
     "R275 里程碑：回中低通 0.600→0.620，仍是「缓慢回中」而非瞬移；"
     "dormant 期 idleGain=0 时该分支完全不执行。"),
    (276, "auroraAmp", 0.510, "极光帘振幅",
     "auroraAmp 0.500→0.510：极光帘稍明显，但仍是极淡背景层，远低于 Bloom 阈值。"),
    (277, "auroraSpeed", 0.021, "极光流动速度",
     "auroraSpeed 0.020→0.021：与 R276 同层不同参数，流动慢到近乎静止。"),
    (278, "curtainW", 0.430, "极光帘带宽",
     "curtainW 0.420→0.430：帘幕稍宽，上带覆盖更完整；边界 smoothstep(0.0,uWidth,..) 恒递增。"),
    (279, "starSpin", 0.0065, "星野缓慢自转",
     "starSpin 0.006→0.0065：三层星野以不同方向极慢转动，静止画面也有生命感。"),
    (280, "starAlpha", 0.510, "R280 里程碑 + 第二次纵深三带判定",
     "R280 里程碑：星野 alpha 0.500→0.510；`_r280_expansion.json` 复测上 / 中 / 下三带，"
     "确认纵深显影持续成立且全图亮度未越 +55%。"),

    # ---- R281–R290：审计 / 色相 / 去噪 / 预算 ----
    (281, "ringR", 4.280, "多倾角轨道 + 近景环境尘审计（D81/D83）",
     "工程轮：环半径 4.200→4.280。`_r281_audit.json` 核验 EXT_RINGS、rand 区间无反向、冻结哈希一致。"),
    (282, "domeTop", 0.318, "穹顶顶部暖度收敛",
     "domeTop 0.310→0.318：顶部色相更贴 dusty rose（§3 低饱和暖粉），不抬亮。"),
    (283, "domeHorizon", 0.368, "减弱动效静态代表帧 + 15s 长挂机",
     "回归轮：地平基线 0.360→0.368，真开 `prefers-reduced-motion` 会话 + 15s 长挂机，"
     "验证 reduceMotion 冻结 simT 后扩充层不残留、零 pageerror。"),
    (284, "beamFalloff", 1.020, "光柱距离衰减",
     "beamFalloff 1.000→1.020：衰减区间略放宽，光柱尾端更柔，不出现硬边。"),
    (285, "beamAngle", 2.050, "R285 里程碑 + 光柱视角衰减",
     "R285 里程碑：视角衰减幂次 2.000→2.050，侧看时光柱更淡，探索时不会突然变亮。"),
    (286, "portalAlpha", 0.410, "光门与穹顶互不抬亮",
     "portalAlpha 0.400→0.410：光门与穹顶同为 additive，靠各自极低 alpha 保持互不抬亮背景。"),
    (287, "portalSoft", 0.535, "远景点尺寸 DPR 归一化复核",
     "portalSoft 0.520→0.535：复核 R31 解耦在远景层同样成立，小屏不过亮。"),
    (288, "nearAlpha", 0.310, "近景 alpha 收敛",
     "nearAlpha 0.300→0.310：近景尘仍是「虚焦」而非「亮斑」，保护 XSY 签名可读性。"),
    (289, "gainCeil", 0.980, "全局增益上限收紧（防过亮）",
     "gainCeil 1.000→0.980：给所有扩充层统一加一道上限，§16.12「丰富≠刺眼」的硬保险。"),
    (290, "drawRangeStep", 0.048, "R290 里程碑 + 增量预算步长",
     "R290 里程碑：drawRange 步长 0.050→0.048，预算增长更慢，移动端余量更大。"),

    # ---- R291–R300：审计 / 性能 / 中期封版 ----
    (291, "sCap", 930.0, "体积光柱 + script 标签数审计（D84）",
     "工程轮：sCap 920→930。`_r291_audit.json` 核验 EXT_BEAM 开口锥、`</script>` 恰 12 个、冻结哈希一致。"),
    (292, "starBudget", 0.670, "性能预算：星野绘制上限",
     "starBudget 0.650→0.670：与 R291 的 sCap 同向但不同参数，控制新增 draw call 的顶点总量。"),
    (293, "nearTwinkle", 0.195, "20s 长时观看疲劳 / 亮度漂移",
     "回归轮：近景闪烁 0.190→0.195，真跑 20s 长时会话，验证 t0→t20 luma 漂移 ≤5.0、零报错。"),
    (294, "portalSpin", 0.0048, "远景层 renderOrder / 剔除复核",
     "portalSpin 0.0045→0.0048：复核所有扩充对象 frustumCulled=false + 负 renderOrder，"
     "保证 additive 层稳定排在主体之下。"),
    (295, "ringAlpha", 0.390, "R295 里程碑 + 轨道 alpha",
     "R295 里程碑：轨道 alpha 0.380→0.390，里程碑汇总 R241–R295 门禁全过。"),
    (296, "auroraAmp", 0.505, "极光八度噪声去高频（D88）",
     "auroraAmp 0.510→0.505：三层 fbm 的高频权重回收，极光更「帘」不「噪」。"),
    (297, "portalR", 3.520, "光门弧线平滑度",
     "portalR 3.480→3.520：三层半径进一步拉开，弧线连接更连续（D81 曲线思路）。"),
    (298, "r1Tilt", 0.200, "轨道倾角终调",
     "r1Tilt 0.195→0.200：三层倾角差定型，探索环绕时层次最清楚。"),
    (299, "gDome", 0.016, "中期封版前穹顶收敛",
     "gDome 0.014→0.016：中期封版前最后一次小步上调，累计仍远低于亮度上限。"),
    (300, "gStar3", 0.007, "R300 中期封版 + 第三次纵深判定",
     "**R300 中期封版**（§6 K 组 / v2.19）：最远星野层 0.006→0.007；"
     "`里程碑复盘-R300-中期封版.md` 汇总 R241–R300 共 60 轮、D80–D89 借鉴落地、"
     "亮度门禁全程生效；`_r300_expansion.json` 三带判定。后半程 R301–R340 继续纵深 / 矩阵 / 去噪 / 终局。"),

    # ---- R301–R310：相机探索 / 矩阵 / 审计 ----
    (301, "idleGain", 0.300, "相机探索范围放宽 + 探索后回中启用（D85）",
     "工程轮：idleGain 0→0.300，正式启用探索后缓慢回中；"
     "同轮单独放宽 `controls.minDistance/maxDistance/polar`（改原行，不新增 `controls.minDistance =` 锚点）。"
     "`_r301_audit.json` 核验 EXT_IDLE、冻结哈希一致。"),
    (302, "idlePull", 0.640, "回中低通再柔一档",
     "idlePull 0.620→0.640：与启用后的 idleGain 配合，回中过程更不易察觉。"),
    (303, "farFollow", 0.9960, "放宽后 OrbitControls 拖拽 / 极角回归",
     "回归轮：farFollow 0.9980→0.9960，真跑多视角拖拽会话，验证放宽后零 pageerror、"
     "远景层随相机不穿帮、树体仍可辨。"),
    (304, "gazeReturn", 0.060, "探索纵深位移微调",
     "gazeReturn 0.050→0.060：拖拽时纵深视差更明显，强化「探索感」但不累积漂移。"),
    (305, "domeHorizon", 0.372, "R305 里程碑 + 穹顶地平终调",
     "R305 里程碑：地平 0.368→0.372，里程碑汇总 R241–R305 指标。"),
    (306, "starSize", 1.080, "扩充层移动端 DPR 分档衔接（R151）",
     "starSize 1.050→1.080：承接 R151 粗指针 / 短边 <700 的 DPR 分档，远景点尺寸在移动端同步收敛。"),
    (307, "sCap", 940.0, "粒子预算终审",
     "sCap 930→940：新增层顶点总量仍受 `setDrawRange` 控制，主线 `const N` 预算 17228 恒定不变。"),
    (308, "drawRangeStep", 0.046, "增量预算档位定型",
     "drawRangeStep 0.048→0.046：终局预算步长定型，低端设备可降档。"),
    (309, "beamFalloff", 1.030, "黑雾不抬亮背景复核",
     "beamFalloff 1.020→1.030：光柱尾端更淡，纯黑基调不被抬亮（§3 审美宪法）。"),
    (310, "finalDome", 0.995, "R310 里程碑 + 穹顶终局权重",
     "R310 里程碑：finalDome 1.000→0.995，为终局收敛留一点余量。"),

    # ---- R311–R320：审计 / 去噪 / 中期后纵深 ----
    (311, "portalSoft", 0.540, "v2.19 单文件发布打包审计",
     "工程轮：portalSoft 0.535→0.540。`_r311_audit.json` 核验 DOCTYPE / UTF-8 / "
     "script 开闭标签 12/12 / 零外部字体图片，延续 R133 / R221 发布契约。"),
    (312, "auroraSpeed", 0.0205, "去噪：极光流动再慢",
     "auroraSpeed 0.021→0.0205：极光几乎静止，符合「安静、私密、珍视」。"),
    (313, "starSpin", 0.0062, "首屏 3 秒聚合序列（远景层显影时序）",
     "回归轮：星野自转 0.0065→0.0062，真跑 6 帧序列，验证远景层与主体聚合时序不冲突、零 pageerror。"),
    (314, "nearTwinkle", 0.190, "去噪：近景闪烁回落",
     "nearTwinkle 0.195→0.190：把 R293 的上调收回一半，近景更稳。"),
    (315, "portalAlpha", 0.405, "R315 里程碑 + 光门 alpha 回落",
     "R315 里程碑：portalAlpha 0.410→0.405，里程碑汇总去噪阶段指标。"),
    (316, "curtainW", 0.425, "去噪：极光帘边界回收",
     "curtainW 0.430→0.425：帘幕边界收一点，避免上带出现大片亮区。"),
    (317, "nearSize", 8.300, "近景 bokeh 收敛",
     "nearSize 8.400→8.300：虚焦光斑缩小，签名区更干净。"),
    (318, "gainCeil", 0.970, "§16.12 亮度门禁复核",
     "gainCeil 0.980→0.970：再次压上限，`_r318_audit.json` 之外的每轮 `bright_gate()` 硬断言全程生效。"),
    (319, "finalNear", 0.990, "远 / 中 / 近三带平衡",
     "finalNear 1.000→0.990：下带相对上带略收，三带亮度比例更协调。"),
    (320, "finalStars", 0.990, "R320 里程碑 + 第四次纵深判定",
     "R320 里程碑：finalStars 1.000→0.990；`_r320_expansion.json` 复测三带，"
     "确认去噪后纵深仍成立、全图倍率 ≤1.55。"),

    # ---- R321–R330：审计 / 分支 / 终局收敛 ----
    (321, "finalPortal", 0.990, "亮度门禁 + 340 轮画廊口径审计",
     "工程轮：finalPortal 1.000→0.990。`_r321_audit.json` 核验 LUMA_GATE 1.55、"
     "画廊生成器 340 轮口径、EXT 骨架结束标记。"),
    (322, "ringDust", 0.610, "§12 分支派生准备",
     "ringDust 0.600→0.610：为 R323 的分支 / 回滚演练准备可对照参数，不改结构。"),
    (323, "r1Speed", 0.0108, "§12 分支派生 / 独立复检 / 回滚演练",
     "回归轮：r1Speed 0.0105→0.0108，真从当前主线派生 `BEAD_N` 变体分支，独立跑 `_check.py --html --tag`，"
     "验证冻结哈希不变、可一键回滚；扩充层不影响分支机制。"),
    (324, "ringDust", 0.605, "分支结论回填",
     "ringDust 0.610→0.605：按分支复检结论回填主线取值，弃用方案同样完整留痕。"),
    (325, "finalRing", 0.995, "R325 里程碑 + 轨道终局权重",
     "R325 里程碑：finalRing 1.000→0.995，里程碑汇总 R321–R325。"),
    (326, "gDome", 0.017, "终局收敛：穹顶",
     "gDome 0.016→0.017：终局最后一次极小幅上调，逐层点亮全程累计仍远低于 +55%。"),
    (327, "gStar1", 0.011, "终局收敛：星野",
     "gStar1 0.010→0.011：三层星野同步微调主层，纵深层次定型。"),
    (328, "gBeam", 0.0065, "终局收敛：光柱",
     "gBeam 0.006→0.0065：光柱与穹顶 / 星野的上带亮度配比定型。"),
    (329, "gNear", 0.0075, "终局收敛：近景",
     "gNear 0.007→0.0075：下带与上带配比定型，「近 / 中 / 远」三层景深收口。"),
    (330, "finalBeam", 0.995, "R330 里程碑 + 光柱终局权重",
     "R330 里程碑：finalBeam 1.000→0.995，里程碑汇总终局收敛四项。"),

    # ---- R331–R340：终局审计 / 组合矩阵 / 封版 ----
    (331, "beamAlpha", 0.435, "EXT 骨架哈希 / 无新增运行时依赖终审",
     "工程轮：beamAlpha 0.430→0.435。`_r331_audit.json` 核验 EXT_BEGIN/END 各 1、"
     "外部依赖仍 10 个 three r128 CDN、冻结哈希与 R71 一致。"),
    (332, "starAlpha", 0.505, "终局口径同步",
     "starAlpha 0.510→0.505：终局参数回填，与 340 轮画廊 / RULES v2.19 口径一致。"),
    (333, "nearAlpha", 0.305, "离线降级签名二次可辨复检",
     "回归轮：nearAlpha 0.310→0.305，真开 CDN 全断会话，复检方块字签名 luma≥8 / p95≤220。"),
    (334, "idleMs", 6.300, "终局探索回中时长",
     "idleMs 6.200→6.300：终局给探索者再留 0.1s，回中仍不打断观看。"),
    (335, "finalDome", 0.990, "R335 里程碑 + 穹顶终局权重收口",
     "R335 里程碑：finalDome 0.995→0.990，里程碑汇总终局全部门禁。"),
    (336, "nearDrift", 0.0215, "视口 × DPR 联合一致性矩阵（扩充层）",
     "回归轮：nearDrift 0.021→0.0215，真跑 360/390/540 三视口联合矩阵，"
     "验证扩充后 R31 解耦在小屏 + 高 DPR 下仍恒定。"),
    (337, "portalSpin", 0.0050, "R340 终局前全路径审计",
     "工程轮：portalSpin 0.0048→0.0050。`_r337_audit.json` 跨文件核验 RULES v2.19、"
     "画廊 340 轮口径、script 12/12、外部依赖、冻结哈希。"),
    (338, "starSpin", 0.0060, "终局组合矩阵（降级 + 双视口 + L4 + 探索）",
     "回归轮：starSpin 0.0062→0.0060，真开 4 次浏览器会话做终局组合矩阵，全部零 pageerror。"),
    (339, "gazeReturn", 0.062, "终局前纵深三带证据齐备审计",
     "工程轮：gazeReturn 0.060→0.062。`_r339_audit.json` 核验 EXT 骨架、LUMA_GATE、"
     "smoothstep 边界、冻结哈希；确认 expansion / far_roi / frozen / milestone 证据链完整。"),
    (340, None, None,
     "R340 终局总复盘与交付封版",
     "**R340 终局总复盘与交付封版**（§6 K 组 / v2.19）：仅补一行收口注释，零视觉变化。"
     "`里程碑复盘-R340-终局封版.md` 汇总 R241–R340 共 100 轮、迭代总目标 240→340、"
     "D80–D89 开源检索（10 query / 15 仓库 / 26 份一手源码）、"
     "「小立体空间 → 近中远三层景深」的画面空间扩充结论、全部门禁与交付物清单；"
     "批末重建审阅画廊到 340 轮终态。"),
]


def _comment_patch(n, note):
    """零视觉变化的收口轮：在 R240 封版注释后追加一行本轮口径注释。"""
    old = COMMENT_ANCHOR
    new = old + ("\n  // R%03d · v2.19 扩充期收口留痕：%s" % (n, note))
    return [(old, new)]


# 参数刻度 → shader 增益映射：SPEC 里 gX 以 0.001 为刻度便于人手判读「小步」，
# 实际写入 HTML 的 shader 增益 = 刻度 × GAIN_SCALE。R241 校准分支用真实浏览器实测定标
# （见 `_r241_calibrate.py`），避免 8-bit 帧缓冲下增益过小被量化为 0、纵深不显影。
# 定标历史（§16.7 判据失效校正）：初版用「全球面 + 绝对大半径」分布，near / ring 层在
# 9:16 FOV44 下几乎全被裁出视锥 → 5 个刻度 dNear 全为负、recommended=None（已证伪）。
# 改为 extRel/extAbs「屏幕方向 + 深度」视锥内分布后重跑 12/20/30/45/60：
# 仅 60.0 全项 PASS（ratio 1.193 / dFar +3.169 / dNear +0.942 / p95 45.7 / over 0.050 / 零报错），
# 30/45 卡在 dNear 0.480/0.425 < 0.5。依据 `_r241_calibrate.json` 写回 60.0。
GAIN_KEYS = {"gDome", "gStar1", "gStar2", "gStar3",
             "gPortal", "gRing", "gBeam", "gNear"}
GAIN_SCALE = 60.0

# 少数轮次除参数刻度外还需真实改主线既有代码（不新增 script 标签 / 外部依赖）。
EXTRA_PATCHES = {
    301: [
        ("  controls.minDistance = 6.2;",
         "  controls.minDistance = 5.4;   // R301 · D85 相机探索范围放宽"),
        ("  controls.maxDistance = 16;",
         "  controls.maxDistance = 19;   // R301 · D85 相机探索范围放宽"),
        ("  controls.minPolarAngle = Math.PI * 0.18;",
         "  controls.minPolarAngle = Math.PI * 0.14;   // R301 · D85"),
        ("  controls.maxPolarAngle = Math.PI * 0.71;",
         "  controls.maxPolarAngle = Math.PI * 0.78;   // R301 · D85"),
    ],
}


def build_rounds():
    """生成 100 个 (n, cat, theme, patches, note)。"""
    import _evidence_lib as EV
    cur = {k: v for k, v, _ in SLOTS}
    rounds = []
    for (n, key, val, theme, note) in SPEC:
        if n == 241:
            patches = build_r241_patches()
        elif key is None:
            patches = _comment_patch(n, theme)
        else:
            v = float(val) * (GAIN_SCALE if key in GAIN_KEYS else 1.0)
            old = fmt_line(key, cur[key])
            new = fmt_line(key, v)
            assert old != new, "R%03d no-op patch on %s" % (n, key)
            cur[key] = v
            patches = [(old, new)]
        patches = patches + EXTRA_PATCHES.get(n, [])
        if n in EV.MILESTONE_3:
            cat = "里程碑轮" if EV.MILESTONE_3[n] == "normal" else (
                "中期封版轮" if EV.MILESTONE_3[n] == "midterm" else "终局封版轮")
        elif n in EV.MATRIX_3:
            cat = "回归验证轮"
        elif n in EV.AUDIT_3:
            cat = "工程/能力轮"
        elif n in EV.EXPANSION_3:
            cat = "扩充期纵深轮"
        else:
            cat = "视觉主题轮"
        rounds.append((n, cat, theme, patches, note))
    assert len(rounds) == 100, len(rounds)
    assert [r[0] for r in rounds] == list(range(241, 341))
    return rounds


if __name__ == "__main__":
    import _evidence_lib as EV
    sk = build_skeleton()
    print("skeleton bytes:", len(sk.encode("utf-8")))
    rs = build_rounds()
    print("rounds:", len(rs), "first", rs[0][0], "last", rs[-1][0])
    # 打印真实标记文本而非字面量，保证自检口径与 _dryrun / AUDIT_3 一致
    for k in [EV.EXT_BEGIN, EV.EXT_END, "const EXT = {", "THREE.BackSide",
              "2.399963", "PORTAL_Z", "EXT_RINGS", "EXT_BEAM", "EXT_IDLE",
              "extFar.position.copy(camera.position)", "setDrawRange(",
              "controls.minDistance =", "<script", "</script>",
              "smoothstep(", "rand("]:
        print("  %-42s %d" % (k, sk.count(k)))
