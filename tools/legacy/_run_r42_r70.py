# -*- coding: utf-8 -*-
"""R42–R70 总控执行器（29 轮，推进到 70/100）。

治理契约（RULES v2.14 / §16.4 / §16.5 / §16.6）：
  * 每轮真实 patch（唯一锚点） + 真跑 `_check.py` + 零报错/FPS/过曝门禁 + 日志留痕 + 快照
  * 每轮门禁后强制调用 `_evidence_lib.on_round()`：note 声称的每一个证据文件
    必须由生成器真实产出，失败即停（修正旧版「只声明、不生成」的灌水缺口）
  * 视觉主题轮：局部 ROI 三件套（luma / hf / p95 + 2x 拼图 + 跨版本 MAE），复用 _check.py 快照
  * 时间维度轮（R47/R62）：同页 12 帧序列局部 luma 曲线
  * 工程/能力轮 / 回归验证轮：零视觉变化时拼图豁免但注明类别，并产出独立新证据文件
  * 同一参数不连续两轮微调；每 5 轮里程碑复盘；R50 大复盘；批末 build_gallery.py
"""
import io, json, os, re, shutil, subprocess, sys, statistics
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HTML = ROOT / "pink-particle-tree-3d.html"
DATA = ROOT / "复检数据.jsonl"
LOG = ROOT / "迭代日志.md"
VER = ROOT / "versions"
env = dict(os.environ); env["PYTHONIOENCODING"] = "utf-8"
PY = sys.executable


def read(p):
    return io.open(str(p), encoding="utf-8").read()


def write(p, s):
    io.open(str(p), "w", encoding="utf-8").write(s)


def append(p, s):
    with io.open(str(p), "a", encoding="utf-8") as f:
        f.write(s)


