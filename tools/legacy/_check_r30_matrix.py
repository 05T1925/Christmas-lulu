# -*- coding: utf-8 -*-
"""R30 回归验证轮证据：多视口 / DPR 矩阵 + 首屏 3 秒序列（§11 / §16.5）
诊断截图与 JSON 不入库（§16.4），结论写入 迭代日志.md。
"""
import io, json
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
import numpy as np

ROOT = Path("C:/Users/28641/Desktop/Christmas")
HTML = ROOT / "pink-particle-tree-3d.html"
URL = "file:///" + str(HTML).replace("\\", "/")
VIEWPORTS = [(360, 640), (390, 844), (414, 896), (540, 960)]
DPRS = [1, 1.75]
FPS_EVAL = """() => new Promise(res => {
    let n = 0; const t0 = performance.now();
    function tick(){ n++; if (performance.now() - t0 < 1500) requestAnimationFrame(tick); else res(Math.round(n / 1.5)); }
    requestAnimationFrame(tick);
})"""

def luma_of(path):
    a = np.asarray(Image.open(str(path)).convert("RGB")).astype(np.float32)
    return round(float((0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]).mean()), 2)

shots, records = [], []
with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    for (w, h) in VIEWPORTS:
        for dpr in DPRS:
            ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=dpr)
            page = ctx.new_page()
            errs = []
            page.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
            page.on("console", lambda m: errs.append("console.error: " + m.text) if m.type == "error" else None)
            page.goto(URL)
            page.wait_for_timeout(6000)
            info = page.evaluate("""() => {
                const c = document.getElementById('stage');
                return { dpr: window.devicePixelRatio, cssW: parseFloat(c.style.width), cssH: parseFloat(c.style.height),
                         iw: innerWidth, ih: innerHeight };
            }""")
            fps = page.evaluate(FPS_EVAL)
            name = "_r30_v%dx%d_dpr%s.png" % (w, h, str(dpr).replace(".", "_"))
            shot = ROOT / name
            page.screenshot(path=str(shot))
            ratio = round(info["cssW"] / info["cssH"], 4) if info["cssH"] else 0
            rec = {
                "viewport": "%dx%d" % (w, h), "dpr": dpr, "devicePixelRatio": info["dpr"],
                "canvasCss": "%gx%g" % (info["cssW"], info["cssH"]),
                "aspect9_16": abs(ratio - 9 / 16) < 0.002,
                "fitsViewport": info["cssW"] <= info["iw"] + 0.5 and info["cssH"] <= info["ih"] + 0.5,
                "fps": fps, "meanLuma": luma_of(shot), "errors": errs,
                "shot": name,
            }
            records.append(rec)
            shots.append(("%dx%d dpr%s" % (w, h, dpr), shot))
            print(json.dumps(rec, ensure_ascii=False))
            ctx.close()

    # 首屏 3 秒序列（§11：前 3 秒确认感）
    ctx = browser.new_context(viewport={"width": 540, "height": 960}, device_scale_factor=1)
    page = ctx.new_page()
    seq_errs = []
    page.on("pageerror", lambda e: seq_errs.append(str(e)))
    page.goto(URL)
    seq = []
    for ms, label in [(500, "0.5s"), (1000, "1.5s"), (1500, "3.0s")]:
        page.wait_for_timeout(ms)
        f = ROOT / ("_r30_seq_%s.png" % label.replace(".", "_"))
        page.screenshot(path=str(f))
        seq.append({"t": label, "meanLuma": luma_of(f), "shot": f.name})
    ctx.close()
    browser.close()

result = {
    "matrix": records,
    "first3s": seq,
    "seqErrors": seq_errs,
    "summary": {
        "allNoErrors": all(not r["errors"] for r in records) and not seq_errs,
        "allAspect916": all(r["aspect9_16"] for r in records),
        "allFit": all(r["fitsViewport"] for r in records),
        "fpsMin": min(r["fps"] for r in records),
        "lumaRange": [min(r["meanLuma"] for r in records), max(r["meanLuma"] for r in records)],
        "seqLumaTrend": [s["meanLuma"] for s in seq],
    },
}
io.open(str(ROOT / "_r30_matrix.json"), "w", encoding="utf-8").write(json.dumps(result, ensure_ascii=False, indent=2))
print("SUMMARY:", json.dumps(result["summary"], ensure_ascii=False))

# 拼图：上行 8 个视口缩略，下行 3 帧首屏序列
TW, TH = 135, 240
pad, bar = 10, 20
cols = 8
out = Image.new("RGB", (cols * (TW + pad) + pad, TH * 2 + bar * 2 + pad * 3 + 20), (12, 12, 14))
d = ImageDraw.Draw(out)
for i, (label, shot) in enumerate(shots):
    im = Image.open(str(shot)).convert("RGB").resize((TW, TH), Image.LANCZOS)
    x = pad + i * (TW + pad)
    out.paste(im, (x, pad + bar))
    d.text((x + 2, pad + 4), label, fill=(230, 220, 225))
for i, s in enumerate(seq):
    im = Image.open(str(ROOT / s["shot"])).convert("RGB").resize((TW * 2, TH), Image.LANCZOS)
    x = pad + i * (TW * 2 + pad)
    y = TH + bar * 2 + pad * 2
    out.paste(im, (x, y))
    d.text((x + 2, y - bar), "first3s %s  Luma %.2f" % (s["t"], s["meanLuma"]), fill=(230, 220, 225))
d.text((pad, TH + bar + pad + 4), "R30 matrix: 4 viewports x 2 DPR (top) | first-3s sequence (bottom)", fill=(180, 170, 175))
out.save(str(ROOT / "_r30_matrix.png"))
print("saved _r30_matrix.png", out.size)
