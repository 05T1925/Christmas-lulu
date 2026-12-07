# -*- coding: utf-8 -*-
"""R141–R240 真跑前预检：逐轮重放补丁链，在每个 AUDIT 轮用「当时的 HTML」
校验 AUDIT_2 的全部期望值，抓出「审计口径与真实落地不同步」的问题。

沿用 R72–R140 的 `_preflight_r72.py` 机制（曾抓出 R106 / R129 两处口径问题）。
不写任何文件，只读 + 内存重放。
"""
import io, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HTML = ROOT / "pink-particle-tree-3d.html"
import _evidence_lib as EV
import _run_r141_r240 as M

s = io.open(str(HTML), encoding="utf-8").read()
rules = io.open(str(ROOT / "RULES.md"), encoding="utf-8").read()
gallery = io.open(str(ROOT / "build_gallery.py"), encoding="utf-8").read()
h71 = EV.frozen_hash(io.open(str(ROOT / "versions" / "round-71.html"), encoding="utf-8").read())
errors = []


def filetext(path):
    """AUDIT payload 指定的路径：主线用「当时的 s」，其余读磁盘（不随轮次变）。"""
    if path == "pink-particle-tree-3d.html":
        return s
    if path == "RULES.md":
        return rules
    if path == "build_gallery.py":
        return gallery
    raise RuntimeError("unknown audit path: %s" % path)


def check(n, desc, kind, payload):
    """用与 _AUDIT_DISPATCH 完全相同的判据，但数据源换成逐轮内存态。"""
    try:
        if kind == "count":
            path, needle, lo, hi = payload
            c = filetext(path).count(needle)
            ok = lo <= c <= hi
            detail = "count=%d expect [%d,%d]" % (c, lo, hi)
        elif kind == "rand_pairs":
            t = filetext(payload[0])
            pairs = re.findall(r"rand\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)", t)
            bad = [(a, b) for a, b in pairs if float(a) > float(b)]
            ok = len(pairs) >= 20 and not bad
            detail = "rand pairs=%d bad=%d" % (len(pairs), len(bad))
        elif kind == "smoothstep_pairs":
            t = filetext(payload[0])
            pairs = re.findall(r"smoothstep\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,", t)
            bad = [(a, b) for a, b in pairs if float(a) >= float(b)]
            ok = len(pairs) >= 10 and not bad
            detail = "smoothstep pairs=%d bad=%d" % (len(pairs), len(bad))
        elif kind == "frozen":
            ok = EV.frozen_hash(s) == h71
            detail = "frozen==R71: %s" % ok
        elif kind == "external":
            srcs = re.findall(r'<script\s+src="([^"]+)"', s)
            fonts = re.findall(r"@font-face|\.woff|\.ttf|\.otf|fonts\.googleapis", s)
            imgs = re.findall(r'<img\s+src=', s)
            ok = (len(srcs) == 10 and all("three@0.128.0" in u for u in srcs)
                  and not fonts and not imgs)
            detail = "src=%d fonts=%d img=%d" % (len(srcs), len(fonts), len(imgs))
        elif kind == "particles":
            nums = [int(x) for x in re.findall(r"const N = (?:Math\.round\()?(\d+)", s)]
            total = sum(nums)
            ok = 15000 <= total <= 26000 and s.count("addGlints(") >= 5 and s.count("new THREE.Points(") >= 8
            detail = "total=%d glints=%d points=%d" % (
                total, s.count("addGlints("), s.count("new THREE.Points("))
        else:
            errors.append("R%03d UNKNOWN AUDIT KIND %s" % (n, kind))
            return
        if not ok:
            errors.append("R%03d AUDIT EXPECT FAIL | %s | %s | %s" % (n, kind, desc, detail))
        else:
            print("  R%03d %-22s %-40s OK (%s)" % (n, kind, desc[:40], detail), flush=True)
    except Exception as e:
        errors.append("R%03d AUDIT EXCEPTION | %s | %s" % (n, desc, e))


print("=== PREFLIGHT R141–R240 AUDIT EXPECTATIONS ===", flush=True)
print("coverage:", json.dumps(EV.coverage_check(141, 240), ensure_ascii=False), flush=True)
audit_rounds = sorted(EV.AUDIT_2)
print("audit rounds:", audit_rounds, flush=True)

for (n, cat, theme, patches, note) in M.ROUNDS:
    for k, (old, new) in enumerate(patches):
        c = s.count(old)
        if c != 1:
            errors.append("R%03d patch %d count=%d old=%r" % (n, k, c, old[:110]))
        else:
            s = s.replace(old, new, 1)
    if EV.frozen_hash(s) != h71:
        errors.append("R%03d FROZEN VIOLATION mid-chain" % n)
    if n in EV.AUDIT_2:
        spec = EV.AUDIT_2[n]
        print("R%03d AUDIT: %s" % (n, spec["title"]), flush=True)
        for (desc, kind, payload) in spec["checks"]:
            check(n, desc, kind, payload)

# 批末终态：结构不变量
print("--- final invariants ---", flush=True)
so, sc = s.count("<script"), s.count("</script>")
if so != 12 or sc != 12:
    errors.append("FINAL script tags %d/%d" % (so, sc))
else:
    print("final script tags 12/12 OK", flush=True)
if EV.frozen_hash(s) != h71:
    errors.append("FINAL FROZEN MISMATCH")
else:
    print("final frozen hash == R71 OK", flush=True)
nums = [int(x) for x in re.findall(r"const N = (?:Math\.round\()?(\d+)", s)]
print("final particle total:", sum(nums), flush=True)

print("PREFLIGHT ERRORS:", len(errors), flush=True)
for e in errors:
    print("  -", e, flush=True)
sys.exit(1 if errors else 0)
