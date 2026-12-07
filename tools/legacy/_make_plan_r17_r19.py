# -*- coding: utf-8 -*-
"""R17-R19 批次计划生成器（B 组场景叙事 ④⑤ + 署名可辨度）。
锚点全部取自 pink-particle-tree-3d.html 当前唯一串，run_rounds.py 会做唯一性断言。
"""
import io, json
from pathlib import Path

ROOT = Path(__file__).parent
HTML = ROOT / "pink-particle-tree-3d.html"

plan = []

# ---------- R17 螺旋上行点亮波 ----------
POST_ANCHOR = "  // ---------- 后期：柔和辉光（只有最亮的像素才泛光） ----------"

R17_BLOCK = """  // ---------- R17 螺旋上行点亮波：一道光沿螺旋自下而上点亮（B 组 ④） ----------
  // 设计：独立层零改动既有粒子；wavePos = mod(uTime/7, 1) 每 7s 自树底扫到树顶，
  //       粒子只在波带附近可见（高斯带 + smoothstep 出入），点亮时亮度抬升 + 抖闪。
  // 采样时刻约定（§2）：静态截图在 t≈8s，8 mod 7 = 1 → 波在树底上升段，可被证据捕获。
  const waveMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: DPR }, uTex: { value: TEX_DUST } },
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      attribute float aU;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vA;
      void main() {
        float cyc = mod(uTime / 7.0, 1.0);
        float wavePos = cyc * 1.25 - 0.10;              // 底(u=1) → 顶(u=0) 方向
        float d = aU - wavePos;                          // aU：粒子所在高度(1=底)
        float band = exp(-d * d * 110.0);
        float lead = step(0.0, d) * 0.55;                // 尾迹比前沿淡
        float cycFade = smoothstep(0.0, 0.08, cyc) * (1.0 - smoothstep(0.80, 0.97, cyc));
        vec3 p = position;
        p.x += sin(uTime * 0.9 + aPhase * 9.0) * 0.03 * band;
        p.y += cos(uTime * 0.7 + aPhase * 7.0) * 0.03 * band;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uPixelRatio * (95.0 / -mv.z) * (0.7 + band * 0.9);
        float tw = 0.8 + 0.2 * sin(uTime * 6.0 + aPhase * 20.0);
        vA = band * (0.55 + lead) * cycFade * tw;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      varying float vA;
      void main() {
        vec4 t = texture2D(uTex, gl_PointCoord);
        gl_FragColor = vec4(1.0, 0.86, 0.72, t.a * vA * 0.6);   // 暖金扫光
      }
    `,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  (function buildWave() {
    const N = 900;
    const pos = [], size = [], phase = [], uArr = [];
    for (let i = 0; i < N; i++) {
      const u = Math.random();                       // 1=底 0=顶（与 helixPoint 一致）
      const p = helixPoint(u);
      const w = 0.94 + Math.random() * 0.12;
      pos.push(p.x * w + rand(-0.02, 0.02), p.y + rand(-0.04, 0.04), p.z * w + rand(-0.02, 0.02));
      size.push(rand(0.5, 1.4));
      phase.push(rand(0, Math.PI * 2));
      uArr.push(u);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
    g.setAttribute('aU', new THREE.Float32BufferAttribute(uArr, 1));
    const pts = new THREE.Points(g, waveMat);
    pts.frustumCulled = false;
    world.add(pts);
    sceneLayers.push(waveMat);
  })();

"""

plan.append({
    "round": 17,
    "patches": [(POST_ANCHOR, R17_BLOCK + POST_ANCHOR)],
    "note": """**R17 · 螺旋上行点亮波**
- 设计意图：每 7s 一道暖金扫光沿 5 圈螺旋自树底爬到树顶，波带内粒子抬亮 + 微抖闪，给静态场景一个「呼吸节拍器」级别的叙事事件（克制：周期长、亮度低于主体）
- 实现：独立 ShaderMaterial 层（900 粒子，位置取 helixPoint 同路径），高斯波带 `exp(-d*d*110)` + 前沿/尾迹不对称 + `cycFade` 出入柔化；零改动既有粒子与后期栈
- 采样对齐：周期 7s，截图时刻 t≈8s 处于波上升段，确保静态证据可捕获（v2.8 §2 教训）
- 亮度预算：alpha 峰值约 0.6*1.1≈0.66 但仅波带少量粒子同时可见，远低于 Bloom threshold 0.30 的持续面积
- 自检预期：meanLuma 小幅抬升但不翻倍；over% 不变
- 回滚点：versions/round-16.html""",
    "check_args": ["--tap"]
})

