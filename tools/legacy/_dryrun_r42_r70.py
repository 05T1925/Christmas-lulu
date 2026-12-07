# -*- coding: utf-8 -*-
"""在内存副本上模拟 R42–R70 全部补丁，验证唯一锚点 + 最终 JS 语法。不改主线 HTML。"""
import io, importlib.util, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("runner", str(ROOT / "_run_r42_r70.py"))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

src = io.open(str(ROOT / "pink-particle-tree-3d.html"), encoding="utf-8").read()
s = src
errs = []
for (n, cat, theme, patches, note) in m.ROUNDS:
    if n == 51:
        anchor = "  function ready() {"
        c = s.count(anchor)
        if c != 1:
            errs.append("R51 fallback anchor count=%d" % c)
        else:
            s = s.replace(anchor, m.FALLBACK_FN + "\n" + anchor, 1)
    for k, (old, new) in enumerate(patches):
        c = s.count(old)
        if c != 1:
            errs.append("R%02d patch %d matched %d: %r" % (n, k, c, old[:90]))
        else:
            s = s.replace(old, new, 1)

print("TOTAL ROUNDS:", len(m.ROUNDS))
print("ERRORS:", len(errs))
for e in errs:
    print("  -", e)

# 最终 JS 语法检查：抽取最大 <script> 段
parts = re.findall(r"<script>([\s\S]*?)</script>", s)
big = max(parts, key=len)
io.open(str(ROOT / "_dryrun_syntax.js"), "w", encoding="utf-8").write(big)

# 契约自检
print("drawSignature2D defined:", "function drawSignature2D" in s)
print("drawSignature2D called in still():", "drawSignature2D(c, w, h" in s)
print("bright default guard:", "bright === undefined" in s)
print("runtime getImageData:", s.count("getImageData("))
print("STROKES note says 13:", "13 条贝塞尔" in s or "13 笔" in s)
print("FINAL HTML bytes:", len(s.encode("utf-8")))
sys.exit(1 if errs else 0)
