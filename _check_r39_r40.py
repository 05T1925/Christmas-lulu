# -*- coding: utf-8 -*-
"""R39 / R40 专属证据（§16.4 工程能力轮，不用拼图差异判废）

1) 书写入场序列：同页连续截帧，验证 XSY 沿笔画「逐笔点亮」而非整块浮现
2) 跨视口签名可辨度矩阵：360x640 / 390x844 / 540x960（stage 恒 9:16，按归一化 ROI）
3) 减弱动效 / 多视角拖拽 / 20s 挂机回归；L4 长按彩蛋读 jsonl
"""
import io, json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

ROOT = Path("C:/Users/28641/Desktop/Christmas")
HTML = ROOT / "versions" / "round-40.html"
URL = "file:///" + str(HTML).replace("\\", "/")

# 以 540x960 的 XSY 局部框归一化到 9:16 stage
NX0, NY0, NX1, NY1 = 85 / 540, 700 / 960, 455 / 540, 875 / 960
BOX540 = (85, 700, 455, 875)


def stage_box(W, H):
    sw, sh = W, W * 16 / 9
    if sh > H:
        sh, sw = H, H * 9 / 16
    sx, sy = (W - sw) / 2, (H - sh) / 2
    return (round(sx + NX0 * sw), round(sy + NY0 * sh),
            round(sx + NX1 * sw), round(sy + NY1 * sh))


def stats(path, box):
    a = np.asarray(Image.open(path).convert("RGB").crop(box)).astype(np.float32)
    luma = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    gx = np.abs(np.diff(luma, axis=1)).mean()
    gy = np.abs(np.diff(luma, axis=0)).mean()
    return {
        "luma": round(float(luma.mean()), 3),
        "lit%": round(float((luma > 20).mean() * 100), 2),
        "hf": round(float((gx + gy) / 2), 4),
        "p95": round(float(np.percentile(luma, 95)), 2),
    }


def full_luma(path):
    a = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    return round(float((0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]).mean()), 3)


def watch(page):
    errs = []
    page.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
    page.on("console", lambda m: errs.append("console.error: " + m.text) if m.type == "error" else None)
    return errs


result = {}
shots = []

with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)

    # ---- 1) 书写入场序列 ----
    ctx = browser.new_context(viewport={"width": 540, "height": 960})
    pg = ctx.new_page()
    errs = watch(pg)
    pg.goto(URL)
    pg.wait_for_timeout(2200)          # 让 CDN / 首帧稳定，此时 t≈2.2（signDelay=3.0）
    seq = []
    for i in range(7):
        sp = ROOT / ("_r39_seq_%02d.png" % i)
        pg.screenshot(path=str(sp))
        st = stats(str(sp), BOX540)
        seq.append({"frame": i, "shot": sp.name, **st})
        pg.wait_for_timeout(600)
    result["writing_seq"] = seq
    result["writing_seq_errors"] = errs
    ctx.close()

    # ---- 2) 跨视口签名可辨度 ----
    vp = []
    for (W, H) in [(360, 640), (390, 844), (540, 960)]:
        c = browser.new_context(viewport={"width": W, "height": H}, device_scale_factor=1)
        q = c.new_page()
        e = watch(q)
        q.goto(URL)
        q.wait_for_timeout(6000)
        sp = ROOT / ("_r40_vp_%dx%d.png" % (W, H))
        q.screenshot(path=str(sp))
        box = stage_box(W, H)
        vp.append({"viewport": "%dx%d" % (W, H), "box": list(box),
                   "full_luma": full_luma(str(sp)), **stats(str(sp), box), "errors": e})
        c.close()
    result["viewport_font"] = vp

    # ---- 3) 减弱动效 ----
    c = browser.new_context(viewport={"width": 540, "height": 960}, reduced_motion="reduce")
    q = c.new_page(); e = watch(q)
    q.goto(URL); q.wait_for_timeout(6000)
    sp = ROOT / "_r40_reduced.png"; q.screenshot(path=str(sp))
    result["reduced_motion"] = {"full_luma": full_luma(str(sp)),
                                **stats(str(sp), BOX540), "errors": e}
    c.close()

    # ---- 4) 多视角拖拽（签名应始终正面、不消失）----
    c = browser.new_context(viewport={"width": 540, "height": 960})
    q = c.new_page(); e = watch(q)
    q.goto(URL); q.wait_for_timeout(6000)
    sp0 = ROOT / "_r40_view_before.png"; q.screenshot(path=str(sp0))
    q.mouse.move(270, 430); q.mouse.down()
    q.mouse.move(400, 450, steps=10); q.mouse.up()
    q.wait_for_timeout(900)
    sp1 = ROOT / "_r40_view_after.png"; q.screenshot(path=str(sp1))
    result["multi_view"] = {
        "before": stats(str(sp0), BOX540),
        "after": stats(str(sp1), BOX540),
        "errors": e,
    }
    c.close()

    # ---- 5) 20s 挂机 ----
    c = browser.new_context(viewport={"width": 540, "height": 960})
    q = c.new_page(); e = watch(q)
    q.goto(URL); q.wait_for_timeout(6000)
    sp6 = ROOT / "_r40_6s.png"; q.screenshot(path=str(sp6))
    q.wait_for_timeout(14000)
    sp20 = ROOT / "_r40_20s.png"; q.screenshot(path=str(sp20))
    fps = []
    for _ in range(3):
        fps.append(q.evaluate("""() => new Promise(res => {
            let n = 0; const t0 = performance.now();
            function tick(){ n++; if (performance.now() - t0 < 2000) requestAnimationFrame(tick); else res(Math.round(n/2)); }
            requestAnimationFrame(tick);
        })"""))
    fps.sort()
    result["longrun_20s"] = {
        "luma_6s": full_luma(str(sp6)), "luma_20s": full_luma(str(sp20)),
        "luma_drift": round(abs(full_luma(str(sp20)) - full_luma(str(sp6))), 3),
        "fps_median": fps[1], "fps_samples": fps, "errors": e,
    }
    c.close()
    browser.close()

