# -*- coding: utf-8 -*-
"""REQ-007 手势演示的独立复检：零报错 + FPS + 三态视觉证据。
不写入 复检数据.jsonl / versions/，避免污染主线 100 轮指标与画廊。
"""
import io, json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path("C:/Users/28641/Desktop/Christmas")
OUT = ROOT / "demo-shots"
OUT.mkdir(exist_ok=True)
URL = "file:///" + str(ROOT / "gesture-gold-tree.html").replace("\\", "/") + "?demo=1"

errs = []
result = {"url": URL, "errors": errs, "states": {}}
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", headless=True)
    pg = b.new_page(viewport={"width": 1280, "height": 800})
    pg.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
    pg.on("console", lambda m: errs.append("console.error: " + m.text) if m.type == "error" else None)
    pg.goto(URL)
    pg.wait_for_timeout(2500)   # 首图必须在自动演示 TREE 段（5.0s）内：v2.8 §2 采样时刻教训

    def shot(tag, desc):
        path = OUT / (tag + ".png")
        pg.screenshot(path=str(path))
        result["states"][tag] = {"desc": desc, "file": str(path.relative_to(ROOT)),
                                 "photos_show": pg.locator("#photos.show").count() > 0,
                                 "status": pg.locator("#statusText").inner_text()}
        print(tag, result["states"][tag])

    shot("tree", "初始：金色圣诞树 + 彩灯装饰球 + MERRY CHRISTMAS")
    fps = pg.evaluate("""() => new Promise(res=>{let n=0;const t0=performance.now();
      function t(){n++;if(performance.now()-t0<1500)requestAnimationFrame(t);else res(Math.round(n/1.5));}
      requestAnimationFrame(t);})""")
    result["fps"] = fps
    pg.locator('.chip[data-g="palm"]').click()
    pg.wait_for_timeout(1600)
    shot("scatter", "张掌：炸裂为闪烁光点星云")
    pg.locator('.chip[data-g="ok"]').click()
    pg.wait_for_timeout(1600)
    shot("photo", "OK：橙框人像/宠物照片弹出")
    pg.locator('.chip[data-g="fist"]').click()
    pg.wait_for_timeout(1600)
    shot("regather", "再次握拳：粒子汇聚重组")
    # 自动演示仍在（手动切换后 auto=false），验证 ?demo=1 重载后的自动循环
    pg2 = b.new_page(viewport={"width": 1280, "height": 800})
    pg2.on("pageerror", lambda e: errs.append("PAGEERROR(auto): " + str(e)))
    pg2.goto(URL)
    pg2.wait_for_timeout(5800)
    result["auto_after_5_8s"] = pg2.locator("#statusText").inner_text()
    result["auto_mode_tag"] = pg2.locator("#modeTag").inner_text()
    pg2.close()
    b.close()

result["ok"] = (not errs) and result.get("fps", 0) >= 45 and result["states"]["photo"]["photos_show"]
print("=== RESULT ===")
print(json.dumps(result, ensure_ascii=False, indent=1))
io.open(str(ROOT / "demo-shots" / "复检结果.json"), "w", encoding="utf-8").write(
    json.dumps(result, ensure_ascii=False, indent=1))
if not result["ok"]:
    sys.exit(1)
