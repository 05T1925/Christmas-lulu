# -*- coding: utf-8 -*-
"""§16.7 决定性证伪 / R559 静态帧守卫 FAIL —— H-C「光柱几何槽漂移」假设。

背景
----
`_r559_static_guard.json` 的 G2 FAIL：raw_bottom.edge_drop=2.7431，而判据要求
> base+1.0=2.7604，仅差 0.0173。前序 `_r559_guard_probe.py` 把结论写成
「未证伪 H-A：须按 §16.7 继续排查，不得放宽判据、不得续跑」，理由是它给 H-B
设了「强硬边回来 >3.5」的支撑条件，而 R539/R559 只有 2.71/2.75。

但探针本身已经给出被忽略的关键事实（物理硬边窗口 y∈[180,195]）：
    round   base.win    raw.win        raw.at187
    R519    0.5889@180  4.1440@187     4.1440
    R539    0.5953@180  2.7126@181     0.3940
    R559    0.5975@180  2.7536@181     0.4050
即：硬边**没有消失**，而是位置由 y=187 上移到 y=181、强度由 4.1 降到 2.75。
同时 base 的全 ROI argmin 落在 y≈209 / y≈354（树体与星云边缘，与光柱无关），
现行 G2 把这两个**不同物理来源**的 argmin 相减，是判据设计缺陷（跨物理量比较），
而不是「修复被调坏」。

H-C（本脚本要检验的假设）
----
R520–R539 逐槽收敛把 6 个光柱几何/强度槽从 R519 值推移到 R539 值：
    gBeam       0.3909 → 0.3954
    beamY       5.6127 → 5.6774   ← 光柱整体上移，底圆投影约上移 6px
    beamWidth   2.0545 → 2.0780
    beamAlpha   0.4359 → 0.4409
    beamFalloff 1.0321 → 1.0437
    beamAngle   2.0539 → 2.0769
其中 `beamY` 令底圆投影上移，联合 falloff / angle / width 改变投影形态，
使 raw_bottom 的硬边从 4.13@187 合法迁移到 2.75@181。
R491 的 `bottom = smoothstep(0.0, hem, vY)` 渐隐窗口**始终在源码与渲染中生效**。

决定性实验（5 变体，全部 540x960 / WAIT=6000 / ROI x=110..430, y=60..360）：
    A base                  R559 原样
    B raw_bottom            R559 + 撤销 bottom 渐隐（反向对照）
    C revert6               R559 + 6 个几何/强度槽回代 R519 值 + 撤销 bottom
                            → 若硬边精确回到 ≈4.13@187，则 H-C 得证
    D revert_beamY          R559 + 只回代 beamY + 撤销 bottom
                            → 隔离 beamY 对硬边 y 位置的作用
    E revert_all            R559 + 全部差异槽回代 R519 值 + 撤销 bottom
                            → 上界对照，排除其它层的干扰

判据
----
  F1  B.window_drop − A.window_drop ≥ 2.0   （同物理窗口内 bottom 仍强效）
  F2  C.window_y ∈ [185,190] 且 C.window_drop ≥ 3.5
                                             （回代几何槽后硬边回到 R519 形态）
  F3  D.window_y < B.window_y 或 D.at187_drop > B.at187_drop
                                             （beamY 单独影响硬边位置）
  F4  5 变体零 pageerror / console.error
  F5  A.window_drop < 1.2                   （base 在硬边窗口内无强硬边，G1 等价）

产物：`_r559_falsify.json` / `_r559_falsify.png`（诊断件，按 .gitignore 不入库）。
**原始 `_r559_static_guard.json` 的 FAIL 永久保留，绝不回改**（§16.7）。
"""
import io
import json
import re
from datetime import datetime
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
VER = ROOT / "versions"
WAIT = 6000
ROI_X = (110, 430)
ROI_Y = (60, 360)
HARD = (180, 195)
LUMA_W = np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)

