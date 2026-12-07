# -*- coding: utf-8 -*-
"""R490 人工回看证伪实验：定位「树尖上方淡粉光域水平直边」的真实来源。

背景
----
R340 人工回看如实留痕：静态帧中树尖上方淡粉光域有一条较直的水平下边界，
疑似穹顶 / 光柱 mesh 裁切边。R341 按该假设，用 D90 sky.js curtain() 双频
噪声下缘 + D94 Curtain.js lower hem 改写了穹顶 shader 的 band 下缘。

但 R490/R340 并排对照图中，该水平直边在 R490 静态帧里依然清晰可见，位置与
形态和 R340 几乎一致。本实验不改主线、不动任何已封版文件，只从
versions/round-490.html 派生 4 个临时变体：

  base      原版对照
  no_dome   强制 domeMesh.visible = false
  no_beam   强制 beamMesh.visible = false
  hem_fast  把 hemY 噪声的方位角频率放大（az*1.7→az*9.0 / az*5.3→az*23.0）

判据：中央列带逐行亮度曲线的「最大负梯度」= 硬边位置与陡降幅度；
并比较各变体顶部 ROI 平均亮度，判断粉色光域由哪一层提供。

产物（诊断产物，按 .gitignore 不入库，结论写进 迭代日志.md）：
  _r490_horizon_probe.json / _r490_horizon_probe.png / _diag_r490_*.html
"""
import io
import json
from datetime import datetime
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "versions" / "round-490.html"
WAIT = 6000
ROI_X = (110, 430)   # 中央列带，避开左右大 bokeh 光斑
ROI_Y = (60, 360)    # 树尖上方区域（540x960 截图坐标）
LUMA_W = np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)

VARIANTS = {
    "base": [],
    "no_dome": [
        ("domeMesh.visible = EXT.gDome > 0;",
         "domeMesh.visible = false;  // DIAG R490 horizon probe"),
    ],
    "no_beam": [
        ("beamMesh.visible = EXT.gBeam > 0;",
         "beamMesh.visible = false;  // DIAG R490 horizon probe"),
    ],
    "hem_fast": [
        ("az * 1.7", "az * 9.0"),
        ("az * 5.3 - 1.3", "az * 23.0 - 1.3"),
    ],
}


def build(tag, repls):
    text = SRC.read_text(encoding="utf-8")
    for old, new in repls:
        n = text.count(old)
        assert n == 1, "%s: anchor count=%d for %r" % (tag, n, old)
        text = text.replace(old, new)
    out = ROOT / ("_diag_r490_%s.html" % tag)
    out.write_text(text, encoding="utf-8")
    return out


def capture(html, tag):
    """与 _check.py / _r341_determinism_control.py 同口径：browser.close()。"""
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
    Image.fromarray(arr.astype(np.uint8)).save(
        ROOT / ("_r490_probe_%s.png" % tag))
    return arr, errs


def measures(arr):
    luma = arr @ LUMA_W
    x0, x1 = ROI_X
    y0, y1 = ROI_Y
    band = luma[y0:y1, x0:x1]
    prof = band.mean(axis=1)
    d = np.diff(prof)
    k = int(np.argmin(d))
    # 逐列最陡下降行的离散度：直边 std≈0，起伏下缘 std 较大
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
        "col_edge_range": int(np.max(col_edges) - np.min(col_edges)),
        "prof_max": round(float(prof.max()), 4),
    }


def font(size):
    for p in ("C:/Windows/Fonts/msyh.ttc", "C:/Windows/Fonts/simhei.ttf"):
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def contact_sheet(shots):
    """把 4 个变体的顶部 ROI 横排拼成一张诊断图。"""
    x0, x1 = ROI_X
    y0, y1 = ROI_Y
    cw, ch = x1 - x0, y1 - y0
    gap, top = 16, 54
    W, H = cw * 4 + gap * 5, ch + top + 34
    canvas = Image.new("RGB", (W, H), (8, 8, 10))
    d = ImageDraw.Draw(canvas)
    f = font(17)
    for i, (tag, arr) in enumerate(shots):
        crop = Image.fromarray(arr.astype(np.uint8)).crop((x0, y0, x1, y1))
        canvas.paste(crop, (gap + i * (cw + gap), top))
        d.text((gap + i * (cw + gap), 12), tag, font=f, fill=(238, 202, 216))
    d.text((gap, top + ch + 8),
           "R490 horizon probe: 中央列带 x=110..430 / y=60..360，比较水平下边界是否消失或起伏",
           font=font(14), fill=(150, 140, 148))
    out = ROOT / "_r490_horizon_probe.png"
    canvas.save(out)
    return out


def main():
    assert SRC.exists(), "round-490.html missing"
    shots, results = [], {}
    for tag, repls in VARIANTS.items():
        html = build(tag, repls)
        arr, errs = capture(html, tag)
        m = measures(arr)
        m["errors"] = errs
        results[tag] = m
        shots.append((tag, arr))
        print("%-9s roi_mean=%-8s edge_y=%-4s drop=%-8s col_std=%-6s errs=%d"
              % (tag, m["roi_mean"], m["edge_y"], m["edge_drop"],
                 m["col_edge_std"], len(errs)))

    base = results["base"]
    concl = []
    for tag in ("no_dome", "no_beam", "hem_fast"):
        m = results[tag]
        d_mean = round(m["roi_mean"] - base["roi_mean"], 4)
        d_drop = round(m["edge_drop"] - base["edge_drop"], 4)
        d_std = round(m["col_edge_std"] - base["col_edge_std"], 3)
        concl.append({
            "variant": tag,
            "delta_roi_mean": d_mean,
            "delta_edge_drop": d_drop,
            "delta_col_edge_std": d_std,
        })

    verdict = (
        "证伪：R341 穹顶 hem 修复未在 R490 静态帧上消除树尖上方水平直边；"
        "对比图底部『穹顶柔性下缘』属设计意图，非已验证视觉结论。"
        "根因归属以 delta_roi_mean / delta_edge_drop 判定，详见结论字段。"
    )
    report = {
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "source": "versions/round-490.html",
        "roi": {"x": list(ROI_X), "y": list(ROI_Y)},
        "wait_ms": WAIT,
        "variants": results,
        "deltas_vs_base": concl,
        "verdict": verdict,
    }
    (ROOT / "_r490_horizon_probe.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    png = contact_sheet(shots)
    print("saved %s / _r490_horizon_probe.json" % png.name)
    print("VERDICT:", verdict)


if __name__ == "__main__":
    main()
