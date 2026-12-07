# -*- coding: utf-8 -*-
"""R29 视觉主题轮量化证据：高频能量（相邻像素梯度）+ XSY 局部 3× 放大拼图。
避免 R13 式「指标全绿但看不见」——拼图与数字双证据。
"""
import io, json
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np

ROOT = Path("C:/Users/28641/Desktop/Christmas")
V = ROOT / "versions"

def hf_energy(path, box=None):
    im = Image.open(str(path)).convert("RGB")
    if box:
        im = im.crop(box)
    a = np.asarray(im).astype(np.float32)
    g = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    gx = np.abs(np.diff(g, axis=1)).mean()
    gy = np.abs(np.diff(g, axis=0)).mean()
    return round(float((gx + gy) / 2), 4)

BOX = (60, 690, 480, 880)   # XSY 署名区域
res = {}
for tag in ("round-28", "round-29"):
    res[tag] = {
        "hf_full": hf_energy(V / (tag + ".png")),
        "hf_xsy": hf_energy(V / (tag + ".png"), BOX),
    }
a, b = res["round-28"], res["round-29"]
res["delta_full%"] = round((b["hf_full"] - a["hf_full"]) / max(a["hf_full"], 1e-6) * 100, 2)
res["delta_xsy%"] = round((b["hf_xsy"] - a["hf_xsy"]) / max(a["hf_xsy"], 1e-6) * 100, 2)
io.open(str(ROOT / "_r29_edge.json"), "w", encoding="utf-8").write(json.dumps(res, ensure_ascii=False, indent=2))
print(json.dumps(res, ensure_ascii=False))

# 局部放大拼图
ims = []
for tag in ("round-28", "round-29"):
    im = Image.open(str(V / (tag + ".png"))).convert("RGB").crop(BOX)
    ims.append((tag, im.resize((im.width * 3, im.height * 3), Image.LANCZOS)))
w, h = ims[0][1].size
pad, bar = 12, 26
out = Image.new("RGB", (w * 2 + pad * 3, h + bar + pad + 30), (12, 12, 14))
d = ImageDraw.Draw(out)
for i, (tag, im) in enumerate(ims):
    x = pad + i * (w + pad)
    out.paste(im, (x, pad + bar))
    d.text((x + 4, pad + 6), tag + "  XSY 3x", fill=(235, 225, 230))
    d.text((x + 4, h + bar + pad + 4), "hf(xsy) %.4f" % res[tag]["hf_xsy"], fill=(190, 180, 185))
out.save(str(ROOT / "_r29_edge_zoom.png"))
print("saved _r29_edge_zoom.png", out.size)
