# -*- coding: utf-8 -*-
"""R640 终局终检：批次收口前的全量可核验检查（v2.23 / §16.20 / §16.18）。

不修改任何业务文件；只产出 `_r640_final_audit.json` 诊断结论。
沿用 `_r490_final_audit.py` 的 27 项结构，扩展为 M 组 R492–R640 专属的 32 项。

§16.7 判据错位校正（收口前 dry 核验发现，原始写法见 git 历史）：
* #11 原判据在 `EXPANSION_5` 上取 `n == 640` 的 verdict，但该分发表按设计为
  `{496,516,556,596,636}`、不含 R640，故末态 verdict 恒为空串、该项必然 FAIL。
  改以「末位代表轮 R636 verdict PASS + 主线 `ext_hash().found`」为终态主判据。
* #20 原 `all(x in s640 for _ in [0])` 为恒真怪写法，等价直判，已化简。
* #25 原 `A if False else B` 三元恒取 B、A 为死代码（且 `[""][1]` 若执行会越界），
  已化简为 B，判据语义不变。
* #19 原判据在 `all_pass` 之外又用**旧口径全局 argmin** 额外复算
  `all(r > b + 1.0 for b, r in zip(sg_base, sg_raw))`；但 §16.21 已把静态帧守卫
  主判据改为「同物理硬边窗口 y∈[180,195] 增量」，且 R559 的旧口径恰是
  `2.7431 > 1.7604 + 1.0 = 2.7604` 为 False —— 该额外复算会让 #19 必然 FAIL，
  与「§16.21 已证伪旧判据为跨物理量比较」直接矛盾。改以 `window_delta >= 1.5`
  + `checks.G2_window_restores_edge` + `all_pass` + 全部 checks 为判据，
  与 `_r492_static_guard.py` §16.21 完全同口径（原始写法见 git 历史）。

特别口径：
* §16.10：冻结哈希为「字形未变」唯一源码级主判据；R88–R140 共 53 份
  原始 FAIL 永久留痕、不重算。
* §16.7：R492 首轮真跑 FAIL（反引号终结 GLSL 模板字符串）的原始证据
  `_r492_first_fail.json` 永久保留，终检只要求「原始保留 + 证伪 + 校正 +
  恢复」四件套齐全，不要求该失败行 PASS。
* §16.18 / §16.20：8 个 STATIC_5 轮必须有真实 `_rNNN_static_guard.json`
  且 `all_pass`，证明 149 轮收敛中 R491 修复始终是活跃不变量。
* §16.20：`references_m/` 22 份副本为 M 组唯一事实源；L 组
  `references/MANIFEST.json` 的 `copies=18` 不得被回改。
* §16.19：`publish/` 线上发布包全程不回改，在线 URL 实证结论仍成立。
"""
import io, json, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VER = ROOT / "versions"
import _evidence_lib as EV
import _r492_source_evidence as SEM

checks = []


def ck(name, ok, detail):
    checks.append({"check": name, "ok": bool(ok), "detail": detail})


def exists(name):
    return (ROOT / name).exists()


def jload(name):
    return json.load(io.open(ROOT / name, encoding="utf-8"))


# 1) 149 轮 metrics
m = jload("_r492_r640_round_metrics.json")
keys = sorted(int(k) for k in m.keys())
ck("149 轮 metrics 齐全（492..640）", len(m) == 149 and keys == list(range(492, 641)),
   "实际 %d 轮，范围 %s..%s" % (len(m), keys[0] if keys else "-", keys[-1] if keys else "-"))

# 2) 门禁全过
bad = [k for k, v in m.items() if v["errors"] or v["fps"] < 45 or v["over%"] >= 0.5]
fps = [v["fps"] for v in m.values()]
over = [v["over%"] for v in m.values()]
ck("149 轮门禁全过（零报错 / FPS>=45 / over%<0.5）", not bad,
   "违规轮=%s ｜ FPS %d–%d ｜ over%% %.3f–%.3f" %
   (bad or "无", min(fps), max(fps), min(over), max(over)))

