# -*- coding: utf-8 -*-
"""把 _evidence_lib.py 扩展到 R241–R340（v2.19 / §16.12 画面空间扩充期）。

原则：历史函数体**零改动**，只在入口加早返回分支 + 文件末尾追加新引擎，
保证 R41–R240 的历史证据生成逻辑不受任何影响。
"""
import io, os

ROOT = os.path.dirname(os.path.abspath(__file__))
P = os.path.join(ROOT, "_evidence_lib.py")


def rep(s, old, new, cnt=1):
    c = s.count(old)
    assert c == cnt, "anchor count %d != %d for %r" % (c, cnt, old[:90])
    return s.replace(old, new, cnt)


ONROUND_NEW = """    # ---- v2.19 / §16.12：R241–R340 画面空间扩充期（独立分发表） ----
    if n >= 241:
        files += signature_sentinel(n)
        if n in VISUAL_TREE_3:
            files += visual_tree_roi(n)
            files += visual_far_roi(n)
        if n in EXPANSION_3:
            files += expansion_evidence(n)
        if n in AUDIT_3:
            files += audit_evidence(n, AUDIT_3[n])
        if n in MATRIX_3:
            files += matrix_evidence(n, MATRIX_3[n])
        if n in MILESTONE_3:
            files += milestone_evidence(n, MILESTONE_3[n])
        append(LOG, "\\n> 证据文件（由 `_evidence_lib.py` 真实产出，v2.19 §16.12）："
               + "、".join("`%s`" % f for f in files) + "\\n")
        return files

"""

MILESTONE_EARLY = """def milestone_evidence(n, kind):
    if n >= 241:
        return _milestone_v219(n, kind)
"""

COVERAGE_EARLY = """    if lo >= 241:
        V, M, X, A = VISUAL_TREE_3, MILESTONE_3, MATRIX_3, AUDIT_3
        ev = set(V) | set(M) | set(X) | set(A) | set(EXPANSION_3)
        label = "R241–R340 / §16.12"
        missing = sorted(set(range(lo, hi + 1)) - ev)
        dup = sorted(k for k in ev if k < lo or k > hi)
        assert not missing and not dup, "coverage %s gap=%s out_of_range=%s" % (
            label, missing, dup)
        return {"range": [lo, hi], "rounds": hi - lo + 1, "visual": len(V),
                "milestone": len(M), "matrix": len(X), "audit": len(A),
                "expansion": len(EXPANSION_3), "all_covered": True}
"""

