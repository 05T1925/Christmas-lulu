# -*- coding: utf-8 -*-
"""R342 · D99 生命周期修复回归验证（§16.7 证伪 / §16.15 源码复用闭环）。

背景：R341 确定性对照实验首版用 `page.close()` 主动触发卸载期 `pagehide`，
实证主线历史遗留缺陷 "composer.dispose is not a function"
（three r128 的 EffectComposer 没有 dispose 方法）。R342 按 D99
`boo-mas/src/main.js` 生命周期方向改为按 r128 实际结构释放 renderTarget1/2，
并保留新版 dispose 的兼容分支。

本脚本用**同一条主动关闭路径**复验，形成闭环：
  A' 组 `versions/round-341.html`（修复前）→ 期望复现 dispose 报错；
  B' 组 `versions/round-342.html`（修复后）→ 期望零 pageerror；
另跑一组 browser.close() 口径作对照，证明运行期门禁与卸载期缺陷是两条独立路径。

不写 `复检数据.jsonl`、不产版本快照、不改主线；只写诊断 JSON。
"""
import io
import json
from datetime import datetime, timezone
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
A_HTML = ROOT / "versions" / "round-341.html"
B_HTML = ROOT / "versions" / "round-342.html"
WAIT = 3000


def probe(html, close_mode):
    """close_mode='page' 主动 page.close() 触发 pagehide；'browser' 与 _check.py 同口径。"""
    errs = []
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 540, "height": 960})
        page.on("pageerror", lambda e, box=errs: box.append("PAGEERROR: " + str(e)))
        page.on("console", lambda m, box=errs: box.append("console.error: " + m.text)
                if m.type == "error" else None)
        page.goto("file:///" + str(html).replace("\\", "/"))
        page.wait_for_timeout(WAIT)
        if close_mode == "page":
            page.close()          # 主动触发卸载期 pagehide / unload
        browser.close()
    return list(errs)


def main():
    assert A_HTML.exists() and B_HTML.exists(), "R341/R342 snapshots missing"
    a_page = probe(A_HTML, "page")
    b_page = probe(B_HTML, "page")
    a_browser = probe(A_HTML, "browser")
    b_browser = probe(B_HTML, "browser")

    def has_dispose(errs):
        return any("composer.dispose" in e or "dispose is not a function" in e for e in errs)

    j = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "contract": "RULES v2.21 / §16.15 · D99 boo-mas/src/main.js 生命周期",
        "method": "Edge headless 540x960；page.close() 主动触发卸载期 pagehide，"
                  "browser.close() 为 _check.py 运行期门禁同口径对照",
        "A_R341_before_fix": {
            "page_close_errors": a_page, "browser_close_errors": a_browser,
            "page_close_has_dispose_defect": has_dispose(a_page)},
        "B_R342_after_fix": {
            "page_close_errors": b_page, "browser_close_errors": b_browser,
            "page_close_has_dispose_defect": has_dispose(b_page)},
        "criteria": "A' 复现 composer.dispose 缺陷；B' page.close() 与 browser.close() 均零报错",
    }
    ok = (has_dispose(a_page) and not b_page and not b_browser and not a_browser)
    j["verdict"] = ("PASS: R341 卸载期复现 dispose 缺陷，R342 修复后 page.close() 零报错，"
                    "browser.close() 运行期门禁两版均零报错；缺陷与门禁为两条独立路径") if ok else \
                   ("INCONCLUSIVE: 须按 §16.7 复核关闭路径 / 缺陷复现条件；"
                    "A_page=%s B_page=%s A_browser=%s B_browser=%s" %
                    (a_page, b_page, a_browser, b_browser))
    (ROOT / "_r342_dispose_regression.json").write_text(
        json.dumps(j, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(j, ensure_ascii=False, indent=2))
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
