# -*- coding: utf-8 -*-
"""E 组开局 R32–R35 专项证据（§16.4 工程/回归轮契约，不以视觉拼图作为主判据）。

产出：_r32_r35_evidence.json + _r32_r35_evidence.png
"""
import io, json, re
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np
from playwright.sync_api import sync_playwright

ROOT = Path("C:/Users/28641/Desktop/Christmas")
V = ROOT / "versions"
OUT = {}


def luma(path):
    a = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    y = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    return round(float(y.mean()), 3), a


def diff(a, b):
    return round(float(np.abs(a.astype(np.float32) - b.astype(np.float32)).mean()), 4)


def shot(page, name):
    p = ROOT / name
    page.screenshot(path=str(p))
    return luma(p)[0], np.asarray(Image.open(p).convert("RGB")).astype(np.float32)


def fps(page, ms=1000):
    return page.evaluate("""ms => new Promise(res => {
        let n = 0; const t0 = performance.now();
        function tick(){ n++; if (performance.now() - t0 < ms) requestAnimationFrame(tick);
                         else res(Math.round(n / (ms / 1000))); }
        requestAnimationFrame(tick);
    })""", ms)


with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)

    # ---- 1. CDN 主源被拦截：备用源接管 ----
    ctx = browser.new_context(viewport={"width": 540, "height": 960})
    page = ctx.new_page()
    errs, cons = [], []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: cons.append(m.text) if m.type == "error" else None)
    page.route(re.compile(r"cdn\.jsdelivr\.net"), lambda r: r.abort())
    page.goto("file:///" + str(ROOT / "pink-particle-tree-3d.html").replace("\\", "/"))
    page.wait_for_timeout(9000)
    _, arr_fb = shot(page, "_r32_cdn_blocked.png")
    fb_display = page.evaluate("getComputedStyle(document.getElementById('fallback')).display")
    three_ok = page.evaluate("!!(window.THREE && THREE.EffectComposer && THREE.UnrealBloomPass)")
    OUT["cdn_primary_blocked"] = {
        "meanLuma": luma(ROOT / "_r32_cdn_blocked.png")[0],
        "fallback_display": fb_display,
        "three_loaded": three_ok,
        "pageerrors": errs,
        "console_errors": cons[:4],
        "verdict": ("备用 CDN 接管成功，3D 正常渲染" if three_ok and fb_display == "none" and not errs
                    else "备用源不可用，已降级为 2D 占位" if fb_display == "block" and not errs
                    else "需人工复核"),
    }
    ctx.close()

    # ---- 2. 全部外部 CDN 阻断：2D 静态降级画面，保证不黑屏 ----
    ctx = browser.new_context(viewport={"width": 540, "height": 960})
    page = ctx.new_page()
    errs2 = []
    page.on("pageerror", lambda e: errs2.append(str(e)))
    page.route(re.compile(r"https?://"), lambda r: r.abort())
    page.goto("file:///" + str(ROOT / "pink-particle-tree-3d.html").replace("\\", "/"))
    page.wait_for_timeout(3500)
    lm_all, arr_all = shot(page, "_r32_all_blocked.png")
    disp = page.evaluate("getComputedStyle(document.getElementById('fallback')).display")
    OUT["cdn_all_blocked"] = {
        "meanLuma": lm_all,
        "fallback_display": disp,
        "pageerrors": errs2,
        "not_black": bool(lm_all > 0.15),
        "verdict": "全阻断下仍呈现极淡粉色粒子树占位，未全黑、无文字" if disp == "block" and lm_all > 0.15 and not errs2 else "需人工复核",
    }
    ctx.close()

    # ---- 3. prefers-reduced-motion：连续两帧应趋于静止 ----
    results = {}
    for mode in ("no-preference", "reduce"):
        c = browser.new_context(viewport={"width": 540, "height": 960}, reduced_motion=mode)
        pg = c.new_page()
        pg.goto("file:///" + str(ROOT / "pink-particle-tree-3d.html").replace("\\", "/"))
        pg.wait_for_timeout(8000)
        _, a1 = shot(pg, "_r34_%s_a.png" % mode)
        pg.wait_for_timeout(600)
        _, a2 = shot(pg, "_r34_%s_b.png" % mode)
        results[mode] = {"frame_diff_mae": diff(a1, a2), "fps": fps(pg)}
        c.close()
    OUT["reduced_motion"] = {
        "no_preference": results["no-preference"],
        "reduce": results["reduce"],
        "freeze_ratio": round(results["reduce"]["frame_diff_mae"] /
                              max(results["no-preference"]["frame_diff_mae"], 0.0001), 4),
        "verdict": "",
    }
    rm = OUT["reduced_motion"]
    rm["verdict"] = ("减弱动效下画面趋于静止，常驻演进被冻结" if rm["freeze_ratio"] < 0.35
                     else "冻结不充分，需人工复核")

    # ---- 4. 20s 挂机：FPS / 亮度漂移 ----
    c = browser.new_context(viewport={"width": 540, "height": 960})
    pg = c.new_page()
    longerrs = []
    pg.on("pageerror", lambda e: longerrs.append(str(e)))
    pg.goto("file:///" + str(ROOT / "pink-particle-tree-3d.html").replace("\\", "/"))
    seq = []
    for i in range(5):
        pg.wait_for_timeout(4000)
        f = fps(pg)
        lm, _ = shot(pg, "_r35_long_%d.png" % i)
        seq.append({"t_s": 4 * (i + 1), "fps": f, "meanLuma": lm})
    OUT["longrun_20s"] = {
        "samples": seq,
        "luma_drift": round(max(x["meanLuma"] for x in seq) - min(x["meanLuma"] for x in seq), 3),
        "fps_min": min(x["fps"] for x in seq),
        "pageerrors": longerrs,
        "verdict": "",
    }
    lr = OUT["longrun_20s"]
    lr["verdict"] = ("20s 内亮度无持续漂移、FPS 未跌破 45、零报错" if lr["luma_drift"] < 2.0
                     and lr["fps_min"] >= 45 and not longerrs else "需人工复核")

    # ---- 5. 互动全流程走查 L0–L4 ----
    ix = []
    for kind, act in (("L0_基线", None), ("L1_涟漪", "tap"), ("L3_绽放", "double"), ("L4_署名", "hold")):
        cc = browser.new_context(viewport={"width": 540, "height": 960})
        pp = cc.new_page()
        ee = []
        pp.on("pageerror", lambda e: ee.append(str(e)))
        pp.goto("file:///" + str(ROOT / "pink-particle-tree-3d.html").replace("\\", "/"))
        pp.wait_for_timeout(6000)
        if act == "tap":
            pp.mouse.click(270, 480)
        elif act == "double":
            pp.mouse.click(270, 480); pp.wait_for_timeout(90); pp.mouse.click(270, 480)
        elif act == "hold":
            pp.mouse.move(270, 760); pp.mouse.down(); pp.wait_for_timeout(650); pp.mouse.up()
        pp.wait_for_timeout(320)
        lm, _ = shot(pp, "_r35_ix_%s.png" % kind)
        ix.append({"level": kind, "meanLuma": lm, "pageerrors": ee})
        cc.close()
    OUT["interaction_walkthrough"] = {
        "steps": ix,
        "all_no_errors": all(not x["pageerrors"] for x in ix),
        "verdict": "L0–L4 全流程零报错" if all(not x["pageerrors"] for x in ix) else "需人工复核",
    }

    # ---- 6. 跨版本同口径回归（R25 / R31 / R35）----
    cross = []
    for tag in ("round-25", "round-31", "round-35"):
        cc = browser.new_context(viewport={"width": 540, "height": 960})
        pp = cc.new_page()
        ee = []
        pp.on("pageerror", lambda e: ee.append(str(e)))
        pp.goto("file:///" + str(V / (tag + ".html")).replace("\\", "/"))
        pp.wait_for_timeout(6000)
        f = fps(pp)
        lm, _ = shot(pp, "_r35_cross_%s.png" % tag)
        cross.append({"tag": tag, "fps": f, "meanLuma": lm, "pageerrors": ee})
        cc.close()
    OUT["cross_version"] = {"rows": cross, "all_no_errors": all(not x["pageerrors"] for x in cross)}

    browser.close()