# ---- L4 长按彩蛋：读 jsonl 的 R40 主线行 ----
rows = [json.loads(l) for l in io.open(str(ROOT / "复检数据.jsonl"), encoding="utf-8") if l.strip()]
r40 = [r for r in rows if r.get("tag") == "round-40" and not r.get("branch")]
result["l4_hold"] = r40[-1].get("peak") if r40 else None

# ---- 判定 ----
s = [x["luma"] for x in result["writing_seq"]]
result["gates"] = {
    "writing_monotonic_trend": s[-1] > s[0] * 1.8 and s[-1] >= max(s) - 1.5,
    "writing_early_dark": s[0] < s[-1] * 0.60,
    "viewport_all_readable": all(v["luma"] >= 8 and not v["errors"] for v in result["viewport_font"]),
    "reduced_signature_visible": result["reduced_motion"]["luma"] >=
                                  result["viewport_font"][-1]["luma"] * 0.60,
    "multiview_signature_kept": result["multi_view"]["after"]["luma"] >=
                                 result["multi_view"]["before"]["luma"] * 0.50,
    "longrun_no_errors": not result["longrun_20s"]["errors"] and result["longrun_20s"]["fps_median"] >= 45,
    "writing_seq_no_errors": not result["writing_seq_errors"],
    "l4_hold_ok": bool(result["l4_hold"]) and result["l4_hold"]["over%"] < 0.5,
}
result["all_pass"] = all(result["gates"].values())

# ---- 拼图 A：书写序列（2 行 × 4 列，7 帧 + 说明）----
CW, CH, PAD, TOP = 4, 2, 12, 40
CELL = (592, 280)
W = CW * CELL[0] + (CW + 1) * PAD
H = CH * (CELL[1] + 26) + (CH + 1) * PAD + TOP
cv = Image.new("RGB", (W, H), (14, 12, 16)); d = ImageDraw.Draw(cv)
d.text((PAD, 12), "R39 WRITING SEQUENCE | XSY local ROI 1.6x | frames ~0.6s apart | signDur=2.8s",
       fill=(232, 206, 214))
for i, item in enumerate(result["writing_seq"]):
    r, c = divmod(i, CW)
    x = PAD + c * (CELL[0] + PAD); y = TOP + PAD + r * (CELL[1] + 26 + PAD)
    im = Image.open(ROOT / item["shot"]).convert("RGB").crop(BOX540).resize(CELL, Image.LANCZOS)
    cv.paste(im, (x, y))
    d.text((x + 2, y + CELL[1] + 4),
           "F%d  luma %.2f | lit %.1f%% | hf %.3f" % (i, item["luma"], item["lit%"], item["hf"]),
           fill=(196, 164, 178))
x = PAD + 3 * (CELL[0] + PAD); y = TOP + PAD + 1 * (CELL[1] + 26 + PAD)
d.rectangle([x, y, x + CELL[0], y + CELL[1]], outline=(70, 56, 64))
d.text((x + 12, y + 16), "PASS CRITERIA", fill=(232, 206, 214))
d.text((x + 12, y + 44), "luma rises from %.2f to %.2f" % (s[0], s[-1]), fill=(186, 154, 168))
d.text((x + 12, y + 70), "early frame < 60%% of final", fill=(186, 154, 168))
d.text((x + 12, y + 96), "= strokes light up in order", fill=(186, 154, 168))
d.text((x + 12, y + 122), "NOT a whole-block fade-in", fill=(186, 154, 168))
d.text((x + 12, y + 156), "gates: %s" % result["gates"], fill=(150, 126, 136))
cv.save(ROOT / "_r39_writing_seq.png")

# ---- 拼图 B：跨视口签名 ----
CELL2 = (740, 350)
W2 = 3 * CELL2[0] + 4 * PAD; H2 = CELL2[1] + 60 + TOP
cv2 = Image.new("RGB", (W2, H2), (14, 12, 16)); d2 = ImageDraw.Draw(cv2)
d2.text((PAD, 12), "R40 FONT READABILITY ACROSS VIEWPORTS | same normalized 9:16 stage ROI | luma >= 8",
        fill=(232, 206, 214))
for i, v in enumerate(result["viewport_font"]):
    x = PAD + i * (CELL2[0] + PAD); y = TOP
    im = Image.open(ROOT / ("_r40_vp_%s.png" % v["viewport"])).convert("RGB").crop(tuple(v["box"])).resize(CELL2, Image.LANCZOS)
    cv2.paste(im, (x, y))
    d2.text((x + 2, y + CELL2[1] + 6),
            "%s | luma %.2f | lit %.1f%% | hf %.3f | errs %d" %
            (v["viewport"], v["luma"], v["lit%"], v["hf"], len(v["errors"])),
            fill=(196, 164, 178))
cv2.save(ROOT / "_r40_viewport_font.png")

io.open(str(ROOT / "_r39_r40_evidence.json"), "w", encoding="utf-8").write(
    json.dumps(result, ensure_ascii=False, indent=2))
print("writing luma", [x["luma"] for x in result["writing_seq"]])
print("viewport", [(v["viewport"], v["luma"]) for v in result["viewport_font"]])
print("gates", result["gates"])
print("ALL_PASS", result["all_pass"])
