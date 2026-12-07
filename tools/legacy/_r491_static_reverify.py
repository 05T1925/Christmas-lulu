# -*- coding: utf-8 -*-
"""R491 · §16.17 静态帧复验（修复后视觉根因是否真的消除，独立判据 ②）。

§16.17 规定：「源码结构已落地」(判据①) 不得替代「视觉根因已消除」(判据②)。
判据① 已由 `_r491_apply_fix.py` 自检（冻结哈希不变 / EXT 骨架在 / 补丁唯一锚点）
与 `_check.py 491` 真跑覆盖；本脚本专做判据②，用与 `_r490_horizon_probe.py`
**完全相同**的静态帧口径（browser.close / wait 6000 / 540x960 / ROI x=110..430,y=60..360）。

从 `versions/round-491.html`（修复后主线快照）派生 5 变体：
  base        R491 修复后原样
  no_beam     强制 beamMesh.visible=false（历史对照：R490 中它令硬边消失）
  no_dome     强制 domeMesh.visible=false（排除穹顶）
  hem_fast    穹顶噪声方位频率 ×5（排除穹顶下缘）
  raw_bottom  **反向对照**：把 `dist = bottom * (...)` 还原为 `dist = (...)`，
              即只撤销 R491 的底部渐隐窗口，看 y=187 硬边是否「回来」

因果链判据（全部满足才算视觉根因消除）：
  P1 base.edge_drop < 2.4            —— 4.15 级水平硬边已不在（校准 fixC=1.83）
  P2 raw_bottom.edge_drop > base+1.5 且 raw_bottom.edge_y 落在 180..195
                                      —— 仅撤销 bottom 硬边即回来，证明修复点命中
  P3 |base.edge_drop - no_beam.edge_drop| < 0.9
                                      —— 禁用光柱不再带来大幅改善（硬边非靠隐藏消失）
  P4 base.roi_mean > no_beam.roi_mean + 0.3
                                      —— 光柱仍在贡献亮度（不是把整层删掉了事）
  P5 所有变体零 pageerror / console.error

产物（诊断产物，按 .gitignore 不入库）：
  _r491_static_reverify.json / .png / _diag_r491v_*.html / _r491v_*.png
"""
import io
import json
from datetime import datetime
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "versions" / "round-491.html"
WAIT = 6000
ROI_X = (110, 430)
ROI_Y = (60, 360)
LUMA_W = np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)

VARIANTS = {
    "base": [],
    "no_beam": [("beamMesh.visible = EXT.gBeam > 0;",
                 "beamMesh.visible = false;  // DIAG R491 reverify")],
    "no_dome": [("domeMesh.visible = EXT.gDome > 0;",
                 "domeMesh.visible = false;  // DIAG R491 reverify")],
    "hem_fast": [("az * 1.7", "az * 9.0"), ("az * 5.3 - 1.3", "az * 23.0 - 1.3")],
    "raw_bottom": [("float dist = bottom * (1.0 - smoothstep(0.0, uFall, vY));",
                    "float dist = (1.0 - smoothstep(0.0, uFall, vY));  // DIAG undo bottom")],
}


def build(tag, repls):
    text = SRC.read_text(encoding="utf-8")
    for old, new in repls:
        n = text.count(old)
        assert n == 1, "%s: anchor count=%d for %r" % (tag, n, old)
        text = text.replace(old, new)
    out = ROOT / ("_diag_r491v_%s.html" % tag)
    out.write_text(text, encoding="utf-8")
    return out


def capture(html, tag):
    """与 _r490_horizon_probe.py / _check.py 完全同口径：browser.close()。"""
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
            except Exception as exc:          # v2.21-c：仅瞬时导航错误原样重试 1 次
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
    Image.fromarray(arr.astype(np.uint8)).save(ROOT / ("_r491v_%s.png" % tag))
    return arr, errs


def measures(arr):
    luma = arr @ LUMA_W
    x0, x1 = ROI_X
    y0, y1 = ROI_Y
    band = luma[y0:y1, x0:x1]
    prof = band.mean(axis=1)
    d = np.diff(prof)
    k = int(np.argmin(d))
    col_edges = []
    for x in range(band.shape[1]):
        cd = np.diff(band[:, x])
        col_edges.append(int(np.argmin(cd)))
    return {
        "roi_mean": round(float(band.mean()), 4),
        "edge_y": y0 + k + 1,
        "edge_drop": round(float(-d[k]), 4),
        "before": round(float(prof[max(0, k - 8):k + 1].mean()), 4),
        "after": round(float(prof[k + 1:k + 9].mean()), 4),
        "col_edge_std": round(float(np.std(col_edges)), 3),
        "prof_max": round(float(prof.max()), 4),
    }


