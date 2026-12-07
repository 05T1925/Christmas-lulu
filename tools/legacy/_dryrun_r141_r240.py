# -*- coding: utf-8 -*-
"""R141–R240 严格 dry-run：不写主线 HTML，只在内存里跑完 100 轮补丁链。

校验项：
  1. ROUNDS 轮号恰为 141..240、共 100 轮；coverage_check(141,240) 全绿
  2. 每一轮每一个 patch 的 old 在该轮开始时**唯一匹配**（count==1）
  3. 每一轮 patch 前后冻结区块 SHA256 完全一致（§16.10 / §16.11）
  4. 全程不新增 script 开/闭标签（12/12 恒定）、零外部字体 / 图片依赖
  5. 补丁链结束后抽取最大 <script> 段，交给 `node --check` 做真实 JS 语法检查
  6. 输出最终 HTML 字节数 / 冻结哈希 / 各轮 patch 数，供人工复核
"""
import io, json, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HTML = ROOT / "pink-particle-tree-3d.html"
import _evidence_lib as EV
import _run_r141_r240 as M

s = io.open(str(HTML), encoding="utf-8").read()
print("start bytes:", len(s.encode("utf-8")), flush=True)
print("coverage:", json.dumps(EV.coverage_check(141, 240), ensure_ascii=False), flush=True)
assert len(M.ROUNDS) == 100 and [r[0] for r in M.ROUNDS] == list(range(141, 241))

h0 = EV.frozen_hash(s)
errors, total_patches = [], 0
for (n, cat, theme, patches, note) in M.ROUNDS:
    hb = EV.frozen_hash(s)
    for k, (old, new) in enumerate(patches):
        c = s.count(old)
        if c != 1:
            errors.append("R%03d patch %d count=%d old=%r" % (n, k, c, old[:120]))
        else:
            s = s.replace(old, new, 1)
            total_patches += 1
    ha = EV.frozen_hash(s)
    if hb != ha:
        errors.append("R%03d FROZEN HASH CHANGED: %s -> %s" % (n, hb, ha))

print("total patches applied:", total_patches, flush=True)
h1 = EV.frozen_hash(s)
print("frozen unchanged:", h0 == h1, flush=True)
if h0 != h1:
    errors.append("FINAL FROZEN HASH MISMATCH")

# 结构不变量：script 标签 12/12、外部依赖 10、零字体 / 图片
so, sc = s.count("<script"), s.count("</script>")
print("script tags: open=%d close=%d" % (so, sc), flush=True)
if so != 12 or sc != 12:
    errors.append("SCRIPT TAG COUNT DRIFT: open=%d close=%d" % (so, sc))
srcs = re.findall(r'<script\s+src="([^"]+)"', s)
if not (len(srcs) == 10 and all("three@0.128.0" in u for u in srcs)):
    errors.append("EXTERNAL DEP DRIFT: %d" % len(srcs))
if re.findall(r"@font-face|\.woff|\.ttf|\.otf|fonts\.googleapis", s) or re.findall(r'<img\s+src=', s):
    errors.append("FORBIDDEN FONT/IMG TOKEN IN HTML")

parts = re.findall(r"<script>([\s\S]*?)</script>", s)
assert parts, "no inline script found"
big = max(parts, key=len)
js = ROOT / "_dryrun_r141_r240_syntax.js"
io.open(str(js), "w", encoding="utf-8").write(big)
r = subprocess.run(["node", "--check", str(js)], capture_output=True,
                   text=True, encoding="utf-8")
if r.returncode != 0:
    errors.append("JS SYNTAX FAIL: " + (r.stderr or "")[-800:])
else:
    print("DRYRUN JS SYNTAX OK", flush=True)

print("final bytes:", len(s.encode("utf-8")), flush=True)
print("ERRORS:", len(errors), flush=True)
for e in errors:
    print("  -", e, flush=True)

# 额外：把 dry-run 终态另存，供 _preflight_r141_r240.py / 人工 diff（不覆盖主线）
out = ROOT / "_dryrun_r141_r240_final.html"
io.open(str(out), "w", encoding="utf-8").write(s)
print("dry-run final snapshot:", out.name, flush=True)
sys.exit(1 if errors else 0)