RAW_BOTTOM_OLD = "float dist = bottom * (1.0 - smoothstep(0.0, uFall, vY));"
RAW_BOTTOM_NEW = "float dist = (1.0 - smoothstep(0.0, uFall, vY));  // DIAG undo bottom"

# R519 → R559 实际发生漂移的槽（从 versions/round-NNN.html 的 EXT 块实测提取）
GEOM6 = {"gBeam": 0.3909, "beamY": 5.6127, "beamWidth": 2.0545,
         "beamAlpha": 0.4359, "beamFalloff": 1.0321, "beamAngle": 2.0539}
ALL_DIFF = dict(GEOM6, **{
    "finalBeam": 0.9902, "beamHem": 0.4500, "beamHemWave": 1.0141,
    "gDome": 1.0391, "domeHorizon": 0.3789, "nearAlpha": 0.3055,
    "gainCeil": 0.9648,
})


def read(p):
    return io.open(str(p), encoding="utf-8").read()


def revert_slots(text, mapping):
    """在 `const EXT = {...}` 块内，把指定槽的数值回代；注释与行结构一字不改。"""
    m = re.search(r"(const EXT = \{)(.*?)(\n  \};)", text, re.S)
    assert m, "EXT block not found"
    body = m.group(2)
    lines = body.splitlines(keepends=True)
    seen = set()
    out = []
    for line in lines:
        mm = re.match(r"^(\s+)(\w+)(:\s*)(-?\d+\.\d+)(,.*)$", line.rstrip("\r\n"))
        if mm and mm.group(2) in mapping:
            key = mm.group(2)
            assert key not in seen, "duplicate slot line: " + key
            seen.add(key)
            nl = "\r\n" if line.endswith("\r\n") else "\n"
            line = "%s%s%s%.4f%s%s" % (mm.group(1), key, mm.group(3),
                                       mapping[key], mm.group(5), nl)
        out.append(line)
    missing = set(mapping) - seen
    assert not missing, "slots not found in EXT: %s" % sorted(missing)
    return text[:m.start(2)] + "".join(out) + text[m.end(2):]


def measures(arr):
    luma = arr @ LUMA_W
    x0, x1 = ROI_X
    y0, y1 = ROI_Y
    band = luma[y0:y1, x0:x1]
    prof = band.mean(axis=1)
    d = np.diff(prof)
    k = int(np.argmin(d))
    # 物理硬边窗口内的最大陡降（y 为绝对坐标）
    h0, h1 = HARD[0] - y0, HARD[1] - y0
    dw = d[h0:h1]
    kw = int(np.argmin(dw))
    i187 = 187 - y0
    return {
        "roi_mean": round(float(band.mean()), 4),
        "global_edge": {"y": y0 + k + 1, "drop": round(float(-d[k]), 4)},
        "window_edge": {"y": HARD[0] + kw + 1, "drop": round(float(-dw[kw]), 4)},
        "at187_drop": round(float(-d[i187]), 4),
        "prof": [round(float(v), 3) for v in prof],
        "prof_max": round(float(prof.max()), 4),
    }


def capture(html):
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 540, "height": 960})
        errs = []
        page.on("pageerror", lambda e, box=errs: box.append("PAGEERROR: " + str(e)))
        page.on("console", lambda m, box=errs: box.append("console.error: " + m.text)
                if m.type == "error" else None)
        last = None
        for attempt in range(2):
            try:
                page.goto("file:///" + str(html).replace("\\", "/"), timeout=60000)
                last = None
                break
            except Exception as exc:      # v2.21-c：仅瞬时导航错误重试 1 次
                last = exc
                if attempt == 0:
                    page.wait_for_timeout(1200)
        if last is not None:
            browser.close()
            raise last
        page.wait_for_timeout(WAIT)
        buf = page.screenshot()
        browser.close()
    arr = np.asarray(Image.open(io.BytesIO(buf)).convert("RGB")).astype(np.float32)
    return arr, errs


