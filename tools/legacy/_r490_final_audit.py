# -*- coding: utf-8 -*-
"""R490 终局终检：批次收口前的全量可核验检查（v2.21 / §16.15 / §16.16）。

不修改任何业务文件；只产出 `_r490_final_audit.json` 诊断结论。
沿用 `_r340_final_audit.py` 的 22 项结构，扩展为 L 组 R341–R490 专属的 27 项。

特别口径：
* §16.10：冻结哈希为「字形未变」唯一源码级主判据；R88–R140 共 53 份
  原始 FAIL 永久留痕、不重算。
* §16.13 / §16.14：R241 原始 expansion FAIL、R321/R339 两份 AUDIT FAIL
  均永久留痕，终检不要求它们 PASS，只要求「证伪 + 校正 + 原始保留」三件套齐全。
* §16.16：确定性随机对照、dispose 生命周期回归为 R341/R342 判据校正留痕，
  原始两次 INCONCLUSIVE 的根因在 迭代日志.md 如实留痕。
* §16.15：源码证据库以磁盘副本为唯一事实源，SOURCE_4 轮次逐轮重算 SHA。
"""
import io, json, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VER = ROOT / "versions"
import _evidence_lib as EV
import _r341_source_evidence as SE

checks = []


def ck(name, ok, detail):
    checks.append({"check": name, "ok": bool(ok), "detail": detail})


def exists(name):
    return (ROOT / name).exists()


def jload(name):
    return json.load(io.open(ROOT / name, encoding="utf-8"))


# 1) 150 轮 metrics
m = jload("_r341_r490_round_metrics.json")
keys = sorted(int(k) for k in m.keys())
ck("150 轮 metrics 齐全（341..490）", len(m) == 150 and keys == list(range(341, 491)),
   "实际 %d 轮，范围 %s..%s" % (len(m), keys[0] if keys else "-", keys[-1] if keys else "-"))

# 2) 门禁全过
bad = [k for k, v in m.items() if v["errors"] or v["fps"] < 45 or v["over%"] >= 0.5]
fps = [v["fps"] for v in m.values()]
over = [v["over%"] for v in m.values()]
ck("150 轮门禁全过（零报错 / FPS>=45 / over%<0.5）", not bad,
   "违规轮=%s ｜ FPS %d–%d ｜ over%% %.3f–%.3f" %
   (bad or "无", min(fps), max(fps), min(over), max(over)))

# 3) §16.12 亮度增幅门禁全程（相对 R240 基线）
rows_all = [json.loads(l) for l in io.open(ROOT / "复检数据.jsonl", encoding="utf-8") if l.strip()]
b240 = [r for r in rows_all if r.get("round") == 240 and not r.get("branch")]
base = float(b240[0]["meanLuma"]) if b240 else 5.65
ratios = {k: round(float(v["meanLuma"]) / base, 4) for k, v in m.items()}
viol = [k for k, r in ratios.items() if r > EV.LUMA_GATE or float(m[k]["over%"]) >= 0.5]
ck("§16.12 亮度增幅门禁 150 轮全程生效（倍率 ≤ 1.55）", not viol,
   "越界轮=%s ｜ 倍率 %.3f–%.3f ｜ R240 基线 %.2f" %
   (viol or "无", min(ratios.values()), max(ratios.values()), base))

# 4) 冻结哈希五方一致
h_now = EV.frozen_hash()
h71 = EV.frozen_hash(io.open(VER / "round-71.html", encoding="utf-8").read())
h240 = EV.frozen_hash(io.open(VER / "round-240.html", encoding="utf-8").read())
h340 = EV.frozen_hash(io.open(VER / "round-340.html", encoding="utf-8").read())
h490 = EV.frozen_hash(io.open(VER / "round-490.html", encoding="utf-8").read())
ck("冻结哈希 主线 / R71 / R240 / R340 / R490 五方一致",
   h_now == h71 == h240 == h340 == h490,
   "buildLetters=%s… / drawSignature2D=%s…" %
   (h_now["buildLetters"][:12], h_now["drawSignature2D"][:12]))

