# -*- coding: utf-8 -*-
"""R31 修复前后拼图：小视口亮度对比 + XSY 字样羽化回滚对比。"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path("C:/Users/28641/Desktop/Christmas")
V = ROOT / "versions"
BOX = (60, 690, 480, 880)
TW, TH, pad, bar = 200, 356, 12, 24

# 上排：R30 / R31 的小视口 + 540 基线
pairs = [
    ("R30 360x640 dpr1", ROOT / "_r30_v360x640_dpr1.png"),
    ("R31 360x640 dpr1", ROOT / "_r31_v360x640_dpr1.png"),
    ("R30 390x844 dpr1", ROOT / "_r30_v390x844_dpr1.png"),
    ("R31 390x844 dpr1", ROOT / "_r31_v390x844_dpr1.png"),
    ("R30 540x960 dpr1", ROOT / "_r30_v540x960_dpr1.png"),
]
# 下排：XSY 3x 放大（R29 失败 vs R31 回滚）
zooms = [
    ("R29 feather (FAILED)", V / "round-29.png"),
    ("R31 rolled back", V / "round-31.png"),
]

W = max(len(pairs) * (TW + pad) + pad, 2 * (TW * 2 + pad) + pad)
H = TH + bar * 2 + pad * 3 + 570
out = Image.new("RGB", (W, H), (12, 12, 14))
d = ImageDraw.Draw(out)
for i, (label, p) in enumerate(pairs):
    im = Image.open(str(p)).convert("RGB").resize((TW, TH), Image.LANCZOS)
    x = pad + i * (TW + pad)
    out.paste(im, (x, pad + bar))
    d.text((x + 3, pad + 5), label, fill=(235, 225, 230))
zy = TH + bar + pad * 2 + 24
for i, (label, p) in enumerate(zooms):
    im = Image.open(str(p)).convert("RGB").crop(BOX)
    im = im.resize((int(im.width * 1.6), int(im.height * 1.6)), Image.LANCZOS)
    x = pad + i * (im.width + pad)
    out.paste(im, (x, zy + bar))
    d.text((x + 3, zy + 5), label + "  XSY 1.6x", fill=(235, 225, 230))
d.text((pad, TH + bar + pad + 4), "top: cross-viewport luma fix | bottom: R29 feather rollback", fill=(180, 170, 175))
out.save(str(ROOT / "_r31_fix_compare.png"))
print("saved _r31_fix_compare.png", out.size)
