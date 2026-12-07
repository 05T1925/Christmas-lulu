# -*- coding: utf-8 -*-
"""R13 · 低透明星云底：从稳定快照 round-12.html 派生 A/B 两个方案（§12 分支实验）。
A = 全屏 clip-space 平面 + 双层 fbm 噪声；B = 球体内壁 + 多层低频 sin/cos 波。
两方案共用同一锚点与同一 sceneLayers 约定，胜出块可直接作为 R13 主线 patch。
"""
import io, sys
from pathlib import Path

ROOT = Path("C:/Users/28641/Desktop/Christmas")
BASE = ROOT / "versions" / "round-12.html"
OUT = ROOT / "branches"

ANCHOR = "  // ---------- 贴图：细尘（小核快衰减） & 柔雾（大而淡） ----------"
FRAME_ANCHOR = "    snowMat.uniforms.uTime.value = t;"
FRAME_ADD = "\n    for (const m of sceneLayers) m.uniforms.uTime.value = t;"

IMPL_A = r"""  // ---------- R13-A 星云底：全屏 clip-space 平面 + 双层 fbm（极淡） ----------
  // 取证 D17：星云是「多层低频函数叠加」而非一张贴图；smoothstep 成形 + 径向 center 压边，
  //        亮度预算 ≤0.055，纯黑基调不被抬亮，且不参与 Bloom（远低于 threshold 0.30）。
  const sceneLayers = [];
  const nebulaMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);   // clip-space 全屏四边形，恒覆盖
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.0 + vec2(3.1, 7.4); a *= 0.5; }
        return v;
      }
      void main() {
        vec2 uv = (vUv - 0.5) * vec2(1.0, 1.8);
        float t = uTime * 0.012;
        float n1 = fbm(uv * 1.7 + vec2(t, -t * 0.6));
        float n2 = fbm(uv * 2.6 - vec2(t * 0.7, t));
        float cloud = smoothstep(0.42, 0.78, n1 * 0.65 + n2 * 0.35);
        float center = 1.0 - smoothstep(0.15, 0.95, length(uv));
        vec3 col = mix(vec3(0.32, 0.13, 0.20), vec3(0.40, 0.26, 0.30), n2);
        gl_FragColor = vec4(col * cloud * center * 0.055, 1.0);
      }
    `,
    transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.AdditiveBlending
  });
  const nebulaPlane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), nebulaMat);
  nebulaPlane.frustumCulled = false;
  nebulaPlane.renderOrder = -10;
  scene.add(nebulaPlane);
  sceneLayers.push(nebulaMat);"""

IMPL_B = r"""  // ---------- R13-B 星云底：球体内壁 + 多层低频 sin/cos 波 ----------
  // 取证 D17：SphereGeometry(BackSide) + 多频 sin*cos 叠加，任意相机朝向都有覆盖；
  //        horizon 让下半部略亮（呼应地面光池），亮度预算 ≤0.045。
  const sceneLayers = [];
  const nebulaMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float t = uTime * 0.05;
        float w = sin(d.x * 6.0 + t) * cos(d.y * 5.0 + t * 0.7)
                + sin(d.x * 9.0 - t * 0.6) * cos(d.z * 7.0 + t * 0.5) * 0.6
                + sin(d.y * 13.0 + t * 0.4) * cos(d.x * 11.0 - t) * 0.35;
        float cloud = smoothstep(0.15, 1.05, w);
        float horizon = smoothstep(-0.9, 0.2, d.y);
        vec3 col = mix(vec3(0.30, 0.12, 0.19), vec3(0.42, 0.25, 0.31), cloud);
        gl_FragColor = vec4(col * cloud * (0.35 + 0.65 * horizon) * 0.045, 1.0);
      }
    `,
    transparent: true, depthWrite: false, side: THREE.BackSide,
    blending: THREE.AdditiveBlending
  });
  const nebulaSphere = new THREE.Mesh(new THREE.SphereGeometry(45, 32, 24), nebulaMat);
  nebulaSphere.frustumCulled = false;
  nebulaSphere.renderOrder = -10;
  scene.add(nebulaSphere);
  sceneLayers.push(nebulaMat);"""


# ---- 视觉深检后的亮度修复（A2/B2）----
# 首轮 A/B 在 540x960 截图里与 R12 基线几乎无差别：0.055/0.045 的预算经 ACES + CSS 暗角后归零。
# 按 §14 反灌水条款不算完成，故派生调亮版：放宽成形阈值、抬高基色、预算提高约 5 倍，
# 目标「纯黑底上刚好看得见的一层雾」，而不是灰底。
BRIGHT_A = [
    ("smoothstep(0.42, 0.78, n1 * 0.65 + n2 * 0.35)",
     "smoothstep(0.30, 0.72, n1 * 0.65 + n2 * 0.35)"),
    ("1.0 - smoothstep(0.15, 0.95, length(uv))",
     "1.0 - smoothstep(0.10, 1.15, length(uv))"),
    ("vec3 col = mix(vec3(0.32, 0.13, 0.20), vec3(0.40, 0.26, 0.30), n2);",
     "vec3 col = mix(vec3(0.42, 0.18, 0.27), vec3(0.56, 0.34, 0.40), n2);"),
    ("gl_FragColor = vec4(col * cloud * center * 0.055, 1.0);",
     "gl_FragColor = vec4(col * cloud * center * 0.30, 1.0);"),
    ("亮度预算 ≤0.055", "亮度预算 ≤0.30（A2 视觉深检修复）"),
]
BRIGHT_B = [
    ("smoothstep(0.15, 1.05, w)", "smoothstep(-0.05, 0.95, w)"),
    ("vec3 col = mix(vec3(0.30, 0.12, 0.19), vec3(0.42, 0.25, 0.31), cloud);",
     "vec3 col = mix(vec3(0.40, 0.17, 0.26), vec3(0.54, 0.33, 0.40), cloud);"),
    ("gl_FragColor = vec4(col * cloud * (0.35 + 0.65 * horizon) * 0.045, 1.0);",
     "gl_FragColor = vec4(col * cloud * (0.35 + 0.65 * horizon) * 0.26, 1.0);"),
    ("亮度预算 ≤0.045", "亮度预算 ≤0.26（B2 视觉深检修复）"),
]


def brighten(impl, pairs):
    for o, n in pairs:
        if impl.count(o) != 1:
            sys.exit("BRIGHT pair count != 1: %r" % o[:70])
        impl = impl.replace(o, n, 1)
    return impl


IMPL_A2 = brighten(IMPL_A, BRIGHT_A)
IMPL_B2 = brighten(IMPL_B, BRIGHT_B)
VARIANTS = {"A": IMPL_A, "B": IMPL_B, "A2": IMPL_A2, "B2": IMPL_B2}


def build(impl):
    s = io.open(str(BASE), encoding="utf-8").read()
    if s.count(ANCHOR) != 1:
        sys.exit("ANCHOR count != 1")
    if s.count(FRAME_ANCHOR) != 1:
        sys.exit("FRAME_ANCHOR count != 1")
    s = s.replace(ANCHOR, impl.rstrip("\n") + "\n\n" + ANCHOR, 1)
    s = s.replace(FRAME_ANCHOR, FRAME_ANCHOR + FRAME_ADD, 1)
    return s


def main():
    OUT.mkdir(exist_ok=True)
    for k, impl in VARIANTS.items():
        p = OUT / ("R13-nebula-%s.html" % k)
        txt = build(impl)
        io.open(str(p), "w", encoding="utf-8").write(txt)
        print("OK", p.name, len(txt), "bytes")


if __name__ == "__main__":
    main()