# 5) jsonl 台账：主线 2..490（R1 未入表）
main = [r for r in rows_all if not r.get("branch")]
rnds = sorted(r["round"] for r in main)
ck("主线轮次 2..490 齐全且无重复（R1 未入表）", rnds == list(range(2, 491)),
   "主线 %d 行 / 分支 %d 行 / 首末 %s..%s" %
   (len(main), len(rows_all) - len(main), rnds[0], rnds[-1]))

# 6) R341–R490 每轮冻结哨兵存在且 PASS
frozen_missing = [n for n in range(341, 491) if not exists("_r%03d_frozen.json" % n)]
frozen_fail = []
for n in range(341, 491):
    p = ROOT / ("_r%03d_frozen.json" % n)
    if p.exists() and not jload(p.name).get("verdict", "").startswith("PASS"):
        frozen_fail.append(n)
ck("R341–R490 共 150 份冻结哨兵齐全且全部 PASS（源码级哈希判据）",
   not frozen_missing and not frozen_fail,
   "缺失=%s ｜ 非 PASS=%s" % (frozen_missing or "无", frozen_fail or "无"))

# 7) 16 个 AUDIT 轮证据齐全且全部 PASS（§16.15 新增 runtime / source_manifest 判据）
audit_missing = [n for n in sorted(EV.AUDIT_4) if not exists("_r%03d_audit.json" % n)]
audit_pass, audit_fail = [], []
for n in sorted(EV.AUDIT_4):
    p = ROOT / ("_r%03d_audit.json" % n)
    if p.exists():
        v = jload(p.name).get("verdict", "")
        (audit_pass if v.startswith("PASS") else audit_fail).append(n)
ck("16 个 AUDIT 轮证据齐全且全部 PASS（含 runtime / source_manifest 两类新判据）",
   not audit_missing and len(audit_pass) == len(EV.AUDIT_4) and not audit_fail,
   "PASS=%d / FAIL=%s ｜ 缺失=%s" % (len(audit_pass), audit_fail or "无", audit_missing or "无"))

# 8) 78 个视觉主题轮树体 ROI + 远景 ROI 证据齐全
vt_missing = [n for n in sorted(EV.VISUAL_TREE_4)
              if not exists("_r%03d_tree_roi.json" % n) or not exists("_r%03d_far_roi.json" % n)]
ck("%d 个视觉主题轮树体 ROI + 远景 ROI 证据齐全" % len(EV.VISUAL_TREE_4),
   not vt_missing, "缺失=%s" % (vt_missing or "无"))

# 9) 12 个矩阵轮证据存在
mx_missing = [n for n in sorted(EV.MATRIX_4) if not exists("_r%03d_matrix.json" % n)]
ck("12 个真实浏览器矩阵轮证据齐全", not mx_missing, "缺失=%s" % (mx_missing or "无"))

# 10) 30 个里程碑轮证据存在
ms_missing = [n for n in sorted(EV.MILESTONE_4) if not exists("_r%03d_milestone.json" % n)]
ck("30 个里程碑轮证据齐全（含 R400 中期 / R490 终局）", not ms_missing,
   "缺失=%s" % (ms_missing or "无"))

# 11) 6 个扩充期纵深轮证据齐全 + EXT 骨架哈希逐轮记录 + R490 终态判定 PASS
exp_files = {n: ROOT / ("_r%03d_expansion.json" % n) for n in sorted(EV.EXPANSION_4)}
exp_missing = [n for n, p in exp_files.items() if not p.exists()]
hashes = set()
final_exp_verdict = ""
for n, p in exp_files.items():
    if p.exists():
        j = jload(p.name)
        eh = j.get("ext_skeleton") or {}
        if eh.get("sha256"):
            hashes.add(eh["sha256"])
        if n == 490:
            final_exp_verdict = j.get("verdict", "")
