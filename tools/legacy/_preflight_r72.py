# -*- coding: utf-8 -*-
"""R72–R140 真跑前静态预检：用 dry-run 终态核验所有 AUDIT 期望值与矩阵锚点。

不写任何业务文件，只输出报告。避免 69 轮真跑跑到一半才发现某个
`s.count(needle)` 期望值与实际文本不符，导致 FAIL 证据或中断。
"""
import io, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
import _evidence_lib as EV
import _run_r72_r140 as M

final = io.open(ROOT / "_dryrun_r72_r140_final.html", encoding="utf-8").read()
r71 = io.open(ROOT / "versions" / "round-71.html", encoding="utf-8").read()
fails = []

print("=== AUDIT preflight (against dry-run final state) ===", flush=True)
for n, spec in sorted(EV.AUDIT.items()):
    for desc, kind, payload in spec["checks"]:
        if kind == "count":
            path, needle, lo, hi = payload
            if path != "pink-particle-tree-3d.html":
                continue  # 画廊动态生成，R138 真实运行时再判
            c = final.count(needle)
            ok = lo <= c <= hi
            print("R%03d %-44s count=%-3d [%d,%d] %s" %
                  (n, desc[:44], c, lo, hi, "OK" if ok else "**FAIL**"), flush=True)
            if not ok:
                fails.append("R%03d %s count=%d expect=[%d,%d]" % (n, desc, c, lo, hi))
        elif kind == "frozen":
            ok = EV.frozen_hash(final) == EV.frozen_hash(r71)
            print("R%03d %-44s %s" % (n, desc[:44], "OK" if ok else "**FAIL**"), flush=True)
            if not ok:
                fails.append("R%03d frozen hash != R71" % n)
        elif kind == "external":
            srcs = re.findall(r'<script\s+src="([^"]+)"', final)
            fonts = re.findall(r"@font-face|\.woff|\.ttf|\.otf|fonts\.googleapis", final)
            imgs = re.findall(r"<img\s+src=", final)
            ok = (len(srcs) == 10 and all("three@0.128.0" in u for u in srcs)
                  and not fonts and not imgs)
            print("R%03d %-44s src=%d fonts=%d img=%d %s" %
                  (n, desc[:44], len(srcs), len(fonts), len(imgs),
                   "OK" if ok else "**FAIL**"), flush=True)
            if not ok:
                fails.append("R%03d external deps" % n)
        elif kind == "particles":
            nums = [int(x) for x in re.findall(r"const N = (?:Math\.round\()?(\d+)", final)]
            total = sum(nums)
            gl = final.count("addGlints(")
            pts = final.count("new THREE.Points(")
            ok = 15000 <= total <= 26000 and gl >= 5 and pts >= 8
            print("R%03d %-44s total=%d glints=%d pts=%d %s" %
                  (n, desc[:44], total, gl, pts, "OK" if ok else "**FAIL**"), flush=True)
            if not ok:
                fails.append("R%03d particles total=%d gl=%d pts=%d" % (n, total, gl, pts))
        elif kind == "rand_pairs":
            pairs = re.findall(r"rand\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)", final)
            bad = [(a, b) for a, b in pairs if float(a) > float(b)]
            ok = len(pairs) >= 20 and not bad
            print("R%03d %-44s n=%d bad=%d %s" %
                  (n, desc[:44], len(pairs), len(bad), "OK" if ok else "**FAIL**"), flush=True)
            if not ok:
                fails.append("R%03d rand_pairs n=%d bad=%s" % (n, len(pairs), bad))
        elif kind == "smoothstep_pairs":
            pairs = re.findall(r"smoothstep\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,", final)
            bad = [(a, b) for a, b in pairs if float(a) >= float(b)]
            ok = len(pairs) >= 10 and not bad
            print("R%03d %-44s n=%d bad=%d %s" %
                  (n, desc[:44], len(pairs), len(bad), "OK" if ok else "**FAIL**"), flush=True)
            if not ok:
                fails.append("R%03d smoothstep_pairs n=%d bad=%s" % (n, len(pairs), bad))
        elif kind == "gallery":
            pass  # R138 真实运行 build_gallery.py 时再判

print("\n=== MATRIX anchors ===", flush=True)
m = re.search(r"  const BEAD_N = (\d+);", final)
print("BEAD_N:", m.group(0) if m else "**MISSING** (R114 branch)", flush=True)
if not m:
    fails.append("BEAD_N anchor missing")

h_now, h_final, h71 = EV.frozen_hash(), EV.frozen_hash(final), EV.frozen_hash(r71)
print("\n=== frozen hash ===", flush=True)
print("main==R71:", h_now == h71, " final==R71:", h_final == h71, flush=True)
if h_now != h71:
    fails.append("main frozen != R71")

print("\nPREFLIGHT FAILS:", len(fails), flush=True)
for f in fails:
    print("  -", f, flush=True)
sys.exit(1 if fails else 0)
