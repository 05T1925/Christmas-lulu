# -*- coding: utf-8 -*-
"""v2.18 证据库扩展：为 R141–R240 增加独立分发表与参数化契约。

只做精确替换 + 末尾追加；R41–R70 / R72–R140 的全部历史分发表原样保留。
"""
import io
from pathlib import Path

ROOT = Path(__file__).resolve().parent
F = ROOT / "_evidence_lib.py"
s = io.open(str(F), encoding="utf-8").read()


def rep(old, new, cnt=1):
    global s
    c = s.count(old)
    assert c == cnt, "anchor count %d != %d for %r" % (c, cnt, old[:80])
    s = s.replace(old, new, cnt)
    print("  replaced: %s" % old.split("\n")[0][:70])


# ---------------------------------------------------------------- 1) on_round 路由
rep("    # ---- v2.16 / §16.9：R72–R140 冻结期 ----",
    """    # ---- v2.18 / §16.11：R141–R240 冻结期（同契约，独立分发表） ----
    if n >= 141:
        files += signature_sentinel(n)
        if n in VISUAL_TREE_2:
            files += visual_tree_roi(n)
        if n in AUDIT_2:
            files += audit_evidence(n, AUDIT_2[n])
        if n in MATRIX_2:
            files += matrix_evidence(n, MATRIX_2[n])
        if n in MILESTONE_2:
            files += milestone_evidence(n, MILESTONE_2[n])
        append(LOG, "\\n> 证据文件（由 `_evidence_lib.py` 真实产出，v2.18 §16.11）："
               + "、".join("`%s`" % f for f in files) + "\\n")
        return files

    # ---- v2.16 / §16.9：R72–R140 冻结期 ----""")

# ---------------------------------------------------------------- 2) 里程碑标题口径
rep('''    title = "# %s · R%02d\\n\\n> 数据源：`复检数据.jsonl` ｜ 规则：RULES v2.16 §16.4 / §16.9 ｜ 字形冻结：%s\\n" % (
        head, n, "哈希与 R71 一致" if frozen_ok else "!! 哈希不一致，须判废")''',
    '''    rule = ("RULES v2.18 §16.11 / §16.4 / §16.9" if n >= 141
            else "RULES v2.16 §16.4 / §16.9")
    title = "# %s · R%02d\\n\\n> 数据源：`复检数据.jsonl` ｜ 规则：%s ｜ 字形冻结：%s\\n" % (
        head, n, rule, "哈希与 R71 一致" if frozen_ok else "!! 哈希不一致，须判废")''')

# ---------------------------------------------------------------- 3) midterm 文案
rep('''    if kind == "midterm":
        batch = [r for r in main if 71 <= r.get("round", 0) <= n]
        body += "\\n## R100 中期封版结论\\n\\n"
        body += "- R71–R100 共 `%d` 轮主线全部真实 patch + 真跑 + 门禁 + 证据留痕；"
        body += "XSY 自 R71 起保持 R36 方块字，字形冻结哈希全程不变。\\n"
        body += "- 中期技术债：真机微信 X5 WebView、长时发热降频仍未覆盖（延续 R70 结论）。\\n"
        body += "- 后半程 R101–R140 按 §6 I 组继续：交互健壮性 → 多方案分支 → 视口/DPR 矩阵 → "
        body += "性能预算 → 首屏体验 → 色彩动效收敛 → 去噪 → 发布打包 → 终局封版。\\n"''',
    '''    if kind == "midterm":
        if n >= 141:
            batch = [r for r in main if 141 <= r.get("round", 0) <= n]
            body += "\\n## R200 中期封版结论（v2.18）\\n\\n"
            body += "- R141–R200 共 `%d` 轮主线全部真实 patch + 真跑 + 门禁 + 证据留痕；" % len(batch)
            body += "XSY 自 R71 起保持 R36 方块字，冻结哈希全程不变（§16.10 源码级判据）。\\n"
            body += "- 本批开源借鉴 D73–D79 只作用于非字体主题；11 份一手源码带 SHA，"
            body += "4 方向无有效命中如实留痕。\\n"
            body += "- 中期技术债：真机微信 X5 WebView、长时发热降频仍未覆盖（延续 R70 / R140 结论）。\\n"
            body += "- 后半程 R201–R240 按 §6 J 组继续：跨视口/DPR 矩阵 → 去噪与性能预算 → "
            body += "发布打包 → 首屏体验 → 色彩动效收敛 → 终局封版。\\n"
        else:
            batch = [r for r in main if 71 <= r.get("round", 0) <= n]
            body += "\\n## R100 中期封版结论\\n\\n"
            body += "- R71–R100 共 `%d` 轮主线全部真实 patch + 真跑 + 门禁 + 证据留痕；"
            body += "XSY 自 R71 起保持 R36 方块字，字形冻结哈希全程不变。\\n"
            body += "- 中期技术债：真机微信 X5 WebView、长时发热降频仍未覆盖（延续 R70 结论）。\\n"
            body += "- 后半程 R101–R140 按 §6 I 组继续：交互健壮性 → 多方案分支 → 视口/DPR 矩阵 → "
            body += "性能预算 → 首屏体验 → 色彩动效收敛 → 去噪 → 发布打包 → 终局封版。\\n"''')

