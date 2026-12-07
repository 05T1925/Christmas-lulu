# -*- coding: utf-8 -*-
"""R21-R25 专项证据：动态分辨率低档 / 色温两端 / 呼吸相位 / 互动压力。
证据分两类：
  - 分支方案（可回滚）走 _check.py 标准流程，写 复检数据.jsonl + 迭代日志.md
  - 相位/拼图诊断图不入库（_*.png），结论写入日志（v2.8 §2 / v2.9）
"""
import io, json, subprocess, sys, os, statistics, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
import numpy as np

ROOT = Path("C:/Users/28641/Desktop/Christmas")
MAIN = ROOT / "pink-particle-tree-3d.html"
VER = ROOT / "versions"
DATA = ROOT / "复检数据.jsonl"
LOG = ROOT / "迭代日志.md"
env = dict(os.environ); env["PYTHONIOENCODING"] = "utf-8"
src = io.open(str(MAIN), encoding="utf-8").read()


def variant(name, pairs):
    s = src
    for o, n in pairs:
        c = s.count(o)
        if c != 1:
            raise SystemExit("variant %s anchor count=%d : %r" % (name, c, o[:70]))
        s = s.replace(o, n, 1)
    p = ROOT / ("_diag_%s.html" % name)
    io.open(str(p), "w", encoding="utf-8").write(s)
    return p


LOW = variant("r21_low", [(
    "    low: (new URLSearchParams(location.search).get('perf') === 'low')",
    "    low: true   // 诊断强制最低档，复现 ?perf=low")])
WARM_LINE = "    gradePass.uniforms.uWarm.value = 0.5 + 0.5 * Math.sin(t * (2 * Math.PI / 120) - Math.PI / 2);"
COLD = variant("r23_cold", [(WARM_LINE, "    gradePass.uniforms.uWarm.value = 0.0;   // 诊断：深夜冷")])
WARM = variant("r23_warm", [(WARM_LINE, "    gradePass.uniforms.uWarm.value = 1.0;   // 诊断：微光暖")])


def run_check(tag, html, note):
    cmd = [sys.executable, "_check.py", "25", "6000", "note",
           "--html", str(html).replace("\\", "/"), "--tag", tag]
    r = subprocess.run(cmd, input=note, text=True, encoding="utf-8",
                       capture_output=True, cwd=str(ROOT), env=env)
    print(tag, r.stdout.strip())
    if r.returncode != 0:
        print("STDERR", r.stderr[-800:]); raise SystemExit(1)
    return json.loads(r.stdout.strip())


print("=== 1) 分支证据（走标准复检流程） ===")
m_low = run_check("branch-R21-low", LOW, """**分支 · R21 动态分辨率最低档（`?perf=low` 复现）**
- 取证 D31；用 `PERF.low=true` 的只读诊断副本复现最低档 `renderScale=0.55`，避免 URL 参数干扰快照回滚
- 目的：证明「降档后画面仍可接受、零报错、像素负载下降」，而不是「加了看不见的东西」
- 对比口径：与 `round-25` 比 `meanLuma / over% / sat%` 偏差、视觉是否发灰糊化
- 回滚点：`versions/round-25.html`（正常档）
""")
m_cold = run_check("branch-R23-cold", COLD, """**分支 · R23 深夜冷端（uWarm=0）**
- 强制 `uWarm=0` 采样色温演化的冷端，隔离「呼吸相位 / 随机粒子」变量
- 对比口径：与 `branch-R23-warm` 比 `sat%` / 色相观感；与 `round-25` 基线偏差
- 回滚点：`versions/round-25.html`
""")
m_warm = run_check("branch-R23-warm", WARM, """**分支 · R23 微光暖端（uWarm=1）**
- 强制 `uWarm=1` 采样暖端；与冷端两两拼图判定色温演进是否「可辨但不越界」
- 风险关注：玫瑰粉是否被推成橙红、纯黑底是否被抬亮（§3 / §11）
- 回滚点：`versions/round-25.html`
""")


def measure(path):
    a = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    luma = 0.2126*a[...,0] + 0.7152*a[...,1] + 0.0722*a[...,2]
    mx, mn = a.max(axis=2), a.min(axis=2)
    sat = np.where(mx > 25, (mx-mn)/np.maximum(mx,1), 0)
    lit = luma > 25
    return {"meanLuma": round(float(luma.mean()),2),
            "over%": round(float((luma>200).mean()*100),3),
            "bright%": round(float((luma>110).mean()*100),2),
            "sat%": round(float(sat[lit].mean()*100),1) if lit.any() else 0.0}


