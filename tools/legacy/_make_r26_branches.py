# -*- coding: utf-8 -*-
"""R26 配色校准 · A/B 分支实验（§12）
从 versions/round-25.html 稳定快照派生两个方案，只改 dustColor 权重配色，
其余零改动；随后各自走 _check.py 独立复检，产出可回滚快照与指标。
"""
import io, os, subprocess, sys, json
from pathlib import Path

ROOT = Path("C:/Users/28641/Desktop/Christmas")
BASE = ROOT / "versions" / "round-25.html"
BRANCH = ROOT / "branches"
BRANCH.mkdir(exist_ok=True)
env = dict(os.environ); env["PYTHONIOENCODING"] = "utf-8"

base = io.open(str(BASE), encoding="utf-8").read()

OLD = """  const rand = (a, b) => a + Math.random() * (b - a);
  // 权重配色（参考 nobody-r：62% 主色 / 18% 辅色 / 12% 香槟金 / 8% 冰白）
  const C_MAIN = [[0.80, 0.44, 0.58], [0.86, 0.55, 0.68], [0.72, 0.38, 0.52]];
  const C_LIGHT = [[0.92, 0.66, 0.76], [0.95, 0.74, 0.82]];
  function dustColor() {
    const r = Math.random();
    if (r < 0.62) return C_MAIN[Math.floor(Math.random() * C_MAIN.length)];
    if (r < 0.80) return C_LIGHT[Math.floor(Math.random() * C_LIGHT.length)];
    if (r < 0.92) return [0.95, 0.82, 0.70];   // 香槟金
    return [0.88, 0.90, 0.96];                  // 冰白
  }
"""

# 方案 A：哑光玫瑰 + 明确香槟金伙伴色 + 暖白极少（严格贴合 §3 / D36 明度阶梯）
A = """  const rand = (a, b) => a + Math.random() * (b - a);
  // R26-A 权重配色校准（D35 线性工作流 / D36 明度阶梯 + 伙伴色）：
  // 64% 主玫瑰 / 18% 浅粉 / 15% 哑光香槟金 / 3% 暖白。
  // 冰白 8%→3% 且去冷蓝（基线顶部螺旋发白的主因）；主色去紫、偏 dusty rose；
  // 金由奶油色改为有色相的哑光金，让「粉」有明确伙伴色而非被白冲淡。
  const C_MAIN = [[0.76, 0.48, 0.59], [0.82, 0.58, 0.67], [0.70, 0.42, 0.54]];
  const C_LIGHT = [[0.88, 0.65, 0.73], [0.91, 0.71, 0.78]];
  function dustColor() {
    const r = Math.random();
    if (r < 0.64) return C_MAIN[Math.floor(Math.random() * C_MAIN.length)];
    if (r < 0.82) return C_LIGHT[Math.floor(Math.random() * C_LIGHT.length)];
    if (r < 0.97) return [0.86, 0.71, 0.52];   // 哑光香槟金（伙伴色）
    return [0.93, 0.88, 0.85];                  // 暖白（极少）
  }
"""

# 方案 B：香槟金权重强化到 20%，主色保持基线（更冒险，验证「会不会偏黄」）
B = """  const rand = (a, b) => a + Math.random() * (b - a);
  // R26-B 权重配色校准：60% 主色 / 16% 浅粉 / 20% 香槟金 / 4% 暖白。
  // 假设：把伙伴色权重拉高能更快读出金色层次；风险是整体偏黄、破坏 §11 情绪契约。
  const C_MAIN = [[0.80, 0.44, 0.58], [0.86, 0.55, 0.68], [0.72, 0.38, 0.52]];
  const C_LIGHT = [[0.92, 0.66, 0.76], [0.95, 0.74, 0.82]];
  function dustColor() {
    const r = Math.random();
    if (r < 0.60) return C_MAIN[Math.floor(Math.random() * C_MAIN.length)];
    if (r < 0.76) return C_LIGHT[Math.floor(Math.random() * C_LIGHT.length)];
    if (r < 0.96) return [0.90, 0.74, 0.53];   // 香槟金（强化伙伴色）
    return [0.92, 0.87, 0.84];                  // 暖白
  }
"""

assert base.count(OLD) == 1, "基线配色段落不唯一，禁止派生"
HEAD = '<html lang="zh-CN">'
assert base.count(HEAD) == 1

NOTE = {
    "branch-R26-A": """**分支 · R26-A 哑光玫瑰 / 暖白极少**
- 通道 A：D35（three.js 线性工作流：sRGB 输入直乘 + tone mapping 会过饱和/发白）、D36（dusty rose + champagne gold 明度阶梯与 60/30/10 伙伴色）。
- 变更单：仅 `dustColor()` 权重与色值；影响面 = 树身/裙摆/星尘/bokeh 全部走该函数的粒子层；风险 = 金权重上升可能抬高 `sat%`；回滚点 `versions/round-25.html`。
- 待验证：白点是否减少、粉感是否回来、`over%` 是否仍 < 0.5%、FPS 是否不变。
""",
    "branch-R26-B": """**分支 · R26-B 香槟金权重强化**
- 同一变更单的第二方案：金色 12%→20%，主色不动，用于回答「如果当初选了更金的方案会差在哪」。
- 风险：金色亮度高于主色，20% 权重可能抬 `meanLuma` / `sat%`，并让玫瑰粉偏橙，破坏 §11 私密安静的情绪。
- 回滚点 `versions/round-25.html`；结论以指标 + 基线/A/B 拼图共同判定。
""",
}

for tag, body in [("branch-R26-A", A), ("branch-R26-B", B)]:
    src = base.replace(OLD, body, 1)
    src = src.replace(
        HEAD,
        HEAD + "\n<!-- R26 分支实验 | 基线 versions/round-25.html | 仅改 dustColor 权重配色，其余零改动 -->",
        1,
    )
    path = BRANCH / ("R26-color-" + tag[-1] + ".html")
    io.open(str(path), "w", encoding="utf-8").write(src)
    cmd = [sys.executable, "_check.py", "26", "6000", "note",
           "--html", str(path), "--tag", tag]
    r = subprocess.run(cmd, input=NOTE[tag], text=True, encoding="utf-8",
                       capture_output=True, cwd=str(ROOT), env=env)
    out = r.stdout.strip()
    print(tag, "->", out)
    if r.returncode != 0:
        print("STDERR:", r.stderr[-1200:])
        sys.exit(1)
    m = json.loads(out)
    if m["errors"] or m["fps"] < 45 or m["over%"] >= 0.5:
        print(tag, "GATE FAIL")
        sys.exit(1)
print("R26 BRANCHES DONE")
