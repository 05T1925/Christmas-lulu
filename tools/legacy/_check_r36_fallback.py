# -*- coding: utf-8 -*-
"""R36 注入复测：CDN 全阻断下，2D 降级画面亮度前后对比 + 视觉拼图。"""
import io, json, re
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np
from playwright.sync_api import sync_playwright

ROOT = Path("C:/Users/28641/Desktop/Christmas")
V = ROOT / "versions"


def mean_luma(p):
    a = np.asarray(Image.open(p).convert("RGB")).astype(np.float32)
    return round(float((0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]).mean()), 3)


rows = []
with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    for label, html in (("R35 (before)", V / "round-35.html"),
                        ("R36 (after)", ROOT / "pink-particle-tree-3d.html")):
        ctx = browser.new_context(viewport={"width": 540, "height": 960})
        page = ctx.new_page()
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.route(re.compile(r"https?://"), lambda r: r.abort())
        page.goto("file:///" + str(html).replace("\\", "/"))
        page.wait_for_timeout(3500)
        out = ROOT / ("_r36_fallback_%s.png" % ("before" if "before" in label else "after"))
        page.screenshot(path=str(out))
        lm = mean_luma(out)
        disp = page.evaluate("getComputedStyle(document.getElementById('fallback')).display")
        rows.append({"label": label, "meanLuma": lm, "fallback_display": disp,
                     "pageerrors": errs, "shot": out.name})
        ctx.close()
    browser.close()

before, after = rows[0]["meanLuma"], rows[1]["meanLuma"]
res = {
    "rows": rows,
    "delta": round(after - before, 3),
    "ratio": round(after / max(before, 0.001), 2),
    "target_band": [1.5, 4.0],
    "in_band": bool(1.5 <= after <= 4.0),
    "all_no_errors": all(not r["pageerrors"] for r in rows),
    "verdict": "",
}
res["verdict"] = ("降级画面由近乎全黑提亮到可辨且克制区间" if res["in_band"] and res["all_no_errors"]
                  else "仍需调整 alpha / 密度" if res["all_no_errors"] else "需人工复核")
io.open(str(ROOT / "_r36_fallback.json"), "w", encoding="utf-8").write(
    json.dumps(res, ensure_ascii=False, indent=2))

TW, TH, pad, bar = 300, 533, 14, 24
W, H = 2 * (TW + pad) + pad, TH + bar + pad * 2
canvas = Image.new("RGB", (W, H), (12, 12, 14))
d = ImageDraw.Draw(canvas)
for i, r in enumerate(rows):
    im = Image.open(ROOT / r["shot"]).convert("RGB").resize((TW, TH), Image.LANCZOS)
    x = pad + i * (TW + pad)
    canvas.paste(im, (x, pad + bar))
    d.text((x + 4, pad + 5), "%s  meanLuma %s" % (r["label"], r["meanLuma"]), fill=(235, 225, 230))
canvas.save(str(ROOT / "_r36_fallback.png"))
print(json.dumps(res, ensure_ascii=False, indent=2))
print("saved _r36_fallback.json / .png", canvas.size)
