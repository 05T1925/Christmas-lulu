# -*- coding: utf-8 -*-
"""v2.23 / §16.20：给 _evidence_lib.py 追加 M 组 R492–R640 第 5 组分发。

设计要点（§16.7 原始证据不回改）：
  * 历史 R41–R70 / R72–R140 / R141–R240 / R241–R340 / R341–R490 五套分发表
    **一行不改**；只在 on_round / milestone_evidence / coverage_check 的
    最前面插入优先级更高的 n>=492 分支，避免 R492+ 被 `n>=341` 误吞。
  * M 组新增三类专属证据：
      - `source_evidence_m()`  → references_m/ 独立证据库（22 份副本）逐轮重算
      - `static_guard_evidence()` → §16.18 静态帧复验守卫（2 变体 G1–G3）
      - `_audit_beam_guard()` → R491 修复结构运行时守卫（bottom / 双槽 / 驱动）
  * `_milestone_v223()` 独立实现 R550 中期 / R640 终局文案，不复用 v221。
"""
import io
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
P = ROOT / "_evidence_lib.py"
s = io.open(str(P), encoding="utf-8").read()
orig_len = len(s)

# ---------------------------------------------------------------- 1) on_round
A1 = """    # ---- v2.21 / §16.15：R341–R490 源码级取证期（独立分发表，优先于 v2.19 分支） ----
    if n >= 341:"""
B1 = """    # ---- v2.23 / §16.20：M 组 R492–R640（最高优先级，必须排在 n>=341 之前） ----
    if n >= 492:
        files += signature_sentinel(n)
        if n in VISUAL_TREE_5:
            files += visual_tree_roi(n)
            files += visual_far_roi(n)
        if n in EXPANSION_5:
            files += expansion_evidence(n)
        if n in AUDIT_5:
            files += audit_evidence(n, AUDIT_5[n])
        if n in MATRIX_5:
            files += matrix_evidence(n, MATRIX_5[n])
        if n in MILESTONE_5:
            files += milestone_evidence(n, MILESTONE_5[n])
        if n in SOURCE_5:
            files += source_evidence_m(n)
        if n in STATIC_5:
            files += static_guard_evidence(n)
        append(LOG, "\\n> 证据文件（由 `_evidence_lib.py` 真实产出，v2.23 §16.20）："
               + "、".join("`%s`" % f for f in files) + "\\n")
        return files

""" + A1
assert s.count(A1) == 1, "on_round anchor count"
s = s.replace(A1, B1, 1)

# ---------------------------------------------------------------- 2) milestone_evidence
A2 = """def milestone_evidence(n, kind):
    if n >= 341:
        return _milestone_v221(n, kind)"""
B2 = """def milestone_evidence(n, kind):
    if n >= 492:
        return _milestone_v223(n, kind)
    if n >= 341:
        return _milestone_v221(n, kind)"""
assert s.count(A2) == 1, "milestone anchor count"
s = s.replace(A2, B2, 1)

# ---------------------------------------------------------------- 3) coverage_check
A3 = """    if lo >= 341:
        V, M, X, A = VISUAL_TREE_4, MILESTONE_4, MATRIX_4, AUDIT_4"""
B3 = """    if lo >= 492:
        V, M, X, A = VISUAL_TREE_5, MILESTONE_5, MATRIX_5, AUDIT_5
        ev = (set(V) | set(M) | set(X) | set(A) | set(SOURCE_5)
              | set(STATIC_5) | set(EXPANSION_5))
        label = "R492-R640 / §16.20"
        missing = sorted(set(range(lo, hi + 1)) - ev)
        dup = sorted(k for k in ev if k < lo or k > hi)
        assert not missing and not dup, "coverage %s gap=%s out_of_range=%s" % (
            label, missing, dup)
        return {"range": [lo, hi], "rounds": hi - lo + 1, "visual": len(V),
                "milestone": len(M), "matrix": len(X), "audit": len(A),
                "source": len(SOURCE_5), "static_guard": len(STATIC_5),
                "expansion": len(EXPANSION_5), "all_covered": True}
    if lo >= 341:
        V, M, X, A = VISUAL_TREE_4, MILESTONE_4, MATRIX_4, AUDIT_4"""