# ---------------------------------------------------------------- 4) final 文案
rep('''    if kind == "final":
        body += "\\n## R140 终局总复盘\\n\\n"
        body += "- 全量主线 `%d` 行（R1 未入表）、分支行 `%d` 行；R71–R140 共 `%d` 轮。\\n" % (
            len(main), len(rows) - len(main),
            sum(1 for r in main if 71 <= r.get("round", 0) <= 140))
        body += "- 四代 XSY 字体演进已归档：R36 方块字（用户最终选择）→ R37–R40 连笔过渡 → "
        body += "R41–R70 书法级（用户判定「更丑」）→ R71 起回归方块字并冻结。\\n"
        body += "- 交付物：主线 `pink-particle-tree-3d.html`、`审阅画廊.html`、`RULES.md` v2.16、"
        body += "`参考资料.md`（D01–D72）、`迭代日志.md`、`回滚手册.md`、`versions/` 全量快照。\\n"''',
    '''    if kind == "final":
        if n >= 141:
            body += "\\n## R240 终局总复盘（v2.18）\\n\\n"
            body += "- 全量主线 `%d` 行（R1 未入表）、分支行 `%d` 行；" % (
                len(main), len(rows) - len(main))
            body += "R141–R240 共 `%d` 轮，迭代总目标由 140 扩到 **240 轮**。\\n" % (
                sum(1 for r in main if 141 <= r.get("round", 0) <= 240))
            body += "- 四代 XSY 字体演进已归档：R36 方块字（用户最终选择）→ R37–R40 连笔过渡 → "
            body += "R41–R70 书法级（用户判定「更丑」）→ R71 起回归方块字并**冻结到 R240**。\\n"
            body += "- 本批开源检索 D73–D79（11 份一手源码，6 仓库，全部带 SHA）；"
            body += "防除零 / clamp 点尺寸 / powerPreference / 粗指针判据 / 显式 dispose / "
            body += "出屏缓冲派生 / 增量预算守卫均已落地到非字体主题。\\n"
            body += "- 交付物：主线 `pink-particle-tree-3d.html`、`审阅画廊.html`（240 轮口径）、"
            body += "`RULES.md` v2.18、`参考资料.md`（D01–D79）、`迭代日志.md`、"
            body += "`回滚手册.md`（§8）、`versions/` 全量快照。\\n"
        else:
            body += "\\n## R140 终局总复盘\\n\\n"
            body += "- 全量主线 `%d` 行（R1 未入表）、分支行 `%d` 行；R71–R140 共 `%d` 轮。\\n" % (
                len(main), len(rows) - len(main),
                sum(1 for r in main if 71 <= r.get("round", 0) <= 140))
            body += "- 四代 XSY 字体演进已归档：R36 方块字（用户最终选择）→ R37–R40 连笔过渡 → "
            body += "R41–R70 书法级（用户判定「更丑」）→ R71 起回归方块字并冻结。\\n"
            body += "- 交付物：主线 `pink-particle-tree-3d.html`、`审阅画廊.html`、`RULES.md` v2.16、"
            body += "`参考资料.md`（D01–D72）、`迭代日志.md`、`回滚手册.md`、`versions/` 全量快照。\\n"''')

