# -*- coding: utf-8 -*-
"""v2.10 §2 趋势证伪：R26–R30 主线 FPS 从 164 掉到 55–65，
必须在「同一时刻、同一环境」复测旧稳定版 round-25，判断是代码退化还是环境级漂移。
诊断产物 _fps_falsify.json 不入库，结论写入 迭代日志.md。
"""
import io, json, statistics
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path("C:/Users/28641/Desktop/Christmas")
TARGETS = [
    ("round-25 (旧稳定版, 历史 FPS 164)", ROOT / "versions" / "round-25.html"),
    ("round-26 (配色校准后)", ROOT / "versions" / "round-26.html"),
    ("round-30 (D 组收口)", ROOT / "versions" / "round-30.html"),
]
EVAL = """() => new Promise(res => {
    let n = 0; const t0 = performance.now();
    function tick(){ n++; if (performance.now() - t0 < 2000) requestAnimationFrame(tick); else res(Math.round(n / 2)); }
    requestAnimationFrame(tick);
})"""

result = {}
with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    for label, path in TARGETS:
        samples = []
        for k in range(2):
            page = browser.new_page(viewport={"width": 540, "height": 960})
            errs = []
            page.on("pageerror", lambda e: errs.append(str(e)))
            page.goto("file:///" + str(path).replace("\\", "/"))
            page.wait_for_timeout(6000)
            samples.append(page.evaluate(EVAL))
            page.close()
        result[label] = {"samples": samples, "median": int(statistics.median(samples)), "errors": errs}
        print("%-38s samples=%s median=%s errors=%s" % (label, samples, result[label]["median"], errs))
    browser.close()

old = result["round-25 (旧稳定版, 历史 FPS 164)"]["median"]
new = result["round-30 (D 组收口)"]["median"]
verdict = ("环境级漂移（旧稳定版同环境也下降，非代码退化）"
           if old < 100 else "疑似真实代码退化，需开插修轮定位")
conclusion = {
    "old_baseline_same_env_fps": old,
    "new_round30_same_env_fps": new,
    "ratio": round(new / max(old, 1), 3),
    "verdict": verdict,
}
result["conclusion"] = conclusion
io.open(str(ROOT / "_fps_falsify.json"), "w", encoding="utf-8").write(
    json.dumps(result, ensure_ascii=False, indent=2))
print("VERDICT:", json.dumps(conclusion, ensure_ascii=False))