# 3) §16.12 亮度增幅门禁全程（相对 R240 基线）
rows_all = [json.loads(l) for l in io.open(ROOT / "复检数据.jsonl", encoding="utf-8") if l.strip()]
b240 = [r for r in rows_all if r.get("round") == 240 and not r.get("branch")]
base = float(b240[0]["meanLuma"]) if b240 else 5.65
ratios = {k: round(float(v["meanLuma"]) / base, 4) for k, v in m.items()}
viol = [k for k, r in ratios.items() if r > EV.LUMA_GATE or float(m[k]["over%"]) >= 0.5]
ck("§16.12 亮度增幅门禁 149 轮全程生效（倍率 ≤ 1.55）", not viol,
   "越界轮=%s ｜ 倍率 %.3f–%.3f ｜ R240 基线 %.2f ｜ 运行时 LUMA_GATE=%s" %
   (viol or "无", min(ratios.values()), max(ratios.values()), base, EV.LUMA_GATE))

# 4) 冻结哈希五方一致（主线 / R71 / R491 / R640 / R340）
h_now = EV.frozen_hash()
h71 = EV.frozen_hash(io.open(VER / "round-71.html", encoding="utf-8").read())
h340 = EV.frozen_hash(io.open(VER / "round-340.html", encoding="utf-8").read())
h491 = EV.frozen_hash(io.open(VER / "round-491.html", encoding="utf-8").read())
h640 = EV.frozen_hash(io.open(VER / "round-640.html", encoding="utf-8").read())
ck("冻结哈希 主线 / R71 / R340 / R491 / R640 五方一致",
   h_now == h71 == h340 == h491 == h640,
   "buildLetters=%s… / drawSignature2D=%s…" %
   (h_now["buildLetters"][:12], h_now["drawSignature2D"][:12]))

# 5) jsonl 台账：主线 2..640（R1 未入表）
main = [r for r in rows_all if not r.get("branch")]
rnds = sorted(r["round"] for r in main)
ck("主线轮次 2..640 齐全且无重复（R1 未入表）", rnds == list(range(2, 641)),
   "主线 %d 行 / 分支 %d 行 / 首末 %s..%s" %
   (len(main), len(rows_all) - len(main), rnds[0] if rnds else "-", rnds[-1] if rnds else "-"))

# 6) R492–R640 每轮冻结哨兵存在且 PASS
frozen_missing = [n for n in range(492, 641) if not exists("_r%03d_frozen.json" % n)]
frozen_fail = [n for n in range(492, 641)
               if exists("_r%03d_frozen.json" % n)
               and not jload("_r%03d_frozen.json" % n).get("verdict", "").startswith("PASS")]
ck("R492–R640 共 149 份冻结哨兵齐全且全部 PASS（源码级哈希判据）",
   not frozen_missing and not frozen_fail,
   "缺失=%s ｜ 非 PASS=%s" % (frozen_missing or "无", frozen_fail or "无"))

# 7) 8 个 AUDIT 轮证据齐全且全部 PASS（含 beam_guard / source_manifest_m / static_guard）
audit_missing = [n for n in sorted(EV.AUDIT_5) if not exists("_r%03d_audit.json" % n)]
audit_pass, audit_fail = [], []
for n in sorted(EV.AUDIT_5):
    p = ROOT / ("_r%03d_audit.json" % n)
    if p.exists():
        v = jload(p.name).get("verdict", "")
        (audit_pass if v.startswith("PASS") else audit_fail).append(n)
ck("8 个 AUDIT 轮证据齐全且全部 PASS（含三类 M 组新判据）",
   not audit_missing and len(audit_pass) == len(EV.AUDIT_5) and not audit_fail,
   "PASS=%d / FAIL=%s ｜ 缺失=%s" % (len(audit_pass), audit_fail or "无", audit_missing or "无"))