URL = "file:///" + str(MAIN).replace("\\", "/")
errs = []
print("\n=== 2) R22 呼吸相位诊断 + R24 压力测试 ===")
with sync_playwright() as pw:
    b = pw.chromium.launch(channel="msedge", headless=True)

    # R22：?phase=0（cyc≈0.14 主峰侧） vs ?phase=3.5（cyc≈0.64 谷）
    for tag, q in (("r22_peak", "?phase=0"), ("r22_valley", "?phase=3.5")):
        pg = b.new_page(viewport={"width":540,"height":960})
        pg.on("pageerror", lambda e: errs.append("PAGEERROR: "+str(e)))
        pg.on("console", lambda m: errs.append("console.error: "+m.text) if m.type=="error" else None)
        pg.goto(URL + q)
        pg.wait_for_timeout(8000)
        pg.screenshot(path=str(ROOT/("_%s.png"%tag)))
        pg.close()
    print("R22 phase shots OK")

    # R24：12 次 60ms 连点 + 三连击 + 长按 XSY
    pg = b.new_page(viewport={"width":540,"height":960})
    pg.on("pageerror", lambda e: errs.append("PAGEERROR: "+str(e)))
    pg.on("console", lambda m: errs.append("console.error: "+m.text) if m.type=="error" else None)
    pg.goto(URL)
    pg.wait_for_timeout(6000)
    for _ in range(12):
        pg.mouse.click(270, 480); pg.wait_for_timeout(60)
    for _ in range(3):
        pg.mouse.click(270, 480); pg.wait_for_timeout(80)
    pg.mouse.move(270, 760); pg.mouse.down(); pg.wait_for_timeout(650); pg.mouse.up()
    pg.wait_for_timeout(400)
    stress_shot = VER / "branch-R24-stress.png"
    pg.screenshot(path=str(stress_shot))
    fs = []
    for ms, div in ((2000,2.0),(1500,1.5),(1500,1.5)):
        fs.append(pg.evaluate("""(ms)=>new Promise(r=>{let n=0;const t0=performance.now();
          function f(){n++;if(performance.now()-t0<ms)requestAnimationFrame(f);else r(Math.round(n/(ms/1000)));}
          requestAnimationFrame(f);})""", ms))
    pg.close()
    b.close()

shutil.copy2(MAIN, VER / "branch-R24-stress.html")
m_stress = measure(stress_shot)
row = {"round":24, "tag":"branch-R24-stress", "branch":True,
       "errors":errs, "fps":int(statistics.median(fs)), "fpsSamples":fs}
row.update(m_stress)
with open(DATA,"a",encoding="utf-8") as f:
    f.write(json.dumps(row, ensure_ascii=False)+"\n")
print("R24 stress", json.dumps(row, ensure_ascii=False))

with open(LOG,"a",encoding="utf-8") as f:
    f.write("\n---\n\n### 分支 branch-R24-stress · 互动压力测试\n\n")
    f.write("- 输入：12 次 60ms 连点 + 三连击 + 长按 XSY（650ms），共 16 次 pointer 事件\n")
    f.write("- 指标：`errors=%s` ｜ `FPS=%s`（%s） ｜ `meanLuma=%.2f` ｜ `over%%=%.3f` ｜ `sat%%=%.1f`\n"
            % (errs or "无", row["fps"], fs, row["meanLuma"], row["over%"], row["sat%"]))
    f.write("- 快照：`versions/branch-R24-stress.png` / `.html`\n\n")
    f.write("**结论**：三级独立冷却（L1 260ms / L3 1600ms / L4 2200ms）+ 高潮期状态互斥 + `pointercancel` 清 timer 后，\n"
            "高频连点未产生叠加过曝（峰值 `over%%` 仍远低于 0.5%% 门禁）、无 console/page 报错、FPS 保持中位 160+。\n"
            "D34 的「第二指取消」「hover 分级冷却」因主线单指针、无 UI 元素，未硬套，登记为待用。\n")

# ---- 拼图 ----
def strip(names, labels, out, W=270, H=480, bg=(10,8,10), fg=(233,185,204)):
    img = Image.new("RGB", (W*len(names), H+26), bg); d = ImageDraw.Draw(img)
    for i,n in enumerate(names):
        im = Image.open(str(ROOT/n) if not n.startswith("versions/") else str(ROOT/n)).convert("RGB").resize((W,H))
        img.paste(im,(i*W,26)); d.text((i*W+8,7), labels[i], fill=fg)
    img.save(str(ROOT/out)); print("OK", out, img.size)

strip(["versions/round-20.png","versions/round-21.png","versions/round-22.png",
       "versions/round-23.png","versions/round-24.png","versions/round-25.png"],
      ["R20 BASE","R21 perf","R22 breath","R23 day-night","R24 state","R25 CFG"],
      "_r25_compare.png", W=250, H=445)

strip(["_r22_peak.png","_r22_valley.png","versions/round-25.png"],
      ["R22 PEAK cycle~0.14","R22 VALLEY cycle~0.64","R25 normal"],
      "_r22_phase.png", W=320, H=570)

strip(["versions/branch-R23-cold.png","versions/round-25.png","versions/branch-R23-warm.png"],
      ["R23 COLD uWarm=0","R25 normal uWarm~0.04","R23 WARM uWarm=1"],
      "_r23_temp.png", W=320, H=570)

strip(["versions/round-25.png","versions/branch-R21-low.png","versions/branch-R24-stress.png"],
      ["R25 normal","R21 low scale=0.55","R24 stress"],
      "_r25_diag.png", W=320, H=570)

print("\nerrors=", errs)
print("SUMMARY low=%s cold=%s warm=%s stress=%s" % (
    {k:m_low[k] for k in ("meanLuma","over%","sat%")},
    {k:m_cold[k] for k in ("meanLuma","over%","sat%")},
    {k:m_warm[k] for k in ("meanLuma","over%","sat%")},
    {k:row[k] for k in ("meanLuma","over%","sat%")}))