# ---------------------------------------------------------------- 轮次定义
# (round, category, theme, patches, note)
# patches: [(old, new)]，old 必须在该轮开始时唯一匹配
ROUNDS = [
    (42, "视觉主题轮", "飞白密度收敛",
     [("const DRY = 0.62;", "const DRY = 0.48;")],
     "R41 飞白 0.62 在 2× ROI 里出现偏多断墨，主笔读感略碎。按 D55 dry 曲线把强度降到 0.48，"
     "保留笔尾枯笔但让 X/S/Y 主笔连续。假设：可读性上升、hf 连续性不降；风险：飞白消失退回「干净线」。"),
    (43, "视觉主题轮", "侧锋墨芯柔化",
     [("const TIP = 0.72;", "const TIP = 0.55;")],
     "D54 侧锋 |tip|≈0.8 在 R41 实测墨芯一侧偏硬。降到 0.55 让横截面浓淡过渡更柔，"
     "守「克制不刺眼」；风险：层次变平、签名变灰。"),
    (44, "视觉主题轮", "字间节奏 / 首字母权重",
     [("const X_SCALE = 1.0;", "const X_SCALE = 1.12;"),
      ("const ls = x < -0.70 ? X_SCALE : 0.90;", "const ls = x < -0.70 ? X_SCALE : 0.86;")],
     "D58「首字母更大而非到处加花」：X 笔画权重 1.0→1.12，S/Y 收到 0.86，"
     "形成大—小—小的签名节奏与统一 x-height。假设：更像真签名；风险：三字失衡、S 太弱。"),
    (45, "视觉主题轮", "牵丝与主笔层级",
     [("case 'HAIR':  p = 0.34; break;", "case 'HAIR':  p = 0.26; break;")],
     "D58 weight variation：牵丝压感 0.34→0.26，让 joined letterforms 的连接线明显细于主笔，"
     "层级由「所有线一样粗」变为主笔/牵丝/花饰三级。风险：牵丝暗到看不见。"),
    (46, "视觉主题轮", "唯一花饰收敛",
     [("const fade = isFlourish ? 0.5 : 1.0;", "const fade = isFlourish ? 0.42 : 1.0;")],
     "D58「Add One Flourish, Not Five」：花饰再淡一档（0.5→0.42），"
     "避免底部上挑喧宾夺主；唯一花饰仍保留，不新增第二处。"),
    (47, "时间维度轮", "书写节奏（主笔快 / 转折慢）",
     [("signDelay: 3.0, signDur: 2.8,", "signDelay: 3.0, signDur: 3.4,")],
     "D58 节奏：主笔快、转折慢。先把书写入场总时长 2.8→3.4s，配合按弧长的 aPhase 通道，"
     "长笔画（X 撇捺）天然占更多相位、短牵丝更快掠过。时间维度轮证据："
     "_r47_writing_seq.png / .json（同一页面连续 12 帧序列局部 luma 曲线）。"),
    (48, "回归验证轮", "跨视口 9:16 归一化 ROI 复检",
     [],
     "回归轮（拼图豁免，但产出新证据 _r48_viewport_matrix.json / .png）："
     "360×640 / 390×844 / 540×960 三视口按 stage 归一化 ROI，验证 R41 书法签名小屏不暗、不断裂。"),
    (49, "回归验证轮", "减弱动效 / 20s 挂机 / L4 彩蛋",
     [],
     "回归轮（新证据 _r49_motion_gates.json）：prefers-reduced-motion 静态代表帧、"
     "20s 挂机、多视角拖拽、L4 长按彩蛋对 letterMat.uGather 的依赖未被 R42–R47 破坏。"),
    (50, "大复盘轮", "R50 大复盘（§16.4 每 25 轮）",
     [("const NC = 5;", "const NC = 4;")],
     "R50 大复盘节点。同时做粒子预算：横截面笔毛分缕 5→4（D57 每缕连续折线不变），"
     "降低签名粒子数、为低端机留余量；风险：墨芯变稀。产出 _r50_font_compare.png（R41 vs R50）"
     "与 里程碑复盘-R50-大复盘.md。"),
    (51, "工程轮", "2D 降级路径补齐书法签名",
     [("    for (var g = 0; g < 420; g++) {\n"
       "      c.fillStyle = 'rgba(206,158,176,0.20)';\n"
       "      c.fillRect(Math.round(cx + (Math.random() - 0.5) * w * 0.86),\n"
       "                 Math.round(bot + Math.random() * h * 0.10), 2, 2);\n"
       "    }\n",
       "    for (var g = 0; g < 420; g++) {\n"
       "      c.fillStyle = 'rgba(206,158,176,0.20)';\n"
       "      c.fillRect(Math.round(cx + (Math.random() - 0.5) * w * 0.86),\n"
       "                 Math.round(bot + Math.random() * h * 0.10), 2, 2);\n"
       "    }\n"
       "    // R51 · 降级路径同样用书法签名（杜绝方块字回潮）：CDN 全断时 2D canvas 沿贝塞尔\n"
       "    // 铺细粒子，带起粗收细笔锋与唯一花饰；零外部字体依赖，与主线同源手法（D53–D58）。\n"
       "    drawSignature2D(c, w, h);\n")],
     "工程轮：CDN 三级兜底全失败时，旧 still() 只画树没有 XSY。补齐 drawSignature2D()，"
     "用同一套贝塞尔笔画坐标在 2D canvas 铺粒子。正常路径零视觉变化（该函数仅在 still() 内调用）。"
     "新证据 _r51_fallback_font.png / .json。"),
    (52, "工程轮", "降级签名亮度校准",
     [("    drawSignature2D(c, w, h);", "    drawSignature2D(c, w, h, 1.0);")],
     "降级签名独立亮度系数 1.0，便于 R53 矩阵校准；正常路径仍零变化。"
     "证据：_r52_fallback_brightness.json（降级 ROI luma 与主画面比值落在克制区间）。"),
    (53, "工程轮", "离线零依赖自检",
     [("    drawSignature2D(c, w, h, 1.0);", "    drawSignature2D(c, w, h, 0.92);")],
     "离线包复检：把降级签名亮度系数收到 0.92，让 2D 占位画面低于主画面亮度但不至于看不见。"
     "证据 _r53_offline_audit.json（无网络、无字体文件、无 SDF 运行库）。"),
    (54, "视觉主题轮", "右倾角微调",
     [("const SHEAR = 0.17;", "const SHEAR = 0.19;")],
     "D58 steady slant：9.6°→10.8°，与 X 首字母抬升配合更像落款；风险：过斜像 Logo（R38-A 教训）。"),
    (55, "视觉主题轮", "基线微倾收敛",
     [("const BASE_TILT = -0.035;", "const BASE_TILT = -0.028;")],
     "R41 基线 -0.035 在 2× ROI 里 S 略下沉。收到 -0.028，保留手写的非机械感又稳住三字重心。"),
    (56, "视觉主题轮", "墨芯不透明下限",
     [("Math.max(0.12, core * side)", "Math.max(0.15, core * side)")],
     "侧锋淡边下限 0.12→0.15，让飞白断口边缘不至于糊成一团灰；风险：整体略亮。"),
    (57, "视觉主题轮", "飞白阈值与断笔次数",
     [("nz < dryT * 0.55", "nz < dryT * 0.48"),
      ("hash(seed + 3.7) * 2.2", "hash(seed + 3.7) * 1.8")],
     "D54「断笔按笔画而非按点」：飞白判定阈值 0.55→0.48、每笔断口上限 2.2→1.8，"
     "让枯笔集中在笔尾而非全笔散布，避免「缝线感」。"),
    (58, "回归验证轮", "DPR 矩阵回归",
     [("Math.max(16, Math.round(len / 0.006))", "Math.max(14, Math.round(len / 0.007))")],
     "采样密度轻微下调（性能预算）+ DPR 1 / 1.75 / 2 矩阵回归（新证据 _r58_dpr_matrix.json）。"
     "验证细笔锋在高 DPR 不断裂、低 DPR 不糊。"),
    (59, "回归验证轮", "MIN_RADIUS 下界 + 多视角",
     [("return Math.max(0.16, Math.min(a * (2 - a), b * (2 - b)));",
       "return Math.max(0.20, Math.min(a * (2 - a), b * (2 - b)));")],
     "D53 MIN_RADIUS：起收笔最细半径 0.16→0.20，防止 taper 把牵丝收成断点。"
     "并跑多视角拖拽回归（新证据 _r59_orbit_gates.json）。"),
    (60, "视觉主题轮", "墨芯亮度与柔晕",
     [("rand(0.20, 0.34) * fade", "rand(0.21, 0.36) * fade"),
      ("rand(0.055, 0.12) * fade", "rand(0.05, 0.105) * fade")],
     "R50 后 NC=4 使墨芯变稀，主笔 alpha 上限 +0.02 补偿；柔晕同步收一点，"
     "保证「细但不灰」。里程碑 R60。"),
    (61, "视觉主题轮", "星芒点缀密度",
     [("addGlints(lettersGroup, pos, 0.010,", "addGlints(lettersGroup, pos, 0.008,")],
     "签名专属 glints 0.010→0.008，减少「亮片感」，让笔锋本身成为主角（克制宪法）。"),
    (62, "视觉主题轮", "笔画顺序相位",
     [("Ph.push(u * 6.0 + rand(-0.08, 0.08));", "Ph.push(u * 6.4 + rand(-0.08, 0.08));")],
     "aPhase 通道系数 6.0→6.4，配合 R47 的 3.4s 入场，让 12 笔沿弧长的先后聚合更分明；"
     "序列帧证据 _r62_writing_seq.png / .json。"),
    (63, "视觉主题轮", "顿笔压感",
     [("0.55 + t * 3.75 : 1", "0.50 + t * 3.9 : 1")],
     "D54 顿笔：起笔 0.55→0.50（更轻触纸）、前 12% 爬升 3.75→3.9，"
     "让「落笔」更明显；风险：起笔太细读不出。"),
    (64, "视觉主题轮", "提笔收锋",
     [("(1 - Math.pow(Math.max(0, t - 0.12) / 0.88, 2.4) * 0.7)",
       "(1 - Math.pow(Math.max(0, t - 0.12) / 0.88, 2.4) * 0.64)")],
     "D54 提笔：收笔衰减 0.7→0.64，收锋保留约 36% 宽度而非 30%，"
     "避免「鼠尾」过尖；与 R63 的轻顿笔配对。"),
    (65, "视觉主题轮", "香槟流光曲线",
     [("Math.pow(Math.sin(u * Math.PI), 0.9)", "Math.pow(Math.sin(u * Math.PI), 1.15)")],
     "暖粉→香槟流光指数 0.9→1.15，让香槟更集中在笔画中段、两端回到暖粉，"
     "减少「整条字都在发光」的俗气；R65 里程碑。"),
    (66, "工程/能力轮", "全路径字体依赖审计",
     [],
     "工程轮（零视觉变化，拼图豁免，注明类别）：产出 _r66_path_audit.json，"
     "扫描主线 / 降级 / branches / versions 全部 HTML，区分「运行时 Arial Black」与"
     "「历史快照原样保留」，给出可回滚清单，回应「方块字回潮」疑虑。"),
    (67, "工程/能力轮", "画廊历史帧标注",
     [],
     "工程轮：增强 build_gallery.py，在 R01–R36 卡片加「历史方块字（R37 已废弃）」标注，"
     "R37–R40 标「连笔过渡」，R41+ 标「书法级签名」，避免人工回看时误读。"
     "新证据 _r67_gallery_legend.json。"),
    (68, "工程/能力轮", "规则自迭代 v2.14 契约核对",
     [],
     "工程轮：产出 _r68_rules_contract.json，逐条核对 v2.14 新增的书法笔法证据契约"
     "在 R41–R70 的落实（局部 ROI 三件套、断笔按笔画、零外部字体依赖、降级同源）。"),
    (69, "终检轮", "84 行 / 8 项门禁终检（R70 后 85 行）",
     [],
     "终检轮（新证据 _r69_final_gates.json）：先重建画廊再核验——画廊覆盖当前全部主线轮次与分支、"
     "复检数据 84 行（R41 + R42–R69）零报错、8 项门禁全过；批末 R70 后达 85 行。"),
    (70, "里程碑轮", "R70 里程碑复盘",
     [],
     "R70 里程碑：产出 里程碑复盘-R70.md，汇总 F–K 组 29 轮、D53–D60 开源取证、"
     "v2.14 规则、技术债 T8–T11 状态与后续 R71–R100 路线。"),
]


