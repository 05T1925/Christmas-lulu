# -*- coding: utf-8 -*-
"""R490 vs R340 人工回看并排对比图（正式交付证据，纳入版本库）。

静态帧对照：树体 / 5 圈螺旋光带 / XSY 方块字应保持完全一致；
R490 相对 R340 的差异应集中在穹顶下缘柔化、星野确定性与生命周期修复，
而不是回到「刺眼」或改动用户指定的字形。
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
A = ROOT / "versions" / "round-340.png"
B = ROOT / "versions" / "round-490.png"
OUT = ROOT / "_r490_vs_r340_compare.png"


def load_font(size):
    for p in ("C:/Windows/Fonts/msyh.ttc",
              "C:/Windows/Fonts/simhei.ttf",
              "C:/Windows/Fonts/simsun.ttc"):
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def main():
    assert A.exists() and B.exists(), "R340 / R490 snapshots missing"
    a = Image.open(A).convert("RGB")
    b = Image.open(B).convert("RGB")
    assert a.size == b.size == (540, 960), "unexpected snapshot size: %s / %s" % (a.size, b.size)

    gap, top, bottom = 24, 78, 48
    W, H = 540 * 2 + gap * 3, 960 + top + bottom
    canvas = Image.new("RGB", (W, H), (8, 8, 10))
    d = ImageDraw.Draw(canvas)
    f_title = load_font(25)
    f_sub = load_font(15)

    d.text((gap, 12), "R340 · 画面空间扩充终态", font=f_title, fill=(238, 202, 216))
    d.text((540 + gap * 2, 12), "R490 · 源码级取证与复用终态", font=f_title, fill=(238, 202, 216))
    d.text((gap, 46), "versions/round-340.png", font=f_sub, fill=(150, 140, 148))
    d.text((540 + gap * 2, 46), "versions/round-490.png", font=f_sub, fill=(150, 140, 148))

    canvas.paste(a, (gap, top))
    canvas.paste(b, (540 + gap * 2, top))

    d.text((gap, top + 960 + 14),
           "并排对照：树体 / 5 圈螺旋 / XSY 方块字保持一致；R490 差异集中在穹顶柔性下缘、确定性星野与 dispose 修复",
           font=f_sub, fill=(150, 140, 148))
    canvas.save(OUT)
    print("saved %s  size=%s" % (OUT.name, canvas.size))


if __name__ == "__main__":
    main()
