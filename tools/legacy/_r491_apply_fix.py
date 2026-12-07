# -*- coding: utf-8 -*-
"""R491 · §16.17 真实修复：把 beamMesh 几何硬边改为「底部渐隐 + 方位起伏下缘」。

单一事实源：本脚本定义 R491 结构补丁（beamMat shader + 2 个新 EXT 槽 + extFrame 驱动），
供 _run_r491_r640.py 的 R491 首轮调用，也可独立 `--standalone` 直接打到主线。

根因（§16.17 / _r490_horizon_probe.json）：D84 光柱 CylinderGeometry(0.1,2.0,5.0,32,10,true)
的底圆在屏幕上投影成近水平硬边；原 fragment 的 `dist = 1 - smoothstep(0,uFall,vY)`
在 vY=0(底边) 恰为全亮 → 硬切。`no_beam` 时 y=187 陡降 4.15→1.68 且目视直边消失。

修复（_r491_beam_calibrate.py 6 变体校准，选 fixC: uHem=0.45 / uHemWave=1.0）：
  * vertex 传出 uv.x 作为方位 vU；
  * fragment 加「底部渐隐窗口」bottom = smoothstep(0, hem, vY)，令 vY→0 平滑归零；
  * hem 随方位多频起伏 + 时间缓动，令下缘不再是一条水平直线；
  * 保留原上渐隐 dist / flick / 颜色 / 增益，AdditiveBlending 与 depthTest 不变；
  * 新增 uHem / uHemWave 两个 uniform，由 EXT.beamHem / EXT.beamHemWave 两块新参数槽
    （P57 / P58）在 extFrame() 逐帧驱动，供后续 150 轮继续收敛。

约束：不触碰 buildLetters() / drawSignature2D() 两段冻结区块（frozen_hash 恒定）；
不新增 script 标签 / 外部依赖 / 字体 / 图片；EXT-SCENE 骨架标记仍在（ext_hash found）。
"""
import io
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HTML = ROOT / "pink-particle-tree-3d.html"


# ---------------------------------------------------------------- 补丁 1：beamMat shader
BEAM_OLD = """  const beamMat = new THREE.ShaderMaterial({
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
  });"""

BEAM_NEW = """  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uGain: { value: 0 }, uTime: { value: 0 },
                uFall: { value: 1.0 }, uAng: { value: 2.0 },
                uHem: { value: 0.45 }, uHemWave: { value: 1.0 } },
    vertexShader: `
      varying vec3 vN; varying float vY; varying float vU;
      void main() { vN = normalize(normalMatrix * normal); vY = uv.y; vU = uv.x;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uGain; uniform float uTime; uniform float uFall; uniform float uAng;
      uniform float uHem; uniform float uHemWave;
      varying vec3 vN; varying float vY; varying float vU;
      void main() {
        float ang = pow(max(dot(normalize(vN), vec3(0.0, 0.0, 1.0)), 0.0), uAng);
        // R491 · §16.17：底部渐隐窗口 + 方位多频起伏下缘。原写法 dist 在 vY=0(圆柱底圆)
        // 处为全亮，投到屏幕就是一条水平硬边（_r490_horizon_probe.json 证伪）。
        // 令 vY→0 时亮度经 smoothstep 归零，且下缘 hem 随方位 vU 起伏、随时间缓动，
        // 硬切变成柔性衰减；校准选 fixC: uHem=0.45 / uHemWave=1.0（陡降 4.12→1.83）。
        float w1 = 0.5 + 0.5 * sin(vU * 18.8496 + uTime * 0.05);
        float w2 = 0.5 + 0.5 * sin(vU * 43.9823 - uTime * 0.03 + 1.7);
        float hem = uHem * (0.72 + 0.28 * w1 + 0.12 * w2 * uHemWave);
        float bottom = smoothstep(0.0, max(hem, 0.002), vY);
        float dist = bottom * (1.0 - smoothstep(0.0, uFall, vY));
        float flick = 0.92 + 0.08 * sin(uTime * 0.6 + vY * 9.0);
        gl_FragColor = vec4(vec3(0.52, 0.33, 0.39) * ang * dist * flick * uGain, 1.0);
      }`,
    transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, depthTest: false, side: THREE.DoubleSide
  });"""


# ---------------------------------------------------------------- 补丁 2：EXT 新增两个参数槽
EXT_OLD = """    finalBeam:      0.9902,   // P56
  };"""

EXT_NEW = """    finalBeam:      0.9902,   // P56
    beamHem:        0.4500,   // P57 · R491 §16.17 光柱下缘渐隐宽度（fixC 校准）
    beamHemWave:    1.0000,   // P58 · R491 §16.17 下缘方位起伏强度
  };"""


# ---------------------------------------------------------------- 补丁 3：extFrame 逐帧驱动
FRAME_OLD = """    beamMat.uniforms.uFall.value = EXT.beamFalloff;
    beamMat.uniforms.uAng.value = EXT.beamAngle;
    beamMesh.visible = EXT.gBeam > 0;"""

FRAME_NEW = """    beamMat.uniforms.uFall.value = EXT.beamFalloff;
    beamMat.uniforms.uAng.value = EXT.beamAngle;
    beamMat.uniforms.uHem.value = EXT.beamHem;          // R491 · §16.17 下缘渐隐
    beamMat.uniforms.uHemWave.value = EXT.beamHemWave;  // R491 · §16.17 下缘起伏
    beamMesh.visible = EXT.gBeam > 0;"""


FIX_PATCHES = [
    (BEAM_OLD, BEAM_NEW),
    (EXT_OLD, EXT_NEW),
    (FRAME_OLD, FRAME_NEW),
]


def apply_to(text):
    for k, (old, new) in enumerate(FIX_PATCHES):
        c = text.count(old)
        if c != 1:
            raise RuntimeError("R491 fix patch %d matched %d times (need 1): %r"
                               % (k, c, old[:100]))
        text = text.replace(old, new, 1)
    return text


if __name__ == "__main__":
    import _evidence_lib as EV
    s = io.open(str(HTML), encoding="utf-8").read()
    h0 = EV.frozen_hash(s)
    out = apply_to(s)
    h1 = EV.frozen_hash(out)
    assert h0 == h1, "FROZEN VIOLATION: %s != %s" % (h0, h1)
    assert EV.ext_hash(out)["found"], "EXT skeleton missing after fix"
    assert out.count("smoothstep(0.0, max(hem") == 1
    assert out.count("beamHem:") == 1 and out.count("beamHemWave:") == 1
    assert out.count("uHem.value = EXT.beamHem") == 1
    assert out.count("uHemWave.value = EXT.beamHemWave") == 1
    print("standalone apply: anchors OK, frozen_hash unchanged =",
          {k: v[:12] for k, v in h1.items()})
    if "--standalone" in sys.argv:
        io.open(str(HTML), "w", encoding="utf-8").write(out)
        assert EV.frozen_hash() == h0, "FROZEN VIOLATION after disk write"
        print("MAINLINE WRITTEN (standalone)")
