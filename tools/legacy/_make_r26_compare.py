# -*- coding: utf-8 -*-
"""R26 视觉深检拼图：基线 + 候选 A + 候选 B（§16.4 视觉主题轮强制证据）"""
import io, json
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path("C:/Users/28641/Desktop/Christmas")
V = ROOT / "versions"
items = [
    ("R25 BASE", V / "round-25.png"),
    ("R26-A dusty / warm-white", V / "branch-R26-A.png"),
    ("R26-B gold-strong", V / "branch-R26-B.png"),
]
imgs = []
for label, p in items:
    im = Image.open(str(p)).convert("RGB")
    imgs.append((label, im))

w, h = imgs[0][1].size
pad, bar = 12, 30
out = Image.new("RGB", (w * 3 + pad * 4, h + bar + pad + 26), (12, 12, 14))
d = ImageDraw.Draw(out)
for i, (label, im) in enumerate(imgs):
    x = pad + i * (w + pad)
    out.paste(im, (x, pad + bar))
    d.text((x + 4, pad + 6), label, fill=(235, 225, 230))
# 标注指标
rows = [json.loads(l) for l in io.open(str(ROOT / "复检数据.jsonl"), encoding="utf-8") if l.strip()]
def find(tag):
    for r in reversed(rows):
        if r.get("tag") == tag:
            return r
    return None
y = h + bar + pad + 2
for i, (label, tag) in enumerate([("R25", "round-25"), ("A", "branch-R26-A"), ("B", "branch-R26-B")]):
    r = find(tag)
    x = pad + i * (w + pad)
    if r:
        d.text((x + 4, y), "Luma %.2f  over %.3f%%  sat %.1f%%  fps %s" % (
            r["meanLuma"], r["over%"], r["sat%"], r["fps"]), fill=(190, 180, 185))
out.save(str(ROOT / "_r26_color_compare.png"))
print("saved _r26_color_compare.png", out.size)
