import sys, json, io, subprocess, os
from pathlib import Path

ROOT = Path("C:/Users/28641/Desktop/Christmas")
HTML = ROOT / "pink-particle-tree-3d.html"
DATA = ROOT / "复检数据.jsonl"
env = dict(os.environ); env["PYTHONIOENCODING"] = "utf-8"


def milestone(n):
    rows = [json.loads(l) for l in io.open(DATA, encoding="utf-8") if l.strip()]
    main = [r for r in rows if not r.get("branch")]
    lines = ["| 轮 | meanLuma | over% | bright% | sat% | FPS |", "|---|---|---|---|---|---|"]
    for r in main:
        lines.append("| %s | %s | %s | %s | %s | %s |" % (
            r.get("tag", r["round"]), r["meanLuma"], r["over%"], r["bright%"], r["sat%"], r["fps"]))
    txt = "# 里程碑复盘 · R%02d（自动生成）\n\n> 数据源：复检数据.jsonl ｜ 规则：RULES v2.6 §16\n\n" % n
    txt += "## 指标曲线\n\n" + "\n".join(lines) + "\n\n"
    tail = main[-1] if main else rows[-1]
    txt += "## 门禁判定\n\n- 最新主线轮 `%s`：FPS %s（≥45 %s）、over%% %s（<0.5 %s）、pageerror %s\n" % (
        tail.get("tag", tail["round"]), tail["fps"], "OK" if tail["fps"] >= 45 else "FAIL",
        tail["over%"], "OK" if tail["over%"] < 0.5 else "FAIL", tail["errors"] or "无")
    txt += "- meanLuma %.2f（舒适区 4–12 %s）\n" % (
        tail["meanLuma"], "OK" if 4 <= tail["meanLuma"] <= 12 else "需插修")
    peaks = [r for r in main if r.get("peak")]
    if peaks:
        txt += "\n## 互动峰值门禁（§13.3）\n\n"
        for r in peaks:
            pk = r["peak"]
            txt += "- %s（`%s`）：峰值 over%% %s、meanLuma %s → %s\n" % (
                r.get("tag"), r.get("interaction"), pk["over%"], pk["meanLuma"],
                "OK" if pk["over%"] < 0.5 else "FAIL")
    txt += "\n## 技术债与路线图\n\n沿用 `里程碑复盘-R05.md` 的 T1–T5；P0 仍为 CDN 单点依赖，按 §14.5 在 E 组处理。\n"
    io.open(ROOT / ("里程碑复盘-R%02d.md" % n), "w", encoding="utf-8").write(txt)


plan = json.loads(io.open(sys.argv[1], encoding="utf-8").read())
for item in plan:
    n = item["round"]
    src = io.open(str(HTML), encoding="utf-8").read()
    for k, (o, new) in enumerate(item["patches"]):
        c = src.count(o)
        if c != 1:
            print("R%02d PATCH %d FAIL: matched %d times -> %s" % (n, k, c, o[:70]))
            sys.exit(1)
        src = src.replace(o, new, 1)
    io.open(str(HTML), "w", encoding="utf-8").write(src)
    cmd = [sys.executable, "_check.py", str(n), "6000", "note"] + item.get("check_args", [])
    r = subprocess.run(cmd, input=item["note"], text=True, encoding="utf-8",
                       capture_output=True, cwd=str(ROOT), env=env)
    out = r.stdout.strip()
    print("R%02d %s" % (n, out))
    if r.returncode != 0:
        print("STDERR:", r.stderr[-1000:]); sys.exit(1)
    try:
        m = json.loads(out)
    except Exception:
        print("R%02d BAD OUTPUT" % n); sys.exit(1)
    peak_over = m.get("peak", {}).get("over%", 0)
    if m["errors"] or m["fps"] < 45 or m["over%"] >= 0.5 or peak_over >= 0.5:
        print("R%02d GATE FAIL -> stop. 回滚: versions/round-%02d.html" % (n, n - 1)); sys.exit(1)
    if n % 5 == 0:
        milestone(n)
print("BATCH DONE: %d rounds" % len(plan))
# v2.6 §16.4：每批结束自动重建人工回看画廊，保证画廊与主线同步
subprocess.run([sys.executable, "build_gallery.py"], cwd=str(ROOT), env=env)