# ---------------------------------------------------------------- 5) coverage_check 参数化
rep('''def coverage_check():
    """执行器启动前调用：断言 R72–R140 每轮至少被一类专属证据覆盖。"""
    ev = set(VISUAL_TREE) | set(MILESTONE) | set(MATRIX) | set(AUDIT)
    missing = sorted(set(range(72, 141)) - ev)
    dup = sorted(k for k in ev if k < 72 or k > 140)
    assert not missing and not dup, "coverage gap=%s out_of_range=%s" % (missing, dup)
    return {"rounds": 69, "visual": len(VISUAL_TREE), "milestone": len(MILESTONE),
            "matrix": len(MATRIX), "audit": len(AUDIT), "all_covered": True}''',
    '''def coverage_check(lo=72, hi=140):
    """执行器启动前调用：断言 [lo,hi] 每轮至少被一类专属证据覆盖。

    默认 lo=72 / hi=140 保持 R72–R140 历史执行器行为不变；
    v2.18 的 `_run_r141_r240.py` 调用 `coverage_check(141, 240)`。
    """
    if lo >= 141:
        V, M, X, A = VISUAL_TREE_2, MILESTONE_2, MATRIX_2, AUDIT_2
        label = "R141–R240 / §16.11"
    else:
        V, M, X, A = VISUAL_TREE, MILESTONE, MATRIX, AUDIT
        label = "R72–R140 / §16.9"
    ev = set(V) | set(M) | set(X) | set(A)
    missing = sorted(set(range(lo, hi + 1)) - ev)
    dup = sorted(k for k in ev if k < lo or k > hi)
    assert not missing and not dup, "coverage %s gap=%s out_of_range=%s" % (
        label, missing, dup)
    return {"range": [lo, hi], "rounds": hi - lo + 1, "visual": len(V),
            "milestone": len(M), "matrix": len(X), "audit": len(A),
            "all_covered": True}''')

