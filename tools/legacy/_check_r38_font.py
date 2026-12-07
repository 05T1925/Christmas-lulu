# -*- coding: utf-8 -*-
"""R38 字体 A/B/C 分支实验（§12）+ 视觉主题轮双证据（§16.4）

从 versions/round-37.html 稳定快照派生 3 个字体方案，各自跑 _check.py 独立复检；
再产出 XSY 局部放大拼图与局部亮度/连续性指标，避免「全局 meanLuma 全绿但签名看不见」。
"""
import io, os, subprocess, sys, json
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np

ROOT = Path("C:/Users/28641/Desktop/Christmas")
BASE = ROOT / "versions" / "round-37.html"
BRANCH = ROOT / "branches"
BRANCH.mkdir(exist_ok=True)
VER = ROOT / "versions"
env = dict(os.environ); env["PYTHONIOENCODING"] = "utf-8"

base = io.open(str(BASE), encoding="utf-8").read()
assert base.count("const STROKES = [") == 1, "round-37 baseline missing script strokes"

# ---- 三处唯一锚点 ----
A_SHEAR = "    const SHEAR = 0.16;   // 约 9° 右倾，手写体特征"
A_FADE = "        const fade = isFlourish ? 0.55 : 1.0;       // 花饰更淡，不抢三字母"
A_GOLD = "      const gold = Math.pow(Math.sin(u * Math.PI), 1.6);   // 暖粉→香槟→暖粉流光"
A_COL = "      C.push(0.85 + gold * 0.05, 0.50 + gold * 0.20, 0.62 - gold * 0.08);"
A_ALPHA = "                  x + nx * off, y + ny * off, u, rand(0.19, 0.34) * fade, 1.0);"
A_W = "        const w = s[4] + (s[5] - s[4]) * t;         // D46 起粗收细笔锋"
for a in (A_SHEAR, A_FADE, A_GOLD, A_COL, A_ALPHA, A_W):
    assert base.count(a) == 1, "anchor not unique: %r" % a[:50]

VARIANTS = {
    # A：更斜、花饰更舒展 —— 假设「签名感更强」，风险是过于张扬 / 像 Logo
    "branch-R38-A": [
        (A_SHEAR, A_SHEAR.replace("0.16", "0.23").replace("约 9°", "约 13°")),
        (A_FADE, A_FADE.replace("0.55", "0.82")),
    ],
    # B：更克制、近乎正立、更淡 —— 假设「最耐看」，风险是暗到看不清
    "branch-R38-B": [
        (A_SHEAR, A_SHEAR.replace("0.16", "0.07").replace("约 9°", "约 4°")),
        (A_FADE, A_FADE.replace("0.55", "0.30")),
        (A_ALPHA, A_ALPHA.replace("rand(0.19, 0.34)", "rand(0.13, 0.24)")),
        (A_GOLD, A_GOLD.replace("1.6", "2.2")),
    ],
    # C：香槟流光更显 + 笔画更细 —— 假设「更有珠宝感」，风险是偏黄 / 太细断裂
    "branch-R38-C": [
        (A_GOLD, A_GOLD.replace("1.6", "0.9")),
        (A_COL, "      C.push(0.82 + gold * 0.10, 0.48 + gold * 0.26, 0.62 - gold * 0.12);"),
        (A_W, "        const w = (s[4] + (s[5] - s[4]) * t) * 0.82;   // R38-C 更细笔锋"),
    ],
}

NOTES = {
    "branch-R38-A": "**分支 · R38-A 更斜更连笔（约 13° 右倾 / 花饰权重 0.82）**\n- 假设：倾斜与收尾上挑更接近真实手写签名；风险：过张扬、抢树主体。\n- 变更单：仅 SHEAR 与花饰 fade 两处常量；回滚点 `versions/round-37.html`。\n",
    "branch-R38-B": "**分支 · R38-B 克制近乎正立（约 4° / 主线更淡 / 金色更少）**\n- 假设：最贴合 §3「签名比主体更安静」；风险：`meanLuma` 全局不变但局部暗到不可辨。\n- 变更单：SHEAR / fade / 主线 alpha / gold 指数四处；回滚点 `versions/round-37.html`。\n",
    "branch-R38-C": "**分支 · R38-C 香槟流光 + 更细笔锋**\n- 假设：金色沿笔画更显、笔画更细更像钢笔；风险：偏黄破坏 dusty rose，或细到断裂。\n- 变更单：gold 指数 / 颜色系数 / 笔宽系数三处；回滚点 `versions/round-37.html`。\n",
}