# 8) 75 个视觉主题轮树体 ROI + 远景 ROI 证据齐全
vt_missing = [n for n in sorted(EV.VISUAL_TREE_5)
              if not exists("_r%03d_tree_roi.json" % n) or not exists("_r%03d_far_roi.json" % n)]
ck("%d 个视觉主题轮树体 ROI + 远景 ROI 证据齐全" % len(EV.VISUAL_TREE_5),
   not vt_missing, "缺失=%s" % (vt_missing or "无"))

# 9) 8 个矩阵轮证据存在
mx_missing = [n for n in sorted(EV.MATRIX_5) if not exists("_r%03d_matrix.json" % n)]
ck("8 个真实浏览器矩阵轮证据齐全", not mx_missing, "缺失=%s" % (mx_missing or "无"))

# 10) 30 个里程碑轮证据存在
ms_missing = [n for n in sorted(EV.MILESTONE_5) if not exists("_r%03d_milestone.json" % n)]
ck("30 个里程碑轮证据齐全（含 R550 中期 / R640 终局）", not ms_missing,
   "缺失=%s" % (ms_missing or "无"))

# 11) 5 个扩充期纵深轮证据齐全 + EXT 骨架哈希逐轮记录 + 末位代表轮与 R640 终态骨架
exp_files = {n: ROOT / ("_r%03d_expansion.json" % n) for n in sorted(EV.EXPANSION_5)}
exp_missing = [n for n, p in exp_files.items() if not p.exists()]
hashes, last_exp_verdict = set(), ""
last_exp_round = max(EV.EXPANSION_5)
for n, p in exp_files.items():
    if p.exists():
        j = jload(p.name)
        eh = j.get("ext_skeleton") or {}
        if eh.get("sha256"):
            hashes.add(eh["sha256"])
        if n == last_exp_round:
            last_exp_verdict = j.get("verdict", "")
final_skeleton = EV.ext_hash()
ck("5 个扩充期纵深轮证据齐全 / EXT 骨架哈希逐轮记录 / R%s 与 R640 终态判定 PASS" % last_exp_round,
   not exp_missing and len(hashes) >= 5
   and last_exp_verdict.startswith("PASS") and final_skeleton["found"],
   "缺失=%s ｜ 不同骨架哈希=%d ｜ R%s verdict=%s ｜ R640 ext_hash=%s" %
   (exp_missing or "无", len(hashes), last_exp_round,
    last_exp_verdict[:52], final_skeleton["sha256"][:12]))

# 12) 封版复盘文档
ck("R550 中期封版 / R640 终局封版复盘文档存在",
   exists("里程碑复盘-R550-中期封版.md") and exists("里程碑复盘-R640-终局封版.md"),
   "R550 / R640 两份独立复盘")

# 13) 历史 53 份 FAIL 永久保留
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

# 16) §16.15 L 组源码证据库未被 M 组回改
import _r341_source_evidence as SEL
l_ok, l_rows = SEL.verify_all()
l_man = jload("references/MANIFEST.json")
ck("L 组 references/ 18 份封版清单未被回改（双证据库隔离）",
   l_ok and len(l_rows) == 18 and l_man.get("copies") is not None
   and len(l_man["copies"]) == 18 and exists("references/INDEX.md"),
   "L 组副本=%d 校验通过=%d / MANIFEST copies=%d" %
   (len(l_rows), sum(1 for r in l_rows if r["ok"]), len(l_man.get("copies", []))))

