# -*- coding: utf-8 -*-
"""v2.10 证伪：矩阵里 540x960@DPR1.75 FPS=27 是否为「连续 8 个上下文累积负载」。
单独开一个上下文、独立复测 3 次，与连续矩阵区分。
"""
import io, json, statistics
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path("C:/Users/28641/Desktop/Christmas")
URL = "file:///" + str(ROOT / "pink-particle-tree-3d.html").replace("\\", "/")
EVAL = """() => new Promise(res => {
    let n = 0; const t0 = performance.now();
    function tick(){ n++; if (performance.now() - t0 < 1500) requestAnimationFrame(tick); else res(Math.round(n / 1.5)); }
    requestAnimationFrame(tick);
})"""
samples, errs = [], []
with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    for k in range(3):
        ctx = browser.new_context(viewport={"width": 540, "height": 960}, device_scale_factor=1.75)
        page = ctx.new_page()
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(URL)
        page.wait_for_timeout(6000)
        samples.append(page.evaluate(EVAL))
        ctx.close()
    browser.close()
out = {"samples": samples, "median": int(statistics.median(samples)), "errors": errs,
       "matrixRecord": 27,
       "verdict": ("累积负载/测量抖动，非真实跌破门禁" if statistics.median(samples) >= 45
                   else "高分屏真实性能缺口，需修 R21 动态分辨率")}
io.open(str(ROOT / "_fps_dpr_recheck.json"), "w", encoding="utf-8").write(json.dumps(out, ensure_ascii=False, indent=2))
print(json.dumps(out, ensure_ascii=False))
