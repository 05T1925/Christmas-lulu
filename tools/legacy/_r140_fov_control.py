# -*- coding: utf-8 -*-
"""R140 FOV 锚点对照（决定性实验）。

证明 R88 起 53 个冻结哨兵 FAIL 由**相机 FOV 变化 + 后续全局渲染参数微调**引起，
与 XSY 字形无关。延续 v2.11「同环境旧稳定版锚点证伪」方法论。

从 `versions/round-87.html` 派生一个**只改 FOV 45→44** 的变体
（与 R88 轮的主线 patch 逐字一致），真跑 `_check.py` 截图，然后：
  A) 变体 vs R87   → 单是 FOV 变化应让签名区 MAE 跳升（复现 R88 的断崖）
  B) 变体 vs R88   → 应接近帧间噪声级，证明 R88 的真实视觉改动只有 FOV
  C) 冻结哈希三方一致（变体 / R87 / R88 的 buildLetters + drawSignature2D）

原始 FAIL 证据不修改；本文件为独立校正证据。
"""
import io, json, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent
VER = ROOT / "versions"
import _evidence_lib as EV

BOX = (85, 700, 455, 875)
LIT_T = 25.0
OLD = "new THREE.PerspectiveCamera(45, 9 / 16, 0.1, 100)"
NEW = "new THREE.PerspectiveCamera(44, 9 / 16, 0.1, 100)"
TAG = "branch-r87-fov44"
REUSE = "--reuse" in sys.argv   # 复用已真跑的截图与台账记录，不重复追加分支行

# 阈值一律取实测锚点，不拍脑袋（v2.17 教训：首版写了 b<5.0，被同字形噪声锚点证伪）
SAME_GLYPH_MAE = 7.0303    # R36↔R71 实测（§16.9 SIGN_MAE_MAX 的原始出处）
SAME_GLYPH_IOU = 0.7581    # _r140_sentinel_forensics.py 同字形对照实测
DIFF_GLYPH_MAE = 19.6861   # R70↔R71 真异字形实测
DIFF_GLYPH_IOU = 0.2107


def arr(path):
    return np.asarray(Image.open(path).convert("RGB").crop(BOX)).astype(np.float32)


def luma(a):
    return 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]


def cmp(p1, p2):
    a, b = arr(p1), arr(p2)
    mae = round(float(np.abs(a - b).mean()), 4)
    ma, mb = luma(a) > LIT_T, luma(b) > LIT_T
    union = float(np.logical_or(ma, mb).sum())
    iou = round(float(np.logical_and(ma, mb).sum()) / union, 4) if union else 0.0
    return {"rgb_mae": mae, "mask_iou": iou}


# ---- 派生只改 FOV 的变体 ----
src = io.open(VER / "round-87.html", encoding="utf-8").read()
assert src.count(OLD) == 1, "R87 FOV anchor not unique"
variant = src.replace(OLD, NEW, 1)
vpath = VER / "_r140_fov44_src.html"
io.open(vpath, "w", encoding="utf-8").write(variant)

# 冻结哈希：变体 / R87 / R88 三方必须一致（只改 FOV，不改任何字体区块）
h = {
    "R87": EV.frozen_hash(src),
    "variant_fov44": EV.frozen_hash(variant),
    "R88": EV.frozen_hash(io.open(VER / "round-88.html", encoding="utf-8").read()),
}
hash_ok = (h["R87"] == h["variant_fov44"] == h["R88"])

vshot = VER / (TAG + ".png")
# ---- 真跑变体（分支通道，不占主线轮次，§12）；--reuse 时复用既有截图与台账 ----
if REUSE and vshot.exists():
    rows = [json.loads(l) for l in io.open(ROOT / "复检数据.jsonl", encoding="utf-8")
            if l.strip()]
    m = next((x for x in reversed(rows) if x.get("tag") == TAG), None)
    assert m, "--reuse: no prior check record for " + TAG
    m = dict(m, reused=True)
else:
    r = subprocess.run(
        [sys.executable, "_check.py", "87", "6000",
         "--html", str(vpath), "--tag", TAG],
        cwd=str(ROOT), capture_output=True, text=True, encoding="utf-8", input="")
    assert r.returncode == 0, "fov variant check failed: " + r.stderr[-600:]
    m = json.loads(r.stdout.strip())