# 17) §16.20 M 组独立源码证据库：磁盘副本为唯一事实源
m_ok, m_rows = SEM.verify_all()
m_man = SEM.load_manifest()
high = sum(1 for r in m_rows if r.get("value") == "high" and r["ok"])
ck("§16.20 源码证据库 22 份副本 / INDEX_M / MANIFEST_M / SHA 全量复检 PASS",
   m_ok and len(m_rows) == 22 and high >= 20 and m_man["total_bytes"] == 82836
   and exists("references_m/INDEX_M.md") and exists("references_m/MANIFEST_M.json"),
   "副本=%d 校验通过=%d 高价值=%d 字节=%d" %
   (len(m_rows), sum(1 for r in m_rows if r["ok"]), high, m_man["total_bytes"]))

# 18) 15 个 SOURCE_5 轮逐轮重算证据齐全且全 PASS
src_missing = [n for n in sorted(EV.SOURCE_5) if not exists("_r%03d_source_m.json" % n)]
src_fail = [n for n in sorted(EV.SOURCE_5)
            if exists("_r%03d_source_m.json" % n)
            and not jload("_r%03d_source_m.json" % n).get("verdict", "").startswith("PASS")]
ck("15 个源码复检轮 _rNNN_source_m.json 齐全且全部 PASS",
   not src_missing and not src_fail,
   "缺失=%s ｜ 非 PASS=%s" % (src_missing or "无", src_fail or "无"))

# 19) 8 个 STATIC_5 轮静态帧守卫产物齐全且 all_pass（§16.18 + §16.21 核心不变量）
sg_missing = [n for n in sorted(EV.STATIC_5) if not exists("_r%03d_static_guard.json" % n)]
sg_fail, sg_delta, sg_win = [], [], []
for n in sorted(EV.STATIC_5):
    p = ROOT / ("_r%03d_static_guard.json" % n)
    if p.exists():
        j = jload(p.name)
        cj = j.get("checks", {})
        if not (j.get("all_pass") and all(cj.values())):
            sg_fail.append(n)
        sg_delta.append(j.get("window_delta", -1))
        sg_win.append(bool(cj.get("G2_window_restores_edge")))
ck("8 个 STATIC_5 轮静态帧守卫齐全且全 PASS（§16.21 同窗口硬边未复归）",
   not sg_missing and not sg_fail
   and all(d >= 1.5 for d in sg_delta) and all(sg_win),
   "缺失=%s FAIL=%s ｜ window_delta %.2f–%.2f ｜ G2' PASS=%d/%d ｜ 阈值≥1.5" %
   (sg_missing or "无", sg_fail or "无",
    min(sg_delta) if sg_delta else -1, max(sg_delta) if sg_delta else -1,
    sum(sg_win), len(sg_win)))

# 20) §16.18 beam 修复结构 7/7 在主线与 R640 快照
s = io.open(ROOT / "pink-particle-tree-3d.html", encoding="utf-8").read()
s640 = io.open(VER / "round-640.html", encoding="utf-8").read()
beam_checks, beam_ok, _ = EV._audit_beam_guard()
bottom_in_640 = "float bottom = smoothstep(0.0, max(hem, 0.002), vY);" in s640
ck("§16.18 beam 修复结构 7/7 在主线与 R640 快照均在位",
   beam_ok and bottom_in_640,
   "主线守卫=%s ｜ R640 快照 bottom=%s ｜ 7 项=%d/7" %
   (beam_ok, bottom_in_640, sum(beam_checks.values())))

# 21) 3 处源码溯源注释在主线（R492 / R511 / R531）
ck("3 处 M 组源码溯源纯注释在主线（R492 / R511 / R531）",
   "R492 · §16.20 源码级取证回填" in s
   and "R511 · §16.20" in s and "R531 · §16.20" in s,
   "R492=%s R511=%s R531=%s" %
   ("R492 · §16.20 源码级取证回填" in s, "R511 · §16.20" in s, "R531 · §16.20" in s))

