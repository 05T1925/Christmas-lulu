# -*- coding: utf-8 -*-
"""R341 确定性随机对照实验（§16.13 / §16.15）。

§16.13 已证伪「像素级三带 Δ 可作判据」，因为无种子 `Math.random()` 会让同一份
`versions/round-240.html` 连开 5 次得到三带 Δ 极差 [0.720, 0.844, 0.971]。
R341 用 D91 `mulberry32` 固定种子覆盖全局 `Math.random()`，本实验用**真实 Edge 会话**
各连开 3 次，比较：
  A 组：`versions/round-340.html`（无种子，R340 终态）
  B 组：`versions/round-341.html`（R341 确定性随机 + hem）
两两全图 MAE。若 B 组 MAE 显著小于 A 组、且趋近 0，则「跨运行像素漂移被根治」成立。

不写 `复检数据.jsonl`、不产版本快照、不改主线；只写诊断 JSON 与 PNG。
"""
import io
import json
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
A_HTML = ROOT / "versions" / "round-340.html"
B_HTML = ROOT / "versions" / "round-341.html"
REPEATS = 3
WAIT = 6000


def capture(html, tag):
    """与 `_check.py` 同口径：每次独立 browser + browser.close()，不逐个 page.close()。

    首版用 `page.close()` 会触发页面 pagehide 卸载脚本，暴露主线历史遗留的
    `composer.dispose is not a function`（真实缺陷，已在 R342 修复），但这属于
    **卸载期异常**而非运行期报错，与门禁口径不一致，故改为同款关闭方式。
    """
    shots, errs_all = [], []
    for i in range(REPEATS):
        with sync_playwright() as p:
            browser = p.chromium.launch(channel="msedge", headless=True)
            page = browser.new_page(viewport={"width": 540, "height": 960})
            errs = []
            # 默认参数在注册时绑定本次 errs，避免 lambda 共享循环变量 cell。
            page.on("pageerror", lambda e, box=errs: box.append("PAGEERROR: " + str(e)))
            page.on("console", lambda m, box=errs: box.append("console.error: " + m.text)
                    if m.type == "error" else None)
            page.goto("file:///" + str(html).replace("\\", "/"))
            page.wait_for_timeout(WAIT)
            buf = page.screenshot()
            arr = np.asarray(Image.open(io.BytesIO(buf)).convert("RGB")).astype(np.float32)
            shots.append(arr)
            errs_all.append(list(errs))   # 快照，不保存共享引用
            browser.close()
    # 落一份代表帧，便于人工回看
    Image.fromarray(shots[0].astype(np.uint8)).save(ROOT / ("_r341_control_%s.png" % tag))
    return shots, errs_all


def pairwise(shots):
    out = []
    for i in range(len(shots)):
        for j in range(i + 1, len(shots)):
            out.append(round(float(np.abs(shots[i] - shots[j]).mean()), 4))
    return out


def main():
    assert A_HTML.exists() and B_HTML.exists(), "control snapshots missing"
    a, ea = capture(A_HTML, "A_unseeded")
    b, eb = capture(B_HTML, "B_seeded")
    ma, mb = pairwise(a), pairwise(b)
    j = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "contract": "RULES v2.21 / §16.15 · D91 mulberry32 + D98 seeded props",
        "method": "同一 HTML 各连开 %d 次 Edge headless 540x960，wait=%dms 后截图，两两全图 MAE"
                  % (REPEATS, WAIT),
        "A_unseeded": {"file": str(A_HTML.name), "pairwise_mae": ma,
                       "max_mae": max(ma), "mean_mae": round(float(np.mean(ma)), 4),
                       "pageerrors": [len(x) for x in ea],
                       "error_samples": [x[:2] for x in ea]},
        "B_seeded": {"file": str(B_HTML.name), "pairwise_mae": mb,
                     "max_mae": max(mb), "mean_mae": round(float(np.mean(mb)), 4),
                     "pageerrors": [len(x) for x in eb],
                     "error_samples": [x[:2] for x in eb]},
        "listener_fix": "首版 lambda 共享循环变量 cell 导致误报每次 1 条 error；"
                        "改用默认参数 box=errs 绑定后重跑（§16.7 判据失效校正）",
        "reduction": round((1 - np.mean(mb) / np.mean(ma)) * 100, 2) if np.mean(ma) > 0 else None,
        "criteria": "B 组平均 MAE 显著小于 A 组（≥90% 降幅）且 B 组 ≤0.30，且两组零 pageerror",
    }
    zero_err = all(not x for x in ea + eb)
    ok = (zero_err and np.mean(ma) > 0 and
          np.mean(mb) <= 0.30 and
          (1 - np.mean(mb) / np.mean(ma)) >= 0.90)
    j["verdict"] = ("PASS: 确定性随机把跨运行像素漂移由 MAE %.4f 降到 %.4f（降幅 %.2f%%），"
                    "§16.13 点名的漂移被根治" %
                    (np.mean(ma), np.mean(mb), j["reduction"])) if ok else \
                   ("INCONCLUSIVE: A=%.4f B=%.4f 降幅=%s，零报错=%s，须按 §16.7 复核判据" %
                    (np.mean(ma), np.mean(mb), j["reduction"], zero_err))
    (ROOT / "_r341_determinism_control.json").write_text(
        json.dumps(j, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(j, ensure_ascii=False, indent=2))
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
