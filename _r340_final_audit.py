# -*- coding: utf-8 -*-
"""R340 终局终检：批次收口前的全量可核验检查（v2.20）。

不修改任何业务文件；只产出 `_r340_final_audit.json` 诊断结论。
沿用 `_r240_final_audit.py` 的 18 项结构，扩展为 R241–R340 专属的 22 项。

特别口径（§16.13 / v2.20）：`_r241_expansion.json` 的原始像素级 FAIL
是**判据失效校正留痕**，永久保留、不重算；终检不要求它 PASS，
而是要求「原始 FAIL + 证伪对照 + 补遗 PASS」三件套齐全。
"""
import io, json, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VER = ROOT / "versions"
import _evidence_lib as EV
import _r241_ext_skeleton as SK

checks = []


def ck(name, ok, detail):
    checks.append({"check": name, "ok": bool(ok), "detail": detail})


def exists(name):
    return (ROOT / name).exists()


# 1) 100 轮 metrics
m = json.load(io.open(ROOT / "_r241_r340_round_metrics.json", encoding="utf-8"))
keys = sorted(int(k) for k in m.keys())
ck("100 轮 metrics 齐全（241..340）", len(m) == 100 and keys == list(range(241, 341)),
   "实际 %d 轮，范围 %s..%s" % (len(m), keys[0] if keys else "-", keys[-1] if keys else "-"))

# 2) 门禁全过
bad = [k for k, v in m.items() if v["errors"] or v["fps"] < 45 or v["over%"] >= 0.5]
fps = [v["fps"] for v in m.values()]
over = [v["over%"] for v in m.values()]
ck("100 轮门禁全过（零报错 / FPS>=45 / over%<0.5）", not bad,
   "违规轮=%s ｜ FPS %d–%d ｜ over%% %.3f–%.3f" %
   (bad or "无", min(fps), max(fps), min(over), max(over)))

# 3) §16.12 亮度增幅门禁全程（相对 R240 基线 5.65）
rows_all = [json.loads(l) for l in io.open(ROOT / "复检数据.jsonl", encoding="utf-8") if l.strip()]
b240 = [r for r in rows_all if r.get("round") == 240 and not r.get("branch")]
base = float(b240[0]["meanLuma"]) if b240 else 5.65
ratios = {k: round(float(v["meanLuma"]) / base, 4) for k, v in m.items()}
viol = [k for k, r in ratios.items() if r > EV.LUMA_GATE or float(m[k]["over%"]) >= 0.5]
ck("§16.12 亮度增幅门禁 100 轮全程生效（倍率 ≤ 1.55）", not viol,
   "越界轮=%s ｜ 倍率 %.3f–%.3f ｜ R240 基线 %.2f" %
   (viol or "无", min(ratios.values()), max(ratios.values()), base))

# 4) 冻结哈希四方一致
h_now = EV.frozen_hash()
h71 = EV.frozen_hash(io.open(VER / "round-71.html", encoding="utf-8").read())
h240 = EV.frozen_hash(io.open(VER / "round-240.html", encoding="utf-8").read())
h340 = EV.frozen_hash(io.open(VER / "round-340.html", encoding="utf-8").read())
ck("冻结哈希 主线 / R71 / R240 / R340 四方一致", h_now == h71 == h240 == h340,
   "buildLetters=%s… / drawSignature2D=%s…" %
   (h_now["buildLetters"][:12], h_now["drawSignature2D"][:12]))

# 5) jsonl 台账：主线 2..340（R1 未入表）
main = [r for r in rows_all if not r.get("branch")]
rnds = sorted(r["round"] for r in main)
ck("主线轮次 2..340 齐全且无重复（R1 未入表）", rnds == list(range(2, 341)),
   "主线 %d 行 / 分支 %d 行 / 首末 %s..%s" %
   (len(main), len(rows_all) - len(main), rnds[0], rnds[-1]))