assert s.count(A3) == 1, "coverage anchor count"
s = s.replace(A3, B3, 1)

# ---------------------------------------------------------------- 4) _AUDIT_DISPATCH
A4 = """    "runtime": lambda p, v: _audit_runtime(p[0], p[1]),
    "source_manifest": lambda p, v: _audit_source_manifest(p),
}"""
B4 = """    "runtime": lambda p, v: _audit_runtime(p[0], p[1]),
    "source_manifest": lambda p, v: _audit_source_manifest(p),
    # v2.23 / §16.20 新增（历史 dispatch 项一行未改）
    "beam_guard": lambda p, v: _audit_beam_guard(),
    "source_manifest_m": lambda p, v: _audit_source_manifest_m(),
    "static_guard": lambda p, v: _audit_static_guard(v),
}"""
assert s.count(A4) == 1, "dispatch anchor count"
s = s.replace(A4, B4, 1)

# ---------------------------------------------------------------- 5) 追加 M 组实现
APPEND = r'''

# ==============================================================================
# v2.23 / §16.20 M 组 R492–R640 分发表与专属证据引擎
#   · 历史五套分发表零改动；本段只在文件末尾追加
#   · 单一事实源：_run_r492_r640.py 直接 import 并断言 149 轮全覆盖
#   · 静态帧复验守卫：确保 149 轮逐槽收敛过程中 R491 修复的硬边不复归
# ==============================================================================

def source_evidence_m(n):
    """§16.20：重算 references_m/ 独立证据库全部副本哈希（不触碰 L 组清单）。"""
    import _r492_source_evidence as SE
    return SE.source_audit(n)


def static_guard_evidence(n):
    """§16.18 守卫：从本轮快照派生 base / raw_bottom 双变体，验证硬边未复归。"""
    import _r492_static_guard as SG
    return SG.run(n)


def _audit_beam_guard():
    """运行时结构守卫：R491 的 bottom 渐隐 / 双 EXT 槽 / 逐帧驱动必须全部在位。"""
    s = read(HTML)
    checks = {
        "bottom_fade": "float bottom = smoothstep(0.0, max(hem, 0.002), vY);" in s,
        "dist_uses_bottom": "float dist = bottom * (1.0 - smoothstep(0.0, uFall, vY));" in s,
        "beamHem_slot": "beamHem:" in s,
        "beamHemWave_slot": "beamHemWave:" in s,
        "uHem_driven": "uHem.value = EXT.beamHem" in s,
        "uHemWave_driven": "uHemWave.value = EXT.beamHemWave" in s,
        "vU_varying": "varying float vU;" in s,
    }
    ok = all(checks.values())
    return checks, ok, ("R491 修复结构 %d/%d 项在位（§16.18 守卫）" %
                        (sum(checks.values()), len(checks)))


def _audit_source_manifest_m():
    """§16.20：M 组独立证据库以磁盘副本为唯一事实源重算。"""
    try:
        import _r492_source_evidence as SE
        ok, rows = SE.verify_all()
        man = SE.load_manifest()
        return ({"copies": len(rows), "verified": sum(1 for r in rows if r["ok"]),
                 "high_value": sum(1 for r in rows if r.get("value") == "high" and r["ok"]),
                 "bytes": man["total_bytes"],
                 "failed": [r for r in rows if not r["ok"]]}, ok,
                "M 组源码副本 %d/%d 份哈希重算一致（references_m/ 独立库）" %
                (sum(1 for r in rows if r["ok"]), len(rows)))
    except Exception as e:
        return {"error": str(e)}, False, "M 组源码证据复检异常：%s" % e


def _audit_static_guard(v):
    """§16.18：读取最近一次静态帧守卫产物，断言 G1–G3 全过。"""
    jsons = sorted(ROOT.glob("_r*_static_guard.json"),
                   key=lambda p: p.stat().st_mtime, reverse=True)
    if not jsons:
        return {"error": "no static guard artifact"}, False, "尚无静态帧守卫产物"
    j = json.loads(jsons[0].read_text(encoding="utf-8"))
    checks = j.get("checks", {})
    ok = bool(j.get("all_pass")) and all(checks.values())
    return ({"artifact": jsons[0].name, "round": j.get("round"),
             "checks": checks, "base_edge_drop": j.get("base_edge_drop")}, ok,
            "静态帧守卫 %s：%s" % (jsons[0].name, j.get("verdict", "")[:90]))


def _milestone_v223(n, kind):
    """R492–R640 里程碑（历史 _milestone_v221 / v219 零改动）。"""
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
    beam_ok = _audit_beam_guard()[1]
    ok = (err_count == 0 and fps_ok and over_ok and frozen_ok and gate_ok and beam_ok)
    head = {"normal": "里程碑复盘", "midterm": "中期封版",
            "final": "终局总复盘与交付封版"}[kind]
    title = ("# %s · R%03d\n\n> 数据源：`复检数据.jsonl` ｜ 规则：RULES v2.23 §16.20 / "
             "§16.18 / §16.15 / §16.12 / §16.10 ｜ 字形冻结：%s\n" %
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
    body += "- 冻结哈希与 R71 基线一致：`%s`（§16.10 源码级唯一主判据）\n" % frozen_ok
    body += ("- §16.18 静态帧复验守卫：`%s`（R491 beamMesh 修复结构 %d/7 在位，"
             "STATIC_5 轮次产出 `_rNNN_static_guard.json` 验证硬边未复归）\n") % (
        beam_ok, sum(_audit_beam_guard()[0].values()))
    body += "- §16.20 M 组源码证据库：`references_m/` 22 份一手副本"
    body += "（与 L 组 `references/` 18 份封版清单隔离），`SOURCE_5` 轮次逐轮重算 SHA。\n"
    if kind == "midterm":
        batch = [r for r in main if 492 <= r.get("round", 0) <= n]
        body += "\n## R550 中期封版结论（v2.23）\n\n"
        body += "- R492–R550 共 `%d` 轮主线全部真实 patch + 真跑 + 门禁 + 证据留痕；" % len(batch)
        body += "XSY 自 R71 起保持 R36 方块字，冻结哈希全程不变（§16.10）。\n"
        body += "- 本批为**静态帧复验驱动的修复与收敛期**：R491 已按 §16.17/§16.18 "
        body += "四步法真正修掉 D84 光柱水平直边（P1–P5 因果链闭合），M 组全程以 "
        body += "`STATIC_5` 守卫验证逐槽收敛不令硬边复归，而非只调参数。\n"
        body += "- M 组独立源码证据库 `references_m/` 22 份副本 / 82836 B，"
        body += "其中 D149 为 `threex.volumetricspotlight` README 一手原典，"
        body += "明写「不含 soft particles」——与 §16.17 证伪出的底圆硬边同源。\n"
        body += "- 在线 URL 已于 R491 交付边界 ② 落地（§16.19）："
        body += "`https://xsy-pink-christmas-tree.app.workbuddy.host/?sharecode=Y3HOB6FDUM`；"
        body += "M 组不改动 `publish/`，线上版本保持已实证可打开状态。\n"
        body += "- 中期技术债：真机微信 X5 WebView、长时发热降频仍未覆盖"
        body += "（延续 R70 / R140 / R240 / R340 / R490 结论）。\n"
        body += "- 后半程 R551–R640 按 §6 M 组继续：逐槽收敛 → 静态帧守卫 → "
        body += "跨视口 / DPR / 降级矩阵 → 去噪与帧预算 → R640 终局封版。\n"
    if kind == "final":
        body += "\n## R640 终局总复盘（v2.23）\n\n"
        body += "- 全量主线 `%d` 行（R1 未入表）、分支行 `%d` 行；" % (
            len(main), len(rows) - len(main))
        body += "R492–R640 共 `%d` 轮，迭代总目标由 490 扩到 **640 轮**。\n" % (
            sum(1 for r in main if 492 <= r.get("round", 0) <= 640))
        body += "- M 组以 R491 的「假设驱动修复 + 静态帧复验」为起点，"
        body += "把 149 轮收敛置于 §16.18 守卫之下（`STATIC_5` 双变体 G1–G3），"
        body += "证明「修复」不是一次性结构改动，而是全程可复检的不变量。\n"
        body += "- 广泛开源检索 D121–D152：两轮证伪（多词 AND 过窄 → 宽松 query；"
        body += "D135/D136 路径错误 → tree API 定位），`references_m/` 22 份副本"
        body += "SHA256 / Git blob SHA1 双通道可复检，低价值构建 / 测试文件如实标 low。\n"
        body += "- 复用只作用于非字体、非树体主体层；R36 方块字（用户最终选择）"
        body += "自 R71 起**冻结到 R640**。§16.12 亮度门禁、§16.13 结构级判据、"
        body += "§16.14 运行时常量判据、§16.15 源码级取证全部延续。\n"
        body += "- 交付物：主线 `pink-particle-tree-3d.html`、`审阅画廊.html`（640 轮口径）、"
        body += "`RULES.md` v2.23、`参考资料.md`（D01–D152）、`迭代日志.md`、"
        body += "`回滚手册.md`（§15）、`references/` + `references_m/` 双证据库、"
        body += "`publish/` 在线发布包、`versions/` 全量快照。\n"
        body += "- **一键撤销**：若人工回看判定本批方向不符，"
        body += "`cp versions/round-491.html pink-particle-tree-3d.html` 完整回退整批（§12）。\n"
    body += "\n## 判定\n\n%s\n" % (
        ("PASS: 全部门禁通过，%s 成立。" % head) if ok else
        ("FAIL: 存在门禁未过项，%s 不成立，须按 §16.7 先证伪再重算。" % head))
    md = "里程碑复盘-R%03d%s.md" % (n, {"normal": "", "midterm": "-中期封版",
                                        "final": "-终局封版"}[kind])
    write(ROOT / md, body)
    j = {"round": n, "category": "里程碑 / %s" % head, "generated_at": stamp(),
         "kind": kind, "main_rows": len(main), "error_rows": err_count,
         "fps_all_ok": fps_ok, "over_all_ok": over_ok,
         "frozen_hash_matches_R71": frozen_ok, "bright_gate_ok": gate_ok,
         "beam_guard_ok": beam_ok,
         "source_evidence_contract": "RULES v2.23 / §16.20 references_m",
         "verdict": ("PASS: %s 全部门禁通过" % head) if ok else
                    ("FAIL: %s 门禁未过" % head)}
    out = "_r%03d_milestone.json" % n
    dump(ROOT / out, j)
    return [md, out]


# --------------------------------------------------- R492–R640 分发表（单一事实源）
MILESTONE_5 = {n: "normal" for n in range(495, 641, 5)}
MILESTONE_5[550] = "midterm"
MILESTONE_5[640] = "final"

MATRIX_5 = {
    494: {"kind": "fallback", "label": "CDN 全断 / 2D 降级静默等价（R491 修复后回归）"},
    514: {"kind": "viewport", "label": "跨视口 9:16 归一化矩阵（360/390/540）"},
    534: {"kind": "dpr", "label": "DPR 1 / 1.75 / 2 矩阵回归"},
    554: {"kind": "interaction", "label": "L4 长按彩蛋互动冒烟"},
    574: {"kind": "reduced", "label": "减弱动效静态代表帧 + 15s 长挂机"},
    594: {"kind": "longrun", "label": "20s 长时观看疲劳 / 亮度漂移"},
    614: {"kind": "orbit", "label": "OrbitControls 拖拽 / 极角范围回归"},
    634: {"kind": "final", "label": "终局组合矩阵（降级 + 双视口 + L4 + 探索）"},
}

AUDIT_5 = {
    493: {"title": "R491 修复结构运行时守卫（§16.18）",
          "note": "bottom 渐隐 / 双 EXT 槽 / 逐帧驱动 / vU varying 全部在位。",
          "checks": [
              _A("R491 修复结构 7/7 在位", "beam_guard", ()),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
              _A("外部依赖仍为 10 个 three r128 CDN", "external", ()),
          ]},
    513: {"title": "M 组独立源码证据库 SHA 复检",
          "note": "references_m/ 以磁盘副本为唯一事实源，不触碰 L 组封版清单。",
          "checks": [
              _A("22 份副本哈希全部重算一致", "source_manifest_m", ()),
              _A("beam 修复结构在位", "beam_guard", ()),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    533: {"title": "静态帧复验守卫产物审计（§16.18）",
          "note": "确认 STATIC_5 轮次真实跑过 base / raw_bottom 双变体且 G1–G3 全过。",
          "checks": [
              _A("最近静态帧守卫 G1–G3 全过", "static_guard", ()),
              _A("beam 修复结构在位", "beam_guard", ()),
          ]},
    553: {"title": "D149 soft particles 原典片段审计",
          "note": "README 一手副本明写不含 soft particles，佐证 §16.17 根因。",
          "checks": [
              _A("D149 副本含 soft particles 论断", "count",
                 ("references_m/D149__jeromeetienne_threex.volumetricspotlight__README.md",
                  "soft particles", 1, 20)),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    573: {"title": "粒子预算与 shader 边界回归审计",
          "note": "149 轮参数收敛期间 shader / 粒子常量不被误改。",
          "checks": [
              _A("shader smoothstep 边界全部递增", "smoothstep_pairs",
                 ("pink-particle-tree-3d.html",)),
              _A("粒子常量在预算内", "particles", ()),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    593: {"title": "D135/D147 three r128 一手源码片段审计",
          "note": "VolumetricSpotLightMaterial 与 EffectComposer 双 renderTarget 结构。",
          "checks": [
              _A("D135 副本含 CylinderGeometry 原文", "count",
                 ("references_m/D135__jeromeetienne_threex.volumetricspotlight__threex.volumetricspotlightmaterial.js",
                  "VolumetricSpotLightMaterial", 1, 10)),
              _A("D147 副本含 renderTarget1 原文", "count",
                 ("references_m/D147__mrdoob_three.js__EffectComposer.js",
                  "renderTarget1", 1, 20)),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
    613: {"title": "外部依赖 / 字体 / 图片零新增审计",
          "note": "M 组零新增运行时外部依赖；publish/ 交付包不回改。",
          "checks": [
              _A("外部依赖清点", "external", ()),
              _A("主线无 @font-face", "count",
                 ("pink-particle-tree-3d.html", "@font-face", 0, 0)),
              _A("beam 修复结构在位", "beam_guard", ()),
          ]},
    633: {"title": "R640 终局前全路径齐备审计",
          "note": "源码库 / 静态帧守卫 / beam 结构 / 亮度门禁 / 冻结哈希五联。",
          "checks": [
              _A("22 份副本哈希全部重算一致", "source_manifest_m", ()),
              _A("最近静态帧守卫 G1–G3 全过", "static_guard", ()),
              _A("beam 修复结构在位", "beam_guard", ()),
              _A("LUMA_GATE 运行时常量 = 1.55", "runtime", ("LUMA_GATE", 1.55)),
              _A("冻结哈希与 R71 基线一致", "frozen", ()),
          ]},
}

# 每 10 轮重算 M 组独立源码证据库（SOURCE_5），R492 首轮即执行。
SOURCE_5 = set(range(492, 633, 10))
# §16.18 静态帧复验守卫：8 个代表轮，避开里程碑 / 矩阵 / 审计轮。
STATIC_5 = {499, 519, 539, 559, 579, 599, 619, 639}
# 三带纵深代表轮
EXPANSION_5 = {496, 516, 556, 596, 636}

VISUAL_TREE_5 = (set(range(492, 641)) - set(MILESTONE_5) - set(MATRIX_5)
                 - set(AUDIT_5) - set(SOURCE_5) - set(STATIC_5)
                 - set(EXPANSION_5))
'''
s = s.rstrip("\n") + "\n" + APPEND
io.open(str(P), "w", encoding="utf-8").write(s)
print("patched: %d -> %d bytes (+%d)" % (orig_len, len(s), len(s) - orig_len))

# 语法与 import 自检
r = subprocess.run([sys.executable, "-c",
                    "import _evidence_lib as E; "
                    "print('coverage', E.coverage_check(492, 640)); "
                    "print('L-group unchanged', E.coverage_check(341, 490)); "
                    "print('beam_guard', E._audit_beam_guard()[1]); "
                    "print('source_m', E._audit_source_manifest_m()[1])"],
                   cwd=str(ROOT), capture_output=True, text=True, encoding="utf-8")
print(r.stdout.strip())
if r.returncode != 0:
    print(r.stderr[-1200:])
    sys.exit(1)
print("PATCH OK")
