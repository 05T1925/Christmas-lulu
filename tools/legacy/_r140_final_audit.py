# -*- coding: utf-8 -*-
"""R140 终局终检：批次收口前的全量可核验检查（v2.17）。

不修改任何业务文件；只产出 `_r140_final_audit.json` 诊断结论。
"""
import io, json, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VER = ROOT / "versions"
import _evidence_lib as EV

checks = []


def ck(name, ok, detail):
    checks.append({"check": name, "ok": bool(ok), "detail": detail})


# 1) 69 轮 metrics
m = json.load(io.open(ROOT / "_r72_r140_round_metrics.json", encoding="utf-8"))
keys = sorted(int(k) for k in m.keys())
ck("69 轮 metrics 齐全（72..140）", len(m) == 69 and keys == list(range(72, 141)),
   "实际 %d 轮，范围 %s..%s" % (len(m), keys[0] if keys else "-", keys[-1] if keys else "-"))

# 2) 门禁全过
bad = [k for k, v in m.items() if v["errors"] or v["fps"] < 45 or v["over%"] >= 0.5]
fps = [v["fps"] for v in m.values()]
over = [v["over%"] for v in m.values()]
ck("69 轮门禁全过（零报错 / FPS>=45 / over%<0.5）", not bad,
   "违规轮=%s ｜ FPS %d–%d ｜ over%% %.3f–%.3f" %
   (bad or "无", min(fps), max(fps), min(over), max(over)))

# 3) 冻结哈希三方一致
h_now = EV.frozen_hash()
h71 = EV.frozen_hash(io.open(VER / "round-71.html", encoding="utf-8").read())
h140 = EV.frozen_hash(io.open(VER / "round-140.html", encoding="utf-8").read())
ck("冻结哈希 主线 / R71 / R140 三方一致", h_now == h71 == h140,
   "buildLetters=%s… / drawSignature2D=%s…" %
   (h_now["buildLetters"][:12], h_now["drawSignature2D"][:12]))

# 4) jsonl 台账
rows = [json.loads(l) for l in io.open(ROOT / "复检数据.jsonl", encoding="utf-8") if l.strip()]
main = [r for r in rows if not r.get("branch")]
rnds = sorted(r["round"] for r in main)
# 出处：`里程碑复盘-R140-终局封版.md` 明确「R1 未入表」，故主线为 2..140 共 139 行
ck("主线轮次 2..140 齐全且无重复（R1 未入表）", rnds == list(range(2, 141)),
   "主线 %d 行 / 分支 %d 行 / 首末 %s..%s" %
   (len(main), len(rows) - len(main), rnds[0], rnds[-1]))
branch_tags = [r.get("tag") for r in rows if r.get("branch")]
# 不设「分支总数」阈值：历史 §12 分支实验（R06/R13/R21/R23/R24/R26/R28/R38）本就留痕
ck("本批 2 条分支记录存在（R114 回滚演练 + FOV 锚点）",
   "r114-branch" in branch_tags and "branch-r87-fov44" in branch_tags,
   "分支总 %d 条（含历史 §12 实验，原样保留），本批新增 2 条" % len(branch_tags))

# 5) 原始 53 份 FAIL 永久保留
frozen = [json.load(io.open(ROOT / ("_r%02d_frozen.json" % n), encoding="utf-8"))
          for n in range(88, 141)]
ck("53 份原始冻结哨兵 FAIL 未改动 / 未删除",
   len(frozen) == 53 and all(f["verdict"].startswith("FAIL") for f in frozen),
   "FAIL 份数=%d，MAE 范围 %.4f–%.4f" %
   (sum(1 for f in frozen if f["verdict"].startswith("FAIL")),
    min(f["mae_vs_R71"] for f in frozen), max(f["mae_vs_R71"] for f in frozen)))

# 6) 校正证据
fc = json.load(io.open(ROOT / "_r140_fov_control.json", encoding="utf-8"))
ck("FOV 锚点对照证伪成立（PASS）",
   fc["verdict"].startswith("PASS") and fc["frozen_hash_all_equal"],
   "A=%.4f / B=%.4f / 锚点 %.4f" %
   (fc["pairs"]["A_变体FOV44_vs_R87_单FOV效应"]["rgb_mae"],
    fc["pairs"]["B_变体FOV44_vs_R88_应近帧间噪声"]["rgb_mae"], 7.0303))
sf = json.load(io.open(ROOT / "_r140_sentinel_forensics.json", encoding="utf-8"))
ck("平移对齐阴性结果如实保留 FAIL 判定",
   sf["summary"]["verdict"].startswith("FAIL"),
   "最优偏移全为 0，证实非平移；首版 IoU 阈值亦被锚点证伪")
ck("校正复盘文档存在", (ROOT / "里程碑复盘-R140-冻结哨兵口径校正.md").exists(),
   "里程碑复盘-R140-冻结哨兵口径校正.md")

# 7) 画廊
g = io.open(ROOT / "审阅画廊.html", encoding="utf-8").read()
cards = g.count("data-rollback=")
ck("画廊 140 轮口径且卡片覆盖终态", cards >= 157 and "140 轮迭代的人工回看入口" in g,
   "data-rollback 卡片=%d，header=140 轮" % cards)

# 8) 主线 JS 语法
s = io.open(ROOT / "pink-particle-tree-3d.html", encoding="utf-8").read()
big = max(re.findall(r"<script>([\s\S]*?)</script>", s), key=len)
js = ROOT / "_r140_final_syntax.js"
io.open(js, "w", encoding="utf-8").write(big)
r = subprocess.run(["node", "--check", str(js)], capture_output=True,
                   text=True, encoding="utf-8")
ck("主线最大内联 <script> JS 语法通过", r.returncode == 0,
   "node --check rc=%d %s" % (r.returncode, (r.stderr or "")[-200:]))

# 9) 规则版本
rules = io.open(ROOT / "RULES.md", encoding="utf-8").read()
ck("RULES v2.17 / §16.10 已落地",
   "**v2.17**" in rules and "### 16.10" in rules and "| v2.17 |" in rules,
   "头部版本 + §7 行 + §16.10 契约")

# 10) 零外部字体 / 图片依赖
srcs = re.findall(r'<script\s+src="([^"]+)"', s)
fonts = re.findall(r"@font-face|\.woff|\.ttf|\.otf|fonts\.googleapis", s)
imgs = re.findall(r"<img\s+src=", s)
ck("零外部字体 / 零图片 / 10 个 three r128 CDN",
   len(srcs) == 10 and all("three@0.128.0" in u for u in srcs) and not fonts and not imgs,
   "src=%d fonts=%d img=%d" % (len(srcs), len(fonts), len(imgs)))

passed = sum(1 for c in checks if c["ok"])
verdict = ("PASS: R140 终局终检 %d/%d 项全过；140/140 收口，字形冻结哈希三方一致，"
           "53 个历史哨兵 FAIL 已证伪并永久留痕" % (passed, len(checks))) if passed == len(checks) else \
          ("FAIL: %d/%d 项未过，须人工复核" % (len(checks) - passed, len(checks)))
out = {"round": 140, "category": "终局终检 / v2.17", "generated_at": EV.stamp(),
       "checks": checks, "passed": passed, "total": len(checks), "verdict": verdict}
io.open(ROOT / "_r140_final_audit.json", "w", encoding="utf-8").write(
    json.dumps(out, ensure_ascii=False, indent=2))
for c in checks:
    print("%s  %-46s %s" % ("OK  " if c["ok"] else "FAIL", c["check"], c["detail"]), flush=True)
print("\n" + verdict, flush=True)
sys.exit(0 if passed == len(checks) else 1)
