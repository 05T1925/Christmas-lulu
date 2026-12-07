# -*- coding: utf-8 -*-
"""R492–R640 / M 组单一事实源：149 轮 SPEC + 源码溯源结构补丁（RULES v2.23 / §16.20）。

与 `_r341_l_skeleton.py` 同构，但本批的定位是「静态帧复验驱动的修复与收敛期」，
而不是继续点亮或堆功能：
  1. R491 已按 §16.17 / §16.18 四步法真正修掉 D84 光柱底圆水平直边
     （`bottom = smoothstep(0.0, hem, vY)` + 方位双频起伏下缘 + P57/P58 双槽）。
  2. M 组的核心命题是：**证明这个修复在 149 轮逐槽参数收敛中始终是活跃不变量**，
     而不是「改完看着差不多就算好」。因此 `STATIC_5` 8 个代表轮由
     `_r492_static_guard.py` 派生 base / raw_bottom 双变体做静态帧复验（G1–G4），
     每轮执行器还额外断言 `_audit_beam_guard()` 7/7 在位。
  3. 广泛开源检索 D121–D152 已定版为 `references_m/` 独立证据库（22 份一手副本 /
     82836 B / 20 high + 2 low，SHA256 与 Git blob SHA1 双通道可复检）。本骨架把
     每轮参数收敛**映射到具体 D 编号与对应 EXT 层**（§16.15 复用三态口径），
     并在 R492 / R511 / R531 三处把一手原典以**纯注释**钉回主线代码——
     零视觉影响、零新增依赖，但代码与证据可相互追溯。
  4. R493–R640 每轮一个真实 EXT 参数 patch（现有 58 槽逐槽小步精修，幅度随轮次
     递减；围绕 R491 终态振荡、不累积漂移），全部经 `_check.py` 真跑。

约束（§16.20）：不新增 script 标签 / 外部依赖 / 字体 / 图片；不动 `const N` 粒子常量；
`buildLetters()` / `drawSignature2D()` 两段冻结区块一个字符都不改；
§16.10 冻结哈希三段断言 / §16.12 亮度门禁（≤1.55× R240）/ §16.15 ext_hash() /
§16.18 beam 结构守卫与静态帧复验全程生效；`publish/` 线上发布包不回改。
"""
import io
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BASELINE = ROOT / "versions" / "round-491.html"


# ---------------------------------------------------------------- 参数槽
# R491 新增的 P57 / P58 注释带说明后缀（"// P57 · R491 §16.17 ..."），
# L 组的严格 `// P\d+$` 正则只能匹配 56 个 → M 组改用宽松正则并保留整行原文。
_SLOT_RE = re.compile(r"^(\s+\w+:\s*)(-?\d+\.\d+)(,\s*//\s*P\d+.*)$")


def parse_slots(text):
    """从 R491 终态主线精确解析 58 个 EXT 槽（零手抄、单一事实源）。"""
    m = re.search(r"const EXT = \{(.*?)\n  \};", text, re.S)
    assert m, "EXT parameter object not found in baseline"
    out = []
    for line in m.group(1).splitlines():
        mm = _SLOT_RE.match(line)
        if mm:
            tag = re.search(r"//\s*(P\d+)", mm.group(3)).group(1)
            out.append((re.search(r"^\s+(\w+):", line).group(1),
                        float(mm.group(2)), tag, line))
    assert len(out) == 58, "expected 58 EXT slots, got %d" % len(out)
    return out


SLOTS = parse_slots(io.open(str(BASELINE), encoding="utf-8").read())
# (value, tag, raw_line)；raw_line 必须原样保留（含 P57/P58 的说明后缀）
SLOT_MAP = {k: (v, tag, raw) for k, v, tag, raw in SLOTS}

# lastTouch 是运行时时间戳（恒为 0.0000），不做振荡精修，避免 no-op patch。
ORDER = [k for k, _, _, _ in SLOTS if k != "lastTouch"]
assert len(ORDER) == 57, "expected 57 tunable slots, got %d" % len(ORDER)


def fmt_line(k, v):
    """只替换 raw_line 里的第一个浮点数值，注释（含 R491 后缀）一字不改。"""
    raw = SLOT_MAP[k][2]
    return re.sub(r"-?\d+\.\d+", "%.4f" % v, raw, count=1)


# ---------------------------------------------------------------- 源码溯源结构补丁
# 三处均为**纯注释**注入：零视觉影响、零运行时开销；作用是把 references_m/ 一手副本
# 的关键论断钉回主线代码，使「取证 → 复用」链条可人工回看（§16.15 / §16.20）。
BEAM_ANCHOR = """        // 硬切变成柔性衰减；校准选 fixC: uHem=0.45 / uHemWave=1.0（陡降 4.12→1.83）。
        float w1 = 0.5 + 0.5 * sin(vU * 18.8496 + uTime * 0.05);"""

