# -*- coding: utf-8 -*-
"""R140 冻结哨兵口径证伪（v2.17 取证）。

背景：R88–R140 共 53 个 `_rNN_frozen.json` 判 FAIL（签名区 ROI 与 R71 基线的
逐像素 MAE 12.3–15.9 >= SIGN_MAE_MAX=10）。但每轮冻结哈希三重断言均通过，
`FINAL FROZEN HASH OK` 亦通过 —— 源码级证明 `buildLetters()` / `drawSignature2D()`
与 R71 完全一致，字形不可能被改动。

假设：R88 是 FOV 45→44 的跨视口回归轮，相机视角变化让**整个画面**（含签名区
粒子）发生几何位移；R112 相机 z 10.5→10.4 等后续轮次继续微调投影。
逐像素 MAE 把「全局几何位移」误判为「字形改动」，是 §16.7 第 5 类教训（ROI
错位 / 阈值口径）的新变体。

本脚本全部数值真实测量，不硬编码结论；**不修改、不删除任何原始 FAIL 文件**：
  1. 冻结哈希：主线 / R71 / R140 三方源码级比对
  2. 平移对齐 MAE：dx,dy ∈ [-8,8] 搜索与 R71 基线 ROI 的最小灰度 MAE，
     再在原 RGB 分辨率下复算 RGB MAE（与哨兵同量纲，可与 10.0 直接比较）
  3. 字形掩码 IoU：luma>25 二值化（与 _check.py lit 同阈值），同一偏移下算 IoU
  4. 证伪对照：R71↔R71（同帧）、R36↔R71（同字形不同会话）、
     R70↔R71（**真异字形**书法体）。真改字形必须仍被判 FAIL，否则判据本身无效
  5. 产出 `_r140_sentinel_forensics.json` / `.png`（原始 vs 对齐后拼图）
"""
import io, json, sys
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent
VER = ROOT / "versions"
import _evidence_lib as EV

BOX = (85, 700, 455, 875)          # §16.9 冻结校验哨兵同口径
LIT_T = 25.0                       # 与 _check.py 的 lit = luma > 25 一致
SIGN_MAE_MAX = EV.SIGN_MAE_MAX     # 10.0，出处见 §16.9
RNG = 8


def arr(n):
    return np.asarray(Image.open(VER / ("round-%02d.png" % n)).convert("RGB")
                      .crop(BOX)).astype(np.float32)


def luma(a):
    return 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]


BASE = arr(71)
BMASK = luma(BASE) > LIT_T
H, W = BMASK.shape


def overlap(dx, dy):
    y0, y1 = max(0, -dy), min(H, H - dy)
    x0, x1 = max(0, -dx), min(W, W - dx)
    return (y0, y1, x0, x1) if (y1 > y0 and x1 > x0) else None


def best_align(g):
    """灰度 MAE 搜索最优 (dx,dy)，返回 (gray_mae, dx, dy)。"""
    gl = luma(g)
    best = (1e9, 0, 0)
    for dy in range(-RNG, RNG + 1):
        for dx in range(-RNG, RNG + 1):
            ov = overlap(dx, dy)
            if not ov:
                continue
            y0, y1, x0, x1 = ov
            m = float(np.abs(gl[y0 + dy:y1 + dy, x0 + dx:x1 + dx]
                             - gl[y0:y1, x0:x1]).mean())
            if m < best[0]:
                best = (m, dx, dy)
    return best


def exact(g, dx, dy):
    """原 RGB 分辨率下的 RGB MAE 与字形掩码 IoU。"""
    y0, y1, x0, x1 = overlap(dx, dy)
    b = BASE[y0:y1, x0:x1, :]
    c = g[y0 + dy:y1 + dy, x0 + dx:x1 + dx, :]
    mae = float(np.abs(c - b).mean())
    bm = BMASK[y0:y1, x0:x1]
    cm = luma(c) > LIT_T
    union = float(np.logical_or(bm, cm).sum())
    iou = float(np.logical_and(bm, cm).sum()) / union if union else 0.0
    return round(mae, 4), round(iou, 4)


def aligned_image(n, dx, dy):
    """把第 n 轮 ROI 按最优偏移贴回同一坐标系，供拼图人工回看。"""
    a = np.asarray(Image.open(VER / ("round-%02d.png" % n)).convert("RGB")
                   .crop(BOX))
    y0, y1, x0, x1 = overlap(dx, dy)
    out = np.zeros((H, W, 3), dtype=np.uint8)
    out[y0:y1, x0:x1] = a[y0 + dy:y1 + dy, x0 + dx:x1 + dx]
    return Image.fromarray(out)


# ---- 1) 冻结哈希：源码级证明 ----
h_main = EV.frozen_hash()
h71 = EV.frozen_hash(io.open(VER / "round-71.html", encoding="utf-8").read())
h140 = EV.frozen_hash(io.open(VER / "round-140.html", encoding="utf-8").read())
hash_ok = (h_main == h71 == h140)

