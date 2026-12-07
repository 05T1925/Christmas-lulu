# -*- coding: utf-8 -*-
"""R361 导航超时证伪探针（§16.7 / §16.16）。

R361 真跑中断于 `_check.py` 报 `Page.goto: Timeout 30000ms exceeded`（wait_until=load）。
R361 的 patch 仅为 `controls.dampingFactor 0.055 -> 0.058` + 一个 EXT 参数微调，
不可能造成 load 阻塞；主线 10 个 three r128 CDN 是远程资源，load 完成耗时受网络抖动影响。

本探针用与 `_check.py` 同口径的 Playwright / Edge headless 会话，对**同一份当前主线**
（R361 已 patch）连续做 3 次独立 goto 并计时，证伪「内容导致导航超时」。
不写 `复检数据.jsonl`、不产版本快照、不改主线；只写诊断 JSON。
"""
import io
import json
import time
from datetime import datetime, timezone
from pathlib import Path
from statistics import median

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
HTML = ROOT / "pink-particle-tree-3d.html"
REPEATS = 3
TIMEOUT = 45000


def main():
    rows = []
    with sync_playwright() as p:
        for i in range(REPEATS):
            browser = p.chromium.launch(channel="msedge", headless=True)
            page = browser.new_page(viewport={"width": 540, "height": 960})
            t0 = time.perf_counter()
            err = None
            try:
                page.goto("file:///" + str(HTML).replace("\\", "/"),
                          wait_until="load", timeout=TIMEOUT)
                page.wait_for_timeout(6000)
            except Exception as e:
                err = str(e)[:220]
            finally:
                dt = time.perf_counter() - t0
                browser.close()
            rows.append({"attempt": i + 1, "total_seconds": round(dt, 3),
                         "error": err})
    loads = [r["total_seconds"] for r in rows if r["error"] is None]
    over30 = sum(1 for r in rows if r["total_seconds"] > 30)
    ok = len(loads) >= 2 and median(loads) < 15
    j = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "contract": "RULES v2.21 / §16.16 · 运行期导航与卸载期生命周期判据分离",
        "method": "同一份 R361 主线，Edge headless 540x960，wait_until=load，"
                  "timeout=%dms，%d 次独立会话计时（含 6000ms 稳态等待）" % (TIMEOUT, REPEATS),
        "attempts": rows,
        "successful_loads": len(loads),
        "median_total_seconds": round(median(loads), 3) if loads else None,
        "over_30s_count": over30,
        "criteria": "≥2/3 次成功且中位耗时 <15s → 内容可正常加载，R361 超时属瞬时环境抖动",
        "verdict": ("PASS: R361 内容可正常加载（%d/%d 成功，中位 %.3fs），"
                    "原 30s 超时为 CDN 瞬时网络抖动，非 patch / 画面问题；"
                    "按 §16.16 环境抖动与运行期门禁分离，回退到 R360 后原样续跑并加一次超时重试"
                    % (len(loads), REPEATS, median(loads))) if ok else
                   ("INCONCLUSIVE: 多次导航仍失败，须进一步排查 CDN / 浏览器环境，"
                    "不得直接续跑"),
    }
    (ROOT / "_r361_goto_probe.json").write_text(
        json.dumps(j, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(j, ensure_ascii=False, indent=2))
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
