# -*- coding: utf-8 -*-
"""R70 批次收口终检（只读，不修改任何文件）。真跑完成后执行。"""
import io, json, re, subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "复检数据.jsonl"
VER = ROOT / "versions"

rows = [json.loads(l) for l in io.open(str(DATA), encoding="utf-8") if l.strip()]
main = [r for r in rows if not r.get("branch")]
err_rows = [r for r in rows if r.get("errors")]
print("1. 复检数据行数:", len(rows), "| 主线行:", len(main), "| 报错行:", len(err_rows))

missing = [n for n in range(41, 71)
           if not (VER / ("round-%02d.html" % n)).exists()
           or not (VER / ("round-%02d.png" % n)).exists()]
print("2. R41–R70 快照缺失:", missing or "无")

rounds = sorted(int(r["round"]) for r in main
                if re.match(r"round-\d+", str(r.get("tag", ""))))
print("3. 主线最大轮:", max(rounds), "| R42–R70 全齐:",
      all(n in rounds for n in range(42, 71)))

ev_by_round = {}
for n in range(41, 71):
    ev_by_round[n] = sorted(p.name for p in ROOT.glob("_r%02d_*.json" % n)) + \
                     sorted(p.name for p in ROOT.glob("_r%02d_*.png" % n))
# R70 里程碑轮：复盘文档本身就是该轮独立证据（§16.4 里程碑轮），不是 _r70_*.json/.png
if (ROOT / "里程碑复盘-R70.md").exists():
    ev_by_round[70].append("里程碑复盘-R70.md")
no_ev = [n for n, f in ev_by_round.items() if not f]
print("4. 无证据文件的轮次:", no_ev or "无",
      "| 证据文件总数:", sum(len(f) for f in ev_by_round.values()))

verdicts = {}
for p in sorted(ROOT.glob("_r*_*")):
    if p.suffix != ".json":
        continue
    try:
        j = json.loads(io.open(str(p), encoding="utf-8").read())
    except Exception:
        continue
    if "verdict" in j:
        verdicts[p.name] = j["verdict"]
npass = sum(1 for v in verdicts.values() if v.startswith("PASS"))
warns = [k for k, v in verdicts.items() if v.startswith("WARN")]
fails = [k for k, v in verdicts.items() if v.startswith("FAIL")]
print("5. verdict: PASS %d | WARN %d | FAIL %d" % (npass, len(warns), len(fails)))
if warns:
    print("   WARN:", warns)
if fails:
    print("   FAIL:", fails)

g = io.open(str(ROOT / "审阅画廊.html"), encoding="utf-8").read()
print("6. 画廊 bytes:", len(g.encode("utf-8")),
      "| 卡片:", g.count("data-rollback="),
      "| data-era:", g.count("data-era="))

rules = io.open(str(ROOT / "RULES.md"), encoding="utf-8").read()
refs = io.open(str(ROOT / "参考资料.md"), encoding="utf-8").read()
print("7. RULES v2.14:", "v2.14" in rules,
      "| §16.6:", "16.6" in rules,
      "| D53–D60:", all(("| D%d |" % n) in refs for n in range(53, 61)),
      "| D61:", "| D61 |" in refs)

for f in ["里程碑复盘-R45.md", "里程碑复盘-R50.md", "里程碑复盘-R50-大复盘.md",
          "里程碑复盘-R55.md", "里程碑复盘-R60.md", "里程碑复盘-R65.md",
          "里程碑复盘-R70.md"]:
    p = ROOT / f
    print("8. %-28s %s" % (f, "OK %d B" % p.stat().st_size if p.exists() else "MISSING"))

h = io.open(str(ROOT / "pink-particle-tree-3d.html"), encoding="utf-8").read()
print("9. 主线运行时: getImageData=%d | drawSignature2D=%d | 13条措辞=%s | bytes=%d"
      % (h.count("getImageData("), h.count("function drawSignature2D"),
         "13 条贝塞尔" in h, len(h.encode("utf-8"))))

st = subprocess.run(["git", "status", "--short"], cwd=str(ROOT),
                    capture_output=True, text=True)
print("10. git status 变更行数:", len([l for l in st.stdout.splitlines() if l.strip()]))