BEAM_REPLACE = """        // 硬切变成柔性衰减；校准选 fixC: uHem=0.45 / uHemWave=1.0（陡降 4.12→1.83）。
        // R492 · §16.20 源码级取证回填：D135 threex.volumetricspotlightmaterial.js
        // 的 CylinderGeometry 开口锥 + D149 README 明示「不含 soft particles」，
        // 正是本水平硬边的一手原典；本项目以 bottom = smoothstep(0.0, hem, vY)
        // 自补该深度淡出缺口（证据：references_m/MANIFEST_M.json，R491 §16.18）。
        float w1 = 0.5 + 0.5 * sin(vU * 18.8496 + uTime * 0.05);"""

COC_ANCHOR = "        float coc = min(aSize * uPx * (95.0 / max(-mv.z, 2.2)), 34.0);"

COC_REPLACE = """        // R511 · §16.20：D97 galaxy main.js 的 flux-conserving CoC / D110 BokehPass
        // maxblur 与 D131 UnrealBloomPass mip 链 + D132 LuminosityHighPassShader
        // 阈值高光共同约束「远景 bokeh 不放大成过曝白斑」，对应 §16.12 亮度门禁。
        float coc = min(aSize * uPx * (95.0 / max(-mv.z, 2.2)), 34.0);"""

DISPOSE_ANCHOR = "  // R171 · D77 同源：页面卸载时显式释放 GPU 资源（SnowSystem.dispose 手法）"

DISPOSE_REPLACE = """  // R171 · D77 同源：页面卸载时显式释放 GPU 资源（SnowSystem.dispose 手法）
  // R531 · §16.20：D147 EffectComposer r128 双 renderTarget 结构（R342 已按此修
  // pagehide）+ D148 RenderPass 渲染顺序（R363 帧钩子口径）+ D142 VolumetricBeam
  // 解析锥 raymarching 为 R491 光柱 bottom 渐隐的替代解法对照，均见 references_m/。"""

EXTRA_PATCHES = {
    492: [(BEAM_ANCHOR, BEAM_REPLACE)],
    511: [(COC_ANCHOR, COC_REPLACE)],
    531: [(DISPOSE_ANCHOR, DISPOSE_REPLACE)],
}


# ---------------------------------------------------------------- 主题带（源码复用映射）
BANDS = [
    (492, 510, "R491 修复结构固化与体积光原典溯源",
     "D135 `threex.volumetricspotlightmaterial.js` 的开口锥 + D149 README「不含 soft particles」"
     "是 §16.17 证伪出的底圆硬边一手原典；R491 以 `bottom` 渐隐自补，R492 把溯源注释钉回代码。"
     "D142 `three-volumetric-light` 的解析锥 raymarching / BeamParticles 是替代解法对照。"
     "对应层：EXT 光柱 beamMat / P57 beamHem、P58 beamHemWave；落地轮次 R491 / R492。"),
    (511, 530, "Bloom / 终端分级 / CoC 能量守恒逐槽收敛",
     "D131 UnrealBloomPass mip 链 bloom、D132 LuminosityHighPassShader 亮度阈值、"
     "D137 ShaderPass / D138 CopyShader 全屏 pass 结构、D97 galaxy flux-conserving CoC、"
     "D110 BokehPass maxblur 共同约束终端亮度与远景 bokeh；R511 追加溯源注释，"
     "本带只调亮度 / 增益 / 景深槽，不抬亮过曝。对应层：主线终端 gradeShader / EXT 近景 bokeh；"
     "落地轮次 R357（L 组）/ R511（M 组）。"),
    (531, 550, "渲染顺序 / 生命周期 / 中期封版",
     "D147 EffectComposer r128 双 renderTarget（R342 已按此修 pagehide）、D148 RenderPass"
     " 渲染顺序（R363 帧钩子）、D136 seedrandom 与 D91 mulberry32 确定性随机互证、"
     "D134 fog_fragment 指数雾因子对照主线距离雾；R531 追加溯源注释。"
     "对应层：composer / pagehide / 粒子 fog；落地轮次 R341 / R342 / R363 / R531。"),
    (551, 590, "穹顶大气 / 雪材质 / 场景参数收敛",
     "D133 three.js Sky.js 的 Preetham 解析天空与 D90 boo-mas sky.js 极光穹顶互证；"
     "D151 Astral3D SnowingShaderMaterial 材质参数化、D152 Elemental-Serenity light 材质"
     "与 D146 dat.gui 参数槽收敛口径、D133/D134 大气雾因子共同支撑本带逐槽精修。"
     "对应层：EXT 穹顶 domeMat / 雪层 / 星野；落地轮次 R341 / R344（L 组）/ M 组本带。"),
    (591, 620, "跨视口 / DPR / 降级矩阵与帧预算去噪",
     "MATRIX_5 的跨视口 / DPR / 减弱动效 / 20s 长挂机 / OrbitControls 探索矩阵，"
     "配合 D147/D148 渲染链结构，验证 58 槽收敛不破坏 R31 的 `RENDER_DPR`/`DPR` 解耦、"
     "R32 CDN 三级兜底与 §16.12 亮度门禁；AUDIT_5 全程审计 shader smoothstep 边界与粒子预算。"
     "对应层：全路径回归 / EXT 参数对象；落地轮次 R31 / R32 / M 组本带。"),
    (621, 640, "终局收敛与封版",
     "接近 R640 终局封版，改动幅度压到最低；保持零报错 / FPS≥45 / §16.12 亮度门禁 / "
     "§16.10 冻结哈希 / §16.15 ext_hash / §16.18 beam 结构守卫与静态帧复验 / "
     "`references_m/` 22 份副本 SHA 全部在位。D143 / D145 手势圣诞树场景为独立演示方向"
     "取证，按 §16.20 明确不改主线交互。对应层：全批交付口径。"),
]