# 6) R241–R340 每轮冻结哨兵存在且 PASS
frozen_missing = [n for n in range(241, 341) if not exists("_r%02d_frozen.json" % n)]
frozen_fail = []
for n in range(241, 341):
    p = ROOT / ("_r%02d_frozen.json" % n)
    if p.exists() and not json.load(io.open(p, encoding="utf-8")).get("verdict", "").startswith("PASS"):
        frozen_fail.append(n)
ck("R241–R340 共 100 份冻结哨兵齐全且全部 PASS（源码级哈希判据）",
   not frozen_missing and not frozen_fail,
   "缺失=%s ｜ 非 PASS=%s" % (frozen_missing or "无", frozen_fail or "无"))

# 7) 12 个 AUDIT 轮：证据齐全 + 10 份 PASS + 2 份原始 FAIL 已按 §16.14 证伪校正并留痕
#    §16.14 / v2.20-c：R321 / R339 的「LUMA_GATE 1.55 存在」是**自指计数判据**
#    （count=3 = 1 运行时定义 + 2 判据自身 needle），非门禁缺失；
#    原始 FAIL 永久保留、不重算。主判据改为运行时常量 + 全批 100 轮门禁实测。
audit_missing = [n for n in sorted(EV.AUDIT_3) if not exists("_r%02d_audit.json" % n)]
audit_pass, audit_fail = [], []
for n in sorted(EV.AUDIT_3):
    p = ROOT / ("_r%02d_audit.json" % n)
    if p.exists():
        v = json.load(io.open(p, encoding="utf-8"))["verdict"]
        (audit_pass if v.startswith("PASS") else audit_fail).append(n)
ctrl_ok = exists("_r340_audit_control.json") and \
          json.load(io.open(ROOT / "_r340_audit_control.json", encoding="utf-8"))["verdict"].startswith("PASS")
corr_ok = exists("_r340_audit_criterion_correction.json") and \
          json.load(io.open(ROOT / "_r340_audit_criterion_correction.json",
                            encoding="utf-8"))["verdict"].startswith("PASS")
orig_kept = all(exists("_r%02d_audit.json" % n) and
                json.load(io.open(ROOT / ("_r%02d_audit.json" % n),
                                  encoding="utf-8"))["verdict"].startswith("FAIL")
                for n in (321, 339))
batch_ok = all(not v["errors"] and v["fps"] >= 45 and v["over%"] < 0.5 for v in m.values())
ck("12 份 AUDIT 证据齐全 / 10 份 PASS / §16.14 证伪校正留痕（2 份原始 FAIL 保留）",
   not audit_missing and len(audit_pass) == 10 and audit_fail == [321, 339]
   and ctrl_ok and corr_ok and orig_kept and batch_ok,
   "PASS=%d ｜ 原始 FAIL=%s ｜ 证伪=%s ｜ 校正=%s ｜ 原始保留=%s ｜ 全批门禁=%s" %
   (len(audit_pass), audit_fail, ctrl_ok, corr_ok, orig_kept, batch_ok))

# 8) 视觉主题轮树体 ROI + 远景 ROI 证据存在
vt_missing = [n for n in sorted(EV.VISUAL_TREE_3)
              if not exists("_r%02d_tree_roi.json" % n) or not exists("_r%02d_far_roi.json" % n)]
ck("%d 个视觉主题轮树体 ROI + 远景 ROI 证据齐全" % len(EV.VISUAL_TREE_3),
   not vt_missing, "缺失=%s" % (vt_missing or "无"))

# 9) 12 个矩阵轮证据存在
mx_missing = [n for n in sorted(EV.MATRIX_3) if not exists("_r%02d_matrix.json" % n)]
ck("12 个真实浏览器矩阵轮证据齐全", not mx_missing, "缺失=%s" % (mx_missing or "无"))

# 10) 20 个里程碑轮证据存在
ms_missing = [n for n in sorted(EV.MILESTONE_3) if not exists("_r%02d_milestone.json" % n)]
ck("20 个里程碑轮证据齐全（含 R300 中期 / R340 终局）", not ms_missing,
   "缺失=%s" % (ms_missing or "无"))

