# -*- coding: utf-8 -*-
"""R241 批次：对 26 份一手源码做高信号行摘要，供人工精读 / 登记 D80+。"""
import io, os, glob, re

ROOT = os.path.dirname(os.path.abspath(__file__))
GROUPS = [
    ("SHADER", r"gl_FragColor|fragmentShader|uniform (float|vec|sampler)|varying vec|smoothstep|fbm|float noise|#define"),
    ("DEPTH",  r"\bFog|fogExp|depthWrite|depthTest|renderOrder|\.near\b|\.far\b|logarithmicDepth"),
    ("CONTAINER", r"SphereGeometry|Icosahedron|Lathe|CylinderGeometry|dome|globe|snowglobe|skydome"),
    ("EXPLORE", r"parallax|pointermove|mousemove|scroll|addEventListener|lookAt|CatmullRom|Curve|OrbitControls|minDistance|maxDistance"),
    ("PERF",   r"dispose\(|InstancedMesh|setDrawRange|BufferGeometry|frustumCulled|pixelRatio"),
    ("LAYER",  r"layer|Layers|position\.z|zIndex|depthLayer|group\.add|scene\.add"),
]
OUT = []


def main():
    files = sorted(glob.glob(os.path.join(ROOT, "_r241_gh_src_*.txt")))
    for fp in files:
        raw = io.open(fp, encoding="utf-8", errors="replace").read()
        lines = raw.split("\n")
        name = os.path.basename(fp)
        OUT.append("\n" + "=" * 100)
        OUT.append("FILE %s   lines=%d bytes=%d" % (name, len(lines), len(raw.encode("utf-8"))))
        hits = {g: [] for g, _ in GROUPS}
        for i, ln in enumerate(lines, 1):
            s = ln.strip()
            if not s or len(s) > 200:
                continue
            for g, pat in GROUPS:
                if re.search(pat, s):
                    if len(hits[g]) < 7 and s not in hits[g]:
                        hits[g].append("L%-4d %s" % (i, s[:150]))
        for g, _ in GROUPS:
            if hits[g]:
                OUT.append("  [%s]" % g)
                for h in hits[g]:
                    OUT.append("    " + h)
    io.open(os.path.join(ROOT, "_r241_gh_digest.txt"), "w", encoding="utf-8").write("\n".join(OUT))
    print("digest written, files=%d, lines=%d" % (len(files), len(OUT)))


if __name__ == "__main__":
    main()
