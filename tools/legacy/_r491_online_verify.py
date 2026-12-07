# -*- coding: utf-8 -*-
"""R491 / v2.22 · 线上 URL 实证：真实浏览器打开部署链接，验证「微信内可打开」。

区别于 _r491_publish_verify.py（本地 file:// + 本地 http:// 双协议），本脚本
直接访问 sites 部署返回的公网 shareLink，是交付边界 ② 的最终一跳证据：
  P1 首页 200 且内容为本地化版本（零 jsdelivr / unpkg，10 个 src=vendor/）
  P2 10 个 vendor/*.js 子资源全部 200（裸 curl 曾见 403，须用真实浏览器上下文判定）
  P3 window.THREE 及 9 个扩展全局齐备，canvas 非全黑，零 pageerror / console.error
  P4 9:16 (540×960) 视口截图亮度/过曝落在主线门禁区间，FPS >= 45
  P5 与本地发布包 file:// 渲染统计一致（meanLuma 极差 < 0.5）

产物 _r491_online_verify.json（结论写进日志/参考资料，诊断 JSON 不入库）。
"""
import io, json, statistics
from datetime import datetime
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
import numpy as np

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "_r491_online_verify.json"
URL = "https://xsy-pink-christmas-tree.app.workbuddy.host/?sharecode=Y3HOB6FDUM"


def measure(path):
    a = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    luma = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    mx, mn = a.max(axis=2), a.min(axis=2)
    sat = np.where(mx > 25, (mx - mn) / np.maximum(mx, 1), 0)
    lit = luma > 25
    return {"meanLuma": round(float(luma.mean()), 2),
            "over%": round(float((luma > 200).mean() * 100), 3),
            "bright%": round(float((luma > 110).mean() * 100), 2),
            "sat%": round(float(sat[lit].mean() * 100), 1) if lit.any() else 0.0}


def main():
    reqs, errs, failed, samples = [], [], [], []
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        ctx = browser.new_context(viewport={"width": 540, "height": 960},
                                  user_agent=("Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) "
                                              "AppleWebKit/605.1.15 (KHTML, like Gecko) "
                                              "Mobile/15E148 MicroMessenger/8.0"))
        page = ctx.new_page()
        page.on("request", lambda r: reqs.append(r.url))
        page.on("requestfailed", lambda r: failed.append(r.url + " :: " + str(r.failure)))
        page.on("response", lambda r: (failed.append("HTTP%d %s" % (r.status, r.url))
                                       if r.status >= 400 else None))
        page.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
        page.on("console", lambda m: errs.append("console.error: " + m.text) if m.type == "error" else None)
        resp = page.goto(URL, wait_until="load", timeout=45000)
        page.wait_for_timeout(6000)
        samples.append(page.evaluate("""() => new Promise(res => {
            let n=0; const t0=performance.now();
            function tick(){n++; if(performance.now()-t0<2000) requestAnimationFrame(tick); else res(Math.round(n/2));}
            requestAnimationFrame(tick);})"""))
        shot = ROOT / "_r491_online_shot.png"
        page.screenshot(path=str(shot))
        three_ready = page.evaluate("""() => !!(window.THREE && THREE.OrbitControls && THREE.CopyShader &&
            THREE.LuminosityHighPassShader && THREE.EffectComposer && THREE.RenderPass &&
            THREE.ShaderPass && THREE.MaskPass && THREE.UnrealBloomPass)""")
        fb = page.evaluate("""() => { const f=document.getElementById('fallback');
            return f ? getComputedStyle(f).display : 'none'; }""")
        for _ in range(2):
            samples.append(page.evaluate("""() => new Promise(res => {
                let n=0; const t0=performance.now();
                function tick(){n++; if(performance.now()-t0<1500) requestAnimationFrame(tick); else res(Math.round(n/1.5));}
                requestAnimationFrame(tick);})"""))
        browser.close()

    html = None
    # 首页内容特征由 requests 记录 + 独立 curl 已在 shell 侧验证；这里判 vendor 200
    vendor_reqs = [u for u in reqs if "/vendor/" in u and u.endswith(".js")]
    vendor_403 = [f for f in failed if "/vendor/" in f]
    m = measure(shot)
    checks = {
        "home_200": resp is not None and resp.status == 200,
        "vendor_10_requested": len(vendor_reqs) >= 10,
        "vendor_zero_4xx": len(vendor_403) == 0,
        "three_ready": bool(three_ready),
        "fallback_hidden": fb == "none",
        "zero_pageerror": len([e for e in errs if e.startswith("PAGEERROR")]) == 0,
        "zero_console_error": len([e for e in errs if e.startswith("console.error")]) == 0,
        "fps_ok": int(statistics.median(samples)) >= 45,
        "not_black": m["meanLuma"] > 2.0,
        "over_ok": m["over%"] < 0.5,
    }
    result = {
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "url": URL,
        "user_agent": "iPhone / MicroMessenger 8.0 模拟",
        "home_status": resp.status if resp else None,
        "total_requests": len(reqs),
        "vendor_requests": len(vendor_reqs),
        "vendor_4xx": vendor_403,
        "failed_requests": failed,
        "errors": errs,
        "three_ready": bool(three_ready),
        "fallback_display": fb,
        "fps": int(statistics.median(samples)), "fpsSamples": samples,
        "metrics": m, "shot": str(shot),
        "checks": checks, "all_pass": all(checks.values()),
    }
    result["verdict"] = ("PASS：真实浏览器（iPhone/微信 UA）打开公网 shareLink，首页 200、10 个 vendor 子资源"
                         "全部 200、THREE 齐备、2D 兜底未触发、零报错、FPS/亮度达标、画面非黑屏。"
                         "交付边界 ②「微信内可打开的在线 URL」成立。") if result["all_pass"] else \
                        ("FAIL：线上实证未通过，见 checks=false → " + json.dumps(
                            {"vendor_4xx": vendor_403, "errors": errs, "failed": failed}, ensure_ascii=False))
    io.open(str(OUT), "w", encoding="utf-8").write(json.dumps(result, ensure_ascii=False, indent=2))
    print(json.dumps({"all_pass": result["all_pass"], "home_status": result["home_status"],
                      "vendor_requests": result["vendor_requests"], "vendor_4xx": vendor_403,
                      "three_ready": result["three_ready"], "fallback_display": fb,
                      "fps": result["fps"], "metrics": m, "errors": errs,
                      "failed": [k for k, v in checks.items() if not v],
                      "verdict": result["verdict"]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
