# -*- coding: utf-8 -*-
"""§16.21 判据失效校正的独立可复检审计（R559 / v2.23-b / §16.7）。

不修改任何业务文件；只产出 `_r559_criterion_audit.json` 诊断结论。
把「原始 FAIL 保留 → 决定性证伪 → 判据校正 → 5 轮回溯 → 文档 / 终检口径同步」
串成 24 项可核验证据链，供 R640 终局人工回看时独立抽查。

诚实边界（§16.7）：
  * 原始 `_r559_static_guard.json` 的 FAIL 已归档为
    `_r559_static_guard_v223_original.json`，本审计**不要求它 PASS**；
    恰恰相反，要求它保持 `all_pass=False` / `G2=False`。
  * `_r559_guard_probe.json` 的「未证伪 H-A」原结论不回改，本审计要求它保留，
    并校验续接证伪结论在 `_r559_falsify.json` 中成立。
  * 本审计**不宣称 R560–R640 已完成**；续跑由 `_run_r492_r640.py` 另行负责。
"""
import io
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VER = ROOT / "versions"
checks = []


def ck(name, ok, detail):
    checks.append({"check": name, "ok": bool(ok), "detail": detail})


def exists(p):
    return (ROOT / p).exists()


def jload(p):
    return json.load(io.open(ROOT / p, encoding="utf-8"))


def read(p):
    return io.open(ROOT / p, encoding="utf-8").read()


# ---- A 组：原始证据保留（§16.7 不抹除）----
orig = jload("_r559_static_guard_v223_original.json") if exists(
    "_r559_static_guard_v223_original.json") else {}
ck("A1 R559 原始守卫 FAIL 归档保留（all_pass=False / G2=False）",
   orig.get("all_pass") is False
   and orig.get("checks", {}).get("G2_raw_bottom_restores_edge") is False,
   "all_pass=%s G2=%s base=%.4f raw=%.4f" %
   (orig.get("all_pass"), orig.get("checks", {}).get("G2_raw_bottom_restores_edge"),
    orig.get("base_edge_drop", -1), orig.get("raw_bottom_edge_drop", -1)))

arch = [n for n in (492, 499, 519, 539, 559)
        if exists("_r%03d_static_guard_v223_original.json" % n)]
ck("A2 5 份旧判据原始守卫证据全部归档", len(arch) == 5, "归档=%s" % arch)

probe = jload("_r559_guard_probe.json") if exists("_r559_guard_probe.json") else {}
fals = probe.get("falsification", {})
ck("A3 首轮探针原结论「未证伪 H-A」保留不回改",
   "未证伪 H-A" in fals.get("conclusion", "")
   and fals.get("H_B_supported") is False,
   "conclusion=%s" % fals.get("conclusion", "")[:60])

# ---- B 组：决定性证伪（H-C 得证 / H-A 证伪）----
f = jload("_r559_falsify.json") if exists("_r559_falsify.json") else {}
fc = f.get("checks", {})
ck("B1 _r559_falsify.json 存在且 F1–F5 全过",
   f.get("all_pass") is True and len(fc) == 5 and all(fc.values()),
   "all_pass=%s checks=%s" % (f.get("all_pass"), fc))

v = f.get("variants", {})
c = v.get("revert6", {})
cw = c.get("window_edge", {})
ck("B2 revert6 硬边精确回到 R519 形态（4.1653@187）",
   cw.get("drop", 0) >= 3.5 and 185 <= cw.get("y", 0) <= 190,
   "revert6 window=%.4f@%d（R519 原始 4.1440@187）" %
   (cw.get("drop", 0), cw.get("y", 0)))
dy = v.get("revert_beamY", {}).get("window_edge", {})
b = v.get("raw_bottom", {}).get("window_edge", {})
ck("B3 仅回代 beamY 即令硬边位置由 181 回到 187",
   dy.get("y") == 187 and b.get("y") == 181,
   "raw_bottom=%s revert_beamY=%s" % (b, dy))
ck("B4 同物理窗口增量 ≥ 2.0（修复仍活跃）",
   round(b.get("drop", 0) - v.get("base", {}).get("window_edge", {}).get("drop", 0), 4) >= 2.0,
   "Δ=%.4f" % (b.get("drop", 0) - v.get("base", {}).get("window_edge", {}).get("drop", 0)))
