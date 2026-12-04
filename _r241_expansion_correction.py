# -*- coding: utf-8 -*-
"""§16.13 / v2.20 补遗：R241 dormant 零增幅判据失效校正。

**不重算、不抹除** `_r241_expansion.json` 的原始 FAIL；只产出独立补遗文件，
引用原始 FAIL、证伪对照实验与校正后的结构级判据自测结果。
"""
import io, json, re
from pathlib import Path

import _evidence_lib as EV

ROOT = Path(__file__).resolve().parent
ORIG = ROOT / "_r241_expansion.json"
CTRL = ROOT / "_r241_dormant_control.json"
OUT = ROOT / "_r241_expansion_correction.json"


def main():
    orig = json.load(io.open(str(ORIG), encoding="utf-8"))
    ctrl = json.load(io.open(str(CTRL), encoding="utf-8"))
    assert orig["verdict"].startswith("FAIL"), "原始 FAIL 已被改动，校正前提不成立"
    assert ctrl["pixel_criterion_disproved"] is True, "证伪对照未成立"

    s = io.open(str(ROOT / "pink-particle-tree-3d.html"), encoding="utf-8").read()
    a = s.find(EV.EXT_BEGIN)
    z = s.find(EV.EXT_END, a)
    block = s[a:z + len(EV.EXT_END)] if a >= 0 and z > a else ""
    gain_keys = ("gDome", "gStar1", "gStar2", "gStar3",
                 "gPortal", "gRing", "gBeam", "gNear")
    gains = {k: bool(re.search(r"\b%s:\s*0\.0000\b" % k, block)) for k in gain_keys}
    vis_guards = len(re.findall(r"\.visible\s*=\s*[^;]+>\s*0\s*;", block))
    eh = EV.ext_hash(s)
    rows = [json.loads(l) for l in io.open(str(ROOT / "复检数据.jsonl"), encoding="utf-8") if l.strip()]
    r241 = [r for r in rows if r.get("round") == 241 and not r.get("branch")]
    gate = EV.bright_gate(r241[0])[1] if r241 else {}

    structural = {
        "ext_skeleton_found": eh["found"],
        "ext_skeleton_bytes": eh.get("bytes"),
        "gain_slots": gains,
        "gain_slots_all_zero": all(gains.values()),
        "visible_guards_in_block": vis_guards,
        "visible_guards_ok": vis_guards >= 6,
        "bright_gate": gate,
    }
    ok = (structural["ext_skeleton_found"] and structural["gain_slots_all_zero"]
          and structural["visible_guards_ok"] and gate.get("ok", False))

    out = {
        "round": 241,
        "category": "§16.13 判据失效校正补遗 / v2.20",
        "generated_at": EV.stamp(),
        "original_evidence": "_r241_expansion.json",
        "original_verdict": orig["verdict"],
        "original_bands_delta": [b["delta"] for b in orig["bands"]],
        "original_criterion": "|三带 Δluma| ≤ 0.35（像素级，已证伪）",
        "control_experiment": "_r241_dormant_control.json",
        "control_A_no_skeleton": ctrl["groups"]["A_R240_no_skeleton"],
        "control_B_dormant": ctrl["groups"]["B_R241_dormant"],
        "pixel_criterion_disproved": ctrl["pixel_criterion_disproved"],
        "root_cause": "主线粒子几何使用无种子 Math.random()，跨运行重采样 + t≈8s 相位抖动；"
                      "像素级三带 Δ 噪声本底（对照 A 组极差 0.720/0.844/0.971）已超 0.35 阈值",
        "structural_check": structural,
        "corrected_criterion": "结构级主判据：EXT 骨架存在并 SHA256 留痕 + 8 个 gX 槽全 0.0000 "
                               "+ ≥6 处 .visible = … > 0 守卫（dormant 零新增 draw call）"
                               "+ §16.12 全局亮度门禁；像素三带 Δ 降级为诊断参考",
        "history_policy": "原始 _r241_expansion.json 的 FAIL 永久留痕，不重跑、不重算、不抹除；"
                          "校正后判据只面向未来轮次（与 §16.10 / v2.17 同构）",
        "verdict": ("PASS: 判据失效校正成立 —— 原始像素级 FAIL 由跨运行噪声导致，"
                    "结构级判据确认 R241 dormant 骨架零新增绘制，原始 FAIL 完整保留") if ok else
                   ("FAIL: 结构级判据自测未过，须人工复核 %s" % json.dumps(structural, ensure_ascii=False)),
    }
    io.open(str(OUT), "w", encoding="utf-8").write(json.dumps(out, ensure_ascii=False, indent=2))
    print(out["verdict"])
    print("  gain slots all zero :", structural["gain_slots_all_zero"])
    print("  visible guards      :", vis_guards)
    print("  bright gate         :", gate)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
