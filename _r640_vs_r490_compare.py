# -*- coding: utf-8 -*-
"""R490 / R491 / R640 三帧人工回看对比图（正式交付证据，纳入版本库）。

对应 §16.17 → §16.18 → §16.20 的完整因果链：
  * R490：树尖上方淡粉光域有一条较直的水平下边界（beamMesh 底圆硬边，
    edge_drop 4.1503 @ y=187，引自 `_r490_horizon_probe.json`）。
  * R491：按 §16.17 分层禁用证伪根因后，用 `bottom` 渐隐 + 方位起伏真实修复
    （§16.18 静态帧复验 P1–P5 因果链闭合，base edge_drop 1.5949）。
  * R640：M 组 149 轮逐槽收敛后，8 个 STATIC_5 代表轮双变体守卫证明硬边
    全程未复归（§16.21 同物理硬边窗口 y∈[180,195] 内增量 ≥1.5，8/8 PASS）。

> 口径校正（§16.21 / §16.7）：原 docstring 写「base < 2.4 / raw_bottom > 4.0
> @ y≈187」，那是 R491 单轮旧口径；R520–R539 的 `beamY` 等 6 槽合法漂移令
> raw_bottom 硬边由 `4.13@187` 迁移到 `2.75@181`，旧全局 argmin 判据已被
> `_r559_falsify.py` 证伪为跨物理量比较。本图只作**视觉人工回看**，数值判据
> 以 `_rNNN_static_guard.json` 的 `window_delta` / `G2_window_restores_edge` 为准。

下方 ROI 放大带取 x=110..430 / y=150..230，覆盖硬边所在的 y≈187，
让人工回看可直接用肉眼确认「直边消失且未回来」。
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
FRAMES = [
    (ROOT / "versions" / "round-490.png", "R490 · 修复前", "水平直边清晰（4.15 @ y=187）"),
    (ROOT / "versions" / "round-491.png", "R491 · 修复首轮", "bottom 渐隐生效（1.59）"),
    (ROOT / "versions" / "round-640.png", "R640 · M 组终局", "149 轮收敛后硬边未复归（§16.21 窗口判据 8/8 PASS）"),
]
OUT = ROOT / "_r640_vs_r490_compare.png"
ROI = (110, 150, 430, 230)


def load_font(size):
    for p in ("C:/Windows/Fonts/msyh.ttc",
              "C:/Windows/Fonts/simhei.ttf",
              "C:/Windows/Fonts/simsun.ttc"):
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def main():
    for p, _, _ in FRAMES:
        assert p.exists(), "snapshot missing: %s" % p.name
    imgs = [Image.open(p).convert("RGB") for p, _, _ in FRAMES]
    for p, im in zip([f[0] for f in FRAMES], imgs):
        assert im.size == (540, 960), "unexpected snapshot size %s: %s" % (p.name, im.size)

    gap, top, roi_h, bottom = 22, 96, 140, 74
    W = 540 * 3 + gap * 4
    H = top + 960 + roi_h + bottom
    canvas = Image.new("RGB", (W, H), (8, 8, 10))
    d = ImageDraw.Draw(canvas)
    f_title = load_font(23)
    f_sub = load_font(14)
    f_tag = load_font(13)

    for i, (_, title, sub) in enumerate(FRAMES):
        x = gap + i * (540 + gap)
        d.text((x, 10), title, font=f_title, fill=(238, 202, 216))
        d.text((x, 42), sub, font=f_sub, fill=(168, 156, 164))
        d.text((x, 66), FRAMES[i][0].name, font=f_tag, fill=(120, 112, 120))
        canvas.paste(imgs[i], (x, top))

    y_roi = top + 960 + 16
    d.text((gap, y_roi - 2),
           "硬边区域放大  x=110..430 / y=150..230（y≈187 为原直边位置）",
           font=f_tag, fill=(150, 140, 148))
    roi_y = y_roi + 22
    for i, im in enumerate(imgs):
        x = gap + i * (540 + gap)
        crop = im.crop(ROI).resize((540, roi_h - 26), Image.LANCZOS)
        canvas.paste(crop, (x, roi_y))
        d.rectangle([x, roi_y, x + 539, roi_y + roi_h - 27],
                    outline=(70, 62, 70), width=1)

    d.text((gap, H - 44),
           "结论：树体 / 5 圈螺旋光带 / XSY 方块字三帧一致；R491 起水平直边消失，R640 终局未复归（§16.18 / §16.20）",
           font=f_sub, fill=(150, 140, 148))
    d.text((gap, H - 24),
           "数据源：_r490_horizon_probe.json / _r491_static_reverify.json / _rNNN_static_guard.json（8 个 STATIC_5 轮，§16.21 同窗口增量判据） / _r559_falsify.json",
           font=f_tag, fill=(120, 112, 120))

    canvas.save(OUT)
    print("saved %s  size=%s" % (OUT.name, canvas.size))


if __name__ == "__main__":
    main()
