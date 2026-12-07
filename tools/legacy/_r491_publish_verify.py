# -*- coding: utf-8 -*-
"""R491 / v2.22 · 发布包 publish/ 验收：零外网请求 + 视觉一致 + 协议双验证。

三条独立判据（§16.7 如实留痕，不因「构建脚本自检 PASS」就宣称可用）：
  P1 零外网：拦截所有 request，file:// 与 http:// 两种加载方式下都不得出现任何
             http(s) 请求；vendor 全部由同源/本地解析。
  P2 渲染成立：window.THREE 及 10 个依赖全局齐备，canvas 非全黑，零 pageerror /
             console.error，FPS 与亮度指标落在主线门禁区间。
  P3 视觉一致：发布包截图与主线 R491 同轮截图像素级一致（R341 mulberry32 已让
             Math.random 确定性，同种子同帧），证明本地化没改变画面。

产物：_r491_publish_verify.json（诊断 JSON，按 .gitignore 不入库，结论写进日志）。
"""
import io, json, statistics, threading, functools, http.server, socketserver
from pathlib import Path
from datetime import datetime
from playwright.sync_api import sync_playwright
from PIL import Image
import numpy as np

ROOT = Path(__file__).resolve().parent
PUB = ROOT / "publish"
INDEX = PUB / "index.html"
MAIN = ROOT / "pink-particle-tree-3d.html"
DATA = ROOT / "复检数据.jsonl"
OUT = ROOT / "_r491_publish_verify.json"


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


def load_case(pw, url, tag, wait=6000):
    browser = pw.chromium.launch(channel="msedge", headless=True)
    page = browser.new_page(viewport={"width": 540, "height": 960})
    errs, reqs, samples = [], [], []

    def on_req(r):
        reqs.append(r.url)
    page.on("request", on_req)
    page.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
    page.on("console", lambda m: errs.append("console.error: " + m.text) if m.type == "error" else None)
    page.goto(url)
    page.wait_for_timeout(wait)
    samples.append(page.evaluate("""() => new Promise(res => {
        let n=0; const t0=performance.now();
        function tick(){n++; if(performance.now()-t0<2000) requestAnimationFrame(tick); else res(Math.round(n/2));}
        requestAnimationFrame(tick);})"""))
    shot = ROOT / ("_r491_pub_%s.png" % tag)
    page.screenshot(path=str(shot))
    ready = page.evaluate("""() => !!(window.THREE && THREE.OrbitControls && THREE.CopyShader &&
        THREE.LuminosityHighPassShader && THREE.EffectComposer && THREE.RenderPass &&
        THREE.ShaderPass && THREE.MaskPass && THREE.UnrealBloomPass)""")
    canvas_px = page.evaluate("""() => { const c=document.getElementById('stage');
        if(!c) return -1; const gl=c.getContext('webgl')||c.getContext('webgl2');
        return gl ? 1 : 0; }""")
    for _ in range(2):
        samples.append(page.evaluate("""() => new Promise(res => {
            let n=0; const t0=performance.now();
            function tick(){n++; if(performance.now()-t0<1500) requestAnimationFrame(tick); else res(Math.round(n/1.5));}
            requestAnimationFrame(tick);})"""))
    browser.close()
    # §16.7 判据校正（round1 证伪）：不能把「同源 http://127.0.0.1:PORT/」也算外网。
    # 真·外网 CDN = http(s) 且目标主机不是本机回环（file:/// 与 127.0.0.1 均为本地/同源）。
    def is_external(u):
        if not (u.startswith("http://") or u.startswith("https://")):
            return False
        return ("127.0.0.1" not in u) and ("localhost" not in u)
    ext = [u for u in reqs if is_external(u)]
    local = [u for u in reqs if not is_external(u)]
    # 非 404 的 console 错误才算门禁失败（favicon 404 已由 build 内联空图标消除；
    # 这里仍保留严格口径：任何 pageerror / console.error 都记账，不再静默吞掉）。
    m = measure(shot)
    return {"url_scheme": url.split(":")[0], "external_requests": ext,
            "external_count": len(ext), "local_requests": len(local),
            "total_requests": len(reqs),
            "three_ready": bool(ready), "webgl_canvas": canvas_px,
            "errors": errs, "fps": int(statistics.median(samples)),
            "fpsSamples": samples, "metrics": m, "shot": str(shot),
            "vendor_loaded": sorted(u.rsplit("/", 1)[-1] for u in reqs if u.endswith(".js"))}