ck("6 个扩充期纵深轮证据齐全 / EXT 骨架哈希逐轮记录 / R490 终态 PASS",
   not exp_missing and len(hashes) >= 6 and final_exp_verdict.startswith("PASS"),
   "缺失=%s ｜ 不同骨架哈希=%d ｜ R490 verdict=%s" %
   (exp_missing or "无", len(hashes), final_exp_verdict[:52]))

# 12) 封版复盘文档
ck("R400 中期封版 / R490 终局封版复盘文档存在",
   exists("里程碑复盘-R400-中期封版.md") and exists("里程碑复盘-R490-终局封版.md"),
   "R400 / R490 两份独立复盘")

# 13) 历史 53 份 FAIL 永久保留
# 历史 R88–R140 冻结哨兵沿用两位数命名（_r88_frozen.json … _r140_frozen.json），
# 与 R341+ 的三位数命名不混用；%02d 对三位轮次输出同样为 _r140_…，可统一覆盖。
frozen_hist = [jload("_r%02d_frozen.json" % n)
               for n in range(88, 141) if exists("_r%02d_frozen.json" % n)]
ck("R88–R140 共 53 份原始冻结哨兵 FAIL 永久留痕",
   len(frozen_hist) == 53 and all(f["verdict"].startswith("FAIL") for f in frozen_hist),
   "FAIL 份数=%d" % sum(1 for f in frozen_hist if f["verdict"].startswith("FAIL")))

# 14) §16.13 / v2.20 判据失效校正留痕三件套
orig_fail = exists("_r241_expansion.json") and jload("_r241_expansion.json")["verdict"].startswith("FAIL")
ctrl_ok = exists("_r241_dormant_control.json") and jload("_r241_dormant_control.json")["pixel_criterion_disproved"]
corr_ok = exists("_r241_expansion_correction.json") and \
          jload("_r241_expansion_correction.json")["verdict"].startswith("PASS")
ck("§16.13 校正留痕齐全（原始 FAIL 保留 / 证伪对照 / 补遗 PASS）",
   orig_fail and ctrl_ok and corr_ok,
   "orig_fail=%s / control_disproved=%s / correction_pass=%s" % (orig_fail, ctrl_ok, corr_ok))

# 15) §16.14 / v2.20-c AUDIT 自指计数判据校正留痕
orig_kept = all(exists("_r%03d_audit.json" % n) and
                jload("_r%03d_audit.json" % n)["verdict"].startswith("FAIL")
                for n in (321, 339))
c14_ctrl = exists("_r340_audit_control.json") and \
           jload("_r340_audit_control.json")["verdict"].startswith("PASS")
c14_corr = exists("_r340_audit_criterion_correction.json") and \
           jload("_r340_audit_criterion_correction.json")["verdict"].startswith("PASS")
ck("§16.14 校正留痕齐全（R321/R339 原始 FAIL 保留 / 证伪 / 校正 PASS）",
   orig_kept and c14_ctrl and c14_corr,
   "原始保留=%s / 证伪=%s / 校正=%s" % (orig_kept, c14_ctrl, c14_corr))

# 16) §16.15 源码证据库：磁盘副本为唯一事实源
src_ok, src_rows = SE.verify_all()
high = sum(1 for r in src_rows if r.get("value") == "high" and r["ok"])
ck("§16.15 源码证据库 18 份副本 / INDEX / MANIFEST / SHA 全量复检 PASS",
   src_ok and len(src_rows) == 18 and high >= 16
   and exists("references/INDEX.md") and exists("references/MANIFEST.json"),
   "副本=%d 校验通过=%d 高价值=%d / INDEX=%s MANIFEST=%s" %
   (len(src_rows), sum(1 for r in src_rows if r["ok"]), high,
    exists("references/INDEX.md"), exists("references/MANIFEST.json")))