# ---- 派生 + 独立复检 ----
metrics = {}
for tag, patches in VARIANTS.items():
    src = base
    for old, new in patches:
        assert src.count(old) == 1, "patch anchor lost: %r" % old[:50]
        src = src.replace(old, new, 1)
    src = src.replace(
        '<html lang="zh-CN">',
        '<html lang="zh-CN">\n<!-- R38 字体分支 | 基线 versions/round-37.html | 仅改签名常量，其余零改动 | %s -->' % tag,
        1,
    )
    path = BRANCH / ("R38-font-" + tag[-1] + ".html")
    io.open(str(path), "w", encoding="utf-8").write(src)
    cmd = [sys.executable, "_check.py", "37", "6000", "note",
           "--html", str(path), "--tag", tag]
    r = subprocess.run(cmd, input=NOTES[tag], text=True, encoding="utf-8",
                       capture_output=True, cwd=str(ROOT), env=env)
    out = r.stdout.strip()
    print(tag, "->", out)
    if r.returncode != 0:
        print("STDERR:", r.stderr[-1200:]); sys.exit(1)
    m = json.loads(out)
    if m["errors"] or m["fps"] < 45 or m["over%"] >= 0.5:
        print(tag, "GATE FAIL"); sys.exit(1)
    metrics[tag] = m

# ---- XSY 局部裁剪框（540×960 截图，签名落在画面下部）----
BOX = (85, 700, 455, 875)     # x0,y0,x1,y1
SCALE = 2
CELL = ((BOX[2] - BOX[0]) * SCALE, (BOX[3] - BOX[1]) * SCALE)  # 740×350


def local_stats(path):
    im = Image.open(path).convert("RGB").crop(BOX)
    a = np.asarray(im).astype(np.float32)
    luma = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    gx = np.abs(np.diff(luma, axis=1)).mean()
    gy = np.abs(np.diff(luma, axis=0)).mean()
    return {
        "box_meanLuma": round(float(luma.mean()), 3),
        "box_lit_ratio%": round(float((luma > 20).mean() * 100), 2),
        "box_hf_energy": round(float((gx + gy) / 2), 4),
        "box_p95": round(float(np.percentile(luma, 95)), 2),
    }


SHOTS = [
    ("R36 旧字体\n(Arial Black 方块)", ROOT / "versions" / "round-36.png"),
    ("R37 基线\n手写连笔签名", ROOT / "versions" / "round-37.png"),
    ("R38-A\n更斜更连笔", VER / "branch-R38-A.png"),
    ("R38-B\n克制近乎正立", VER / "branch-R38-B.png"),
    ("R38-C\n香槟流光更细", VER / "branch-R38-C.png"),
]

stat_all = {}
for name, p in SHOTS:
    assert p.exists(), "missing shot %s" % p
    stat_all[name.split("\n")[0]] = local_stats(str(p))

# ---- 拼图：3 列 × 2 行，最后一格放结论栏 ----
CW, CH = 3, 2
PAD, TOP = 12, 46
W = CW * CELL[0] + (CW + 1) * PAD
H = CH * (CELL[1] + 34) + (CH + 1) * PAD + TOP
canvas = Image.new("RGB", (W, H), (14, 12, 16))
d = ImageDraw.Draw(canvas)
d.text((PAD, 14), "R38 字体方案 · XSY 局部放大 2x | 基线 R36 方块字 -> R37 手写连笔 -> A/B/C 候选",
       fill=(232, 206, 214))
for idx, (name, p) in enumerate(SHOTS):
    r, c = divmod(idx, CW)
    x = PAD + c * (CELL[0] + PAD)
    y = TOP + PAD + r * (CELL[1] + 34 + PAD)
    im = Image.open(p).convert("RGB").crop(BOX).resize(CELL, Image.LANCZOS)
    canvas.paste(im, (x, y))
    d.text((x + 2, y + CELL[1] + 5), name.replace("\n", " / "), fill=(214, 176, 190))
    s = stat_all[name.split("\n")[0]]
    d.text((x + 2, y + CELL[1] + 20),
           "luma %.2f | lit %.1f%% | hf %.3f" %
           (s["box_meanLuma"], s["box_lit_ratio%"], s["box_hf_energy"]),
           fill=(160, 132, 142))
# 结论栏
x = PAD + 2 * (CELL[0] + PAD)
y = TOP + PAD + 1 * (CELL[1] + 34 + PAD)
d.rectangle([x, y, x + CELL[0], y + CELL[1]], outline=(70, 56, 64))
d.text((x + 12, y + 14), "判读要点", fill=(232, 206, 214))
d.text((x + 12, y + 40), "1) 是否仍能读出 X / S / Y", fill=(186, 154, 168))
d.text((x + 12, y + 64), "2) 是否细线有笔锋、非实心块", fill=(186, 154, 168))
d.text((x + 12, y + 88), "3) 局部亮度不过暗(看不见)", fill=(186, 154, 168))
d.text((x + 12, y + 112), "   也不过亮(抢树主体)", fill=(186, 154, 168))
d.text((x + 12, y + 136), "4) 花饰是否像 Logo 而非签名", fill=(186, 154, 168))
out_png = ROOT / "_r38_font_compare.png"
canvas.save(out_png)

data = {
    "box": list(BOX), "scale": SCALE,
    "branches": metrics,
    "local_stats": stat_all,
    "verdict": "pending visual review",
}
io.open(str(ROOT / "_r38_font_metrics.json"), "w", encoding="utf-8").write(
    json.dumps(data, ensure_ascii=False, indent=2))
print("COMPARE", out_png, canvas.size)
print("R38 FONT BRANCHES DONE")
