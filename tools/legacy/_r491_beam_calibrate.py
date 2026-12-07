# -*- coding: utf-8 -*-
"""R491 修复校准（诊断，不改主线 / 不动任何已封版文件）。

背景
----
§16.17 证伪结论：树尖上方淡粉光域的水平直边来自 D84 体积光柱
`CylinderGeometry(0.1, 2.0, 5.0, 32, 10, true)` 的几何硬边 / vY 衰减起点，
而非 R341 改的穹顶 shader。`_r490_horizon_probe.py` 实测：base 在 y=187 有
edge_drop=4.1503 的陡降，no_beam 后降到 1.6825 且目视直边消失。

本脚本从 versions/round-490.html 派生若干「beam shader 修复」变体，用与探针
完全相同的静态帧口径（browser.close / wait 6000 / ROI x=110..430,y=60..360）
测量，找到能消除 y=187 硬边、又保留光柱存在感的参数组合。

修复原理
--------
原 fragment: dist = 1.0 - smoothstep(0.0, uFall, vY)，vY=0(底)最亮、往顶渐隐。
圆柱底圆投影成近水平线且该处亮度满值 -> 水平硬边。
改为：
  - vertex 传出 uv.x 作为方位 vU
  - fragment 加「底部渐隐窗口」bottom = smoothstep(0, hem, vY)，令 vY→0 时亮度平滑归零
  - hem 随方位多频起伏 + 时间缓动，令下缘不再是水平直线
  - 保留原上渐隐 dist 与 flick，颜色/增益不变

判据（对照 base 与 no_beam）
  * 陡降 edge_drop 从 4.15 显著下降（目标 < 2.4）
  * roi_mean 相对 base 降幅受控（目标 > -30%，保留光柱存在感）
  * 目视拼图：顶部光域下缘柔和 / 起伏，无水平直线
产物（诊断产物，按 .gitignore 不入库）：
  _r491_beam_calibrate.png / _r491_beam_calibrate.json / _diag_r491_*.html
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
ROI_X = (110, 430)
ROI_Y = (60, 360)
LUMA_W = np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)

# ---- 精确锚点（与主线 pink-particle-tree-3d.html / round-490.html 完全一致） ----
VERTEX_OLD = """    vertexShader: `
      varying vec3 vN; varying float vY;
      void main() { vN = normalize(normalMatrix * normal); vY = uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,"""

FRAG_OLD = """    fragmentShader: `
      uniform float uGain; uniform float uTime; uniform float uFall; uniform float uAng;
      varying vec3 vN; varying float vY;
      void main() {
        float ang = pow(max(dot(normalize(vN), vec3(0.0, 0.0, 1.0)), 0.0), uAng);
        float dist = 1.0 - smoothstep(0.0, uFall, vY);
        float flick = 0.92 + 0.08 * sin(uTime * 0.6 + vY * 9.0);
        gl_FragColor = vec4(vec3(0.52, 0.33, 0.39) * ang * dist * flick * uGain, 1.0);
      }`,"""

VERTEX_NEW = """    vertexShader: `
      varying vec3 vN; varying float vY; varying float vU;
      void main() { vN = normalize(normalMatrix * normal); vY = uv.y; vU = uv.x;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,"""


def frag_new(hem, wave):
    return """    fragmentShader: `
      uniform float uGain; uniform float uTime; uniform float uFall; uniform float uAng;
      varying vec3 vN; varying float vY; varying float vU;
      void main() {
        float ang = pow(max(dot(normalize(vN), vec3(0.0, 0.0, 1.0)), 0.0), uAng);
        float w1 = 0.5 + 0.5 * sin(vU * 18.8496 + uTime * 0.05);
        float w2 = 0.5 + 0.5 * sin(vU * 43.9823 - uTime * 0.03 + 1.7);
        float hem = HEMV * (0.72 + 0.28 * w1 + 0.12 * w2 * WAVEV);
        float bottom = smoothstep(0.0, max(hem, 0.002), vY);
        float dist = 1.0 - smoothstep(0.0, uFall, vY);
        float flick = 0.92 + 0.08 * sin(uTime * 0.6 + vY * 9.0);
        gl_FragColor = vec4(vec3(0.52, 0.33, 0.39) * ang * bottom * dist * flick * uGain, 1.0);
      }`,""".replace("HEMV", ("%.4f" % hem)).replace("WAVEV", ("%.4f" % wave))


# 变体：tag -> 变换列表（(old,new) 或 ('__fix__',(hem,wave)) 或 ('__nobeam__',None)）
VARIANTS = {
    "base":     [],
    "no_beam":  [("beamMesh.visible = EXT.gBeam > 0;", "beamMesh.visible = false;  // DIAG R491")],
    "fixA":     [("__fix__", (0.30, 0.0))],
    "fixB":     [("__fix__", (0.38, 0.6))],
    "fixC":     [("__fix__", (0.45, 1.0))],
    "fixD":     [("__fix__", (0.55, 1.0))],
}


def build(tag, ops):
    text = SRC.read_text(encoding="utf-8")
    for op in ops:
        if op[0] == "__fix__":
            hem, wave = op[1]
            for old, new in ((VERTEX_OLD, VERTEX_NEW), (FRAG_OLD, frag_new(hem, wave))):
                n = text.count(old)
                assert n == 1, "%s: anchor count=%d" % (tag, n)
                text = text.replace(old, new)
        elif op[0] == "__nobeam__":
            o = "beamMesh.visible = EXT.gBeam > 0;"
            assert text.count(o) == 1
            text = text.replace(o, "beamMesh.visible = false;  // DIAG R491")
        else:
            old, new = op
            n = text.count(old)
            assert n == 1, "%s: anchor count=%d for %r" % (tag, n, old)
            text = text.replace(old, new)
    out = ROOT / ("_diag_r491_%s.html" % tag)
    out.write_text(text, encoding="utf-8")
    return out


def capture(html, tag):
    """与 _r490_horizon_probe.py / _check.py 同口径：browser.close()。"""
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
    Image.fromarray(arr.astype(np.uint8)).save(ROOT / ("_r491_cal_%s.png" % tag))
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
           "R491 beam fix calibrate: 顶部 ROI x=110..430 / y=60..360 — 比较 y=187 水平硬边是否消除",
           font=font(14), fill=(150, 140, 148))
    out = ROOT / "_r491_beam_calibrate.png"
    canvas.save(out)
    return out


def main():
    assert SRC.exists()
    shots, results = [], {}
    for tag, ops in VARIANTS.items():
        html = build(tag, ops)
        arr, errs = capture(html, tag)
        m = measures(arr)
        m["errors"] = errs
        results[tag] = m
        shots.append((tag, arr))
        print("%-8s roi_mean=%-8s edge_y=%-4s drop=%-8s col_std=%-7s errs=%d"
              % (tag, m["roi_mean"], m["edge_y"], m["edge_drop"],
                 m["col_edge_std"], len(errs)))

    base = results["base"]
    table = []
    for tag in VARIANTS:
        m = results[tag]
        table.append({
            "variant": tag,
            "roi_mean": m["roi_mean"],
            "d_roi_mean_pct": round((m["roi_mean"] - base["roi_mean"]) / base["roi_mean"] * 100, 2),
            "edge_y": m["edge_y"],
            "edge_drop": m["edge_drop"],
            "d_edge_drop": round(m["edge_drop"] - base["edge_drop"], 4),
            "col_edge_std": m["col_edge_std"],
            "errors": m["errors"],
        })
    report = {
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "source": "versions/round-490.html",
        "roi": {"x": list(ROI_X), "y": list(ROI_Y)},
        "wait_ms": WAIT,
        "variants": results,
        "table": table,
        "criteria": {
            "edge_drop_target": "< 2.4 (base=4.1503, no_beam=1.6825)",
            "roi_mean_target": "> -30% vs base (保留光柱存在感)",
        },
    }
    (ROOT / "_r491_beam_calibrate.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    png = contact_sheet(shots, results)
    print("saved", png.name)


if __name__ == "__main__":
    main()
