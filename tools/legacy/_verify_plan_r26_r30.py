# -*- coding: utf-8 -*-
"""run_rounds.py 前的干跑校验：模拟逐轮累积文本，确认每个 patch 唯一且不串味。"""
import io, json, sys
from pathlib import Path
ROOT = Path("C:/Users/28641/Desktop/Christmas")
planfile = sys.argv[1] if len(sys.argv) > 1 else "轮次计划-R26-R30.json"
src = io.open(str(ROOT / "pink-particle-tree-3d.html"), encoding="utf-8").read()
plan = json.loads(io.open(str(ROOT / planfile), encoding="utf-8").read())
for it in plan:
    for k, (o, n) in enumerate(it["patches"]):
        c = src.count(o)
        print("R%02d P%d count=%d %s | %s" % (it["round"], k, c, "OK" if c == 1 else "FAIL", o[:56].replace("\n", "\\n")))
        assert c == 1, "patch 不唯一，禁止执行"
        assert o != n
        src = src.replace(o, n, 1)
print("ALL %d PATCHES UNIQUE" % sum(len(i["patches"]) for i in plan))
