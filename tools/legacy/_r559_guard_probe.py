# -*- coding: utf-8 -*-
"""R559 静态帧守卫 FAIL 的根因证伪探针（§16.7 / §16.20 / §16.18）。

背景：`_r492_static_guard.py` 的 `measures()` 在 ROI y=60..360 内取
`np.argmin(diff(prof))` 作为「全局最大亮度陡降」。R539 起 `raw_bottom` 的
`edge_y` 由 187 漂到 181、`edge_drop` 由 4.11 降到 2.71；R559 判
`raw(2.7431) > base(1.7604)+1.0` 差 0.0173 而 FAIL，执行器按契约主动中止。

待证伪的两个互斥假设：
  H-A（视觉根因回归）：撤销 bottom 渐隐后 y≈187 的真实硬边没有回来，
       即修复被 68 轮参数收敛调坏 → 必须回滚参数，不得放宽判据。
  H-B（判据失效）：物理硬边仍在 y≈187，但逐层收敛让 ROI 内其它位置的
       梯度变大、全局 argmin 选错行，导致测量值偏低 → 应把主判据改为
       「物理硬边窗口 y∈[180,195] 内的局部最大 steep drop」。

方法：对 R519 / R539 / R559 三份快照各派生 base / raw_bottom 两变体，
与守卫完全同口径（browser.close / wait 6000 / 540x960 / ROI x=110..430），
导出完整逐行亮度剖面 prof(y=60..360) 与 diff，另算：
  * global_edge: 全 ROI argmin 的 (y, drop)  —— 现行守卫判据
  * window_edge: y∈[180,195] 窗口内最大 drop 的 (y, drop) —— 物理硬边位置
  * at187: y=187 处的局部 drop
  * top5: 全 ROI 最陡的 5 行，看 argmin 是否被别处抢走

原始 `_r559_static_guard.json` FAIL **不回改、不重算、不抹除**（§16.7）。
产物：`_r559_guard_probe.json`（诊断，不入库）+ `_r559_guard_probe.png`（剖面图）。
"""
import io
import json
from datetime import datetime
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
VER = ROOT / "versions"
WAIT = 6000
ROI_X = (110, 430)
ROI_Y = (60, 360)
WIN = (180, 195)
LUMA_W = np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
RAW_OLD = "float dist = bottom * (1.0 - smoothstep(0.0, uFall, vY));"
RAW_NEW = "float dist = (1.0 - smoothstep(0.0, uFall, vY));  // DIAG undo bottom"


def font(sz):
    for p in ("C:/Windows/Fonts/msyh.ttc", "C:/Windows/Fonts/simhei.ttf"):
        if Path(p).exists():
            return ImageFont.truetype(p, sz)
    return ImageFont.load_default()


def capture(html):
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge", headless=True)
        page = b.new_page(viewport={"width": 540, "height": 960})
        errs = []
        page.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
        page.on("console", lambda m: errs.append("console.error: " + m.text)
                if m.type == "error" else None)
        last = None
        for attempt in range(2):
            try:
                page.goto("file:///" + str(html).replace("\\", "/"), timeout=60000)
                last = None
                break
            except Exception as exc:
                last = exc
                if attempt == 0:
                    page.wait_for_timeout(1200)
        if last is not None:
            b.close()
            raise last
        page.wait_for_timeout(WAIT)
        buf = page.screenshot()
        b.close()
    arr = np.asarray(Image.open(io.BytesIO(buf)).convert("RGB")).astype(np.float32)
    return arr, errs


def profile(arr):
    luma = arr @ LUMA_W
    x0, x1 = ROI_X
    y0, y1 = ROI_Y
    band = luma[y0:y1, x0:x1]
    prof = band.mean(axis=1)
    d = np.diff(prof)                       # d[i] = drop from row i to i+1
    # 全 ROI 最陡 5 行
    order = np.argsort(d)[:5]
    top5 = [{"y": y0 + int(k) + 1, "drop": round(float(-d[k]), 4)}
            for k in order]
    # 全局 argmin（现行守卫口径）
    k = int(np.argmin(d))
    glob = {"y": y0 + k + 1, "drop": round(float(-d[k]), 4)}
    # 物理硬边窗口 y ∈ [180,195]
    wa, wb = WIN
    ia, ib = wa - y0 - 1, wb - y0 - 1
    seg = d[ia:ib]
    kw = int(np.argmin(seg))
    win = {"y": y0 + ia + kw + 1, "drop": round(float(-seg[kw]), 4)}
    # y=187 处局部 drop
    i187 = 187 - y0 - 1
    at187 = round(float(-d[i187]), 4)
    return {
        "prof": [round(float(v), 4) for v in prof],
        "diff": [round(float(v), 4) for v in d],
        "roi_mean": round(float(band.mean()), 4),
        "global_edge": glob, "window_edge": win, "at187_drop": at187,
        "top5": top5,
    }


