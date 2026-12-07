# -*- coding: utf-8 -*-
"""R31 修复前后拼图：小视口亮度对比 + XSY 字样羽化回滚对比。

v2.11 修正：画布宽度改由「下排放大后实际尺寸」推导，上排 5 图均分铺满
同一宽度，避免原脚本 W=max(...) 只算到 1072 导致下排右图被裁切 ~300px。
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path("C:/Users/28641/Desktop/Christmas")
V = ROOT / "versions"
BOX = (60, 690, 480, 880)                      # XSY 局部，420 x 190
ZOOM_SCALE = 1.6
ZW = int((BOX[2] - BOX[0]) * ZOOM_SCALE)       # 672
ZH = int((BOX[3] - BOX[1]) * ZOOM_SCALE)       # 304
pad, bar = 12, 24

# 上排：R30 / R31 的小视口 + 540 基线
pairs = [
    ("R30 360x640 dpr1", ROOT / "_r30_v360x640_dpr1.png"),
    ("R31 360x640 dpr1", ROOT / "_r31_v360x640_dpr1.png"),
    ("R30 390x844 dpr1", ROOT / "_r30_v390x844_dpr1.png"),
    ("R31 390x844 dpr1", ROOT / "_r31_v390x844_dpr1.png"),
    ("R30 540x960 dpr1", ROOT / "_r30_v540x960_dpr1.png"),
]
# 下排：XSY 1.6x 放大（R29 失败 vs R31 回滚）
zooms = [
    ("R29 feather (FAILED)", V / "round-29.png"),
    ("R31 rolled back", V / "round-31.png"),
]

# 画布宽度由下排两图决定；上排 5 图均分铺满同一宽度
W = 2 * (ZW + pad) + pad                                   # 1380
TOP_W = (W - (len(pairs) + 1) * pad) // len(pairs)         # 261
TOP_H = round(TOP_W * 960 / 540)                           # 464，保持 9:16

y_top_label = pad
y_top_img = y_top_label + bar
y_mid_text = y_top_img + TOP_H + pad
y_bot_label = y_mid_text + bar
y_bot_img = y_bot_label + bar
H = y_bot_img + ZH + pad

out = Image.new("RGB", (W, H), (12, 12, 14))
d = ImageDraw.Draw(out)
for i, (label, p) in enumerate(pairs):
    im = Image.open(str(p)).convert("RGB").resize((TOP_W, TOP_H), Image.LANCZOS)
    x = pad + i * (TOP_W + pad)
    out.paste(im, (x, y_top_img))
    d.text((x + 3, y_top_label + 5), label, fill=(235, 225, 230))
d.text((pad, y_mid_text + 4),
       "top: cross-viewport luma fix | bottom: R29 feather rollback (XSY 1.6x)",
       fill=(180, 170, 175))
for i, (label, p) in enumerate(zooms):
    im = Image.open(str(p)).convert("RGB").crop(BOX)
    im = im.resize((ZW, ZH), Image.LANCZOS)
    x = pad + i * (ZW + pad)
    out.paste(im, (x, y_bot_img))
    d.text((x + 3, y_bot_label + 5), label, fill=(235, 225, 230))
out.save(str(ROOT / "_r31_fix_compare.png"))
print("saved _r31_fix_compare.png", out.size, "top", (TOP_W, TOP_H), "zoom", (ZW, ZH))