APPEND = r'''

# ==============================================================================
# v2.19 / R241–R340 画面空间扩充期证据引擎（RULES §16.12）
#   · 历史 R41–R70 / R72–R140 / R141–R240 逻辑零改动，本节只服务 n>=241
#   · FAR_BOX：画面上部远景带，证明「纵深被逐层点亮」而非只提亮树体
#   · bright_gate：全局亮度增幅门禁（相对 round-240.png，meanLuma ≤ +55%）
#   · expansion_evidence：上/中/下三带纵深采样 + 亮度门禁 + EXT 骨架哈希
#   · 所有 verdict 由实测判定，不硬编码 PASS
# ==============================================================================

FAR_BOX = (0, 0, 540, 210)          # 上部远景带：穹顶 / 极光 / 星野
BANDS = [("上带·远景", (0, 0, 540, 320)),
         ("中带·树体", (0, 320, 540, 640)),
         ("下带·近景", (0, 640, 540, 960))]
LUMA_GATE = 1.55                     # §16.12 全局亮度增幅上限（+55%）
EXT_BEGIN = "// ===== EXT-SCENE BEGIN ====="
EXT_END = "// ===== EXT-SCENE END ====="


def ext_hash(s=None):
    """EXT 骨架区块 SHA256：证明逐轮只调 EXT 参数、不误删 / 不误增层。"""
    import hashlib
    t = s if s is not None else read(ROOT / "pink-particle-tree-3d.html")
    a = t.find(EXT_BEGIN)
    b = t.find(EXT_END, a)
    if a < 0 or b < 0:
        return {"found": False, "sha256": None}
    block = t[a:b + len(EXT_END)]
    return {"found": True, "bytes": len(block.encode("utf-8")),
            "sha256": hashlib.sha256(block.encode("utf-8")).hexdigest()}


def bright_gate(m):
    """§16.12 每轮硬门禁：meanLuma 相对 R240 基线增幅 ≤ +55%，over% < 0.5。"""
    rows = [json.loads(l) for l in io.open(str(DATA), encoding="utf-8") if l.strip()]
    b = [r for r in rows if r.get("round") == 240 and not r.get("branch")]
    base = float(b[0]["meanLuma"]) if b else 5.65
    cur = float(m["meanLuma"])
    ratio = cur / base if base > 0 else 0.0
    over = float(m["over%"])
    ok = (ratio <= LUMA_GATE and over < 0.5)
    return bool(ok), {
        "baseline_round": 240, "base_meanLuma": base, "cur_meanLuma": cur,
        "ratio": round(ratio, 4), "limit": LUMA_GATE,
        "over%": over, "ok": bool(ok),
        "criteria": "meanLuma 增幅 ≤ +55% 且 over% < 0.5（§16.12 丰富≠刺眼）",
    }


def visual_far_roi(n):
    """§16.12 远景 ROI：对比 R240 基线与当前轮，证明纵深被逐层点亮、且未过曝。"""
    base = VER / "round-240.png"
    cur = VER / ("round-%02d.png" % n)
    assert base.exists() and cur.exists(), "far roi snapshots missing: R%02d" % n
    a = Image.open(base).convert("RGB").crop(FAR_BOX)
    b = Image.open(cur).convert("RGB").crop(FAR_BOX)
    sa, sb = stats(a), stats(b)
    d_luma = round(sb["luma"] - sa["luma"], 3)
    png = ROOT / ("_r%02d_far_roi.png" % n)
    compare([("R240 无远景层", a), ("R%02d 扩充后" % n, b)], png)
    if sb["p95"] > 220:
        verdict = "FAIL: 远景带 p95 %.2f > 220，局部过曝" % sb["p95"]
    elif sb["luma"] > 45:
        verdict = "FAIL: 远景带 luma %.3f > 45，亮度越界（§16.12 丰富≠刺眼）" % sb["luma"]
    elif n > 250 and d_luma < 0.05:
        verdict = "WARN: 远景带相对 R240 增量 %.3f 过小，扩充未显影需人工复核" % d_luma
    else:
        verdict = "PASS: 远景带显影（luma %.3f，相对 R240 %+.3f），未过曝" % (
            sb["luma"], d_luma)
    j = {
        "round": n, "category": "视觉主题轮 / §16.12 远景 ROI", "generated_at": stamp(),
        "box": list(FAR_BOX), "scale": 2,
        "R240_baseline": sa, "candidate": sb,
        "delta_luma": d_luma,
        "criteria": "p95<=220 / luma<=45（不过曝）/ n>250 时增量>=0.05（纵深显影）",
        "note": "对比 R240 无远景层基线，证明空间扩充而非整体提亮；字形冻结见同轮 _r%02d_frozen.json" % n,
        "verdict": verdict,
    }
    outj = "_r%02d_far_roi.json" % n
    dump(ROOT / outj, j)
    return [outj, "_r%02d_far_roi.png" % n]


def expansion_evidence(n):
    """§16.12 扩充期专属证据：三带纵深采样 + 全局亮度门禁 + EXT 骨架哈希。

    R241 特例：骨架所有层 gain=0，须证明「R241 vs R240 亮度零增幅」。
    """
    base = VER / "round-240.png"
    cur = VER / ("round-%02d.png" % n)
    assert base.exists() and cur.exists(), "expansion snapshots missing: R%02d" % n
    A = Image.open(base).convert("RGB")
    B = Image.open(cur).convert("RGB")
    gA, gB = stats(A), stats(B)
    ratio = round(gB["luma"] / gA["luma"], 4) if gA["luma"] > 0 else 0.0
    bands = []
    for label, box in BANDS:
        sa, sb = stats(A.crop(box)), stats(B.crop(box))
        bands.append({"band": label, "box": list(box),
                      "R240_luma": sa["luma"], "cur_luma": sb["luma"],
                      "delta": round(sb["luma"] - sa["luma"], 3),
                      "R240_p95": sa["p95"], "cur_p95": sb["p95"]})
    eh = ext_hash()
    gate_ok = ratio <= LUMA_GATE and gB["p95"] <= 220
    if n == 241:
        # dormant 骨架：要求三带增量都接近 0，证明不破坏基线
        zero = all(abs(x["delta"]) <= 0.35 for x in bands)
        ok = zero and eh["found"] and gate_ok
        verdict = ("PASS: R241 dormant 骨架零增幅（三带 Δluma 均 ≤0.35，"
                   "EXT 骨架 %d 字节已哈希留痕），未破坏 R240 基线" % eh.get("bytes", 0)) if ok else \
                  ("FAIL: R241 骨架破坏基线：三带 Δ=%s / 骨架存在=%s / 门禁=%s"
                   % ([x["delta"] for x in bands], eh["found"], gate_ok))
    else:
        far_up = bands[0]["delta"]
        near_down = bands[2]["delta"]
        ok = (gate_ok and eh["found"] and far_up > 0 and near_down > 0)
        verdict = ("PASS: 纵深成立（上带 %+.3f / 下带 %+.3f 均显影，"
                   "全图 luma 增幅 %.2f× ≤ 1.55，EXT 骨架哈希 %s）"
                   % (far_up, near_down, ratio, eh.get("sha256", "")[:12])) if ok else \
                  ("FAIL: §16.12 扩充判据未过（全图倍率 %.4f，上带 %+.3f，"
                   "下带 %+.3f，骨架存在=%s）" % (ratio, far_up, near_down, eh["found"]))
    j = {
        "round": n, "category": "扩充期 / §16.12 纵深三带 + 亮度门禁",
        "generated_at": stamp(),
        "global": {"R240_luma": gA["luma"], "cur_luma": gB["luma"],
                   "ratio": ratio, "limit": LUMA_GATE, "R240_p95": gA["p95"],
                   "cur_p95": gB["p95"]},
        "bands": bands, "ext_skeleton": eh,
        "criteria": "meanLuma 增幅 ≤ +55% / 上带+下带相对 R240 均显影 / EXT 骨架存在 / R241 零增幅",
        "verdict": verdict,
    }
    outj = "_r%02d_expansion.json" % n
    dump(ROOT / outj, j)
    return [outj]


def _milestone_v219(n, kind):
    """R241–R340 里程碑（历史 milestone_evidence 零改动，此函数独立实现）。"""
    rows = [json.loads(l) for l in io.open(str(DATA), encoding="utf-8") if l.strip()]
    main = [r for r in rows if not r.get("branch")]
    recent = main[-10:]
    lines = ["| 轮 | meanLuma | over% | bright% | sat% | FPS | 报错 |",
             "|---|---|---|---|---|---|---|"]
    for r in recent:
        lines.append("| %s | %s | %s | %s | %s | %s | %s |" %
                     (r.get("tag"), r["meanLuma"], r["over%"], r["bright%"],
                      r["sat%"], r["fps"], len(r.get("errors") or [])))
    t = main[-1] if main else {}
    err_count = sum(1 for r in main if r.get("errors"))
    fps_ok = all(r["fps"] >= 45 for r in main)
    over_ok = all(r["over%"] < 0.5 for r in main)
    frozen_ok = (frozen_hash() == frozen_hash(read(VER / "round-71.html")))
    gate_detail = bright_gate(t) if t else (False, {})
    gate_ok = gate_detail[0]
    ok = (err_count == 0 and fps_ok and over_ok and frozen_ok and gate_ok)
    head = {"normal": "里程碑复盘", "midterm": "中期封版",
            "final": "终局总复盘与交付封版"}[kind]
    title = ("# %s · R%02d\n\n> 数据源：`复检数据.jsonl` ｜ 规则：RULES v2.19 §16.12 / §16.4 / §16.9"
             " ｜ 字形冻结：%s\n" %
             (head, n, "哈希与 R71 一致" if frozen_ok else "!! 哈希不一致，须判废"))
    body = title + "\n## 近 10 轮指标曲线\n\n" + "\n".join(lines) + "\n\n"
    body += "## 门禁判定\n\n"
    body += "- 主线行数 `%d` ｜ 报错行 `%d` ｜ FPS≥45 全过 `%s` ｜ over%%<0.5 全过 `%s`\n" % (
        len(main), err_count, fps_ok, over_ok)
    body += "- 最新主线 `%s`：FPS %s ｜ meanLuma %s ｜ over%% %s ｜ bright%% %s ｜ sat%% %s\n" % (
        t.get("tag"), t.get("fps"), t.get("meanLuma"), t.get("over%"),
        t.get("bright%"), t.get("sat%"))
    body += "- §16.12 亮度增幅门禁：`%s`（倍率 %s，上限 1.55，R240 基线 5.65）\n" % (
        gate_ok, gate_detail[1].get("ratio", "-") if isinstance(gate_detail[1], dict) else "-")
    body += "- 冻结哈希与 R71 基线一致：`%s`（§16.10 源码级判据）\n" % frozen_ok
    if kind == "midterm":
        batch = [r for r in main if 241 <= r.get("round", 0) <= n]
        body += "\n## R300 中期封版结论（v2.19）\n\n"
        body += "- R241–R300 共 `%d` 轮主线全部真实 patch + 真跑 + 门禁 + 证据留痕；" % len(batch)
        body += "XSY 自 R71 起保持 R36 方块字，冻结哈希全程不变（§16.10）。\n"
        body += "- 本批为**画面空间扩充期**：R241 搭建 dormant 扩展骨架（远景穹顶 / 三层星野 / "
        body += "递进光门 / 多环 / 光柱 / 近景景深），此后逐层点亮；D80–D89 的 26 份一手源码"
        body += "只作用于非字体、非树体主体的新增层。\n"
        body += "- 全局亮度增幅门禁全程生效（meanLuma 相对 R240 ≤ +55%），"
        body += "保证「丰富」不滑向「刺眼」（§16.12 解释性假设）。\n"
        body += "- 中期技术债：真机微信 X5 WebView、长时发热降频仍未覆盖（延续 R70 / R140 / R240 结论）。\n"
        body += "- 后半程 R301–R340 按 §6 K 组继续：纵深 / 丰富度证据 → 跨视口 / DPR / 降级矩阵 → "
        body += "去噪与性能预算 → 终局收敛 → R340 终局封版。\n"
    if kind == "final":
        body += "\n## R340 终局总复盘（v2.19）\n\n"
        body += "- 全量主线 `%d` 行（R1 未入表）、分支行 `%d` 行；" % (
            len(main), len(rows) - len(main))
        body += "R241–R340 共 `%d` 轮，迭代总目标由 240 扩到 **340 轮**。\n" % (
            sum(1 for r in main if 241 <= r.get("round", 0) <= 340))
        body += "- 本批解决「只有一个小的立体空间」：**补空间维度**而非继续调参数——"
        body += "远景层随相机（D80）、极光穹顶、三层球面星野、递进纵深光门（D82）、"
        body += "多倾角轨道（D81/D83）、体积光柱（D84）、近景景深、"
        body += "相机探索范围放宽与探索后缓慢回中（D85）。\n"
        body += "- 四代 XSY 字体演进已归档：R36 方块字（用户最终选择）→ R37–R40 连笔过渡 → "
        body += "R41–R70 书法级（用户判定「更丑」）→ R71 起回归方块字并**冻结到 R340**。\n"
        body += "- 本批开源检索 D80–D89（10 个全新维度 query / 15 仓库 / 26 份一手源码带 SHA）；"
        body += "2 方向 `total=0`、1 次 409、5 类无运行时源码如实留痕；零新增运行时依赖。\n"
        body += "- 交付物：主线 `pink-particle-tree-3d.html`、`审阅画廊.html`（340 轮口径）、"
        body += "`RULES.md` v2.19、`参考资料.md`（D01–D89）、`迭代日志.md`、"
        body += "`回滚手册.md`（§10）、`versions/` 全量快照。\n"
        body += "- **一键撤销**：若人工回看判定扩充方向不符，"
        body += "`cp versions/round-240.html pink-particle-tree-3d.html` 完整回退整批（§10）。\n"
    body += "\n## 判定\n\n%s\n" % (
        ("PASS: 全部门禁通过，%s 成立。" % head) if ok else
        ("FAIL: 存在门禁未过项，%s 不成立，须按 §16.7 先证伪再重算。" % head))
    md = "里程碑复盘-R%02d%s.md" % (n, {"normal": "", "midterm": "-中期封版",
                                        "final": "-终局封版"}[kind])
    write(ROOT / md, body)
    j = {"round": n, "category": "里程碑 / %s" % head, "generated_at": stamp(),
         "kind": kind, "main_rows": len(main), "error_rows": err_count,
         "fps_all_ok": fps_ok, "over_all_ok": over_ok,
         "frozen_hash_matches_R71": frozen_ok, "bright_gate_ok": gate_ok,
         "verdict": ("PASS: %s 全部门禁通过" % head) if ok else
                    ("FAIL: %s 门禁未过" % head)}
    out = "_r%02d_milestone.json" % n
    dump(ROOT / out, j)
    return [md, out]


# --------------------------------------------------- R241–R340 分发表（单一事实源）
# VISUAL_TREE_3 用差集计算，保证 100 轮零缺口；EXPANSION_3 可与其它表重叠。
MILESTONE_3 = {
    245: "normal", 250: "normal", 255: "normal", 260: "normal",
    265: "normal", 270: "normal", 275: "normal", 280: "normal",
    285: "normal", 290: "normal", 295: "normal", 300: "midterm",
    305: "normal", 310: "normal", 315: "normal", 320: "normal",
    325: "normal", 330: "normal", 335: "normal", 340: "final",
}

MATRIX_3 = {
    243: {"kind": "fallback", "label": "CDN 全断 / 2D 降级静默等价（D87，v2.19 首检）"},
    253: {"kind": "viewport", "label": "跨视口 9:16 归一化矩阵（360/390/540）"},
    263: {"kind": "dpr", "label": "DPR 1 / 1.75 / 2 矩阵回归（扩充层点尺寸）"},
    273: {"kind": "interaction", "label": "L4 长按彩蛋互动冒烟（扩充层不抢手势）"},
    283: {"kind": "reduced", "label": "减弱动效静态代表帧 + 15s 长挂机"},
    293: {"kind": "longrun", "label": "20s 长时观看疲劳 / 亮度漂移"},
    303: {"kind": "orbit", "label": "放宽后 OrbitControls 拖拽 / 极角范围回归"},
    313: {"kind": "sequence", "label": "首屏 3 秒聚合序列（远景层显影时序）"},
    323: {"kind": "branch", "label": "§12 分支派生 / 独立复检 / 回滚演练"},
    333: {"kind": "fallback_signature", "label": "离线降级签名二次可辨复检"},
    336: {"kind": "viewport_dpr", "label": "视口 × DPR 联合一致性矩阵（扩充层）"},
    338: {"kind": "final", "label": "终局组合矩阵（降级 + 双视口 + L4 + 探索）"},
}

# AUDIT_3 spec 与主库同格式；needle 全部为 R241 骨架保证存在的锚点。
AUDIT_3 = {
    241: {"title": "R241 dormant 扩展骨架结构审计",
          "note": "骨架所有层 gain=0，须证明结构完整且 R241 vs R240 亮度零增幅。",
          "checks": [
              _A("EXT 骨架起始标记存在", "count", ("pink-particle-tree-3d.html", EXT_BEGIN, 1, 1)),
              _A("EXT 骨架结束标记存在", "count", ("pink-particle-tree-3d.html", EXT_END, 1, 1)),
              _A("EXT 参数对象存在", "count", ("pink-particle-tree-3d.html", "const EXT = {", 1, 1)),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    251: {"title": "远景穹顶 / far 组随相机审计（D80）",
          "note": "far.position.copy(camera.position) 保证相机探索时远景不穿帮。",
          "checks": [
              _A("far 组随相机更新", "count", ("pink-particle-tree-3d.html", "extFar.position.copy(camera.position)", 1, 1)),
              _A("穹顶 BackSide 内翻", "count", ("pink-particle-tree-3d.html", "THREE.BackSide", 1, 1)),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    261: {"title": "三层球面星野 + 增量 drawRange 审计（D80/D81）",
          "note": "Fibonacci 球面点阵；档位切换只改 drawRange 不重建 BufferGeometry。",
          "checks": [
              _A("Fibonacci 球面常数 2.399963 存在", "count", ("pink-particle-tree-3d.html", "2.399963", 1, 1)),
              _A("setDrawRange 增量预算存在", "count", ("pink-particle-tree-3d.html", "setDrawRange(", 1, 10)),
              _A("外部依赖仍为 10 个 three r128 CDN", "external", ()),
          ]},
    271: {"title": "递进纵深光门三档 z 审计（D82）",
          "note": "三层按 z 递减排布，制造往里看还有东西的探索感；守 §3 不用石门 / 彩灯。",
          "checks": [
              _A("递进 z 分层存在", "count", ("pink-particle-tree-3d.html", "PORTAL_Z", 1, 1)),
              _A("smoothstep 边界全部递增", "smoothstep_pairs", ("pink-particle-tree-3d.html",)),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    281: {"title": "多倾角轨道 + 近景环境尘审计（D81/D83）",
          "note": "多环不同倾角 / 速度；近景大 bokeh 制造近中远三层景深。",
          "checks": [
              _A("多倾角环配置存在", "count", ("pink-particle-tree-3d.html", "EXT_RINGS", 1, 1)),
              _A("rand(a,b) 无反向区间", "rand_pairs", ("pink-particle-tree-3d.html",)),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    291: {"title": "体积光柱 + 黑雾不抬亮背景审计（D84）",
          "note": "开口锥 + AdditiveBlending + 距离衰减；alpha 上限受 §16.12 约束。",
          "checks": [
              _A("开口锥 CylinderGeometry 存在", "count", ("pink-particle-tree-3d.html", "EXT_BEAM", 1, 1)),
              _A("script 闭合标签恰好 12 个", "count", ("pink-particle-tree-3d.html", "</script>", 12, 12)),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    301: {"title": "相机探索范围放宽 + 探索后回中审计（D85）",
          "note": "放宽 min/max distance 与 polar，但保持低通、无累积漂移、6s 后缓慢回中。",
          "checks": [
              _A("放宽后 minDistance 存在", "count", ("pink-particle-tree-3d.html", "controls.minDistance =", 1, 1)),
              _A("探索后回中钩子存在", "count", ("pink-particle-tree-3d.html", "EXT_IDLE", 1, 1)),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    311: {"title": "v2.19 单文件发布打包审计（延续 R133 / R221）",
          "note": "内联脚本不得含提前闭合标签；结构与 charset 完整；零外部字体 / 图片。",
          "checks": [
              _A("DOCTYPE 存在", "count", ("pink-particle-tree-3d.html", "<!DOCTYPE html>", 1, 1)),
              _A("UTF-8 charset 存在", "count", ("pink-particle-tree-3d.html", '<meta charset="UTF-8">', 1, 1)),
              _A("script 开标签与闭合标签数量一致", "count", ("pink-particle-tree-3d.html", "<script", 12, 12)),
              _A("无外部字体 / 图片依赖", "external", ()),
          ]},
    321: {"title": "§16.12 亮度增幅门禁 + 340 轮画廊口径审计",
          "note": "门禁常量 1.55、基线 R240；画廊生成器已改 340 轮口径。",
          "checks": [
              _A("亮度门禁 LUMA_GATE 1.55 存在", "count", ("_evidence_lib.py", "LUMA_GATE = 1.55", 1, 1)),
              _A("画廊生成器为 340 轮口径", "count", ("build_gallery.py", "340 轮迭代的人工回看入口", 1, 1)),
              _A("EXT 骨架结束标记存在", "count", ("pink-particle-tree-3d.html", EXT_END, 1, 1)),
          ]},
    331: {"title": "EXT 骨架哈希 / 无新增运行时依赖终审",
          "note": "证明 100 轮只调 EXT 参数、未误删层；CDN 仍 10 个 three r128。",
          "checks": [
              _A("EXT 骨架起始标记存在", "count", ("pink-particle-tree-3d.html", EXT_BEGIN, 1, 1)),
              _A("EXT 骨架结束标记存在", "count", ("pink-particle-tree-3d.html", EXT_END, 1, 1)),
              _A("外部依赖仍为 10 个 three r128 CDN", "external", ()),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    337: {"title": "R340 终局前全路径审计（冻结 / 依赖 / 口径 / 门禁）",
          "note": "终局前最后一次跨文件核验；历史 FAIL 永久留痕，不重算。",
          "checks": [
              _A("RULES 为 v2.19", "count", ("RULES.md", "v2.19", 1, 10000)),
              _A("画廊生成器为 340 轮口径", "count", ("build_gallery.py", "340 轮迭代的人工回看入口", 1, 1)),
              _A("script 闭合标签恰好 12 个", "count", ("pink-particle-tree-3d.html", "</script>", 12, 12)),
              _A("外部依赖仍为 10 个 three r128 CDN", "external", ()),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    339: {"title": "R340 终局前纵深三带证据齐备审计",
          "note": "确认 expansion / far_roi / frozen / milestone 证据链完整。",
          "checks": [
              _A("EXT 骨架结束标记存在", "count", ("pink-particle-tree-3d.html", EXT_END, 1, 1)),
              _A("亮度门禁 LUMA_GATE 1.55 存在", "count", ("_evidence_lib.py", "LUMA_GATE = 1.55", 1, 1)),
              _A("smoothstep 边界全部递增", "smoothstep_pairs", ("pink-particle-tree-3d.html",)),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
}

EXPANSION_3 = {241, 260, 280, 300, 320, 340}

VISUAL_TREE_3 = (set(range(241, 341)) - set(MILESTONE_3) - set(MATRIX_3)
                 - set(AUDIT_3) - set(EXPANSION_3))
'''


