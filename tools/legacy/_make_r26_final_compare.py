# -*- coding: utf-8 -*-
"""R26 视觉深检终稿拼图（§16.4）：基线 + 候选 + 修复后；另出 D 组全程 6 轮拼图。"""
import io, json
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path("C:/Users/28641/Desktop/Christmas")
V = ROOT / "versions"
rows = [json.loads(l) for l in io.open(str(ROOT / "复检数据.jsonl"), encoding="utf-8") if l.strip()]
def find(tag):
    for r in reversed(rows):
        if r.get("tag") == tag:
            return r
    return {}

def triple(items, out_name, scale=1.0):
    imgs = []
    for label, p in items:
        im = Image.open(str(p)).convert("RGB")
        if scale != 1.0:
            im = im.resize((int(im.width * scale), int(im.height * scale)), Image.LANCZOS)
        imgs.append((label, im))
    w, h = imgs[0][1].size
    pad, bar = 12, 26
    out = Image.new("RGB", (w * len(imgs) + pad * (len(imgs) + 1), h + bar + pad + 30), (12, 12, 14))
    d = ImageDraw.Draw(out)
    for i, (label, im) in enumerate(imgs):
        x = pad + i * (w + pad)
        out.paste(im, (x, pad + bar))
        d.text((x + 3, pad + 6), label, fill=(235, 225, 230))
        r = find(label.split(" ")[-1] if label.startswith("round") else label)
        tag = label.split(" ")[0]
        r = find(tag if tag.startswith("round-") or tag.startswith("branch-") else label)
        if r:
            d.text((x + 3, h + bar + pad + 4),
                   "Luma %.2f over %.3f%% sat %.1f%%" % (r.get("meanLuma", 0), r.get("over%", 0), r.get("sat%", 0)),
                   fill=(190, 180, 185))
    out.save(str(ROOT / out_name))
    print("saved", out_name, out.size)

triple([
    ("round-25 BASE", V / "round-25.png"),
    ("branch-R26-A (candidate)", V / "branch-R26-A.png"),
    ("round-26 (repaired)", V / "round-26.png"),
], "_r26_final_compare.png")

triple([
    ("round-25", V / "round-25.png"),
    ("round-26", V / "round-26.png"),
    ("round-27", V / "round-27.png"),
    ("round-28", V / "round-28.png"),
    ("round-29", V / "round-29.png"),
    ("round-30", V / "round-30.png"),
], "_r26_r30_compare.png", scale=0.44)