def draw_chart(results, out):
    """画 y=170..200 的逐行亮度剖面对比（5 条曲线），直观展示硬边迁移。"""
    W, H = 680, 300
    img = Image.new("RGB", (W, H), (14, 12, 18))
    dr = ImageDraw.Draw(img)
    colors = {"base": (255, 150, 190), "raw_bottom": (255, 70, 90),
              "revert6": (120, 220, 255), "revert_beamY": (255, 205, 110),
              "revert_all": (160, 255, 170)}
    y0, y1 = 170, 200
    lo, hi = 0.0, 26.0
    dr.text((12, 8), "R559 falsify - row luma profile y=170..200 (ROI x=110..430)",
            fill=(230, 225, 235))
    for gy in range(5):
        yy = 40 + gy * (H - 70) / 4
        dr.line([(46, yy), (W - 12, yy)], fill=(48, 44, 56))
        dr.text((8, yy - 6), "%.0f" % (hi - gy * (hi - lo) / 4), fill=(150, 145, 160))
    for yy in (180, 187, 195):
        x = 46 + (yy - y0) * (W - 58) / (y1 - y0)
        dr.line([(x, 34), (x, H - 26)], fill=(90, 84, 104))
        dr.text((x - 8, H - 22), "y%d" % yy, fill=(150, 145, 160))
    for tag, m in results.items():
        prof = m["prof"]
        pts = []
        for yy in range(y0, y1 + 1):
            v = prof[yy - ROI_Y[0]]
            x = 46 + (yy - y0) * (W - 58) / (y1 - y0)
            py = 40 + (hi - min(max(v, lo), hi)) * (H - 70) / (hi - lo)
            pts.append((x, py))
        dr.line(pts, fill=colors[tag], width=2)
    yy = 34
    for tag in results:
        dr.line([(W - 210, yy + 5), (W - 196, yy + 5)], fill=colors[tag], width=3)
        dr.text((W - 190, yy - 1), tag, fill=colors[tag])
        yy += 15
    img.save(str(out))