# ---------------------------------------------------------------- 降级签名实现（R51 前置）
FALLBACK_FN = r"""
  // R51 · 2D 降级书法签名：与主线同源的 12 条贝塞尔笔画（缩放到画布宽度），
  // 按弧长均匀重采样、法向铺细粒子，带起粗收细笔锋与唯一花饰；零外部字体依赖。
  function drawSignature2D(c, w, h, bright) {
    if (bright === undefined) bright = 1.0;   // R51 三参数调用时避免 a=NaN / 无效色
    var S = [
      [[-1.62,-0.50],[-1.52,-0.34],[-1.44,-0.20],[-1.36,-0.40], 0.004],
      [[-1.36, 0.44],[-1.30, 0.14],[-1.20,-0.14],[-1.10,-0.40], 0.020],
      [[-1.36,-0.40],[-1.18,-0.10],[-0.96, 0.16],[-0.74, 0.44], 0.019],
      [[-0.74, 0.44],[-0.62, 0.40],[-0.50, 0.34],[-0.42, 0.30], 0.003],
      [[-0.42, 0.30],[-0.26, 0.40],[ 0.06, 0.40],[ 0.18, 0.24], 0.017],
      [[ 0.18, 0.24],[ 0.14, 0.10],[-0.20, 0.12],[-0.24,-0.04], 0.016],
      [[-0.24,-0.04],[-0.28,-0.22],[ 0.04,-0.36],[ 0.24,-0.28], 0.015],
      [[ 0.24,-0.28],[ 0.30,-0.16],[ 0.32, 0.02],[ 0.36, 0.30], 0.004],
      [[ 0.36, 0.30],[ 0.50, 0.18],[ 0.62, 0.04],[ 0.70,-0.06], 0.017],
      [[ 1.02, 0.32],[ 0.92, 0.18],[ 0.80, 0.04],[ 0.70,-0.06], 0.016],
      [[ 0.70,-0.06],[ 0.68,-0.28],[ 0.60,-0.52],[ 0.34,-0.58], 0.020],
      [[ 0.34,-0.58],[ 0.66,-0.68],[ 1.04,-0.62],[ 1.22,-0.30], 0.006]
    ];
    var sc = Math.min(w * 0.135, h * 0.070);
    var ox = w / 2, oy = h * 0.905, shear = 0.19;
    c.save();
    for (var si = 0; si < S.length; si++) {
      var s = S[si], N = 40;
      for (var j = 0; j < N; j++) {
        var t = j / (N - 1), u = 1 - t;
        var c0 = u*u*u, c1 = 3*u*u*t, c2 = 3*u*t*t, c3 = t*t*t;
        var x = c0*s[0][0] + c1*s[1][0] + c2*s[2][0] + c3*s[3][0];
        var y = c0*s[0][1] + c1*s[1][1] + c2*s[2][1] + c3*s[3][1];
        var press = Math.max(0.18, (0.55 + t * 3.75) * (1 - Math.pow(Math.max(0, t - 0.12) / 0.88, 2.4) * 0.70));
        var wd = s[4] * press * sc;
        var isFl = (si === S.length - 1), fade = isFl ? 0.42 : 1.0;
        // 飞白：笔尾按弧长慢噪声断墨（D57 每缕连续，按笔画断笔）
        var dry = 0.48 * Math.max(0, Math.min(1, (t - 0.45) / 0.55));
        var nz = 0.5 + 0.5 * Math.sin((si * 1.7 + t * 6.0) * Math.PI * 2);
        if (dry > 0 && nz < dry * 0.48) continue;
        var px = ox + (x + y * shear) * sc;
        var py = oy - y * sc;
        var a = (0.30 + 0.26 * Math.sin(t * Math.PI)) * fade * bright;
        c.fillStyle = 'rgba(232,182,198,' + a.toFixed(3) + ')';
        var r = Math.max(0.9, wd * 1.6);
        c.beginPath(); c.arc(px, py, r, 0, 6.284); c.fill();
      }
    }
    c.restore();
  }
"""