# 11) 6 个扩充期纵深轮证据齐全 + EXT 骨架哈希逐轮记录 + R340 终态判定 PASS
exp_files = {n: ROOT / ("_r%02d_expansion.json" % n) for n in sorted(EV.EXPANSION_3)}
exp_missing = [n for n, p in exp_files.items() if not p.exists()]
hashes = set()
final_exp_verdict = ""
for n, p in exp_files.items():
    if p.exists():
        j = json.load(io.open(p, encoding="utf-8"))
        eh = j.get("ext_skeleton") or {}
        if eh.get("sha256"):
            hashes.add(eh["sha256"])
        if n == 340:
            final_exp_verdict = j.get("verdict", "")
ck("6 个扩充期纵深轮证据齐全 / EXT 骨架哈希逐轮记录 / R340 终态 PASS",
   not exp_missing and len(hashes) >= 6 and final_exp_verdict.startswith("PASS"),
   "缺失=%s ｜ 不同骨架哈希=%d ｜ R340 verdict=%s" %
   (exp_missing or "无", len(hashes), final_exp_verdict[:52]))

# 12) 封版复盘文档
ck("R300 中期封版 / R340 终局封版复盘文档存在",
   exists("里程碑复盘-R300-中期封版.md") and exists("里程碑复盘-R340-终局封版.md"),
   "R300 / R340 两份独立复盘")

# 13) 历史 53 份 FAIL 永久保留
frozen_hist = [json.load(io.open(ROOT / ("_r%02d_frozen.json" % n), encoding="utf-8"))
               for n in range(88, 141) if exists("_r%02d_frozen.json" % n)]
ck("R88–R140 共 53 份原始冻结哨兵 FAIL 永久留痕",
   len(frozen_hist) == 53 and all(f["verdict"].startswith("FAIL") for f in frozen_hist),
   "FAIL 份数=%d" % sum(1 for f in frozen_hist if f["verdict"].startswith("FAIL")))

# 14) §16.13 / v2.20 判据失效校正留痕三件套
orig_fail = exists("_r241_expansion.json") and \
            json.load(io.open(ROOT / "_r241_expansion.json", encoding="utf-8"))["verdict"].startswith("FAIL")
ctrl_ok = exists("_r241_dormant_control.json") and \
          json.load(io.open(ROOT / "_r241_dormant_control.json", encoding="utf-8"))["pixel_criterion_disproved"]
corr_ok = exists("_r241_expansion_correction.json") and \
          json.load(io.open(ROOT / "_r241_expansion_correction.json", encoding="utf-8"))["verdict"].startswith("PASS")
ck("§16.13 校正留痕齐全（原始 FAIL 保留 / 证伪对照 / 补遗 PASS）",
   orig_fail and ctrl_ok and corr_ok,
   "orig_fail=%s / control_disproved=%s / correction_pass=%s" % (orig_fail, ctrl_ok, corr_ok))

# 15) 画廊 340 轮口径
g = io.open(ROOT / "审阅画廊.html", encoding="utf-8").read()
cards = g.count("data-rollback=")
ck("画廊 340 轮口径且覆盖 R340 终态快照",
   cards >= len(rows_all) - 3
   and "340 轮迭代的人工回看入口" in g
   and "versions/round-340.png" in g
   and "RULES v2.20" in g,
   "data-rollback 卡片=%d / jsonl 行=%d；含 R340 卡 + 340 header + v2.20 footer" %
   (cards, len(rows_all)))

# 16) 主线 JS 语法
s = io.open(ROOT / "pink-particle-tree-3d.html", encoding="utf-8").read()
big = max(re.findall(r"<script>([\s\S]*?)</script>", s), key=len)
js = ROOT / "_r340_final_syntax.js"
io.open(js, "w", encoding="utf-8").write(big)
r = subprocess.run(["node", "--check", str(js)], capture_output=True, text=True, encoding="utf-8")
ck("主线最大内联 <script> JS 语法通过", r.returncode == 0,
   "node --check rc=%d %s" % (r.returncode, (r.stderr or "")[-200:]))