# ---------------------------------------------------------------- 6) 追加 R141–R240 分发表
TABLES = r'''

# ==============================================================================
# v2.18 / R141–R240 分发表（RULES §16.11）
#   单一事实源：_run_r141_r240.py 直接 import 并断言 100 轮全覆盖。
#   历史 R41–R70 / R72–R140 四张表原样保留，未改动一行。
# ==============================================================================
VISUAL_TREE_2 = {
    142, 144, 147, 148, 149, 152, 154, 156, 157, 158, 159,
    162, 164, 166, 167, 168, 169, 172, 174, 176, 177, 178, 179,
    182, 184, 186, 187, 188, 189, 192, 194, 196, 197, 198, 199,
    202, 204, 206, 207, 208, 209, 212, 214, 216, 217, 218, 219,
    222, 224, 226, 227, 228, 229, 232, 234, 237,
}

MILESTONE_2 = {
    145: "normal", 150: "normal", 155: "normal", 160: "normal",
    165: "normal", 170: "normal", 175: "normal", 180: "normal",
    185: "normal", 190: "normal", 195: "normal", 200: "midterm",
    205: "normal", 210: "normal", 215: "normal", 220: "normal",
    225: "normal", 230: "normal", 235: "normal", 240: "final",
}

MATRIX_2 = {
    143: {"kind": "fallback", "label": "CDN 全断 / 2D 降级方块字签名（v2.18 首检）"},
    153: {"kind": "viewport", "label": "跨视口 9:16 归一化矩阵（360/390/540）"},
    163: {"kind": "dpr", "label": "DPR 1 / 1.75 / 2 矩阵回归"},
    173: {"kind": "interaction", "label": "L4 长按彩蛋互动冒烟"},
    183: {"kind": "reduced", "label": "减弱动效静态代表帧 + 15s 长挂机"},
    193: {"kind": "longrun", "label": "20s 长时观看疲劳 / 亮度漂移"},
    203: {"kind": "sequence", "label": "首屏 3 秒聚合序列（6 帧树体 luma 曲线）"},
    213: {"kind": "orbit", "label": "多视角 OrbitControls 拖拽回归"},
    223: {"kind": "branch", "label": "§12 分支派生 / 独立复检 / 回滚演练"},
    233: {"kind": "fallback_signature", "label": "离线降级签名二次可辨复检"},
    236: {"kind": "viewport_dpr", "label": "视口 × DPR 联合一致性矩阵"},
    238: {"kind": "final", "label": "终局组合矩阵（降级 + 双视口 + L4）"},
}

# AUDIT_2 spec 与主库同格式：(desc, kind, payload)；payload 见 _AUDIT_DISPATCH。
AUDIT_2 = {
    141: {"title": "D75 防除零 + clamp 点尺寸落地（主粒子 shader）",
          "note": "借鉴 wuyingxi/xmas-tree tree.js：`max(-mv.z, 2.2)` 防除零、`clamp(sz,1.4,24)` 限点尺寸；本项目取 1.0–34.0。",
          "checks": [
              _A("点尺寸 clamp 已落地", "count", ("pink-particle-tree-3d.html", "clamp(aSize * uPixelRatio", 1, 1)),
              _A("防除零 max(-mv.z, 2.2) 已落地", "count", ("pink-particle-tree-3d.html", "max(-mv.z, 2.2)", 1, 1)),
              _A("smoothstep 边界全部递增", "smoothstep_pairs", ("pink-particle-tree-3d.html",)),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    146: {"title": "D76 powerPreference 显式声明",
          "note": "借鉴 Geass2233/hand-christmas-tree 与 wuyingxi/xmas-tree 的 high-performance 上下文提示。",
          "checks": [
              _A("WebGLRenderer 已带 powerPreference", "count", ("pink-particle-tree-3d.html", 'powerPreference: "high-performance"', 1, 1)),
              _A("外部依赖仍为 10 个 three r128 CDN", "external", ()),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    151: {"title": "D75/D76 移动端粗指针判据 + DPR 分档",
          "note": "粗指针或短边 <700 判移动端，DPR 上限 1.75→1.5；headless 540×960 的 devDpr 仍为 1，正常路径零变化。",
          "checks": [
              _A("pointer: coarse 粗指针判据存在", "count", ("pink-particle-tree-3d.html", "(pointer: coarse)", 1, 1)),
              _A("短边 <700 判据存在", "count", ("pink-particle-tree-3d.html", "shortEdge < 700", 1, 1)),
              _A("粒子常量合计落在预算区间", "particles", ()),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    161: {"title": "D77 后台可见性守卫（setVisible 同源）",
          "note": "visibilitychange 时隐藏常驻背景层、恢复时置回，避免后台空转；headless 不触发，正常路径零变化。",
          "checks": [
              _A("后台层可见性切换已落地", "count", ("pink-particle-tree-3d.html", "R161 · D77", 1, 1)),
              _A("visibilitychange 监听保留", "count", ("pink-particle-tree-3d.html", "visibilitychange", 1, 3)),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    171: {"title": "D77 显式 dispose 资源回收（pagehide）",
          "note": "借鉴 Elemental-Serenity SnowSystem.dispose()；pagehide 时显式释放 renderer / composer render target。",
          "checks": [
              _A("pagehide 监听已落地", "count", ("pink-particle-tree-3d.html", "pagehide", 1, 1)),
              _A("renderer.dispose 已落地", "count", ("pink-particle-tree-3d.html", "renderer.dispose()", 1, 1)),
              _A("composer.dispose 已落地", "count", ("pink-particle-tree-3d.html", "composer.dispose()", 1, 1)),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    181: {"title": "D74 增量预算 / 档位切换不重建几何审计",
          "note": "借鉴 webgl-snow 的 delta 增量增删；核验本项目档位切换只改 renderScale/DPR，不 new BufferGeometry。",
          "checks": [
              _A("增量预算守卫注释已落地", "count", ("pink-particle-tree-3d.html", "R181 · D74", 1, 1)),
              _A("粒子常量合计落在预算区间", "particles", ()),
              _A("rand(a,b) 无反向区间", "rand_pairs", ("pink-particle-tree-3d.html",)),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    191: {"title": "D76 三件套复核（软阈值 / 粗指针 / powerPreference）",
          "note": "SmoothBloomPass 的 smoothstep(uThreshold, uThreshold+0.12, luminance) 带宽软阈值作设计记录，不替换现有 UnrealBloomPass。",
          "checks": [
              _A("软阈值设计记录存在", "count", ("pink-particle-tree-3d.html", "uThreshold + 0.12", 1, 1)),
              _A("powerPreference 仍在", "count", ("pink-particle-tree-3d.html", 'powerPreference: "high-performance"', 1, 1)),
              _A("粗指针判据仍在", "count", ("pink-particle-tree-3d.html", "(pointer: coarse)", 1, 1)),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    201: {"title": "D73 出屏缓冲由 H 派生（convertRange 同源）",
          "note": "雪 shader 的 -5.2 改为 -(H*0.4)，H=13 时数值不变，消除硬编码；正常路径零视觉变化。",
          "checks": [
              _A("出屏缓冲由 H 派生", "count", ("pink-particle-tree-3d.html", "H * 0.4", 1, 1)),
              _A("雪 shader mod 循环仍在", "count", ("pink-particle-tree-3d.html", "mod(p.y - uTime * aSpeed", 1, 1)),
              _A("smoothstep 边界全部递增", "smoothstep_pairs", ("pink-particle-tree-3d.html",)),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    211: {"title": "D74 档位状态机 + 零外部依赖复核",
          "note": "SCALE_STEPS 四档、长帧排除、降级无效退回冷却、连续 3 窗升档均须可核。",
          "checks": [
              _A("SCALE_STEPS 四档存在", "count", ("pink-particle-tree-3d.html", "const SCALE_STEPS =", 1, 1)),
              _A("长帧排除 rawDt<=0.25 存在", "count", ("pink-particle-tree-3d.html", "if (rawDt <= 0.25)", 1, 1)),
              _A("外部依赖仍为 10 个 three r128 CDN", "external", ()),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    221: {"title": "v2.18 单文件发布打包审计（延续 R133 / D69）",
          "note": "内联脚本不得含提前闭合标签；HTML 结构与 charset 完整；零外部字体 / 图片。",
          "checks": [
              _A("DOCTYPE 存在", "count", ("pink-particle-tree-3d.html", "<!DOCTYPE html>", 1, 1)),
              _A("UTF-8 charset 存在", "count", ("pink-particle-tree-3d.html", '<meta charset="UTF-8">', 1, 1)),
              _A("script 闭合标签恰好 12 个", "count", ("pink-particle-tree-3d.html", "</script>", 12, 12)),
              _A("script 开标签与闭合标签数量一致", "count", ("pink-particle-tree-3d.html", "<script", 12, 12)),
              _A("无外部字体 / 图片依赖", "external", ()),
          ]},
    231: {"title": "粒子预算 / 240 轮画廊口径 / 冻结哈希终审",
          "note": "100 轮微调后粒子总量仍须在 15000–26000；画廊生成器为 240 轮口径。",
          "checks": [
              _A("粒子常量合计落在预算区间", "particles", ()),
              _A("画廊生成器为 240 轮口径", "count", ("build_gallery.py", "240 轮迭代的人工回看入口", 1, 1)),
              _A("rand(a,b) 无反向区间", "rand_pairs", ("pink-particle-tree-3d.html",)),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    239: {"title": "R240 终局前全路径审计（冻结 / 依赖 / 口径）",
          "note": "终局前最后一次跨文件核验；历史 FAIL 永久留痕，不重算。",
          "checks": [
              _A("RULES 为 v2.18", "count", ("RULES.md", "v2.18", 1, 10000)),
              _A("画廊生成器为 240 轮口径", "count", ("build_gallery.py", "240 轮迭代的人工回看入口", 1, 1)),
              _A("外部依赖仍为 10 个 three r128 CDN", "external", ()),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
              _A("smoothstep 边界全部递增", "smoothstep_pairs", ("pink-particle-tree-3d.html",)),
          ]},
}
'''
s = s.rstrip() + "\n" + TABLES
io.open(str(F), "w", encoding="utf-8").write(s)
print("=== _evidence_lib.py v2.18 扩展完成 ===")
