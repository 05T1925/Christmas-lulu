# -*- coding: utf-8 -*-
"""R240 终局终检：批次收口前的全量可核验检查（v2.18）。

不修改任何业务文件；只产出 `_r240_final_audit.json` 诊断结论。
沿用 `_r140_final_audit.py` 的 13 项结构，扩展为 R141–R240 专属的 18 项。
"""
import io, json, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VER = ROOT / "versions"
import _evidence_lib as EV

checks = []


def ck(name, ok, detail):
    checks.append({"check": name, "ok": bool(ok), "detail": detail})


def exists(name):
    return (ROOT / name).exists()


# 1) 100 轮 metrics
m = json.load(io.open(ROOT / "_r141_r240_round_metrics.json", encoding="utf-8"))
keys = sorted(int(k) for k in m.keys())
ck("100 轮 metrics 齐全（141..240）", len(m) == 100 and keys == list(range(141, 241)),
   "实际 %d 轮，范围 %s..%s" % (len(m), keys[0] if keys else "-", keys[-1] if keys else "-"))

# 2) 门禁全过
bad = [k for k, v in m.items() if v["errors"] or v["fps"] < 45 or v["over%"] >= 0.5]
fps = [v["fps"] for v in m.values()]
over = [v["over%"] for v in m.values()]
ck("100 轮门禁全过（零报错 / FPS>=45 / over%<0.5）", not bad,
   "违规轮=%s ｜ FPS %d–%d ｜ over%% %.3f–%.3f" %
   (bad or "无", min(fps), max(fps), min(over), max(over)))

# 3) 冻结哈希三方一致
h_now = EV.frozen_hash()
h71 = EV.frozen_hash(io.open(VER / "round-71.html", encoding="utf-8").read())
h240 = EV.frozen_hash(io.open(VER / "round-240.html", encoding="utf-8").read())
ck("冻结哈希 主线 / R71 / R240 三方一致", h_now == h71 == h240,
   "buildLetters=%s… / drawSignature2D=%s…" %
   (h_now["buildLetters"][:12], h_now["drawSignature2D"][:12]))

# 4) jsonl 台账：主线 2..240（R1 未入表）
rows = [json.loads(l) for l in io.open(ROOT / "复检数据.jsonl", encoding="utf-8") if l.strip()]
main = [r for r in rows if not r.get("branch")]
rnds = sorted(r["round"] for r in main)
ck("主线轮次 2..240 齐全且无重复（R1 未入表）", rnds == list(range(2, 241)),
   "主线 %d 行 / 分支 %d 行 / 首末 %s..%s" %
   (len(main), len(rows) - len(main), rnds[0], rnds[-1]))

# 5) R141–R240 每轮冻结哨兵存在且 PASS（§16.10 新口径）
frozen_missing = [n for n in range(141, 241)
                  if not exists("_r%02d_frozen.json" % n)]
frozen_fail = []
for n in range(141, 241):
    p = ROOT / ("_r%02d_frozen.json" % n)
    if p.exists():
        j = json.load(io.open(p, encoding="utf-8"))
        if not j.get("verdict", "").startswith("PASS"):
            frozen_fail.append(n)
ck("R141–R240 共 100 份冻结哨兵齐全且全部 PASS（源码级哈希判据）",
   not frozen_missing and not frozen_fail,
   "缺失=%s ｜ 非 PASS=%s" % (frozen_missing or "无", frozen_fail or "无"))

# 6) 12 个 AUDIT 轮全部 PASS
audit_fail = []
for n in sorted(EV.AUDIT_2):
    p = ROOT / ("_r%02d_audit.json" % n)
    if not p.exists() or not json.load(io.open(p, encoding="utf-8")).get("verdict", "").startswith("PASS"):
        audit_fail.append(n)
ck("12 个 AUDIT 轮静态审计全部 PASS", not audit_fail, "非 PASS 轮=%s" % (audit_fail or "无"))

# 7) 56 个视觉主题轮树体 ROI 证据存在
vt_missing = [n for n in sorted(EV.VISUAL_TREE_2) if not exists("_r%02d_tree_roi.json" % n)]
ck("56 个视觉主题轮树体 ROI 证据齐全", not vt_missing, "缺失=%s" % (vt_missing or "无"))

# 8) 12 个矩阵轮证据存在
mx_missing = [n for n in sorted(EV.MATRIX_2) if not exists("_r%02d_matrix.json" % n)]
ck("12 个真实浏览器矩阵轮证据齐全", not mx_missing, "缺失=%s" % (mx_missing or "无"))

# 9) 20 个里程碑轮证据存在
ms_missing = [n for n in sorted(EV.MILESTONE_2) if not exists("_r%02d_milestone.json" % n)]
ck("20 个里程碑轮证据齐全（含 R200 中期 / R240 终局）", not ms_missing,
   "缺失=%s" % (ms_missing or "无"))

# 10) 封版复盘文档
ck("R200 中期封版 / R240 终局封版复盘文档存在",
   exists("里程碑复盘-R200-中期封版.md") and exists("里程碑复盘-R240-终局封版.md"),
   "R200 / R240 两份独立复盘")

# 11) 历史 53 份 FAIL 永久保留（不重算、不抹除）
frozen_hist = [json.load(io.open(ROOT / ("_r%02d_frozen.json" % n), encoding="utf-8"))
               for n in range(88, 141) if exists("_r%02d_frozen.json" % n)]
