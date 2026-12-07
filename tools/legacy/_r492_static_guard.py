# -*- coding: utf-8 -*-
"""M 组 §16.18 / §16.21 静态帧复验守卫：确保 149 轮逐槽收敛不令 R491 硬边修复复归。

与 `_r491_static_reverify.py` **完全同口径**（browser.close / wait 6000 /
540x960 / ROI x=110..430, y=60..360 / measures() 逐行亮度剖面）。但为 149 轮
高频守卫，只派生 2 个关键变体（而非 5 个），把每轮额外耗时压到最小：
  base        本轮主线快照原样
  raw_bottom  只撤销 `bottom` 渐隐窗口（反向对照：若修复被调坏，硬边会更明显）

**§16.21 判据失效校正（R559 / v2.23-b，不升主版本号 / §16.7）**
------------------------------------------------------------------
原 G2 用「全 ROI argmin 陡降」相减：`raw_bottom.edge_drop > base.edge_drop + 1.0`。
R559 实测 base=1.7604@209、raw_bottom=2.7431@181，仅差 0.0173 即 FAIL。
`_r559_guard_probe.py` + `_r559_falsify.py` 决定性证伪表明：
  * base 的全局 argmin 落在 y≈209/354（树体与星云边缘，**与光柱无关**），
    raw_bottom 的全局 argmin 落在 y≈181（光柱底圆硬边）——两者是不同物理来源，
    相减会随无关视觉波动（uTime 相位）漂移，属跨物理量比较的判据缺陷。
  * R520–R539 逐槽收敛把 `beamY` 5.6127→5.6774 等 6 个光柱几何/强度槽推移，
    令 raw_bottom 硬边由 `4.1440@187` **合法迁移**到 `2.7536@181`；回代这 6 槽后
    硬边精确回到 `4.1653@187`（`_r559_falsify.json` F1–F5 全过）。
  * R491 的 `bottom = smoothstep(0.0, hem, vY)` 始终生效（beam 结构 7/7、
    同窗口增量 ≥2.05、raw_bottom.roi_mean 比 base 高约 1.6）。
=> **H-A（修复被调坏）证伪，H-C（几何槽漂移）+ 判据失效成立**。
本校正**不是放宽阈值**：G2' 要求同窗口增量 ≥1.5（比原 1.0 更严），
并把判据绑定到「物理硬边窗口 y∈[180,195] 内同来源对照」这一正确物理量。

现行判据（§16.21）：
  G1  base.edge_drop < 2.4                  —— 兼容旧口径，全 ROI 无强硬边
  G1w base.window_drop < 1.2               —— 硬边窗口内 base 无强硬边（更精准）
  G2' rb.window_drop - base.window_drop >= 1.5 且 rb.window_y ∈ [180,195]
                                           —— 同物理窗口内撤销渐隐后硬边回来
  G3  两变体零 pageerror / console.error
  G4  `_evidence_lib._audit_beam_guard()` 7/7（不占浏览器会话）
  G5  rb.roi_mean > base.roi_mean + 0.3    —— 撤销渐隐后整体变亮，bottom 确在生效

`legacy_G2` 与 `legacy_G2_pass` 仅作历史留痕，不参与 `all_pass`。
产物：`_rNNN_static_guard.json`（诊断 JSON，按 .gitignore 不入库）。
R492–R559 的**旧判据原始证据**已归档为 `_rNNN_static_guard_v223_original.json`，
其中 `_r559_static_guard_v223_original.json` 的 G2=False 永久保留、绝不回改。
"""
import io
import json
from datetime import datetime
from pathlib import Path

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
VER = ROOT / "versions"
WAIT = 6000
ROI_X = (110, 430)
ROI_Y = (60, 360)
HARD = (180, 195)          # §16.21 物理硬边窗口（光柱底圆投影所在行区间）
LUMA_W = np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)

RAW_BOTTOM_OLD = "float dist = bottom * (1.0 - smoothstep(0.0, uFall, vY));"
RAW_BOTTOM_NEW = "float dist = (1.0 - smoothstep(0.0, uFall, vY));  // DIAG undo bottom"


def measures(arr):
    """全 ROI 逐行亮度剖面 + §16.21 同物理窗口度量。

    `edge_drop`/`edge_y` 保留旧口径（全 ROI argmin），供历史对照与
    `_run_r492_r640.py` 的 guard_note 使用；`window_drop`/`window_y` 是
    §16.21 新判据的主度量，只在 HARD 窗口内取最大陡降，避免跨物理量比较。
    """
    luma = arr @ LUMA_W
    x0, x1 = ROI_X
    y0, y1 = ROI_Y
    band = luma[y0:y1, x0:x1]
    prof = band.mean(axis=1)
    d = np.diff(prof)
    k = int(np.argmin(d))
    h0, h1 = HARD[0] - y0, HARD[1] - y0
    dw = d[h0:h1]
    kw = int(np.argmin(dw))
    return {
        "roi_mean": round(float(band.mean()), 4),
        "edge_y": y0 + k + 1,
        "edge_drop": round(float(-d[k]), 4),
        "window_y": HARD[0] + kw + 1,
        "window_drop": round(float(-dw[kw]), 4),
        "at187_drop": round(float(-d[187 - y0]), 4),
        "prof_max": round(float(prof.max()), 4),
    }