def one(n, tag, html):
    arr, errs = capture(html)
    r = profile(arr)
    r["errors"] = errs
    print("R%d %-10s global=%.4f@%d  window=%.4f@%d  at187=%.4f  errs=%d" %
          (n, tag, r["global_edge"]["drop"], r["global_edge"]["y"],
           r["window_edge"]["drop"], r["window_edge"]["y"],
           r["at187_drop"], len(errs)), flush=True)
    return r


def main():
    out = {"contract": "§16.7 证伪探针 / R559 静态帧守卫 FAIL",
           "generated_at": datetime.now().isoformat(timespec="seconds"),
           "roi": {"x": list(ROI_X), "y": list(ROI_Y)},
           "physical_hard_edge_window": list(WIN),
           "wait_ms": WAIT, "rounds": {}}
    canvas = Image.new("RGB", (1400, 3 * 260), (10, 10, 12))
    dr = ImageDraw.Draw(canvas)
    f = font(15)
    f2 = font(13)

    for idx, n in enumerate((519, 539, 559)):
        src = VER / ("round-%03d.html" % n)
        assert src.exists(), src
        text = src.read_text(encoding="utf-8")
        assert text.count(RAW_OLD) == 1, "R%d anchor count" % n
        diag = ROOT / ("_diag_r%03d_probe_raw_bottom.html" % n)
        diag.write_text(text.replace(RAW_OLD, RAW_NEW, 1), encoding="utf-8")
        rec = {}
        for tag, html in (("base", src), ("raw_bottom", diag)):
            rec[tag] = one(n, tag, html)
        # 判据对照
        b, rb = rec["base"], rec["raw_bottom"]
        rec["verdict_current"] = (
            "PASS" if (b["global_edge"]["drop"] < 2.4
                       and rb["global_edge"]["drop"] > b["global_edge"]["drop"] + 1.0
                       and 180 <= rb["global_edge"]["y"] <= 195)
            else "FAIL")
        rec["verdict_window"] = (
            "PASS" if (b["window_edge"]["drop"] < 2.4
                       and rb["window_edge"]["drop"] > b["window_edge"]["drop"] + 1.0
                       and 180 <= rb["window_edge"]["y"] <= 195)
            else "FAIL")
        out["rounds"][str(n)] = rec
        print("R%d  current=%s  window=%s" %
              (n, rec["verdict_current"], rec["verdict_window"]), flush=True)

        # 画 diff 剖面（y=60..360 的 -diff，即「陡降幅度」）
        y0 = idx * 260
        dr.text((12, y0 + 6), "R%d  陡降剖面（-diff, y=60..360）｜绿=base 红=raw_bottom｜竖线=物理硬边窗口 180..195"
                % n, font=f, fill=(230, 205, 215))
        for t, col in (("base", (90, 200, 130)), ("raw_bottom", (230, 95, 95))):
            dd = rec[t]["diff"]
            pts = []
            for i, v in enumerate(dd):
                yy = 60 + i
                val = max(0.0, -v)
                px = 40 + i * 4
                py = y0 + 230 - min(val, 6.0) * 30
                pts.append((px, py))
            dr.line(pts, fill=col, width=2)
        for wy in WIN:
            px = 40 + (wy - 60) * 4
            dr.line([(px, y0 + 34), (px, y0 + 234)], fill=(120, 120, 140), width=1)
        dr.text((12, y0 + 238),
                "global: base %.2f@%d / raw %.2f@%d   |   window: base %.2f@%d / raw %.2f@%d   |   at187: base %.2f / raw %.2f" %
                (b["global_edge"]["drop"], b["global_edge"]["y"],
                 rb["global_edge"]["drop"], rb["global_edge"]["y"],
                 b["window_edge"]["drop"], b["window_edge"]["y"],
                 rb["window_edge"]["drop"], rb["window_edge"]["y"],
                 b["at187_drop"], rb["at187_drop"]), font=f2, fill=(160, 155, 165))

    canvas.save(ROOT / "_r559_guard_probe.png")
    (ROOT / "_r559_guard_probe.json").write_text(
        json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")

    # 结论判定
    r559 = out["rounds"]["559"]
    h_b = (r559["verdict_current"] == "FAIL" and r559["verdict_window"] == "PASS"
           and r559["raw_bottom"]["window_edge"]["drop"] > 3.5)
    r519 = out["rounds"]["519"]
    h_b &= (r519["verdict_window"] == "PASS")
    out["falsification"] = {
        "H_A_visual_regression": "硬边未回来 / 修复被调坏",
        "H_B_criterion_failure": "argmin 全 ROI 选错行，物理硬边窗口仍成立",
        "H_B_supported": bool(h_b),
        "conclusion": ("H-B 成立：物理硬边窗口 y∈[180,195] 内 raw_bottom 陡降仍 > 3.5，"
                       "现行全局 argmin 判据在逐层收敛下抢占选错行，属判据失效"
                       if h_b else
                       "未证伪 H-A：须按 §16.7 继续排查，不得放宽判据、不得续跑"),
    }
    (ROOT / "_r559_guard_probe.json").write_text(
        json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n" + out["falsification"]["conclusion"], flush=True)


if __name__ == "__main__":
    main()