def main():
    src = VER / "round-559.html"
    text = read(src)
    assert text.count(RAW_BOTTOM_OLD) == 1, "bottom fade anchor count != 1"

    variants = {}
    variants["base"] = text
    variants["raw_bottom"] = text.replace(RAW_BOTTOM_OLD, RAW_BOTTOM_NEW, 1)
    s6 = revert_slots(text, GEOM6)
    variants["revert6"] = s6.replace(RAW_BOTTOM_OLD, RAW_BOTTOM_NEW, 1)
    sy = revert_slots(text, {"beamY": 5.6127})
    variants["revert_beamY"] = sy.replace(RAW_BOTTOM_OLD, RAW_BOTTOM_NEW, 1)
    sa = revert_slots(text, ALL_DIFF)
    variants["revert_all"] = sa.replace(RAW_BOTTOM_OLD, RAW_BOTTOM_NEW, 1)

    results = {}
    for tag, body in variants.items():
        diag = ROOT / ("_diag_r559_falsify_%s.html" % tag)
        diag.write_text(body, encoding="utf-8")
        arr, errs = capture(diag)
        m = measures(arr)
        m["errors"] = errs
        results[tag] = m
        print("%-14s global=%.4f@%d window=%.4f@%d at187=%.4f roi=%.3f" %
              (tag, m["global_edge"]["drop"], m["global_edge"]["y"],
               m["window_edge"]["drop"], m["window_edge"]["y"],
               m["at187_drop"], m["roi_mean"]), flush=True)

    A, B, C, D, E = (results[k] for k in
                     ("base", "raw_bottom", "revert6", "revert_beamY", "revert_all"))
    win_delta = round(B["window_edge"]["drop"] - A["window_edge"]["drop"], 4)
    checks = {
        "F1_same_window_bottom_still_effective": win_delta >= 2.0,
        "F2_revert6_restores_R519_hard_edge": (185 <= C["window_edge"]["y"] <= 190
                                               and C["window_edge"]["drop"] >= 3.5),
        "F3_beamY_alone_shifts_edge": (D["window_edge"]["y"] < B["window_edge"]["y"]
                                       or D["at187_drop"] > B["at187_drop"] + 0.5),
        "F4_zero_errors": all(not m["errors"] for m in results.values()),
        "F5_base_window_no_hard_edge": A["window_edge"]["drop"] < 1.2,
    }
    all_pass = all(checks.values())

    # 现行 G2 与建议 G2' 的对照：证明是判据跨物理量比较，而非修复失效
    criterion = {
        "current_G2": {
            "formula": "raw_bottom.global_edge.drop > base.global_edge.drop + 1.0 "
                       "and raw_bottom.edge_y in [180,195]",
            "base_global_edge": A["global_edge"],
            "raw_bottom_global_edge": B["global_edge"],
            "lhs": round(B["global_edge"]["drop"], 4),
            "rhs": round(A["global_edge"]["drop"] + 1.0, 4),
            "pass": B["global_edge"]["drop"] > A["global_edge"]["drop"] + 1.0
                    and 180 <= B["global_edge"]["y"] <= 195,
            "defect": "base 的 argmin 落在 y≈209/354（树体/星云边缘），"
                      "raw_bottom 的 argmin 落在 y≈181（光柱底圆硬边）；"
                      "两者不同物理来源，相减随无关视觉波动而漂移。",
        },
        "proposed_G2_window": {
            "formula": "raw_bottom.window_edge.drop - base.window_edge.drop >= 2.0 "
                       "and raw_bottom.window_edge.y in [180,195]",
            "window": list(HARD),
            "delta": win_delta,
            "pass": win_delta >= 2.0 and 180 <= B["window_edge"]["y"] <= 195,
            "historical_deltas_from_probe": {
                "R519": round(4.1440 - 0.5889, 4),
                "R539": round(2.7126 - 0.5953, 4),
                "R559": round(2.7536 - 0.5975, 4),
            },
        },
        "H_A_visual_regression": "硬边未回来 / R491 修复被调坏",
        "H_B_criterion_failure": "全 ROI argmin 跨物理量比较导致判据失效",
        "H_C_geometry_drift": "beamY 等 6 槽漂移令硬边从 4.13@187 合法迁移到 2.75@181",
        "verdict": ("H-C 得证、H-A 证伪：R491 bottom 渐隐全程生效，"
                    "FAIL 源于 G2 判据跨物理量比较 + 几何槽合法漂移，"
                    "须按 §16.7 做判据校正（绑定同物理窗口），不得放宽阈值、不得抹除原始 FAIL")
                   if all_pass else
                   "未完全证伪：须继续排查，不得放宽判据、不得续跑",
    }

    j = {
        "contract": "§16.7 决定性证伪 / R559 静态帧守卫 FAIL / H-C 几何槽漂移",
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "source": "versions/round-559.html",
        "roi": {"x": list(ROI_X), "y": list(ROI_Y)},
        "physical_hard_edge_window": list(HARD),
        "wait_ms": WAIT,
        "reverted_slots": {"GEOM6": GEOM6, "ALL_DIFF": ALL_DIFF},
        "variants": results,
        "checks": checks,
        "all_pass": all_pass,
        "criterion": criterion,
        "original_fail_preserved": "_r559_static_guard.json (G2=False, 差 0.0173)",
    }
    out = ROOT / "_r559_falsify.json"
    out.write_text(json.dumps(j, ensure_ascii=False, indent=2), encoding="utf-8")
    draw_chart(results, ROOT / "_r559_falsify.png")
    print("\nchecks:", json.dumps(checks, ensure_ascii=False), flush=True)
    print("win_delta=%.4f  all_pass=%s" % (win_delta, all_pass), flush=True)
    print("verdict:", criterion["verdict"], flush=True)
    return 0 if all_pass else 1


if __name__ == "__main__":
    raise SystemExit(main())
