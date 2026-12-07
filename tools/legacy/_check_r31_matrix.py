# -*- coding: utf-8 -*-
"""R31 插修轮验证：同口径重跑关键视口矩阵，对比 R30 的 meanLuma 是否回到 §10.4 舒适区 4–12。"""
import io, json
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
import numpy as np

ROOT = Path("C:/Users/28641/Desktop/Christmas")
URL = "file:///" + str(ROOT / "pink-particle-tree-3d.html").replace("\\", "/")
CASES = [(360, 640, 1), (360, 640, 1.75), (390, 844, 1), (540, 960, 1)]
FPS_EVAL = """() => new Promise(res => {
    let n = 0; const t0 = performance.now();
    function tick(){ n++; if (performance.now() - t0 < 1500) requestAnimationFrame(tick); else res(Math.round(n / 1.5)); }
    requestAnimationFrame(tick);
})"""

def luma_of(p):
    a = np.asarray(Image.open(str(p)).convert("RGB")).astype(np.float32)
    return round(float((0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]).mean()), 2)

prev = json.loads(io.open(str(ROOT / "_r30_matrix.json"), encoding="utf-8").read())
prev_map = {(r["viewport"], r["dpr"]): r["meanLuma"] for r in prev["matrix"]}
records = []
with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    for (w, h, dpr) in CASES:
        ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=dpr)
        page = ctx.new_page()
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.on("console", lambda m: errs.append("console.error: " + m.text) if m.type == "error" else None)
        page.goto(URL)
        page.wait_for_timeout(6000)
        info = page.evaluate("""() => { const c = document.getElementById('stage');
            return { cssW: parseFloat(c.style.width), cssH: parseFloat(c.style.height) }; }""")
        fps = page.evaluate(FPS_EVAL)
        name = "_r31_v%dx%d_dpr%s.png" % (w, h, str(dpr).replace(".", "_"))
        page.screenshot(path=str(ROOT / name))
        old = prev_map.get(("%dx%d" % (w, h), dpr))
        rec = {"viewport": "%dx%d" % (w, h), "dpr": dpr, "r30_luma": old,
               "r31_luma": luma_of(ROOT / name), "aspect9_16": abs(info["cssW"] / info["cssH"] - 9 / 16) < 0.002,
               "fps": fps, "errors": errs, "shot": name}
        if old is not None:
            rec["delta%"] = round((rec["r31_luma"] - old) / max(old, 1e-6) * 100, 1)
        records.append(rec)
        print(json.dumps(rec, ensure_ascii=False))
        ctx.close()
    browser.close()

out = {"records": records,
       "summary": {
           "allNoErrors": all(not r["errors"] for r in records),
           "allAspect916": all(r["aspect9_16"] for r in records),
           "r30Range": [min(r["r30_luma"] for r in records if r["r30_luma"]), max(r["r30_luma"] for r in records if r["r30_luma"])],
           "r31Range": [min(r["r31_luma"] for r in records), max(r["r31_luma"] for r in records)],
           "allInComfortZone": all(4 <= r["r31_luma"] <= 12 for r in records),
           "fpsMin": min(r["fps"] for r in records),
       }}
io.open(str(ROOT / "_r31_matrix.json"), "w", encoding="utf-8").write(json.dumps(out, ensure_ascii=False, indent=2))
print("SUMMARY:", json.dumps(out["summary"], ensure_ascii=False))