ck("B5 5 变体零 pageerror / console.error",
   all(not m.get("errors") for m in v.values()) and len(v) == 5,
   "变体=%d 有错=%s" % (len(v), [k for k, m in v.items() if m.get("errors")]))
ck("B6 一手证据图 _r559_falsify.png 存在",
   exists("_r559_falsify.png") and (ROOT / "_r559_falsify.png").stat().st_size > 4000,
   "size=%d B" % ((ROOT / "_r559_falsify.png").stat().st_size
                  if exists("_r559_falsify.png") else -1))
ck("B7 .gitignore 白名单 !_r559_falsify.png 正式入库",
   "!_r559_falsify.png" in read(".gitignore"), "白名单在位")

# ---- C 组：几何槽漂移实测（从版本快照提取，单一事实源）----
def ext_of(n):
    s = io.open(VER / ("round-%03d.html" % n), encoding="utf-8").read()
    m = re.search(r"const EXT = \{(.*?)\n  \};", s, re.S)
    d = {}
    for line in m.group(1).splitlines():
        mm = re.match(r"^\s+(\w+):\s*(-?\d+\.\d+)", line)
        if mm:
            d[mm.group(1)] = float(mm.group(2))
    return d


e519, e559 = ext_of(519), ext_of(559)
keys6 = ("gBeam", "beamY", "beamWidth", "beamAlpha", "beamFalloff", "beamAngle")
drift = {k: round(e559[k] - e519[k], 4) for k in keys6}
expected = {"gBeam": 0.0045, "beamY": 0.0647, "beamWidth": 0.0235,
            "beamAlpha": 0.0050, "beamFalloff": 0.0116, "beamAngle": 0.0230}
ck("C1 R519→R559 六个光柱几何/强度槽漂移与证伪脚本登记一致",
   all(abs(drift[k] - expected[k]) < 0.0002 for k in keys6),
   json.dumps(drift, ensure_ascii=False))
ck("C2 beamY 上移 5.6127→5.6774 是硬边 y 由 187 迁移到 181 的主因",
   abs(e519["beamY"] - 5.6127) < 1e-4 and abs(e559["beamY"] - 5.6774) < 1e-4,
   "R519 beamY=%.4f / R559 beamY=%.4f" % (e519["beamY"], e559["beamY"]))

# ---- D 组：守卫脚本判据校正（收紧而非放宽）----
sg = read("_r492_static_guard.py")
ck("D1 守卫脚本含 HARD=(180,195) 物理硬边窗口",
   "HARD = (180, 195)" in sg, "HARD 在位")
ck("D2 measures() 输出 window_drop / window_y / at187_drop",
   all(x in sg for x in ('"window_drop"', '"window_y"', '"at187_drop"')),
   "三个窗口度量字段齐备")
ck("D3 G2' 阈值 1.5 严格大于旧阈值 1.0（收紧非放宽）",
   "win_delta >= 1.5" in sg and "legacy_g2" in sg,
   "新阈值 1.5 / 旧阈值 1.0；legacy_G2 仅留痕")
ck("D4 判据扩为 6 条且 legacy_G2 不参与 all_pass",
   all(x in sg for x in ("G1w_base_window_no_hard_edge",
                         "G2_window_restores_edge", "G5_bottom_still_darkens"))
   and '"legacy_G2"' in sg and "all_pass = all(checks.values())" in sg,
   "G1/G1w/G2'/G3/G4/G5 六条")

# ---- E 组：5 个代表轮回溯零回归 ----
rows = []
for n in (492, 499, 519, 539, 559):
    j = jload("_r%03d_static_guard.json" % n)
    rows.append((n, j))
ck("E1 5 个代表轮新判据 all_pass 且 6/6 checks 全过",
   all(j.get("all_pass") is True and len(j.get("checks", {})) == 6
       and all(j["checks"].values()) for _, j in rows),
   "、".join("R%d:%s" % (n, "PASS" if j.get("all_pass") else "FAIL")
            for n, j in rows))