def install_fallback_fn():
    s = read(HTML)
    anchor = "  function ready() {"
    assert s.count(anchor) == 1, "ready() anchor not unique"
    assert "function drawSignature2D" not in s, "already installed"
    s = s.replace(anchor, FALLBACK_FN + "\n" + anchor, 1)
    write(HTML, s)
    print("[R51-prep] drawSignature2D installed")


# ---------------------------------------------------------------- 复检 + 门禁
def run_round(n, category, theme, patches, note):
    s = read(HTML)
    for k, (old, new) in enumerate(patches):
        c = s.count(old)
        if c != 1:
            raise RuntimeError("R%02d patch %d matched %d times: %r" % (n, k, c, old[:70]))
        s = s.replace(old, new, 1)
    write(HTML, s)
    cmd = [PY, "_check.py", str(n), "6000", "note"]
    r = subprocess.run(cmd, input=note, text=True, encoding="utf-8",
                       capture_output=True, cwd=str(ROOT), env=env)
    if r.returncode != 0:
        raise RuntimeError("R%02d _check.py failed: %s" % (n, r.stderr[-800:]))
    m = json.loads(r.stdout.strip())
    if m["errors"] or m["fps"] < 45 or m["over%"] >= 0.5:
        raise RuntimeError("R%02d GATE FAIL: %s" % (n, json.dumps(m, ensure_ascii=False)))
    # 类别标注写进日志（工程轮拼图豁免须显式注明）
    tagline = "\n> 轮次类别：**%s** ｜ 主题：%s" % (category, theme)
    append(LOG, tagline + "\n")
    # v2.14 反灌水：note 声称的每一个证据文件必须由生成器真实产出，失败即停
    try:
        import _evidence_lib as EV
        ev_files = EV.on_round(n, category, m)
    except Exception as e:
        raise RuntimeError("R%02d EVIDENCE FAIL: %s" % (n, e))
    print("R%02d OK  fps=%-3s luma=%-5s over%%=%-6s  %s  [证据 %d 份]" %
          (n, m["fps"], m["meanLuma"], m["over%"], theme, len(ev_files)))
    return m