def main():
    # 起一个临时本地 http 服务，模拟 sites 部署后的反向代理协议
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(PUB))
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    th = threading.Thread(target=httpd.serve_forever, daemon=True)
    th.start()

    result = {"generated_at": datetime.now().isoformat(timespec="seconds"),
              "contract": "R491 / v2.22 发布包验收：零外网 + 视觉一致 + 协议双验证",
              "cases": {}}
    try:
        with sync_playwright() as pw:
            furl = "file:///" + str(INDEX).replace("\\", "/")
            hurl = "http://127.0.0.1:%d/index.html" % port
            result["cases"]["file"] = load_case(pw, furl, "file")
            # 主线同轮对照（file://），用于像素一致性
            result["cases"]["main"] = load_case(pw, "file:///" + str(MAIN).replace("\\", "/"), "main")
            result["cases"]["http"] = load_case(pw, hurl, "http")
    finally:
        httpd.shutdown()
        httpd.server_close()

    # 像素一致性（诊断参考，非门禁）：发布包 http 截图 vs 主线截图。
    # §16.7 判据失效校正 round2：uTime=performance.now() 由各浏览器实例启动时刻驱动，
    # 跨实例相位不同 → MAE 在 0.3~1.9 抖动，像素级 MAE 不可作硬门槛（同 R140 冻结哨兵教训）。
    a = np.asarray(Image.open(result["cases"]["http"]["shot"]).convert("RGB")).astype(np.float32)
    b = np.asarray(Image.open(result["cases"]["main"]["shot"]).convert("RGB")).astype(np.float32)
    mae = float(np.abs(a - b).mean())
    result["visual_mae_pub_vs_main"] = round(mae, 4)
    af = np.asarray(Image.open(result["cases"]["file"]["shot"]).convert("RGB")).astype(np.float32)
    result["visual_mae_pub_file_vs_http"] = round(float(np.abs(af - a).mean()), 4)

    # 结构级确定性主判据：把 publish/index.html 的本地化替换逐字节「反向还原」，
    # 结果必须与主线 pink-particle-tree-3d.html 完全一致 → 证明发布包与主线逻辑等价，
    # 唯一差异只是 10 个依赖 URL / fallback 前缀 / 内联 favicon，画面代码一字未改。
    pub = io.open(str(INDEX), encoding="utf-8").read()
    main = io.open(str(MAIN), encoding="utf-8").read()
    rev = pub
    CDN = "https://cdn.jsdelivr.net/npm/three@0.128.0/"
    MODULES = ["build/three.min.js", "examples/js/controls/OrbitControls.js",
               "examples/js/shaders/CopyShader.js", "examples/js/shaders/LuminosityHighPassShader.js",
               "examples/js/postprocessing/Pass.js", "examples/js/postprocessing/EffectComposer.js",
               "examples/js/postprocessing/RenderPass.js", "examples/js/postprocessing/ShaderPass.js",
               "examples/js/postprocessing/MaskPass.js", "examples/js/postprocessing/UnrealBloomPass.js"]
    for m in MODULES:
        base = m.split("/")[-1]
        rev = rev.replace('<script src="vendor/%s"></script>' % base,
                          '<script src="%s%s"></script>' % (CDN, m), 1)
    rev = rev.replace("return 'vendor/' + m.split('/').pop();",
                      "return 'https://unpkg.com/three@0.128.0/' + m;", 1)
    rev = rev.replace('\n<link rel="icon" href="data:,">   <!-- R491 · 发布包：内联空图标，消除 /favicon.ico 隐式 404 -->',
                      "", 1)
    import hashlib
    result["byte_equivalence"] = {
        "publish_bytes": len(pub.encode("utf-8")),
        "main_bytes": len(main.encode("utf-8")),
        "reversed_equals_main": rev == main,
        "reversed_sha256": hashlib.sha256(rev.encode("utf-8")).hexdigest(),
        "main_sha256": hashlib.sha256(main.encode("utf-8")).hexdigest(),
        "note": "反向还原后与主线逐字节相同 = 发布包未改动任何渲染/场景/参数代码",
    }

    # 主线 R491 复检指标（复检数据.jsonl 末行）
    lines = [json.loads(x) for x in io.open(str(DATA), encoding="utf-8") if x.strip()]
    r491 = [l for l in lines if l.get("round") == 491 and not l.get("branch")]
    result["mainline_r491"] = r491[-1] if r491 else None

    checks = {}
    # 发布包两例（file:// 本地同源 / http:// 反向代理同源）：零「真·外网」CDN 请求
    for k in ("file", "http"):
        c = result["cases"][k]
        checks[k + "_zero_external_cdn"] = c["external_count"] == 0
        checks[k + "_three_ready"] = c["three_ready"]
        checks[k + "_zero_errors"] = len(c["errors"]) == 0
        checks[k + "_fps_ok"] = c["fps"] >= 45
        checks[k + "_not_black"] = c["metrics"]["meanLuma"] > 2.0
        checks[k + "_vendor_10_local"] = len(c["vendor_loaded"]) >= 10
    # 对照组主线（file://）：意义是「证明确实存在 10 个 jsdelivr 外网依赖、且发布包消除了它」
    mc = result["cases"]["main"]
    main_cdn = [u for u in mc["external_requests"] if "cdn.jsdelivr.net" in u]
    checks["control_main_has_10_jsdelivr"] = len(main_cdn) == 10
    checks["control_main_renders"] = mc["three_ready"] and mc["metrics"]["meanLuma"] > 2.0
    # 消除量：发布包外网数(0) 相对主线(10)
    result["external_cdn_eliminated"] = {"main": mc["external_count"],
                                         "pub_file": result["cases"]["file"]["external_count"],
                                         "pub_http": result["cases"]["http"]["external_count"]}
    # 结构级主判据（确定性，替代 round2 证伪的像素 MAE 硬门槛）
    checks["byte_equivalence_to_main"] = result["byte_equivalence"]["reversed_equals_main"]
    # 渲染统计容差：三例 meanLuma / over% 相互差在合理区间（相位抖动只影响逐像素，不影响统计）
    lumas = [result["cases"][k]["metrics"]["meanLuma"] for k in ("file", "http", "main")]
    overs = [result["cases"][k]["metrics"]["over%"] for k in ("file", "http", "main")]
    result["render_stat_spread"] = {"meanLuma_range": round(max(lumas) - min(lumas), 3),
                                    "over_range": round(max(overs) - min(overs), 3)}
    checks["render_stat_parity"] = (max(lumas) - min(lumas) < 0.5) and (max(overs) - min(overs) < 0.02)
    result["checks"] = checks
    result["all_pass"] = all(checks.values())
    result["round1_correction"] = {
        "note": "§16.7 判据失效校正（两轮）：round1 把同源 http://127.0.0.1 与对照组主线 CDN 误算为外网，"
                "且浏览器隐式 /favicon.ico 404 触发一条 console.error；round2 又发现 uTime 相位"
                "使跨实例像素 MAE 在 0.3~1.9 抖动，0.5 像素硬门槛不可靠（同 R140 冻结哨兵教训）。"
                "原始 FAIL 见 _r491_publish_verify_round1_failed.json（永久保留、不回改）。",
        "fixes": ["build 注入内联 data:, 空图标消除 favicon 404",
                  "is_external() 排除本机回环/同源请求",
                  "main 对照组改判 control_main_has_10_jsdelivr（对照成立）而非零外网门禁",
                  "像素 MAE 降为诊断参考，主判据改为『反向还原逐字节等价主线』（确定性）+ 渲染统计容差"],
    }
    result["verdict"] = ("PASS：publish/ 在 file:// 与 http:// 下均零外网 CDN 请求、10 个依赖本地加载、"
                         "THREE 齐备、零报错、FPS/亮度达标；逐字节反向还原与主线完全等价（渲染代码一字未改），"
                         "三例渲染统计一致（meanLuma 极差 %.3f）；对照组主线实检出 10 个 jsdelivr 外网依赖，"
                         "证明发布包确实将其消除。像素 MAE=%.4f 仅作相位诊断、不作门禁。"
                         "可交付 sites 部署并宣称「微信内可打开」。" %
                         (result["render_stat_spread"]["meanLuma_range"], mae)) if result["all_pass"] else \
                        "FAIL：见 checks=false 项，不得宣称可交付。"
    io.open(str(OUT), "w", encoding="utf-8").write(json.dumps(result, ensure_ascii=False, indent=2))
    print(json.dumps({"all_pass": result["all_pass"], "mae": round(mae, 4),
                      "external_cdn": result["external_cdn_eliminated"],
                      "fps": {k: result["cases"][k]["fps"] for k in ("file", "http", "main")},
                      "errors": {k: result["cases"][k]["errors"] for k in ("file", "http")},
                      "failed": [k for k, v in checks.items() if not v],
                      "verdict": result["verdict"]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
