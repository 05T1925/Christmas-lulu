import sys, json, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
import numpy as np

# 用法: python _check.py <round> [wait_ms] [note] [--html PATH] [--tag NAME] <<'NOTE'
#   --html : 指定要复检的 HTML（分支实验用），默认主文件
#   --tag  : 指定快照名（默认 round-XX）；分支建议 branch-R06-xxx
ROOT = Path("C:/Users/28641/Desktop/Christmas")
HTML = ROOT / "pink-particle-tree-3d.html"
VERSIONS = ROOT / "versions"
LOG = ROOT / "迭代日志.md"
DATA = ROOT / "复检数据.jsonl"

args = sys.argv[1:]
html_override, tag_override = None, None
if "--html" in args:
    k = args.index("--html"); html_override = args[k + 1]; del args[k:k + 2]
if "--tag" in args:
    k = args.index("--tag"); tag_override = args[k + 1]; del args[k:k + 2]
rnd = int(args[0]) if args else 0
wait = int(args[1]) if len(args) > 1 else 6000
want_note = len(args) > 2
note = sys.stdin.read() if want_note else ""
VERSIONS.mkdir(exist_ok=True)
tag = tag_override or ("round-%02d" % rnd)
html = Path(html_override) if html_override else HTML
shot = VERSIONS / (tag + ".png")

errs = []
with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    page = browser.new_page(viewport={"width": 540, "height": 960})
    page.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
    page.on("console", lambda m: errs.append("console.error: " + m.text) if m.type == "error" else None)
    page.goto("file:///" + str(html).replace("\\", "/"))
    page.wait_for_timeout(wait)
    fps = page.evaluate("""() => new Promise(res => {
        let n = 0; const t0 = performance.now();
        function tick(){ n++; if (performance.now() - t0 < 2000) requestAnimationFrame(tick); else res(Math.round(n / 2)); }
        requestAnimationFrame(tick);
    })""")
    page.screenshot(path=str(shot))
    browser.close()

a = np.asarray(Image.open(shot).convert("RGB")).astype(np.float32)
luma = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
mx, mn = a.max(axis=2), a.min(axis=2)
sat = np.where(mx > 25, (mx - mn) / np.maximum(mx, 1), 0)
lit = luma > 25
metrics = {
    "round": rnd, "tag": tag, "branch": bool(html_override), "errors": errs, "fps": fps,
    "meanLuma": round(float(luma.mean()), 2),
    "over%": round(float((luma > 200).mean() * 100), 3),
    "bright%": round(float((luma > 110).mean() * 100), 2),
    "sat%": round(float(sat[lit].mean() * 100), 1) if lit.any() else 0.0,
}

shutil.copy2(html, VERSIONS / (tag + ".html"))
with open(DATA, "a", encoding="utf-8") as f:
    f.write(json.dumps(metrics, ensure_ascii=False) + "\n")

if note.strip():
    with open(LOG, "a", encoding="utf-8") as f:
        f.write("\n---\n\n### %s · 复检\n\n" % ("R%02d" % rnd if not html_override else "分支 " + tag))
        f.write("- 指标：`errors=%s` ｜ `FPS=%s` ｜ `meanLuma=%.2f` ｜ `over%%=%.3f` ｜ `bright%%=%.2f` ｜ `sat%%=%.1f`\n"
                % (errs or "无", fps, metrics["meanLuma"], metrics["over%"], metrics["bright%"], metrics["sat%"]))
        f.write("- 快照：`versions/%s.html` / `versions/%s.png`\n\n" % (tag, tag))
        f.write(note.strip() + "\n")

print(json.dumps(metrics, ensure_ascii=False))