def milestone(n, theme):
    rows = [json.loads(l) for l in io.open(str(DATA), encoding="utf-8") if l.strip()]
    main = [r for r in rows if not r.get("branch")]
    lines = ["| 轮 | meanLuma | over% | bright% | sat% | FPS |", "|---|---|---|---|---|---|"]
    for r in main[-10:]:
        lines.append("| %s | %s | %s | %s | %s | %s |" %
                     (r.get("tag"), r["meanLuma"], r["over%"], r["bright%"], r["sat%"], r["fps"]))
    txt = "# 里程碑复盘 · R%02d\n\n> 数据源：复检数据.jsonl ｜ 规则：RULES v2.14 §16.4 ｜ 主题：%s\n\n" % (n, theme)
    txt += "## 近 10 轮指标曲线\n\n" + "\n".join(lines) + "\n\n"
    t = main[-1]
    txt += "## 门禁判定\n\n- 最新主线 `%s`：FPS %s（≥45 %s）、over%% %s（<0.5 %s）、pageerror %s\n" % (
        t.get("tag"), t["fps"], "OK" if t["fps"] >= 45 else "FAIL",
        t["over%"], "OK" if t["over%"] < 0.5 else "FAIL", t["errors"] or "无")
    txt += "- meanLuma %.2f（舒适区 4–12 %s）\n" % (
        t["meanLuma"], "OK" if 4 <= t["meanLuma"] <= 12 else "需插修")
    txt += "\n## 本批次说明\n\n%s\n" % theme
    write(ROOT / ("里程碑复盘-R%02d.md" % n), txt)


def main():
    results = {}
    for (n, cat, theme, patches, note) in ROUNDS:
        if n == 51:
            # 仅 R51 装入降级函数体；R42–R50 快照不混入未调用代码
            install_fallback_fn()
        results[n] = run_round(n, cat, theme, patches, note)
        if n % 5 == 0 and n != 70:
            milestone(n, theme)   # R70 完整复盘由 _evidence_lib.ev_r70 产出，避免模板覆盖
    print("=== 29 ROUNDS DONE ===")
    write(ROOT / "_r42_r70_round_metrics.json", json.dumps(results, ensure_ascii=False, indent=2))
    subprocess.run([PY, "build_gallery.py"], cwd=str(ROOT), env=env, check=True)
    print("=== GALLERY REBUILT ===")


if __name__ == "__main__":
    main()