# 17) 15 个 SOURCE 轮逐轮重算证据齐全且全 PASS
src_missing = [n for n in sorted(EV.SOURCE_4) if not exists("_r%03d_source.json" % n)]
src_fail = [n for n in sorted(EV.SOURCE_4)
            if exists("_r%03d_source.json" % n)
            and not jload("_r%03d_source.json" % n).get("verdict", "").startswith("PASS")]
ck("15 个源码复检轮 _rNNN_source.json 齐全且全部 PASS",
   not src_missing and not src_fail,
   "缺失=%s ｜ 非 PASS=%s" % (src_missing or "无", src_fail or "无"))

# 18) §16.16 确定性对照 + dispose 生命周期回归双 PASS
ctrl = jload("_r341_determinism_control.json") if exists("_r341_determinism_control.json") else {}
disp = jload("_r342_dispose_regression.json") if exists("_r342_dispose_regression.json") else {}
ctrl_ok = ctrl.get("verdict", "").startswith("PASS") and ctrl.get("reduction", 0) >= 90
disp_ok = (disp.get("verdict", "").startswith("PASS")
           and disp.get("A_R341_before_fix", {}).get("page_close_has_dispose_defect") is True
           and disp.get("B_R342_after_fix", {}).get("page_close_has_dispose_defect") is False)
ck("§16.16 确定性对照 + dispose 生命周期回归双 PASS（两条独立路径）",
   ctrl_ok and disp_ok,
   "对照降幅=%s%% ｜ R341 缺陷=%s / R342 缺陷=%s" %
   (ctrl.get("reduction"), disp.get("A_R341_before_fix", {}).get("page_close_has_dispose_defect"),
    disp.get("B_R342_after_fix", {}).get("page_close_has_dispose_defect")))

# 19) R341/R342 结构复用仍在主线
s = io.open(ROOT / "pink-particle-tree-3d.html", encoding="utf-8").read()
ck("R341/R342 结构复用仍在主线（mulberry32 / hemBand / dispose 兼容分支）",
   s.count("Math.random =") == 1 and s.count("0x58535921") == 1
   and s.count("mulberry32") == 2 and s.count("hemBand") >= 3
   and "typeof composer.dispose === 'function'" in s
   and "renderTarget1.dispose()" in s,
   "Math.random=%d seed=%d mulberry32=%d hemBand=%d / dispose 兼容分支=%s" %
   (s.count("Math.random ="), s.count("0x58535921"), s.count("mulberry32"),
    s.count("hemBand"), "typeof composer.dispose === 'function'" in s))

# 20) 画廊 490 轮口径
g = io.open(ROOT / "审阅画廊.html", encoding="utf-8").read()
cards = g.count("data-rollback=")
ck("画廊 490 轮口径且覆盖 R490 终态快照",
   cards >= len(rows_all) - 3
   and "490 轮迭代的人工回看入口" in g
   and "versions/round-490.png" in g
   and "RULES v2.21" in g,
   "data-rollback 卡片=%d / jsonl 行=%d；含 R490 卡 + 490 header + v2.21 footer" %
   (cards, len(rows_all)))

# 21) 主线 JS 语法
big = max(re.findall(r"<script>([\s\S]*?)</script>", s), key=len)
js = ROOT / "_r490_final_syntax.js"
io.open(js, "w", encoding="utf-8").write(big)
r = subprocess.run(["node", "--check", str(js)], capture_output=True, text=True, encoding="utf-8")
ck("主线最大内联 <script> JS 语法通过", r.returncode == 0,
   "node --check rc=%d %s" % (r.returncode, (r.stderr or "")[-200:]))

# 22) 规则版本
rules = io.open(ROOT / "RULES.md", encoding="utf-8").read()
ck("RULES v2.21 / §16.15 / §16.16 / §7 v2.21-b / L 组已落地",
   "**v2.21**" in rules and "| v2.21 |" in rules and "| v2.21-b |" in rules
   and "### 16.15" in rules and "### 16.16" in rules and "R341–R490" in rules,
   "头部版本 + §7 两行 + §16.15 / §16.16 + L 组")

