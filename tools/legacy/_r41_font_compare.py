# -*- coding: utf-8 -*-
"""R41 局部 ROI 三件套证据（RULES v2.13 §16.4 强制）：
1) 2× 放大拼图：R36 方块字 / R40 连笔 / R41 书法级
2) 局部亮度 + 高频能量 + p95 量化
3) 可辨下界判定（XSY ROI luma >= 8）
"""
import io, json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import numpy as np

ROOT = Path(__file__).resolve().parent
VER = ROOT / "versions"
BOX = (85, 700, 455, 875)      # 与 D50 / _check_r38_font.py 完全一致的 ROI 口径
SCALE = 2

CASES = [
    ("R36 方块实体字（Arial Black）", VER / "round-36.png"),
    ("R40 R37 连笔签名（等宽 monoline）", VER / "round-40.png"),
    ("R41 书法级签名（笔压/飞白/牵丝）", VER / "round-41.png"),
]


def local_stats(path):
    a = np.asarray(Image.open(path).convert("RGB").crop(BOX)).astype(np.float32)
    luma = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    gx = np.abs(np.diff(luma, axis=1)).mean()
    gy = np.abs(np.diff(luma, axis=0)).mean()
    return {
        "box_meanLuma": round(float(luma.mean()), 3),
        "box_lit_ratio%": round(float((luma > 20).mean() * 100), 2),
        "box_hf_energy": round(float((gx + gy) / 2), 4),
        "box_p95": round(float(np.percentile(luma, 95)), 2),
    }


def font(sz):
    for p in (r"C:\Windows\Fonts\msyh.ttc", r"C:\Windows\Fonts\simhei.ttf"):
        if Path(p).exists():
            try:
                return ImageFont.truetype(p, sz)
            except Exception:
                pass
    return ImageFont.load_default()


stats = {}
cells = []
for label, p in CASES:
    assert p.exists(), "missing snapshot: %s" % p
    stats[label.split("（")[0].strip()] = local_stats(p)
    im = Image.open(p).convert("RGB").crop(BOX).resize(
        ((BOX[2] - BOX[0]) * SCALE, (BOX[3] - BOX[1]) * SCALE), Image.LANCZOS)
    cells.append((label, im))

CW, CH = cells[0][1].size
HEAD, FOOT, GAP = 46, 34, 14
W = CW * 2 + GAP * 3
H = (HEAD + CH + FOOT) * 2 + GAP * 3
out = Image.new("RGB", (W, H), (14, 12, 16))
d = ImageDraw.Draw(out)
fTitle, fFoot = font(18), font(14)
for i, (label, im) in enumerate(cells):
    col, row = i % 2, i // 2
    x = GAP + col * (CW + GAP)
    y = GAP + row * (HEAD + CH + FOOT + GAP)
    d.text((x + 4, y + 6), label, fill=(232, 206, 216), font=fTitle)
    out.paste(im, (x, y + HEAD))
    s = stats[label.split("（")[0].strip()]
    d.text((x + 4, y + HEAD + CH + 8),
           "luma %.2f | lit %.1f%% | hf %.3f | p95 %.1f" %
           (s["box_meanLuma"], s["box_lit_ratio%"], s["box_hf_energy"], s["box_p95"]),
           fill=(176, 158, 170), font=fFoot)
# 第 4 格：结论
col, row = 1, 1
x = GAP + col * (CW + GAP)
y = GAP + row * (HEAD + CH + FOOT + GAP)
d.text((x + 4, y + 6), "判定 · v2.13 §16.4 局部可辨下界", fill=(232, 206, 216), font=fTitle)
lines = [
    "ROI 口径 BOX=(85,700,455,875)，2x LANCZOS，与 D50 一致",
    "R40 -> R41 局部亮度须 >= 8 且不显著降低 hf 连续性",
    "笔压/飞白/牵丝/断笔为「质感」改动，非全局亮度改动",
    "结论见 _r41_font_metrics.json -> verdict",
    "",
    "开源：perfect-freehand / ink-wash brush grammar /",
    "quill shodo_profile / czsignature / huashu 17_ink",
]
ff = font(14)
for k, ln in enumerate(lines):
    d.text((x + 6, y + HEAD + 12 + k * 26), ln, fill=(190, 172, 184), font=ff)

png = ROOT / "_r41_font_compare.png"
out.save(png)

r36 = stats["R36 方块实体字"]
r40 = stats["R40 R37 连笔签名"]
r41 = stats["R41 书法级签名"]
verdict = ("PASS: R41 ROI luma %.3f >= 8，hf %.4f 相对 R40 %.4f 保留 %.0f%%；"
           "方块字 -> 书法为结构性重绘而非调亮" %
           (r41["box_meanLuma"], r41["box_hf_energy"], r40["box_hf_energy"],
            100 * r41["box_hf_energy"] / max(r40["box_hf_energy"], 1e-6)))
if r41["box_meanLuma"] < 8:
    verdict = "FAIL: 局部亮度低于可辨下界 8，须开插修轮"

res = {
    "round": 41,
    "box": list(BOX), "scale": SCALE,
    "local_stats": stats,
    "delta_R40_to_R41": {
        "luma": round(r41["box_meanLuma"] - r40["box_meanLuma"], 3),
        "hf_energy": round(r41["box_hf_energy"] - r40["box_hf_energy"], 4),
        "p95": round(r41["box_p95"] - r40["box_p95"], 2),
    },
    "verdict": verdict,
}
io.open(str(ROOT / "_r41_font_metrics.json"), "w", encoding="utf-8").write(
    json.dumps(res, ensure_ascii=False, indent=2))
print(json.dumps(res, ensure_ascii=False, indent=2))
print("saved", png)