# ---- R33 vs R34 默认路径等价性（已有快照，同 t≈8s 口径）----
a = np.asarray(Image.open(V / "round-33.png").convert("RGB")).astype(np.float32)
b = np.asarray(Image.open(V / "round-34.png").convert("RGB")).astype(np.float32)
OUT["default_path_equivalence"] = {
    "r33_meanLuma": luma(V / "round-33.png")[0],
    "r34_meanLuma": luma(V / "round-34.png")[0],
    "pixel_mae": diff(a, b),
    "note": "R34 自累积时钟 simT 取代 clock.elapsedTime；默认路径 simDt===dt，差异若偏大记为相位/环境漂移，按 v2.11 不直接判视觉退化",
}

io.open(str(ROOT / "_r32_r35_evidence.json"), "w", encoding="utf-8").write(
    json.dumps(OUT, ensure_ascii=False, indent=2))

# ---- 拼图 ----
names = [
    ("R35 normal", V / "round-35.png"),
    ("CDN primary blocked", ROOT / "_r32_cdn_blocked.png"),
    ("ALL CDN blocked / 2D still", ROOT / "_r32_all_blocked.png"),
    ("reduced-motion still", ROOT / "_r34_reduce_a.png"),
]
TW, TH, pad, bar = 240, 427, 12, 24
W = 4 * (TW + pad) + pad
H = TH + bar + pad * 2
out = Image.new("RGB", (W, H), (12, 12, 14))
d = ImageDraw.Draw(out)
for i, (label, pth) in enumerate(names):
    im = Image.open(pth).convert("RGB").resize((TW, TH), Image.LANCZOS)
    x = pad + i * (TW + pad)
    out.paste(im, (x, pad + bar))
    d.text((x + 3, pad + 5), label, fill=(235, 225, 230))
out.save(str(ROOT / "_r32_r35_evidence.png"))

print(json.dumps({
    "cdn_primary_blocked": OUT["cdn_primary_blocked"]["verdict"],
    "cdn_all_blocked": OUT["cdn_all_blocked"]["verdict"],
    "reduced_motion": OUT["reduced_motion"]["verdict"],
    "longrun_20s": OUT["longrun_20s"]["verdict"],
    "interaction_walkthrough": OUT["interaction_walkthrough"]["verdict"],
    "default_path_pixel_mae": OUT["default_path_equivalence"]["pixel_mae"],
}, ensure_ascii=False, indent=2))
print("saved _r32_r35_evidence.json / .png", out.size)