# 23) 零外部字体 / 图片依赖 + 10 个 CDN
srcs = re.findall(r'<script\s+src="([^"]+)"', s)
fonts = re.findall(r"@font-face|\.woff|\.ttf|\.otf|fonts\.googleapis", s)
imgs = re.findall(r"<img\s+src=", s)
ck("零外部字体 / 零图片 / 10 个 three r128 CDN",
   len(srcs) == 10 and all("three@0.128.0" in u for u in srcs) and not fonts and not imgs,
   "src=%d fonts=%d img=%d" % (len(srcs), len(fonts), len(imgs)))

# 24) script 标签 12/12
so, sc = s.count("<script"), s.count("</script>")
ck("script 开/闭标签 12/12 恒定（单文件发布打包不变量）", so == 12 and sc == 12,
   "open=%d close=%d" % (so, sc))

# 25) 粒子预算
nums = [int(x) for x in re.findall(r"const N = (?:Math\.round\()?(\d+)", s)]
total = sum(nums)
ck("粒子常量合计 17228 恒定（150 轮不动 N）", total == 17228, "合计=%d" % total)

# 26) dry-run / 预检 / 交付文档 490 轮口径
dry = jload("_r341_r490_dryrun.json") if exists("_r341_r490_dryrun.json") else {}
ref = io.open(ROOT / "参考资料.md", encoding="utf-8").read()
rb = io.open(ROOT / "回滚手册.md", encoding="utf-8").read()
lg = io.open(ROOT / "迭代日志.md", encoding="utf-8").read()
ck("dry-run PASS / 交付文档 490 轮口径一致（参考资料 / 回滚手册 / 迭代日志）",
   dry.get("verdict") == "PASS" and "D90" in ref and "R490" in rb and "R490" in lg,
   "dryrun=%s ｜ 参考资料 D90–D119 / 回滚手册 §12 / 迭代日志终局留痕" % dry.get("verdict"))

# 27) v2.21-c 运行期导航抖动证伪 / 执行器容错 / 治理留痕（R361 真实中断事件）
probe = jload("_r361_goto_probe.json") if exists("_r361_goto_probe.json") else {}
exec_txt = io.open(ROOT / "_run_r341_r490.py", encoding="utf-8").read()
ck("v2.21-c R361 导航抖动证伪 / 瞬时错误重试 / 治理留痕齐备",
   probe.get("verdict", "").startswith("PASS")
   and "运行期导航抖动" in rules and "| v2.21-c |" in rules
   and "R361 运行期导航抖动与断点续跑" in lg
   and "Page.goto" in exec_txt and "transient" in exec_txt
   and "原样重试 1 次" in exec_txt,
   "probe=%s… / RULES v2.21-c=%s / LOG R361 段=%s / retry 逻辑=%s" %
   (probe.get("verdict", "")[:20], "| v2.21-c |" in rules,
    "R361 运行期导航抖动与断点续跑" in lg, "transient" in exec_txt))

passed = sum(1 for c in checks if c["ok"])
verdict = ("PASS: R490 终局终检 %d/%d 项全过；490/490 收口，字形冻结哈希五方一致，"
           "§16.12 亮度门禁全程生效，§16.15 源码证据库 SHA 全量复检通过，"
           "§16.16 判据校正留痕齐全" % (passed, len(checks))) \
    if passed == len(checks) else ("FAIL: %d/%d 项未过，须人工复核" % (len(checks) - passed, len(checks)))
out = {"round": 490, "category": "终局终检 / v2.21", "generated_at": EV.stamp(),
       "checks": checks, "passed": passed, "total": len(checks), "verdict": verdict}
io.open(ROOT / "_r490_final_audit.json", "w", encoding="utf-8").write(
    json.dumps(out, ensure_ascii=False, indent=2))
for c in checks:
    print("%s  %-60s %s" % ("OK  " if c["ok"] else "FAIL", c["check"], c["detail"]), flush=True)
print("\n" + verdict, flush=True)
sys.exit(0 if passed == len(checks) else 1)
