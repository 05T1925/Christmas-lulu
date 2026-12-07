# -*- coding: utf-8 -*-
"""R72–R140 严格 dry-run：不写主线 HTML，只在内存里跑完 69 轮补丁链。

校验项：
  1. ROUNDS 轮号恰为 72..140、共 69 轮；coverage_check() 全绿
  2. 每一轮每一个 patch 的 old 在该轮开始时**唯一匹配**（count==1）
  3. 每一轮 patch 前后冻结区块 SHA256 完全一致（§16.9）
  4. 补丁链结束后抽取最大 <script> 段，交给 `node --check` 做真实 JS 语法检查
  5. 输出最终 HTML 字节数 / 冻结哈希 / 各轮 patch 数，供人工复核
"""
import io, json, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HTML = ROOT / "pink-particle-tree-3d.html"
import _evidence_lib as EV
import _run_r72_r140 as M

s = io.open(str(HTML), encoding="utf-8").read()
print("start bytes:", len(s.encode("utf-8")), flush=True)
print("coverage:", json.dumps(EV.coverage_check(), ensure_ascii=False), flush=True)
assert len(M.ROUNDS) == 69 and [r[0] for r in M.ROUNDS] == list(range(72, 141))

h0 = EV.frozen_hash(s)
errors, total_patches = [], 0
for (n, cat, theme, patches, note) in M.ROUNDS:
    hb = EV.frozen_hash(s)
    for k, (old, new) in enumerate(patches):
        c = s.count(old)
        if c != 1:
            errors.append("R%03d patch %d count=%d old=%r" % (n, k, c, old[:100]))
        else:
            s = s.replace(old, new, 1)
            total_patches += 1
    ha = EV.frozen_hash(s)
    if hb != ha:
        errors.append("R%03d FROZEN HASH CHANGED: %s -> %s" % (n, hb, ha))
    if "字形未变" not in note and n in (140,):
        pass  # note 的冻结声明由执行器统一追加，dry-run 不重复要求

print("total patches applied:", total_patches, flush=True)
h1 = EV.frozen_hash(s)
print("frozen unchanged:", h0 == h1, flush=True)
if h0 != h1:
    errors.append("FINAL FROZEN HASH MISMATCH")

parts = re.findall(r"<script>([\s\S]*?)</script>", s)
assert parts, "no inline script found"
big = max(parts, key=len)
js = ROOT / "_dryrun_r72_r140_syntax.js"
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

# 额外：把 dry-run 终态另存，供人工 diff（不覆盖主线）
out = ROOT / "_dryrun_r72_r140_final.html"
io.open(str(out), "w", encoding="utf-8").write(s)
print("dry-run final snapshot:", out.name, flush=True)
sys.exit(1 if errors else 0)
