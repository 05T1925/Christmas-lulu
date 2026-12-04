# -*- coding: utf-8 -*-
"""R241 亮度校准分支（§12 分支实验，不占主线轮次、不写 复检数据.jsonl）。

目的：r241 骨架的所有层 gain 以「0.001 刻度」记录在 SPEC，需乘 GAIN_SCALE 映射为
实际 shader 增益。增益太小会被 8-bit 帧缓冲量化为 0（纵深不显影），太大则触发
§16.12 全局亮度增幅门禁（+55%）。本脚本用真实 Edge headless 实测多个刻度的终态画面，
以 `versions/round-240.png` 为基线，输出推荐 GAIN_SCALE。
"""
import io, json, os, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
import _r241_ext_skeleton as SK

VER = ROOT / "versions"
BASE_PNG = VER / "round-240.png"
FAR_BOX = (0, 0, 540, 210)
MID_BOX = (0, 320, 540, 640)
NEAR_BOX = (0, 640, 540, 960)


def measure(im):
    a = np.asarray(im.convert("RGB")).astype(np.float32)
    luma = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    mx, mn = a.max(axis=2), a.min(axis=2)
    sat = np.where(mx > 25, (mx - mn) / np.maximum(mx, 1), 0)
    lit = luma > 25
    return {"meanLuma": round(float(luma.mean()), 2),
            "over%": round(float((luma > 200).mean() * 100), 3),
            "bright%": round(float((luma > 110).mean() * 100), 2),
            "sat%": round(float(sat[lit].mean() * 100), 1) if lit.any() else 0.0,
            "p95": round(float(np.percentile(luma, 95)), 2),
            "far_luma": round(float(luma[:210, :].mean()), 3),
            "mid_luma": round(float(luma[320:640, :].mean()), 3),
            "near_luma": round(float(luma[640:960, :].mean()), 3)}


def terminal_html(scale):
    """按给定 scale 在内存中应用全部 100 轮 patch，返回 R340 终态 HTML 文本。"""
    SK.GAIN_SCALE = float(scale)
    rounds = SK.build_rounds()
    s = io.open(str(ROOT / "pink-particle-tree-3d.html"), encoding="utf-8").read()
    for (n, cat, theme, patches, note) in rounds:
        for old, new in patches:
            c = s.count(old)
            assert c == 1, "calib R%03d anchor %r count=%d" % (n, old[:60], c)
            s = s.replace(old, new, 1)
    return s


def dormant_html():
    """只插入骨架、所有 gain=0，用于验证 R241 相对 R240 零增幅。"""
    s = io.open(str(ROOT / "pink-particle-tree-3d.html"), encoding="utf-8").read()
    for old, new in SK.build_r241_patches():
        assert s.count(old) == 1
        s = s.replace(old, new, 1)
    return s


def shoot(html_text, tag, tmpdir):
    p = Path(tmpdir) / (tag + ".html")
    io.open(str(p), "w", encoding="utf-8").write(html_text)
    shot = Path(tmpdir) / (tag + ".png")
    errs = []
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel="msedge", headless=True)
        page = b.new_page(viewport={"width": 540, "height": 960})
        page.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
        page.on("console", lambda m: errs.append("console.error: " + m.text)
                if m.type == "error" else None)
        page.goto("file:///" + str(p).replace("\\", "/"))
        page.wait_for_timeout(8000)
        page.screenshot(path=str(shot))
        b.close()
    return measure(Image.open(str(shot))), errs


def main():
    assert BASE_PNG.exists(), "round-240.png baseline missing"
    base = measure(Image.open(str(BASE_PNG)))
    print("R240 baseline:", json.dumps(base, ensure_ascii=False), flush=True)
    scales = [float(x) for x in (sys.argv[1:] or ["6", "12", "20", "30", "45"])]
    rows = []
    with tempfile.TemporaryDirectory(prefix="r241_calib_") as td:
        m0, e0 = shoot(dormant_html(), "dormant", td)
        rows.append({"scale": 0.0, "mode": "dormant", "metrics": m0, "errors": e0,
                     "ratio": round(m0["meanLuma"] / base["meanLuma"], 4)})
        print("dormant  ratio=%.3f  meanLuma=%.2f  far=%.3f  near=%.3f  errs=%d" %
              (rows[-1]["ratio"], m0["meanLuma"], m0["far_luma"],
               m0["near_luma"], len(e0)), flush=True)
        for sc in scales:
            html = terminal_html(sc)
            tag = "scale_%s" % str(sc).replace(".", "p")
            m, errs = shoot(html, tag, td)
            r = round(m["meanLuma"] / base["meanLuma"], 4)
            d_far = round(m["far_luma"] - base["far_luma"], 3)
            d_near = round(m["near_luma"] - base["near_luma"], 3)
            ok = (r <= 1.40 and d_far >= 0.5 and d_near >= 0.5
                  and m["p95"] <= 220 and m["over%"] < 0.5 and not errs)
            rows.append({"scale": sc, "mode": "terminal", "metrics": m,
                         "errors": errs, "ratio": r, "delta_far": d_far,
                         "delta_near": d_near,
                         "verdict": "PASS" if ok else "FAIL/WARN"})
            print("scale %-5s ratio=%.3f  luma=%-5s  dFar=%+.3f  dNear=%+.3f  "
                  "p95=%-6s  over%%=%-5s  errs=%d  %s" %
                  (sc, r, m["meanLuma"], d_far, d_near, m["p95"], m["over%"],
                   len(errs), "PASS" if ok else "FAIL/WARN"), flush=True)
    cands = [x for x in rows if x.get("verdict") == "PASS"]
    rec = max(cands, key=lambda x: x["scale"])["scale"] if cands else None
    out = {"baseline": base, "rows": rows, "recommended_gain_scale": rec,
           "criteria": "ratio<=1.40（硬门禁 1.55 留余量）/ 上带+下带 Δluma>=0.5 / "
                       "p95<=220 / over%<0.5 / 零 pageerror",
           "note": "校准为 §12 分支实验，不写主线 jsonl；定标后写回 "
                   "`_r241_ext_skeleton.GAIN_SCALE` 再正式跑 R241–R340。"}
    io.open(str(ROOT / "_r241_calibrate.json"), "w", encoding="utf-8").write(
        json.dumps(out, ensure_ascii=False, indent=2))
    print("=== RECOMMENDED GAIN_SCALE =", rec, "===", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