# 22) 主线最大内联 <script> JS 语法通过（R492 首轮 FAIL 的判据校正）
big = max(re.findall(r"<script>([\s\S]*?)</script>", s), key=len)
js = ROOT / "_r640_final_syntax.js"
io.open(js, "w", encoding="utf-8").write(big)
r = subprocess.run(["node", "--check", str(js)], capture_output=True, text=True, encoding="utf-8")
ck("主线最大内联 <script> JS 语法通过（node --check）", r.returncode == 0,
   "node --check rc=%d %s" % (r.returncode, (r.stderr or "")[-200:]))

# 23) 注入文本零反引号 / 零 ${（P8）+ 全文反引号数与 R491 基线相等（P9）
import _r492_m_skeleton as SK
inj = sum(new.count("`") + new.count("${")
          for (_, _, _, patches, _) in SK.build_rounds() for (_, new) in patches)
base_ticks = io.open(VER / "round-491.html", encoding="utf-8").read().count("`")
ck("预检 P8/P9 终态复验：注入零反引号零 ${ / 全文反引号数不漂移",
   inj == 0 and s.count("`") == base_ticks,
   "注入违规=%d ｜ 主线反引号=%d / R491 基线=%d" % (inj, s.count("`"), base_ticks))

# 24) 预检 10/10 全过
pf = jload("_r492_preflight.json") if exists("_r492_preflight.json") else {}
ck("_r492_preflight.json 10/10 全过", pf.get("all_pass") is True and len(pf.get("checks", {})) == 10,
   "all_pass=%s 判据数=%d" % (pf.get("all_pass"), len(pf.get("checks", {}))))

# 25) R492 首轮 FAIL 原始留痕 + 证伪 + 校正 + 恢复四件套
ff = jload("_r492_first_fail.json") if exists("_r492_first_fail.json") else {}
lg = io.open(ROOT / "迭代日志.md", encoding="utf-8").read()
ck("§16.7 R492 首轮 FAIL 四件套齐全（原始 / 证伪 / 校正 / 恢复）",
   bool(ff.get("raw_metrics", {}).get("errors"))
   and "模板字符串" in ff.get("root_cause", "")
   and any("P8" in c for c in ff.get("correction", []))
   and "根因证伪与恢复" in lg
   and not any(r.get("round") == 492 and r.get("errors") for r in rows_all),
   "原始 errors=%s ｜ 校正含 P8=%s ｜ 日志证伪段=%s ｜ 台账无失败行=%s" %
   (bool(ff.get("raw_metrics", {}).get("errors")),
    any("P8" in c for c in ff.get("correction", [])),
    "根因证伪与恢复" in lg,
    not any(r.get("round") == 492 and r.get("errors") for r in rows_all)))

# 26) 画廊 640 轮口径且覆盖 R640 终态快照
g = io.open(ROOT / "审阅画廊.html", encoding="utf-8").read()
cards = g.count("data-rollback=")
ck("画廊 640 轮口径且覆盖 R640 终态快照（保留双轨历史字面量）",
   "640 轮迭代的人工回看入口" in g and "versions/round-640.png" in g
   and "490 轮迭代的人工回看入口" in g and "RULES v2.22" in g
   and cards >= len(rows_all) - 3,
   "data-rollback 卡片=%d / jsonl 行=%d" % (cards, len(rows_all)))

# 27) 规则版本 v2.23 / §16.20 / §7
rules = io.open(ROOT / "RULES.md", encoding="utf-8").read()
ck("RULES v2.23 / §16.20 / §7 v2.23 已落地",
   "**v2.23**" in rules and "| v2.23 |" in rules
   and "### 16.20 M 组静态帧复验驱动的收敛契约" in rules
   and "R492–R640" in rules,
   "头部 + §7 行 + §16.20 + M 组路线")

