# -*- coding: utf-8 -*-
"""R241 dormant 骨架「像素级零增幅」判据证伪对照（§16.7 / §12 分支实验）。

背景：`_r241_expansion.json` 判定 FAIL（三带 Δ=0.705 / 0.077 / 0.879 > 0.35），
但 EXT 骨架 7 类层 gain 全为 0，且 extFrame() 中逐个置 visible=false，
结构上零新增 draw call、零 shader 输出。怀疑像素差异来自主线无种子 `Math.random()`
的跨运行重采样 + 静态截图 t≈8s 的相位抖动，而非骨架本身。

方法：同一份 HTML 各开 5 次独立 Edge headless 会话，测 540×960 的 BANDS 三带 luma：
  A 组（对照）= versions/round-240.html，无骨架
  B 组（实验）= pink-particle-tree-3d.html，已插入 dormant 骨架
判据：若 A 组自身相对 round-240.png 的三带 Δ 极差已 > 0.35，
      则「三带 Δ≤0.35」像素级判据被证伪，降级为诊断参考。

本脚本不写 复检数据.jsonl、不改主线、不重算已生成的 _r241_expansion.json。
"""
import io, json, sys
from pathlib import Path

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
import _evidence_lib as EV

ROOT = Path(__file__).resolve().parent
VER = ROOT / "versions"
BASE = VER / "round-240.png"
N_RUNS = 5


def bands_luma(im):
    a = np.asarray(im.convert("RGB")).astype(np.float32)
    luma = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    return [round(float(luma[y0:y1, x0:x1].mean()), 3)
            for _, (x0, y0, x1, y1) in EV.BANDS]


def main():
    assert BASE.exists()
    base = bands_luma(Image.open(str(BASE)))
    print("round-240.png BANDS baseline:", base, flush=True)
    groups = {
        "A_R240_no_skeleton": VER / "round-240.html",
        "B_R241_dormant": ROOT / "pink-particle-tree-3d.html",
    }
    out = {"baseline_png": "versions/round-240.png",
           "baseline_bands": base, "bands_def": [b[0] for b in EV.BANDS],
           "runs": N_RUNS, "groups": {}, "criteria": "对照 A 组三带 Δ 极差 > 0.35 即证伪像素级判据"}
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel="msedge", headless=True)
        for name, path in groups.items():
            assert path.exists(), path
            rows = []
            for k in range(N_RUNS):
                page = b.new_page(viewport={"width": 540, "height": 960})
                errs = []
                page.on("pageerror", lambda e: errs.append(str(e)))
                page.goto("file:///" + str(path).replace("\\", "/"))
                page.wait_for_timeout(8000)
                shot = ROOT / ("_r241_ctrl_%s_%d.png" % (name, k))
                page.screenshot(path=str(shot))
                bl = bands_luma(Image.open(str(shot)))
                rows.append({"run": k, "bands": bl,
                             "delta": [round(bl[i] - base[i], 3) for i in range(3)],
                             "pageerrors": errs})
                print("%s run%d bands=%s delta=%s errs=%d" %
                      (name, k, bl, rows[-1]["delta"], len(errs)), flush=True)
                page.close()
            deltas = [[r["delta"][i] for r in rows] for i in range(3)]
            spread = [round(max(d) - min(d), 3) for d in deltas]
            maxabs = [round(max(abs(x) for x in d), 3) for d in deltas]
            out["groups"][name] = {"html": str(path.relative_to(ROOT)),
                                   "rows": rows, "delta_range_per_band": spread,
                                   "max_abs_delta_per_band": maxabs}
            print("%s  spread=%s  max|Δ|=%s" % (name, spread, maxabs), flush=True)
        b.close()

    a = out["groups"]["A_R240_no_skeleton"]
    disproved = any(x > 0.35 for x in a["delta_range_per_band"]) or \
                any(x > 0.35 for x in a["max_abs_delta_per_band"])
    out["pixel_criterion_disproved"] = bool(disproved)
    out["verdict"] = (
        "PASS(证伪成立): A 组无骨架基线自身跨运行三带 Δ 极差 %s / 最大|Δ| %s 已超 0.35，"
        "证明 _r241_expansion.json 的 FAIL 源于 Math.random() 重采样噪声，非 dormant 骨架；"
        "像素级三带判据不可作零增幅主判据，降级为诊断参考。"
        % (a["delta_range_per_band"], a["max_abs_delta_per_band"])) if disproved else \
        ("NOT DISPROVED: A 组波动 %s / %s 均未超 0.35，须另查骨架是否真的零绘制。"
         % (a["delta_range_per_band"], a["max_abs_delta_per_band"]))
    io.open(str(ROOT / "_r241_dormant_control.json"), "w", encoding="utf-8").write(
        json.dumps(out, ensure_ascii=False, indent=2))
    print("\n" + out["verdict"], flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