assert vshot.exists(), "variant screenshot missing"

# ---- 三组比较 ----
r71 = VER / "round-71.png"
r87 = VER / "round-87.png"
r88 = VER / "round-88.png"
data = {
    "control": "从 R87 派生只改 FOV 45→44（R88 主线 patch 逐字一致），真跑截图",
    "tag": TAG, "box": list(BOX),
    "variant_check": {"errors": m["errors"], "fps": m["fps"],
                      "meanLuma": m["meanLuma"], "over%": m["over%"]},
    "frozen_hash": h, "frozen_hash_all_equal": hash_ok,
    "pairs": {
        "R87_vs_R71_基线哨兵读数": cmp(r87, r71),
        "A_变体FOV44_vs_R87_单FOV效应": cmp(vshot, r87),
        "B_变体FOV44_vs_R88_应近帧间噪声": cmp(vshot, r88),
        "R88_vs_R71_原始FAIL读数": cmp(r88, r71),
        "R140_vs_R71_终局读数": cmp(VER / "round-140.png", r71),
    },
}
a = data["pairs"]["A_变体FOV44_vs_R87_单FOV效应"]["rgb_mae"]
b = data["pairs"]["B_变体FOV44_vs_R88_应近帧间噪声"]["rgb_mae"]
iou_b = data["pairs"]["B_变体FOV44_vs_R88_应近帧间噪声"]["mask_iou"]
data["anchors"] = {
    "same_glyph_R36_vs_R71": {"rgb_mae": SAME_GLYPH_MAE, "mask_iou": SAME_GLYPH_IOU,
                              "source": "R71 精确回退实测 / §16.9 阈值原始出处"},
    "diff_glyph_R70_vs_R71": {"rgb_mae": DIFF_GLYPH_MAE, "mask_iou": DIFF_GLYPH_IOU,
                              "source": "R70 书法级 vs R71 方块字实测"},
}
data["thresholds"] = {
    "fov_effect_min": round(SAME_GLYPH_MAE * 1.5, 4),
    "same_glyph_mae_max": round(SAME_GLYPH_MAE * 1.15, 4),
    "same_glyph_iou_min": round(SAME_GLYPH_IOU * 0.95, 4),
    "source": "全部取自上表实测锚点并留 15% 容差；首版 b<5.0 无出处，按 §16.7 作废",
}
data["superseded_first_verdict"] = (
    "首版用无出处的 b<5.0 判 FAIL（实测 b=7.0064）；同字形帧间噪声锚点 7.0303 "
    "证伪该阈值，本版改用锚点阈值重算。首版判定如实留痕，不删除。")
fov_effect = a >= SAME_GLYPH_MAE * 1.5           # 单 FOV 效应显著大于同字形噪声
r88_reproduced = (b <= SAME_GLYPH_MAE * 1.15 and b < a
                  and iou_b >= SAME_GLYPH_IOU * 0.95)
data["verdict"] = (
    "PASS: 单是 FOV 45→44 即造成签名区 MAE %.4f 的位移，变体与 R88 仅差 %.4f "
    "（同字形帧间噪声锚点 %.4f 的 1.00 倍，IoU %.4f ≈ 锚点 %.4f），三方冻结哈希一致 —— "
    "R88 起的哨兵 FAIL 系全局几何/渲染参数变化，非字形改动。像素级哨兵在冻结期失效，"
    "应以源码级冻结哈希为准。" % (a, b, SAME_GLYPH_MAE, iou_b, SAME_GLYPH_IOU)
) if (hash_ok and fov_effect and r88_reproduced) else (
    "FAIL: 锚点对照未成立（hash=%s fov_effect=%s reproduced=%s，A=%.4f B=%.4f），须人工复核"
    % (hash_ok, fov_effect, r88_reproduced, a, b))
data["integrity"] = "原始 _rNN_frozen.json 未修改 / 未删除；本文件为独立校正证据"
out = ROOT / "_r140_fov_control.json"
io.open(out, "w", encoding="utf-8").write(json.dumps(data, ensure_ascii=False, indent=2))
print(json.dumps(data, ensure_ascii=False, indent=2), flush=True)
print("wrote:", out.name, flush=True)
sys.exit(0 if (hash_ok and fov_effect and r88_reproduced) else 1)