def font(size):
    for p in ("C:/Windows/Fonts/msyh.ttc", "C:/Windows/Fonts/simhei.ttf"):
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def contact_sheet(shots, results):
    x0, x1 = ROI_X
    y0, y1 = ROI_Y
    cw, ch = x1 - x0, y1 - y0
    gap, top = 12, 58
    n = len(shots)
    W, H = cw * n + gap * (n + 1), ch + top + 40
    canvas = Image.new("RGB", (W, H), (8, 8, 10))
    d = ImageDraw.Draw(canvas)
    f = font(16)
    for i, (tag, arr) in enumerate(shots):
        crop = Image.fromarray(arr.astype(np.uint8)).crop((x0, y0, x1, y1))
        canvas.paste(crop, (gap + i * (cw + gap), top))
        r = results[tag]
        d.text((gap + i * (cw + gap), 6), tag, font=f, fill=(238, 202, 216))
        d.text((gap + i * (cw + gap), 28),
               "drop=%.2f y=%d" % (r["edge_drop"], r["edge_y"]),
               font=font(13), fill=(150, 200, 170))
    d.text((gap, top + ch + 8),
           "R491 §16.17 static re-verify: base(修复后) / no_beam / no_dome / hem_fast / raw_bottom(撤销渐隐)",
           font=font(14), fill=(150, 140, 148))
    out = ROOT / "_r491_static_reverify.png"
    canvas.save(out)
    return out


def main():
    assert SRC.exists(), "round-491.html missing"
    shots, results = [], {}
    for tag, repls in VARIANTS.items():
        html = build(tag, repls)
        arr, errs = capture(html, tag)
        m = measures(arr)
        m["errors"] = errs
        results[tag] = m
        shots.append((tag, arr))
        print("%-11s roi_mean=%-8s edge_y=%-4s drop=%-8s col_std=%-7s errs=%d"
              % (tag, m["roi_mean"], m["edge_y"], m["edge_drop"],
                 m["col_edge_std"], len(errs)))

    b = results["base"]
    nb = results["no_beam"]
    rb = results["raw_bottom"]
    checks = {
        "P1_base_no_hard_edge": b["edge_drop"] < 2.4,
        "P2_raw_bottom_restores_edge": (rb["edge_drop"] > b["edge_drop"] + 1.5
                                        and 180 <= rb["edge_y"] <= 195),
        "P3_no_beam_no_big_gain": abs(b["edge_drop"] - nb["edge_drop"]) < 0.9,
        "P4_beam_still_present": b["roi_mean"] > nb["roi_mean"] + 0.3,
        "P5_zero_errors": all(not m["errors"] for m in results.values()),
    }
    all_pass = all(checks.values())
    report = {
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "source": "versions/round-491.html",
        "contract": "§16.17 判据② 视觉根因已消除（独立于判据① 结构级落地）",
        "roi": {"x": list(ROI_X), "y": list(ROI_Y)},
        "wait_ms": WAIT,
        "variants": results,
        "reference_R490": {
            "base_edge_drop": 4.1503, "base_edge_y": 187,
            "no_beam_edge_drop": 1.6825,
            "note": "引自 _r490_horizon_probe.json；同口径同源测量",
        },
        "checks": checks,
        "all_pass": all_pass,
        "verdict": ("PASS：R491 修复后 y=187 水平硬边消除（drop %.2f），撤销 bottom 渐隐后硬边"
                    "回来（drop %.2f @y=%d），因果链闭合；光柱仍保留（roi_mean %.2f > no_beam %.2f）。"
                    "§16.17 两条独立判据均满足。" %
                    (b["edge_drop"], rb["edge_drop"], rb["edge_y"],
                     b["roi_mean"], nb["roi_mean"])) if all_pass
                   else "FAIL：见 checks，视觉根因消除未成立，不得宣称已修复",
    }
    (ROOT / "_r491_static_reverify.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    png = contact_sheet(shots, results)
    print("saved", png.name)
    print("CHECKS:", json.dumps(checks, ensure_ascii=False))
    print("VERDICT:", report["verdict"])
    return 0 if all_pass else 1


if __name__ == "__main__":
    raise SystemExit(main())
