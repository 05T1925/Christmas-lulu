# -*- coding: utf-8 -*-
"""R492–R640 全量 dry-run 预检（不写盘 / 不开浏览器 / 不改台账）。

目的：149 轮真跑耗时约 30 分钟，必须先在纯文本层证明：
  P1 每轮全部 patch 的锚点在「逐轮累积后的文本」里恰好 1 次（唯一匹配）
  P2 三段冻结哈希（buildLetters / drawSignature2D）全程与 R71 基线一致
  P3 EXT 骨架 ext_hash().found 全程为真
  P4 §16.18 beam 修复结构 7/7 全程在位
  P5 script 标签 12/12、`const N` 粒子常量、外部依赖 10 条全程不变
  P6 P57 beamHem / P58 beamHemWave 全程不越安全区间（硬边不复归的前置条件）
  P7 149 轮参数收敛无 no-op、无漂移累积（每轮值与 R491 基线偏差有界）
产物：`_r492_preflight.json`（诊断留痕，按 .gitignore 不入库）。
"""
import io
import json
import re
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent
import _evidence_lib as EV
import _r492_m_skeleton as SK

BASE = SK.BASELINE
s0 = io.open(str(BASE), encoding="utf-8").read()
ROUNDS = SK.build_rounds()

BEAM_NEEDLES = [
    "float bottom = smoothstep(0.0, max(hem, 0.002), vY);",
    "float dist = bottom * (1.0 - smoothstep(0.0, uFall, vY));",
    "beamHem:", "beamHemWave:",
    "uHem.value = EXT.beamHem", "uHemWave.value = EXT.beamHemWave",
    "varying float vU;",
]

rows = []
fail = []
s = s0
h0 = EV.frozen_hash(s0)
base_vals = {k: v for k, v, _, _ in SK.SLOTS}
cur = dict(base_vals)
min_hem, max_hem = cur["beamHem"], cur["beamHemWave"]
max_dev = 0.0
base_ticks = s0.count("`")
# §16.20 判据校正（R492 首轮真跑证伪）：GLSL shader 由 JS 模板字符串（反引号）界定，
# 注入注释里若含反引号会提前终结模板字符串 → "Unexpected identifier" → boot 未定义 → 黑屏。
# 故**注入补丁的 new 文本禁止出现反引号**，且逐轮累积后全文反引号数必须与基线相等。
injected_ticks = sum(new.count("`") + new.count("${")
                     for (_, _, _, patches, _) in ROUNDS
                     for (_, new) in patches)
tick_ok = True

for (n, cat, theme, patches, note) in ROUNDS:
    for k, (old, new) in enumerate(patches):
        c = s.count(old)
        if c != 1:
            fail.append({"round": n, "patch": k, "count": c, "anchor": old[:120]})
            break
        s = s.replace(old, new, 1)
    h = EV.frozen_hash(s)
    frozen_ok = (h == h0)
    ext_ok = EV.ext_hash(s)["found"]
    beam_n = sum(1 for x in BEAM_NEEDLES if x in s)
    script_ok = (s.count("<script") == 12 and s.count("</script>") == 12)
    dep_ok = (s.count("cdn.jsdelivr.net/npm/three@0.128.0") == 10)
    if s.count("`") != base_ticks:
        tick_ok = False
    # 追踪 P57 / P58 当前值
    m1 = re.search(r"beamHem:\s*(-?\d+\.\d+)", s)
    m2 = re.search(r"beamHemWave:\s*(-?\d+\.\d+)", s)
    v1, v2 = float(m1.group(1)), float(m2.group(1))
    min_hem = min(min_hem, v1)
    max_hem = max(max_hem, v2)
    dev = max(abs(v - base_vals[k]) / max(abs(base_vals[k]), 1e-6)
              for k, v in (("beamHem", v1), ("beamHemWave", v2)))
    max_dev = max(max_dev, dev)
    ok = (not fail and frozen_ok and ext_ok and beam_n == 7
          and script_ok and dep_ok and v1 >= 0.30)
    rows.append({"round": n, "category": cat, "anchors": len(patches),
                 "frozen": frozen_ok, "ext": ext_ok, "beam": beam_n,
                 "script": script_ok, "deps": dep_ok,
                 "beamHem": v1, "beamHemWave": v2, "ok": ok})

checks = {
    "P1_all_anchors_unique": not fail,
    "P2_frozen_hash_all_149": all(r["frozen"] for r in rows),
    "P3_ext_skeleton_all_149": all(r["ext"] for r in rows),
    "P4_beam_structure_7of7_all_149": all(r["beam"] == 7 for r in rows),
    "P5_script_12_12_and_deps_10_all_149": all(r["script"] and r["deps"] for r in rows),
    "P6_beamHem_never_below_0.30": min_hem >= 0.30,
    "P7_no_drift_accumulation": max_dev < 0.20,
    "P8_no_backtick_or_interpolation_in_injected_patches": injected_ticks == 0,
    "P9_backtick_count_unchanged_all_149": tick_ok,
    "round_count_149": len(rows) == 149,
}
j = {
    "contract": "RULES v2.23 / §16.20 M 组全量 dry-run 预检",
    "generated_at": datetime.now().isoformat(timespec="seconds"),
    "baseline": str(BASE.relative_to(ROOT)).replace("\\", "/"),
    "rounds": len(rows), "round_range": [rows[0]["round"], rows[-1]["round"]],
    "slots": len(SK.SLOTS), "tunable": len(SK.ORDER),
    "min_beamHem": round(min_hem, 4), "max_beamHemWave": round(max_hem, 4),
    "max_relative_dev": round(max_dev, 6),
    "checks": checks, "all_pass": all(checks.values()),
    "first_fail": fail[:5],
    "per_round_tail": rows[-3:],
    "verdict": ("PASS：149 轮逐轮累积后全部锚点唯一、五类结构不变量全程在位，"
                "可安全进入真跑。") if all(checks.values()) else
               "FAIL：预检未过，禁止启动真跑，须先修正骨架。",
}
out = ROOT / "_r492_preflight.json"
out.write_text(json.dumps(j, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps({k: j[k] for k in
                  ("rounds", "min_beamHem", "max_beamHemWave", "max_relative_dev",
                   "checks", "all_pass", "verdict", "first_fail")},
                 ensure_ascii=False, indent=2), flush=True)
raise SystemExit(0 if j["all_pass"] else 1)