# 17) 规则版本
rules = io.open(ROOT / "RULES.md", encoding="utf-8").read()
ck("RULES v2.20 / §16.12 / §16.13 / K 组已落地",
   "**v2.20**" in rules and "### 16.12" in rules and "### 16.13" in rules
   and "| v2.20 |" in rules and "R241–R340" in rules,
   "头部版本 + §7 行 + §16.12 / §16.13 + K 组")

# 18) 零外部字体 / 图片依赖 + 10 个 CDN
srcs = re.findall(r'<script\s+src="([^"]+)"', s)
fonts = re.findall(r"@font-face|\.woff|\.ttf|\.otf|fonts\.googleapis", s)
imgs = re.findall(r"<img\s+src=", s)
ck("零外部字体 / 零图片 / 10 个 three r128 CDN",
   len(srcs) == 10 and all("three@0.128.0" in u for u in srcs) and not fonts and not imgs,
   "src=%d fonts=%d img=%d" % (len(srcs), len(fonts), len(imgs)))

# 19) script 标签 12/12
so, sc = s.count("<script"), s.count("</script>")
ck("script 开/闭标签 12/12 恒定（单文件发布打包不变量）", so == 12 and sc == 12,
   "open=%d close=%d" % (so, sc))

# 20) 粒子预算
nums = [int(x) for x in re.findall(r"const N = (?:Math\.round\()?(\d+)", s)]
total = sum(nums)
ck("粒子常量合计 17228 恒定（100 轮不动 N）", total == 17228, "合计=%d" % total)

# 21) GAIN_SCALE 定标 + 校准 / dry-run 证据
cal = json.load(io.open(ROOT / "_r241_calibrate.json", encoding="utf-8"))
dry = json.load(io.open(ROOT / "_r241_r340_dryrun.json", encoding="utf-8"))
ck("GAIN_SCALE 60.0 经浏览器实测定标，校准 / dry-run 证据齐备",
   SK.GAIN_SCALE == 60.0 and cal["recommended_gain_scale"] == 60.0
   and dry["verdict"] == "PASS" and dry["gain_scale"] == 60.0,
   "GAIN_SCALE=%s / recommended=%s / dryrun=%s" %
   (SK.GAIN_SCALE, cal["recommended_gain_scale"], dry["verdict"]))

# 22) 交付文档 340 轮口径
ref = io.open(ROOT / "参考资料.md", encoding="utf-8").read()
rb = io.open(ROOT / "回滚手册.md", encoding="utf-8").read()
lg = io.open(ROOT / "迭代日志.md", encoding="utf-8").read()
ck("交付文档 340 轮口径一致（参考资料 / 回滚手册 / 迭代日志）",
   "D80" in ref and "R340" in rb and "R340" in lg,
   "参考资料 D80–D89 / 回滚手册 §10 / 迭代日志终局留痕")

passed = sum(1 for c in checks if c["ok"])
verdict = ("PASS: R340 终局终检 %d/%d 项全过；340/340 收口，字形冻结哈希四方一致，"
           "§16.12 亮度门禁全程生效，§16.13 判据校正留痕齐全" % (passed, len(checks))) \
    if passed == len(checks) else ("FAIL: %d/%d 项未过，须人工复核" % (len(checks) - passed, len(checks)))
out = {"round": 340, "category": "终局终检 / v2.20", "generated_at": EV.stamp(),
       "checks": checks, "passed": passed, "total": len(checks), "verdict": verdict}
io.open(ROOT / "_r340_final_audit.json", "w", encoding="utf-8").write(
    json.dumps(out, ensure_ascii=False, indent=2))
for c in checks:
    print("%s  %-56s %s" % ("OK  " if c["ok"] else "FAIL", c["check"], c["detail"]), flush=True)
print("\n" + verdict, flush=True)
sys.exit(0 if passed == len(checks) else 1)
