# -*- coding: utf-8 -*-
"""R28 工程轮证据：强制 DENSITY=0.82 的可回滚分支快照（§12 / §16.4）
正常档 headless 下 DENSITY=1（零视觉变化），本分支复现高分屏降密度档，
验证「画面仍可接受、零报错、过曝不超标」。
"""
import io, os, subprocess, sys, json
from pathlib import Path

ROOT = Path("C:/Users/28641/Desktop/Christmas")
BASE = ROOT / "versions" / "round-28.html"
OUT = ROOT / "branches" / "R28-compact.html"
env = dict(os.environ); env["PYTHONIOENCODING"] = "utf-8"

src = io.open(str(BASE), encoding="utf-8").read()
OLD = "    DENSITY = (stageW * stageH * devDpr * devDpr > 1200000) ? 0.82 : 1.0;"
NEW = "    DENSITY = 0.82;   // R28 诊断副本：强制高分屏降密度档（可回滚）"
assert src.count(OLD) == 1, "R28 密度决策行不唯一"
src = src.replace(OLD, NEW, 1).replace(
    '<html lang="zh-CN">',
    '<html lang="zh-CN">\n<!-- R28 分支实验 | 基线 versions/round-28.html | 仅强制 DENSITY=0.82 -->', 1)
io.open(str(OUT), "w", encoding="utf-8").write(src)

NOTE = """**分支 · R28 高密度预算档（强制 `DENSITY=0.82`）**
- 目的：R28 主线在正常 headless 下 `DENSITY=1`、零视觉变化（工程 / 能力轮），必须用可回滚分支复现「高分屏降密度档」才有证据。
- 变更单：仅把 `layout()` 的密度决策改为常量 0.82；影响面 = 内锥 3800 / 螺旋 4600 / 星尘 2800 三层（约占粒子 64%），其余层与相机、署名、后期栈零改动。
- 对比口径：与 `round-28` 比 `meanLuma / over% / sat% / FPS` 偏差，并看截图是否「变稀 / 树形塌陷」。
- 回滚点：`versions/round-28.html`（正常档）。
"""
cmd = [sys.executable, "_check.py", "28", "6000", "note",
       "--html", str(OUT), "--tag", "branch-R28-compact"]
r = subprocess.run(cmd, input=NOTE, text=True, encoding="utf-8",
                   capture_output=True, cwd=str(ROOT), env=env)
print("branch-R28-compact ->", r.stdout.strip())
if r.returncode != 0:
    print("STDERR:", r.stderr[-1200:]); sys.exit(1)
m = json.loads(r.stdout.strip())
if m["errors"] or m["fps"] < 45 or m["over%"] >= 0.5:
    print("GATE FAIL"); sys.exit(1)
print("R28 COMPACT DONE")