# ---------- R18 地面光池涟漪 ----------
R18_BLOCK = """  // ---------- R18 地面光池涟漪：光池上缓缓扩开的柔环（B 组 ⑤） ----------
  // 设计：地面 Sprite 光池之上，每 6s 一圈粒子环自树底向外扩散后消隐，
  //       呈俯视椭圆（y 压扁）匹配透视；独立层，不碰 ground sprite 与地面星尘。
  // 采样对齐：周期 6s，t≈8s 时 cyc≈0.33，环半径中段，可被证据捕获。
  const poolMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: DPR }, uTex: { value: TEX_DUST } },
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      attribute float aJit;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vA;
      void main() {
        float cyc = mod(uTime / 6.0, 1.0);
        float r = 0.35 + cyc * 3.3 + aJit * 0.12;
        vec3 p = vec3(cos(aPhase) * r, -2.36, sin(aPhase) * r * 0.78);
        p.y += sin(uTime * 0.5 + aPhase * 5.0) * 0.015;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uPixelRatio * (95.0 / -mv.z) * (1.0 - cyc * 0.35);
        float ring = smoothstep(0.0, 0.10, cyc) * (1.0 - smoothstep(0.68, 0.95, cyc));
        vA = ring * (0.5 + 0.5 * sin(aPhase * 7.0 + uTime * 0.9));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      varying float vA;
      void main() {
        vec4 t = texture2D(uTex, gl_PointCoord);
        gl_FragColor = vec4(0.96, 0.72, 0.80, t.a * vA * 0.42);   // 淡玫瑰光池涟漪
      }
    `,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  (function buildPool() {
    const N = 420;
    const pos = [], size = [], phase = [], jit = [];
    for (let i = 0; i < N; i++) {
      pos.push(0, 0, 0);                       // 真实位置由 shader 按角度/半径计算
      size.push(rand(0.5, 1.1));
      phase.push((i / N) * Math.PI * 2 + rand(-0.08, 0.08));
      jit.push(Math.random());
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
    g.setAttribute('aJit', new THREE.Float32BufferAttribute(jit, 1));
    const pts = new THREE.Points(g, poolMat);
    pts.frustumCulled = false;
    world.add(pts);
    sceneLayers.push(poolMat);
  })();

"""

plan.append({
    "round": 18,
    "patches": [(POST_ANCHOR, R18_BLOCK + POST_ANCHOR)],
    "note": """**R18 · 地面光池涟漪**
- 设计意图：树下玫瑰光池每 6s 泛起一圈缓缓外扩的柔环再消隐，与 R17 上行波形成「上-下」对偶节奏；俯视椭圆（z×0.78）匹配相机透视
- 实现：独立 ShaderMaterial 层（420 粒子），半径 `0.35 + cyc*3.3 + aJit` 随周期线性外扩，`smoothstep` 出入柔化 + 角度方向 7 频闪烁错落；零改动 ground sprite
- 采样对齐：周期 6s，t≈8s 处于环中段半径，静态证据可捕获
- 亮度预算：峰值 alpha≈0.42 且环粒子稀疏，避免把地面抬灰
- 自检预期：底部亮区轻增，meanLuma 微升；over% 不变
- 回滚点：versions/round-17.html""",
    "check_args": ["--tap"]
})

# ---------- R19 XSY 字模边缘描边 ----------
R19_ANCHOR = "    lettersGroup.add(makePoints(pos, size, phase, col, alpha, letterMat));"

R19_NEW = R19_ANCHOR + """
    // R19 署名描边：只采字模边缘像素（四邻域任一为空即边缘），暖白细边
    //       提升远距/小屏可辨度，共用 letterMat 保持同一入场/长按彩蛋节奏。
    const oPos = [], oSize = [], oPhase = [], oCol = [], oAlpha = [];
    const at = (x, y) => (x < 0 || x >= 960 || y < 0 || y >= 360) ? 0 : data[(y * 960 + x) * 4 + 3];
    for (let y = 0; y < 360; y += step) {
      for (let x = 0; x < 960; x += step) {
        if (at(x, y) > 128) {
          const edge = at(x - step, y) <= 128 || at(x + step, y) <= 128 ||
                       at(x, y - step) <= 128 || at(x, y + step) <= 128;
          if (edge) {
            oPos.push((x - 480) * k, (180 - y) * k, rand(-0.05, 0.05));
            oSize.push(rand(0.75, 1.25));
            oPhase.push(rand(0, Math.PI * 2));
            oCol.push(0.99, 0.87, 0.92);
            oAlpha.push(rand(0.10, 0.24));
          }
        }
      }
    }
    lettersGroup.add(makePoints(oPos, oSize, oPhase, oCol, oAlpha, letterMat));"""

plan.append({
    "round": 19,
    "patches": [(R19_ANCHOR, R19_NEW)],
    "note": """**R19 · XSY 署名字模边缘描边**
- 设计意图：XSY 只靠低 alpha 填充在远距/小屏易读性不足；在字模边缘（四邻域任一为空）补一层暖白细边，让「落款」有清晰的轮廓骨架而不整体提亮
- 实现：复用 buildLetters 已有的 canvas 像素栅格做 4-邻域边缘检测，边缘点略大（0.75-1.25）、暖白色（0.99/0.87/0.92）、alpha 0.10-0.24；共用 letterMat，入场延迟与长按散开彩蛋节奏完全一致
- 零风险：只新增 points 层，不改既有填充层参数；长按彩蛋（uGather 压低）对描边层同样生效
- 自检预期：署名可辨度提升，meanLuma 仅微升
- 回滚点：versions/round-18.html""",
    "check_args": ["--hold"]
})

out = ROOT / "轮次计划-R17-R19.json"
io.open(str(out), "w", encoding="utf-8").write(json.dumps(plan, ensure_ascii=False, indent=1))
print("OK", out.name, "rounds:", [p["round"] for p in plan])
