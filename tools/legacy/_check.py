import sys, json, shutil, statistics
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
import numpy as np

# 用法: python _check.py <round> [wait_ms] [note] [--html PATH] [--tag NAME] [--tap|--double|--hold] <<'NOTE'
#   --html / --tag : 分支实验用（§12）
#   --tap / --double / --hold : 互动冒烟证据（§13.3）
#       静态截图之外额外产出「峰值截图 + 峰值指标」，验证「点击后零报错 / 峰值过曝仍达标」
#   ⚠ v2.8 / R16 教训：静态截图实际发生在 wait + FPS测量(≈2s) 之后（默认 wait=6000 → t≈8s），
#     不是 wait 本身；间歇 / 相位驱动特效的活跃窗口须对齐该采样时刻，勿按 wait 估算。
#   ⚠ v2.10 / R21 教训：FPS 单次测量会抖动（R19/R20 曾误报 106/70，复测 2 次均为 160+）。
#     改为 3 次采样取中位数，补采样一律排在静态/峰值截图之后，确保 t≈8s 基线不变。
ROOT = Path("C:/Users/28641/Desktop/Christmas")
HTML = ROOT / "pink-particle-tree-3d.html"
VERSIONS = ROOT / "versions"
LOG = ROOT / "迭代日志.md"
DATA = ROOT / "复检数据.jsonl"

args = sys.argv[1:]
html_override, tag_override, interaction = None, None, None
if "--html" in args:
    k = args.index("--html"); html_override = args[k + 1]; del args[k:k + 2]
if "--tag" in args:
    k = args.index("--tag"); tag_override = args[k + 1]; del args[k:k + 2]
for flag in ("--tap", "--double", "--hold"):
    if flag in args:
        interaction = flag[2:]
        args.remove(flag)
rnd = int(args[0]) if args else 0
wait = int(args[1]) if len(args) > 1 else 6000
want_note = len(args) > 2
note = sys.stdin.read() if want_note else ""
VERSIONS.mkdir(exist_ok=True)
tag = tag_override or ("round-%02d" % rnd)
html = Path(html_override) if html_override else HTML
shot = VERSIONS / (tag + ".png")


def measure(path):
    a = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    luma = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    mx, mn = a.max(axis=2), a.min(axis=2)
    sat = np.where(mx > 25, (mx - mn) / np.maximum(mx, 1), 0)
    lit = luma > 25
    return {
        "meanLuma": round(float(luma.mean()), 2),
        "over%": round(float((luma > 200).mean() * 100), 3),
        "bright%": round(float((luma > 110).mean() * 100), 2),
        "sat%": round(float(sat[lit].mean() * 100), 1) if lit.any() else 0.0,
    }


errs = []
samples = []
with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    page = browser.new_page(viewport={"width": 540, "height": 960})
    page.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
    page.on("console", lambda m: errs.append("console.error: " + m.text) if m.type == "error" else None)
    page.goto("file:///" + str(html).replace("\\", "/"))
    page.wait_for_timeout(wait)
    # 第 1 次：沿用原 2s 窗口，保持「wait + 2s ≈ t8s」的静态截图时刻语义
    samples.append(page.evaluate("""() => new Promise(res => {
        let n = 0; const t0 = performance.now();
        function tick(){ n++; if (performance.now() - t0 < 2000) requestAnimationFrame(tick); else res(Math.round(n / 2)); }
        requestAnimationFrame(tick);
    })"""))
    page.screenshot(path=str(shot))
    peak = None
    if interaction:
        # 长按彩蛋的判定区在画面下部（XSY 署名区域），需点在该区域才会触发
        cx, cy = 270, (760 if interaction == "hold" else 480)
        if interaction == "tap":
            page.mouse.click(cx, cy)
        elif interaction == "double":
            page.mouse.click(cx, cy); page.wait_for_timeout(90); page.mouse.click(cx, cy)
        elif interaction == "hold":
            page.mouse.move(cx, cy); page.mouse.down(); page.wait_for_timeout(650); page.mouse.up()
        page.wait_for_timeout(320)
        peak_shot = VERSIONS / (tag + "-peak.png")
        page.screenshot(path=str(peak_shot))
        peak = measure(peak_shot)
    # v2.10：补 2 次采样，一律排在所有截图之后，静态/峰值截图时刻完全不变
    for _ in range(2):
        samples.append(page.evaluate("""() => new Promise(res => {
            let n = 0; const t0 = performance.now();
            function tick(){ n++; if (performance.now() - t0 < 1500) requestAnimationFrame(tick); else res(Math.round(n / 1.5)); }
            requestAnimationFrame(tick);
        })"""))
    browser.close()

fps = int(statistics.median(samples))
metrics = {
    "round": rnd, "tag": tag, "branch": bool(html_override), "errors": errs,
    "fps": fps, "fpsSamples": samples,
}
metrics.update(measure(shot))
if interaction:
    metrics["interaction"] = interaction
    metrics["peak"] = peak

shutil.copy2(html, VERSIONS / (tag + ".html"))
with open(DATA, "a", encoding="utf-8") as f:
    f.write(json.dumps(metrics, ensure_ascii=False) + "\n")

if note.strip():
    with open(LOG, "a", encoding="utf-8") as f:
        f.write("\n---\n\n### %s · 复检\n\n" % ("R%02d" % rnd if not html_override else "分支 " + tag))
        f.write("- 指标：`errors=%s` ｜ `FPS=%s`（3 次采样 %s 取中位数） ｜ `meanLuma=%.2f` ｜ `over%%=%.3f` ｜ `bright%%=%.2f` ｜ `sat%%=%.1f`\n"
                % (errs or "无", fps, samples, metrics["meanLuma"], metrics["over%"], metrics["bright%"], metrics["sat%"]))
        if interaction:
            f.write("- 互动冒烟（`%s`）：峰值 `meanLuma=%.2f` ｜ `over%%=%.3f` ｜ 峰值截图 `versions/%s-peak.png`\n"
                    % (interaction, peak["meanLuma"], peak["over%"], tag))
        f.write("- 快照：`versions/%s.html` / `versions/%s.png`\n\n" % (tag, tag))
        f.write(note.strip() + "\n")

print(json.dumps(metrics, ensure_ascii=False))