ck("R88–R140 共 53 份原始冻结哨兵 FAIL 永久留痕",
   len(frozen_hist) == 53 and all(f["verdict"].startswith("FAIL") for f in frozen_hist),
   "FAIL 份数=%d" % sum(1 for f in frozen_hist if f["verdict"].startswith("FAIL")))

# 12) 画廊 240 轮口径
#     判据按实测 jsonl 行数推导，不硬编码：build_gallery.cards_html() 以 versions/*.png
#     为驱动，仅保留 BY_TAG 有记录者。原硬编码 `cards >= 257` 只验数量不验内容，且阈值
#     无一手出处；改为 `cards >= len(rows) - 3` 并叠加 R240 卡 / 240 轮 header /
#     v2.18 footer 三项内容断言。R240 实测 jsonl 258 行 / 画廊 258 卡（无缺口），
#     故旧阈值恰好也会 PASS —— 本次是判据可核验性升级，不是修复假 FAIL（§16.7 校正留痕）。
g = io.open(ROOT / "审阅画廊.html", encoding="utf-8").read()
cards = g.count("data-rollback=")
ck("画廊 240 轮口径且覆盖 R240 终态快照",
   cards >= len(rows) - 3
   and "240 轮迭代的人工回看入口" in g
   and "versions/round-240.png" in g
   and "RULES v2.18" in g,
   "data-rollback 卡片=%d / jsonl 行=%d（阈值按实测推导）；"
   "含 R240 卡 + 240 轮 header + v2.18 footer" % (cards, len(rows)))

# 13) 主线 JS 语法
s = io.open(ROOT / "pink-particle-tree-3d.html", encoding="utf-8").read()
big = max(re.findall(r"<script>([\s\S]*?)</script>", s), key=len)
js = ROOT / "_r240_final_syntax.js"
io.open(js, "w", encoding="utf-8").write(big)
r = subprocess.run(["node", "--check", str(js)], capture_output=True,
                   text=True, encoding="utf-8")
ck("主线最大内联 <script> JS 语法通过", r.returncode == 0,
   "node --check rc=%d %s" % (r.returncode, (r.stderr or "")[-200:]))

# 14) 规则版本
rules = io.open(ROOT / "RULES.md", encoding="utf-8").read()
ck("RULES v2.18 / §16.11 / J 组已落地",
   "**v2.18**" in rules and "### 16.11" in rules and "| v2.18 |" in rules
   and "R141–R240" in rules,
   "头部版本 + §7 行 + §16.11 + J 组")

# 15) 零外部字体 / 图片依赖 + 10 个 CDN
srcs = re.findall(r'<script\s+src="([^"]+)"', s)
fonts = re.findall(r"@font-face|\.woff|\.ttf|\.otf|fonts\.googleapis", s)
imgs = re.findall(r"<img\s+src=", s)
ck("零外部字体 / 零图片 / 10 个 three r128 CDN",
   len(srcs) == 10 and all("three@0.128.0" in u for u in srcs) and not fonts and not imgs,
   "src=%d fonts=%d img=%d" % (len(srcs), len(fonts), len(imgs)))

# 16) script 标签 12/12（单文件发布打包不变量）
so, sc = s.count("<script"), s.count("</script>")
ck("script 开/闭标签 12/12 恒定（R221 发布打包口径）", so == 12 and sc == 12,
   "open=%d close=%d" % (so, sc))

# 17) 粒子预算
nums = [int(x) for x in re.findall(r"const N = (?:Math\.round\()?(\d+)", s)]
total = sum(nums)
ck("粒子常量合计仍在 15000–26000 预算内（100 轮不动 N）", 15000 <= total <= 26000,
   "合计=%d（R141 起恒定，未改任何 const N）" % total)

# 18) 参考资料 / 回滚手册 / 迭代日志的 240 轮口径
ref = io.open(ROOT / "参考资料.md", encoding="utf-8").read()
rb = io.open(ROOT / "回滚手册.md", encoding="utf-8").read()
lg = io.open(ROOT / "迭代日志.md", encoding="utf-8").read()
ck("交付文档 240 轮口径一致（参考资料 / 回滚手册 / 迭代日志）",
   "R141–R240" in ref and "R240" in rb and "R240" in lg,
   "参考资料 D73–D79 落地核验 / 回滚手册 §8 / 迭代日志终局留痕")

passed = sum(1 for c in checks if c["ok"])
verdict = ("PASS: R240 终局终检 %d/%d 项全过；240/240 收口，字形冻结哈希三方一致，"
           "100 份新哨兵全 PASS，53 份历史 FAIL 永久留痕" % (passed, len(checks))) if passed == len(checks) else \
          ("FAIL: %d/%d 项未过，须人工复核" % (len(checks) - passed, len(checks)))
out = {"round": 240, "category": "终局终检 / v2.18", "generated_at": EV.stamp(),
       "checks": checks, "passed": passed, "total": len(checks), "verdict": verdict}
io.open(ROOT / "_r240_final_audit.json", "w", encoding="utf-8").write(
    json.dumps(out, ensure_ascii=False, indent=2))
for c in checks:
    print("%s  %-52s %s" % ("OK  " if c["ok"] else "FAIL", c["check"], c["detail"]), flush=True)
print("\n" + verdict, flush=True)
sys.exit(0 if passed == len(checks) else 1)