# 28) 零外部字体 / 图片依赖 + 10 个 CDN
srcs = re.findall(r'<script\s+src="([^"]+)"', s)
fonts = re.findall(r"@font-face|\.woff|\.ttf|\.otf|fonts\.googleapis", s)
imgs = re.findall(r"<img\s+src=", s)
ck("零外部字体 / 零图片 / 10 个 three r128 CDN",
   len(srcs) == 10 and all("three@0.128.0" in u for u in srcs) and not fonts and not imgs,
   "src=%d fonts=%d img=%d" % (len(srcs), len(fonts), len(imgs)))

# 29) script 标签 12/12 + 粒子预算
so, sc = s.count("<script"), s.count("</script>")
nums = [int(x) for x in re.findall(r"const N = (?:Math\.round\()?(\d+)", s)]
ck("script 开/闭标签 12/12 且粒子常量合计 17228 恒定",
   so == 12 and sc == 12 and sum(nums) == 17228,
   "open=%d close=%d 粒子=%d" % (so, sc, sum(nums)))

# 30) coverage_check 六组全覆盖
cov = {}
for lo, hi in [(72, 140), (141, 240), (241, 340), (341, 490), (492, 640)]:
    cov["%d-%d" % (lo, hi)] = EV.coverage_check(lo, hi)["all_covered"]
ck("coverage_check 五组历史 + M 组全覆盖（第 5 组分发零回归）",
   all(cov.values()), json.dumps(cov, ensure_ascii=False))

# 31) §16.19 在线 URL 发布包未被回改 + 线上实证结论仍成立
pub = io.open(ROOT / "publish" / "index.html", encoding="utf-8").read()
online = jload("_r491_online_verify.json") if exists("_r491_online_verify.json") else {}
vendor = list((ROOT / "publish" / "vendor").glob("*.js"))
ck("§16.19 publish/ 发布包未回改（10 vendor / 零外链 / 线上实证仍 PASS）",
   len(vendor) == 10 and 'src="vendor/' in pub
   and "cdn.jsdelivr.net" not in pub and "unpkg.com" not in pub
   and online.get("all_pass") is True,
   "vendor=%d jsdelivr=%s unpkg=%s online_all_pass=%s" %
   (len(vendor), "cdn.jsdelivr.net" in pub, "unpkg.com" in pub, online.get("all_pass")))

# 32) 交付文档口径一致
ref = io.open(ROOT / "参考资料.md", encoding="utf-8").read()
rb = io.open(ROOT / "回滚手册.md", encoding="utf-8").read()
ck("交付文档 640 轮口径一致（参考资料 D121–D152 / 回滚手册 §15 / 日志 v2.23）",
   "M 组源码级证据库 D121–D152" in ref and "## 15 · M 组 R492–R640 回滚点" in rb
   and "R492 批次 · v2.23 治理升级与 M 组启动" in lg
   and "!references_m/" in io.open(ROOT / ".gitignore", encoding="utf-8").read(),
   "参考资料 / 回滚手册 / 迭代日志 / .gitignore 四处口径")

passed = sum(1 for c in checks if c["ok"])
verdict = ("PASS: R640 终局终检 %d/%d 项全过；640/640 收口，字形冻结哈希五方一致，"
           "§16.12 亮度门禁全程生效，§16.18 八轮静态帧守卫证明 R491 修复全程为活跃不变量，"
           "§16.20 双证据库隔离且 SHA 全量复检通过" % (passed, len(checks))) \
    if passed == len(checks) else ("FAIL: %d/%d 项未过，须人工复核" % (len(checks) - passed, len(checks)))
out = {"round": 640, "category": "终局终检 / v2.23", "generated_at": EV.stamp(),
       "checks": checks, "passed": passed, "total": len(checks), "verdict": verdict}
io.open(ROOT / "_r640_final_audit.json", "w", encoding="utf-8").write(
    json.dumps(out, ensure_ascii=False, indent=2))
for c in checks:
    print("%s  %-60s %s" % ("OK  " if c["ok"] else "FAIL", c["check"], c["detail"]), flush=True)
print("\n" + verdict, flush=True)
sys.exit(0 if passed == len(checks) else 1)