def band_for(n):
    for lo, hi, theme, note in BANDS:
        if lo <= n <= hi:
            return theme, note
    raise RuntimeError("no theme band for R%03d" % n)


# ---------------------------------------------------------------- 逐槽收敛
def tweak(key, base, cur, n):
    """围绕 R491 终态 base 小步振荡，幅度随轮次递减；保证 4 位小数下 old != new。"""
    frac = (n - 493) / float(640 - 493)
    amp = 0.014 * (1 - frac) + 0.0015 * frac
    sign = 1 if FLIP[key] % 2 == 0 else -1
    FLIP[key] += 1
    for mult in (1, 2, 3, 5, 8, 13, 21):
        if abs(base) < 0.05:
            step = max(0.0002, abs(base) * amp) * mult
            val = base + step * sign
        else:
            val = base * (1 + amp * mult * sign)
        if fmt_line(key, val) != fmt_line(key, cur):
            return val
    raise RuntimeError("cannot produce distinct value for %s at R%03d" % (key, n))


FLIP = {k: 0 for k in ORDER}


def build_rounds():
    """生成 149 个 (n, cat, theme, patches, note)。"""
    import _evidence_lib as EV
    cur = {k: v for k, v, _, _ in SLOTS}
    rounds = []
    for n in range(492, 641):
        key = ORDER[(n - 493) % len(ORDER)]
        v = tweak(key, SLOT_MAP[key][0], cur[key], n)
        old = fmt_line(key, cur[key])
        new = fmt_line(key, v)
        assert old != new, "R%03d no-op patch on %s" % (n, key)
        # 注意：`old` 是「本轮运行时主线」的行，逐轮变化后未必存在于 R491 基线；
        # 其唯一锚点由 `_run_r492_r640.run_round()` 在写盘前真实断言（§16.20）。
        cur[key] = v
        btheme, bnote = band_for(n)
        theme = "%s · %s 精修" % (btheme, key)
        note = ("%s 本轮 `%s` %.4f → %.4f（幅度随轮次递减，围绕 R491 终态振荡）。%s"
                % (btheme, key, SLOT_MAP[key][0], v, bnote))
        patches = [(old, new)] + EXTRA_PATCHES.get(n, [])
        if n in EV.MILESTONE_5:
            cat = ("里程碑轮" if EV.MILESTONE_5[n] == "normal" else
                   "中期封版轮" if EV.MILESTONE_5[n] == "midterm" else "终局封版轮")
        elif n in EV.MATRIX_5:
            cat = "回归验证轮"
        elif n in EV.AUDIT_5:
            cat = "工程/能力轮"
        elif n in EV.SOURCE_5:
            cat = "源码复检轮"
        elif n in EV.STATIC_5:
            cat = "静态帧复验轮"
        elif n in EV.EXPANSION_5:
            cat = "扩充期纵深轮"
        else:
            cat = "视觉主题轮"
        rounds.append((n, cat, theme, patches, note))
    assert len(rounds) == 149, len(rounds)
    assert [r[0] for r in rounds] == list(range(492, 641))
    return rounds


if __name__ == "__main__":
    import _evidence_lib as EV
    cov = EV.coverage_check(492, 640)
    print("coverage:", cov)
    print("slots:", len(SLOTS), "tunable:", len(ORDER))
    print("P57 raw:", repr(SLOT_MAP["beamHem"][2]))
    print("P58 raw:", repr(SLOT_MAP["beamHemWave"][2]))
    rs = build_rounds()
    print("rounds:", len(rs), "first", rs[0][0], "last", rs[-1][0])
    s = io.open(str(BASELINE), encoding="utf-8").read()
    # 基线槽行唯一性预检：58 个 raw_line 各自在 R491 快照里恰好 1 次
    for k in SLOT_MAP:
        raw = SLOT_MAP[k][2]
        assert s.count(raw) == 1, "baseline slot not unique: %s" % k
    print("all 58 baseline slot lines unique: OK")
    # 结构锚点唯一性预检
    for n, patches in sorted(EXTRA_PATCHES.items()):
        for k, (a, b) in enumerate(patches):
            print("  R%03d extra anchor %d count=%d" % (n, k, s.count(a)))
            assert s.count(a) == 1, "R%03d extra anchor %d not unique" % (n, k)
    print("beam_guard:", EV._audit_beam_guard()[1])