# ---- 2/3) 逐轮平移对齐 + IoU ----
rows = []
for n in range(72, 141):
    d = json.load(io.open(ROOT / ("_r%02d_frozen.json" % n), encoding="utf-8"))
    g = arr(n)
    _, dx, dy = best_align(g)
    mae, iou = exact(g, dx, dy)
    raw_fail = d["verdict"].startswith("FAIL")
    if raw_fail:
        corrected = ("GEOMETRY_FALSE_ALARM" if mae < SIGN_MAE_MAX and iou >= 0.80
                     else "NEEDS_MANUAL_REVIEW")
    else:
        corrected = "ORIGINAL_PASS"
    rows.append({
        "round": n, "raw_mae": d["mae_vs_R71"], "raw_verdict": d["verdict"],
        "raw_luma": d["candidate"]["luma"], "raw_hf": d["candidate"]["hf"],
        "best_dx": dx, "best_dy": dy,
        "aligned_rgb_mae": mae, "mask_iou": iou, "corrected": corrected,
    })
    print("R%03d raw=%6.3f %-4s -> align(%+d,%+d) mae=%6.3f iou=%.4f %s" %
          (n, d["mae_vs_R71"], "FAIL" if raw_fail else "PASS", dx, dy, mae, iou,
           corrected), flush=True)

fails = [r for r in rows if r["raw_verdict"].startswith("FAIL")]
proved = [r for r in fails if r["corrected"] == "GEOMETRY_FALSE_ALARM"]
review = [r for r in fails if r["corrected"] == "NEEDS_MANUAL_REVIEW"]

# ---- 4) 证伪对照：真改字形必须仍判 FAIL ----
controls = []
for label, n, note in [
    ("R71 vs R71", 71, "同帧自比（下界基线）"),
    ("R36 vs R71", 36, "同字形 / 不同会话（R36 方块字）"),
    ("R70 vs R71", 70, "真异字形（R70 书法级签名）"),
]:
    g = arr(n)
    _, dx, dy = best_align(g)
    mae, iou = exact(g, dx, dy)
    verdict = ("PASS-同字形" if mae < SIGN_MAE_MAX and iou >= 0.80
               else "FAIL-异字形")
    controls.append({"label": label, "round": n, "note": note,
                     "best_dx": dx, "best_dy": dy,
                     "aligned_rgb_mae": mae, "mask_iou": iou,
                     "verdict": verdict})
    print("CONTROL %-14s align(%+d,%+d) mae=%6.3f iou=%.4f -> %s" %
          (label, dx, dy, mae, iou, verdict), flush=True)

control_ok = (controls[0]["verdict"] == "PASS-同字形"
              and controls[1]["verdict"] == "PASS-同字形"
              and controls[2]["verdict"] == "FAIL-异字形")

# ---- 汇总判定 ----
all_proved = (len(fails) == len(proved)) and hash_ok and control_ok
summary = {
    "method": "平移对齐 MAE + 字形掩码 IoU + 冻结哈希三方源码级比对（全部真实测量）",
    "box": list(BOX), "lit_threshold": LIT_T, "search_range": RNG,
    "sign_mae_max": SIGN_MAE_MAX,
    "frozen_hash": {"main": h_main, "r71": h71, "r140": h140,
                    "all_equal": hash_ok},
    "raw_fail_count": len(fails),
    "geometry_false_alarm_count": len(proved),
    "needs_manual_review": [r["round"] for r in review],
    "aligned_mae_range": [min(r["aligned_rgb_mae"] for r in proved),
                          max(r["aligned_rgb_mae"] for r in proved)] if proved else None,
    "mask_iou_range": [min(r["mask_iou"] for r in proved),
                       max(r["mask_iou"] for r in proved)] if proved else None,
    "controls": controls, "controls_valid": control_ok,
    "verdict": ("PASS: %d 个原始 FAIL 全部证伪为「全局几何位移」误报；"
                "冻结哈希三方一致，真异字形对照仍被正确判 FAIL。字形全程未变。"
                % len(proved)) if all_proved else
               ("FAIL: 证伪未完成（hash_ok=%s control_ok=%s proved=%d/%d），须人工复核"
                % (hash_ok, control_ok, len(proved), len(fails))),
    "integrity": "原始 _rNN_frozen.json 全部未修改 / 未删除，FAIL 永久留痕；本文件为独立校正证据",
}
dump_path = ROOT / "_r140_sentinel_forensics.json"
io.open(dump_path, "w", encoding="utf-8").write(
    json.dumps({"summary": summary, "rounds": rows}, ensure_ascii=False, indent=2))

# ---- 5) 人工回看拼图：R71 / R88 原始 / R88 对齐 / R140 原始 / R140 对齐 ----
r88 = next(r for r in rows if r["round"] == 88)
r140 = next(r for r in rows if r["round"] == 140)
tiles = [
    ("R71 基线", Image.open(VER / "round-71.png").convert("RGB").crop(BOX)),
    ("R88 原始 (FAIL 12.33)", Image.open(VER / "round-88.png").convert("RGB").crop(BOX)),
    ("R88 平移对齐后", aligned_image(88, r88["best_dx"], r88["best_dy"])),
    ("R140 原始 (FAIL 15.12)", Image.open(VER / "round-140.png").convert("RGB").crop(BOX)),
    ("R140 平移对齐后", aligned_image(140, r140["best_dx"], r140["best_dy"])),
]
EV.compare(tiles, ROOT / "_r140_sentinel_forensics.png")

print("\n=== FORENSICS SUMMARY ===", flush=True)
print(json.dumps(summary, ensure_ascii=False, indent=2), flush=True)
print("wrote:", dump_path.name, "/ _r140_sentinel_forensics.png", flush=True)
sys.exit(0 if all_proved else 1)