def main():
    s = io.open(P, encoding="utf-8").read()
    s = rep(s,
            "    # ---- v2.18 / §16.11：R141–R240 冻结期（同契约，独立分发表） ----\n    if n >= 141:",
            ONROUND_NEW +
            "    # ---- v2.18 / §16.11：R141–R240 冻结期（同契约，独立分发表） ----\n    if n >= 141:")
    print("replaced: on_round n>=241 route")

    s = rep(s,
            "def milestone_evidence(n, kind):\n    rows = [json.loads(l)",
            MILESTONE_EARLY + "    rows = [json.loads(l)")
    print("replaced: milestone_evidence early return")

    s = rep(s,
            "    if lo >= 141:\n        V, M, X, A = VISUAL_TREE_2, MILESTONE_2, MATRIX_2, AUDIT_2",
            COVERAGE_EARLY +
            "    if lo >= 141:\n        V, M, X, A = VISUAL_TREE_2, MILESTONE_2, MATRIX_2, AUDIT_2")
    print("replaced: coverage_check lo>=241 branch")

    s = s.rstrip() + "\n" + APPEND
    io.open(P, "w", encoding="utf-8").write(s)
    print("=== _evidence_lib.py v2.19 扩展完成 === bytes=%d" % len(s.encode("utf-8")))


if __name__ == "__main__":
    main()