ck("E2 5 个代表轮 window_delta 全部 ≥ 1.5",
   all(j.get("window_delta", -1) >= 1.5 for _, j in rows),
   "、".join("R%d Δ=%.2f" % (n, j.get("window_delta", -1)) for n, j in rows))
j559 = jload("_r559_static_guard.json")
ck("E3 R559 legacyG2=False 但 G2' PASS（判据失效校正实证）",
   j559.get("legacy_G2", {}).get("pass") is False
   and j559.get("checks", {}).get("G2_window_restores_edge") is True,
   "legacyG2=%s G2'=%s" % (j559.get("legacy_G2", {}).get("pass"),
                            j559.get("checks", {}).get("G2_window_restores_edge")))

# ---- F 组：治理 / 交付文档口径同步 ----
rules = read("RULES.md")
lg = read("迭代日志.md")
ref = read("参考资料.md")
rb = read("回滚手册.md")
cmp_py = read("_r640_vs_r490_compare.py")
del_py = read("_r640_delivery.py")
fa = read("_r640_final_audit.py")
ck("F1 RULES §16.21 条款与 §7 v2.23-b 行落地",
   "### 16.21 静态帧复验窗口判据失效校正" in rules
   and "| v2.23-b |" in rules, "§16.21 + §7 行")
ck("F2 不升主版本号（头部 **v2.23** 与 §7 | v2.23 | 保持不变，兼容终检 #27）",
   "**v2.23**" in rules and "| v2.23 |" in rules, "字面量未漂移")
ck("F3 迭代日志 / 参考资料 / 回滚手册三处补遗齐全",
   "R559 判据失效证伪与 §16.21 校正补遗" in lg
   and "R559 §16.21 判据校正" in ref
   and "§16.21 判据校正（v2.23-b" in rb, "三处口径")
# §16.7 审计判据自身两次校正（原始写法见 git 历史，不抹除）：
#  ① 终检 docstring 如实记录了「被废弃的旧 argmin 复算」字样，对全文做 `not in`
#     会把说明文字误判成生效代码 → 剥离模块 docstring 只查正文；
#  ② 锚点 `window_delta >= 1.5` 只存在于 docstring，正文实际代码为
#     `all(d >= 1.5 for d in sg_delta)` → 改判正文真实代码。
fa_code = fa.split('"""', 2)[-1]
ck("F4 R640 终检 #19 已同步为 §16.21 窗口判据（正文不再复算旧 argmin）",
   "all(d >= 1.5 for d in sg_delta)" in fa_code
   and 'sg_delta.append(j.get("window_delta", -1))' in fa_code
   and "G2_window_restores_edge" in fa_code
   and "all(r > b + 1.0" not in fa_code,
   "#19 正文已校正（docstring 保留旧写法留痕）")
ck("F5 三帧对比图 / 交付脚本已改为 window_delta 口径",
   "§16.21 窗口判据" in cmp_py and 'j.get("window_delta"' in del_py
   and "base edge_drop < 2.4 / raw_bottom > 4.0" not in del_py,
   "对比图 + delivery 同步")
ck("F6 RULES 明确「R560–R640 尚未执行」的交付边界",
   "不宣称 R560–R640 已完成" in rules, "诚实边界在位")

passed = sum(1 for c in checks if c["ok"])
total = len(checks)
verdict = ("PASS: §16.21 判据失效校正 %d/%d 项全过；原始 FAIL 保留、H-C 决定性得证、"
           "新判据收紧且 5 轮回溯零回归、文档与终检口径同步" % (passed, total)) \
    if passed == total else ("FAIL: %d/%d 项未过，须人工复核" % (total - passed, total))
out = {"contract": "§16.21 判据失效校正独立审计 / v2.23-b / §16.7",
       "checks": checks, "passed": passed, "total": total, "verdict": verdict,
       "honest_boundary": "本审计不宣称 R560–R640 已完成；线上 URL 仍对应 R491 发布包。"}
io.open(ROOT / "_r559_criterion_audit.json", "w", encoding="utf-8").write(
    json.dumps(out, ensure_ascii=False, indent=2))
for c in checks:
    print("%s  %-58s %s" % ("OK  " if c["ok"] else "FAIL", c["check"], c["detail"]), flush=True)
print("\n" + verdict, flush=True)
raise SystemExit(0 if passed == total else 1)