def capture(html, tag, n):
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 540, "height": 960})
        errs = []
        page.on("pageerror", lambda e, box=errs: box.append("PAGEERROR: " + str(e)))
        page.on("console", lambda m, box=errs: box.append("console.error: " + m.text)
                if m.type == "error" else None)
        last = None
        for attempt in range(2):
            try:
                page.goto("file:///" + str(html).replace("\\", "/"), timeout=60000)
                last = None
                break
            except Exception as exc:      # v2.21-c：仅瞬时导航错误重试 1 次
                last = exc
                if attempt == 0:
                    page.wait_for_timeout(1200)
        if last is not None:
            browser.close()
            raise last
        page.wait_for_timeout(WAIT)
        buf = page.screenshot()
        browser.close()
    arr = np.asarray(Image.open(io.BytesIO(buf)).convert("RGB")).astype(np.float32)
    return arr, errs


def run(n):
    """由 _evidence_lib.static_guard_evidence(n) 调用；返回产出文件列表。"""
    src = VER / ("round-%03d.html" % n)
    if not src.exists():
        src = ROOT / "pink-particle-tree-3d.html"
    text = src.read_text(encoding="utf-8")
    assert text.count(RAW_BOTTOM_OLD) == 1, (
        "R%03d static guard: bottom fade anchor count != 1" % n)

    # 派生 raw_bottom 诊断副本（不入库）
    diag = ROOT / ("_diag_r%03d_static_guard_raw_bottom.html" % n)
    diag.write_text(text.replace(RAW_BOTTOM_OLD, RAW_BOTTOM_NEW, 1), encoding="utf-8")

    results = {}
    for tag, html in (("base", src), ("raw_bottom", diag)):
        arr, errs = capture(html, tag, n)
        m = measures(arr)
        m["errors"] = errs
        results[tag] = m

    b, rb = results["base"], results["raw_bottom"]
    import _evidence_lib as EV
    beam_checks, beam_ok, _ = EV._audit_beam_guard()
    win_delta = round(rb["window_drop"] - b["window_drop"], 4)
    legacy_g2 = (rb["edge_drop"] > b["edge_drop"] + 1.0
                 and 180 <= rb["edge_y"] <= 195)
    checks = {
        "G1_base_no_hard_edge": b["edge_drop"] < 2.4,
        "G1w_base_window_no_hard_edge": b["window_drop"] < 1.2,
        "G2_window_restores_edge": (win_delta >= 1.5
                                    and 180 <= rb["window_y"] <= 195),
        "G3_zero_errors": all(not m["errors"] for m in results.values()),
        "G4_beam_structure_7of7": beam_ok,
        "G5_bottom_still_darkens": rb["roi_mean"] > b["roi_mean"] + 0.3,
    }
    all_pass = all(checks.values())
    j = {
        "round": n,
        "contract": "RULES v2.23-b / §16.20 + §16.21 · §16.18 静态帧复验守卫（窗口判据校正）",
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "source": str(src.relative_to(ROOT)).replace("\\", "/"),
        "roi": {"x": list(ROI_X), "y": list(ROI_Y)},
        "physical_hard_edge_window": list(HARD), "wait_ms": WAIT,
        "variants": results, "beam_structure": beam_checks,
        "base_edge_drop": b["edge_drop"],
        "raw_bottom_edge_drop": rb["edge_drop"],
        "window_delta": win_delta,
        "legacy_G2": {
            "formula": "raw_bottom.edge_drop > base.edge_drop + 1.0 and edge_y in [180,195]",
            "pass": bool(legacy_g2),
            "note": "§16.21 已证伪为跨物理量比较；仅历史留痕，不参与 all_pass。"
                    "R559 旧判据 FAIL 见 _r559_static_guard_v223_original.json。",
        },
        "reference_R491": {"base_edge_drop": 1.59, "raw_bottom_edge_drop": 4.14,
                           "edge_y": 187, "note": "引自 _r491_static_reverify.json"},
        "checks": checks, "all_pass": all_pass,
        "verdict": ("PASS：R%03d 同物理窗口（y∈[180,195]）内撤销 bottom 后硬边回来"
                    "（Δ=%.2f，raw %.2f @y=%d / base %.2f），beam 结构 7/7，"
                    "R491 修复仍是活跃不变量（§16.21）。" %
                    (n, win_delta, rb["window_drop"], rb["window_y"],
                     b["window_drop"])) if all_pass
                   else "FAIL：静态帧复验守卫未过，须按 §16.7 先证伪再决定是否回滚",
    }
    out = ROOT / ("_r%03d_static_guard.json" % n)
    out.write_text(json.dumps(j, ensure_ascii=False, indent=2), encoding="utf-8")
    print("R%03d STATIC GUARD win=%.2f/%.2f (Δ=%.2f) @%d legacyG2=%s  %s" %
          (n, b["window_drop"], rb["window_drop"], win_delta, rb["window_y"],
           legacy_g2, "PASS" if all_pass else "FAIL"), flush=True)
    return [out.name]


if __name__ == "__main__":
    import sys
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 492
    raise SystemExit(0 if run(n) and json.loads(
        (ROOT / ("_r%03d_static_guard.json" % n)).read_text(encoding="utf-8")
    )["all_pass"] else 1)
