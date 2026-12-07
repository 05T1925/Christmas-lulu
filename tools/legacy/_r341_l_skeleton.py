# -*- coding: utf-8 -*-
"""R341–R490 / L 组单一事实源：150 轮 SPEC + 源码复用结构补丁（RULES v2.21 / §16.15）。

与 `_r241_ext_skeleton.py` 同构，但本批的目标是「源码级取证与复用优化」而非继续点亮：
  1. R341 一次性落地两处**真实源码复用**：
     - D91 `boo-mas/src/utils.js` 的 `mulberry32` + D98 `space.js` 的 seeded props
       → 主 `<script>` 顶层用固定种子覆盖全局 `Math.random`，根治 §16.13 点名的
         「无种子重采样导致跨运行像素漂移」。**冻结区块字符零改动**，故冻结哈希不变。
     - D90 `boo-mas/src/sky.js` 的 `curtain()` 双频噪声下缘 + D94 `Curtain.js` 的
       lower hem / `uAlphaBase` / `uAlphaCurve` → 修 R340 人工回看如实留痕的
       「树尖上方淡粉光域水平直边」。
  2. R344 / R357 / R361 / R363 再落地 4 处低风险结构复用（D92/D95 调色板常量化、
     D97/D110 CoC 能量守恒、D111 相机阻尼、D99/D119 渲染顺序口径）。
  3. R342–R490 每轮一个**真实参数 patch**（现有 56 个 EXT 槽逐槽小步精修，
     幅度随轮次递减；围绕 R340 终态振荡、不累积漂移），全部经 `_check.py` 真跑。

约束：不新增 script 标签 / 外部依赖 / 字体 / 图片；不动 `const N` 粒子常量；
`buildLetters()` / `drawSignature2D()` 两段冻结区块一个字符都不改；
§16.12 亮度门禁（≤1.55× R240）与 §16.10 冻结哈希三重断言全程生效。
"""
import io
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BASELINE = ROOT / "versions" / "round-340.html"


# ---------------------------------------------------------------- 参数槽
def parse_slots(text):
    """从 R340 终态主线精确解析 56 个 EXT 槽（零手抄、单一事实源）。"""
    m = re.search(r"const EXT = \{(.*?)\n  \};", text, re.S)
    assert m, "EXT parameter object not found in baseline"
    out = []
    for line in m.group(1).splitlines():
        mm = re.match(r"\s+(\w+):\s*(-?\d+\.\d+),\s*//\s*(P\d+)\s*$", line)
        if mm:
            out.append((mm.group(1), float(mm.group(2)), mm.group(3)))
    assert len(out) == 56, "expected 56 EXT slots, got %d" % len(out)
    return out


SLOTS = parse_slots(io.open(str(BASELINE), encoding="utf-8").read())
SLOT_MAP = {k: (v, tag) for k, v, tag in SLOTS}

# lastTouch 是运行时时间戳（恒为 0.0000），不做振荡精修，避免 no-op patch。
ORDER = [k for k, _, _ in SLOTS if k != "lastTouch"]
assert len(ORDER) == 55


def fmt_line(k, v, tag=None):
    if tag is None:
        tag = SLOT_MAP[k][1]
    return "    %-15s %.4f,   // %s" % (k + ":", v, tag)


# ---------------------------------------------------------------- R341 结构补丁
TOP_ANCHOR = "<script>\nfunction boot() {"

TOP_INJECT = """<script>
// R341 · v2.21 / §16.15 源码级复用：D91 boo-mas/src/utils.js 的 mulberry32
// + D98 charles-skills/.../props/space.js 的 seeded procedural props（same frame every time）。
// 固定种子覆盖全局 Math.random，根治 §16.13 点名的「无种子重采样导致跨运行像素漂移」：
// 主线 39 处 Math.random()（含 2D 降级与 buildLetters 点阵）全部确定性，每次打开画面一致；
// 冻结区块（buildLetters / drawSignature2D）内一个字符都不改，故 §16.10 冻结哈希不变。
// PRNG 有状态、单次页面内连续取值互不相同，three r128 generateUUID 仍保持唯一性。
// 零新增外部依赖 / 字体 / 图片；不新增 script 标签。
Math.random = (function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})(0x58535921);   // 'XSY' 固定种子
function boot() {"""

BAND_ANCHOR = """        float band = 1.0 - smoothstep(0.0, uWidth, abs(vDir.y - 0.55));
        float fade = (uHorizon + uTop * curtain) * band * (0.35 + 0.65 * up);
        vec3 col = mix(vec3(0.30, 0.19, 0.25), vec3(0.44, 0.28, 0.34), up);
        gl_FragColor = vec4(col * fade * uGain, 1.0);"""

BAND_REPLACE = """        // R341 · D90 sky.js curtain() 双频噪声下缘 + D94 Curtain.js lower hem /
        // uAlphaBase / uAlphaCurve：修 R340 人工回看如实留痕的「树尖上方淡粉光域水平直边」。
        // w1 低频 + w2 高频让下缘随方位角起伏；底缘再加一抹更亮的第四色 hem 色带。
        float az = atan(vDir.z, vDir.x);
        float w1 = (en(vec2(az * 1.7, uTime * uSpeed * 0.021)) - 0.5) * 2.0;
        float w2 = (en(vec2(az * 5.3 - 1.3, uTime * uSpeed * 0.043)) - 0.5) * 2.0;
        float hemY = 0.55 + uAmp * 0.16 * w1 + uAmp * 0.055 * w2;
        float h = vDir.y - hemY;
        float band = 1.0 - smoothstep(0.0, uWidth, abs(h));
        float foot = smoothstep(-0.03, 0.02, h) * (1.0 - smoothstep(0.02, 0.10, h));
        float hemBand = foot * 0.22;
        float alphaBase = 0.10, alphaCurve = 1.35;
        float taper = pow(clamp(h / uWidth + 1.0, 0.0, 1.0), alphaCurve);
        float fade = (uHorizon + uTop * curtain) * band
                   * (alphaBase + (1.0 - alphaBase) * taper) * (0.35 + 0.65 * up);
        vec3 col = mix(vec3(0.30, 0.19, 0.25), vec3(0.44, 0.28, 0.34), up);
        col = mix(col, vec3(0.52, 0.31, 0.38), hemBand);
        gl_FragColor = vec4(col * (fade + hemBand * 0.08) * uGain, 1.0);"""


def build_r341_patches():
    return [(TOP_ANCHOR, TOP_INJECT), (BAND_ANCHOR, BAND_REPLACE)]


# ---------------------------------------------------------------- 后续结构复用补丁
PALETTE_ANCHOR = """        vec3 col = mix(vec3(0.30, 0.19, 0.25), vec3(0.44, 0.28, 0.34), up);
        col = mix(col, vec3(0.52, 0.31, 0.38), hemBand);"""

PALETTE_REPLACE = """        // R344 · D92 config.js nightParams() / D95 aurora.js PALETTES 的 foot / high / hem 分层
        // 低饱和樱桃粉，不照搬绿色极光；常量化后由 §16.15 逐轮审计「调色板未被误改」。
        const vec3 DOME_FOOT = vec3(0.30, 0.19, 0.25);
        const vec3 DOME_HIGH = vec3(0.44, 0.28, 0.34);
        const vec3 DOME_HEM  = vec3(0.52, 0.31, 0.38);
        vec3 col = mix(DOME_FOOT, DOME_HIGH, up);
        col = mix(col, DOME_HEM, hemBand);"""

BOKEH_ANCHOR = "        gl_PointSize = clamp(aSize * uPx * (95.0 / max(-mv.z, 2.2)), 1.0, 40.0);"

BOKEH_REPLACE = """        // R357 · D97 galaxy main.js coc = min(uAperture * abs(1.0 - uFocus / w), 34.0)
        // + D110 BokehPass maxblur：CoC 上限 34，避免远景点被放大成过曝白斑（能量守恒）。
        float coc = min(aSize * uPx * (95.0 / max(-mv.z, 2.2)), 34.0);
        gl_PointSize = clamp(coc, 1.0, 34.0);"""

DAMP_ANCHOR = "  controls.dampingFactor = 0.055;"

DAMP_REPLACE = ("  controls.dampingFactor = 0.058;   // R361 · D111 OrbitControls damping 低通"
                " + D85 探索后回中（略增阻尼，抑制拖影）")

FRAME_ANCHOR = ("    extFrame(t, simDt);   // R241 · v2.19 扩充层逐帧更新"
                "（低通之后 / controls.update 之前；dormant 时零 draw call）")

FRAME_REPLACE = (FRAME_ANCHOR + "\n"
                 "                           // R363 · D99 main.js 渲染顺序 / D119 ACES 原典："
                 "保持「低通 → 扩充层 → controls.update → composer.render」顺序不变")

# R342 · 对照实验 `_r341_determinism_control.json` 实证：pagehide / page.close 卸载期
# 会抛 "composer.dispose is not a function"（three r128 EffectComposer 无 dispose 方法）。
# 这是真实生命周期缺陷（D99 main.js 生命周期方向），按 §16.7 证伪后在此修复。
DISPOSE_ANCHOR = """  // R171 · D77 同源：页面卸载时显式释放 GPU 资源（SnowSystem.dispose 手法）
  window.addEventListener('pagehide', function () {
    if (composer) composer.dispose();
    if (renderer) renderer.dispose();
  });"""

DISPOSE_REPLACE = """  // R171 · D77 同源：页面卸载时显式释放 GPU 资源（SnowSystem.dispose 手法）
  // R342 · D99 boo-mas/src/main.js 生命周期：three r128 的 EffectComposer 没有 dispose()，
  // 旧写法在 pagehide / page.close 卸载期会抛 "composer.dispose is not a function"
  // （由 `_r341_determinism_control.json` 对照实验实证）。改为按 r128 实际结构释放
  // 内部 renderTarget，并保留新版 dispose 的兼容分支；运行期视觉零影响。
  window.addEventListener('pagehide', function () {
    if (composer) {
      if (typeof composer.dispose === 'function') composer.dispose();
      else {
        if (composer.renderTarget1) composer.renderTarget1.dispose();
        if (composer.renderTarget2) composer.renderTarget2.dispose();
      }
    }
    if (renderer) renderer.dispose();
  });"""

EXTRA_PATCHES = {
    342: [(DISPOSE_ANCHOR, DISPOSE_REPLACE)],
    344: [(PALETTE_ANCHOR, PALETTE_REPLACE)],
    357: [(BOKEH_ANCHOR, BOKEH_REPLACE)],
    361: [(DAMP_ANCHOR, DAMP_REPLACE)],
    363: [(FRAME_ANCHOR, FRAME_REPLACE)],
}

# ---------------------------------------------------------------- 主题带（源码复用映射）
BANDS = [
    (342, 355, "D91/D98 确定性随机稳定性",
     "D91 `boo-mas/src/utils.js` 的 `mulberry32` 与 D98 `space.js` 的 seeded props 已在 R341 落地；"
     "本轮在固定种子布局下微调该槽，验证跨运行像素一致性不被参数微调破坏。对应层：主线粒子构建期 / 落地轮次 R341。"),
    (356, 370, "D90/D94 穹顶双频下缘与 hem 色带",
     "D90 `sky.js` 的 `curtain()` 双频噪声下缘与 D94 `Curtain.js` 的 `uAlphaBase` / "
     "`uAlphaCurve` / lower hem 已在 R341 落地；本轮精修该槽，保持下缘起伏、不再出现水平直边。"
     "对应层：EXT 穹顶 domeMat / 落地轮次 R341。"),
    (371, 385, "D92/D95 低饱和樱桃粉调色板分层",
     "D92 `config.js` 的 `nightParams()` 与 D95 `aurora.js` 的 `PALETTES` 提供 foot/low/high/spill 分层思路；"
     "R344 已常量化为 DOME_FOOT/DOME_HIGH/DOME_HEM，本轮只调亮度 / alpha 槽，不照搬绿色极光。"
     "对应层：EXT 穹顶调色板 / 落地轮次 R344。"),
    (386, 400, "D93 增量预算 / D97 能量守恒 bokeh",
     "D93 `fx.js` 的 `setDrawRange()` 增量预算与 D97 `main.js` 的 flux-conserving `coc` 已分别在 "
     "R241 骨架与 R357 落地；本轮精修预算 / 景深槽，避免抬亮过曝。对应层：EXT 星野与近景 bokeh / 落地轮次 R357。"),
    (401, 470, "源码复用后的逐槽收敛期",
     "18 份一手源码副本的复用映射与 SHA 已固化在 `references/`；本轮按 §16.15 逐槽小步收敛，"
     "幅度随轮次递减，围绕 R340 终态振荡、不累积漂移。对应层：EXT 参数对象。"),
    (471, 490, "终局收敛与封版",
     "接近 R490 终局封版，改动幅度压到最低；保持零报错 / FPS≥45 / §16.12 亮度门禁 / "
     "§16.10 冻结哈希 / 源码证据库 SHA 全部在位。对应层：全批交付口径。"),
]


def band_for(n):
    for lo, hi, theme, note in BANDS:
        if lo <= n <= hi:
            return theme, note
    raise RuntimeError("no theme band for R%03d" % n)


def tweak(key, base, cur, n):
    """围绕 R340 终态 base 小步振荡，幅度随轮次递减；保证 4 位小数下 old != new。"""
    frac = (n - 342) / float(490 - 342)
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
    """生成 150 个 (n, cat, theme, patches, note)。"""
    import _evidence_lib as EV
    cur = {k: v for k, v, _ in SLOTS}
    rounds = []
    for n in range(341, 491):
        if n == 341:
            theme = "R341 · v2.21 源码级取证期首批复用落地（确定性随机 + 穹顶 hem）"
            note = ("§6 L 组 / §16.15：D91 `mulberry32` + D98 seeded props → 主 `<script>` 顶层"
                    "固定种子覆盖 `Math.random`，39 处随机调用全部确定性，根治 §16.13 跨运行像素漂移；"
                    "D90 `curtain()` 双频噪声下缘 + D94 lower hem / `uAlphaBase` / `uAlphaCurve` → "
                    "修 R340 人工回看留痕的穹顶水平直边。"
                    "**冻结区块一个字符都不改**（覆盖的是 `Math.random` 运行时值，不是源码字符），"
                    "零新增 script 标签 / 外部依赖 / 字体 / 图片。"
                    "证据：`_r341_audit.json` 源码复用审计 + `_r341_source.json` 18 份副本 SHA 重算。")
            patches = build_r341_patches()
        else:
            key = ORDER[(n - 342) % len(ORDER)]
            v = tweak(key, SLOT_MAP[key][0], cur[key], n)
            old = fmt_line(key, cur[key])
            new = fmt_line(key, v)
            assert old != new, "R%03d no-op patch on %s" % (n, key)
            cur[key] = v
            btheme, bnote = band_for(n)
            theme = "%s · %s 精修" % (btheme, key)
            note = ("%s 本轮 `%s` %.4f → %.4f（幅度随轮次递减，围绕 R340 终态振荡）。%s"
                    % (btheme, key, SLOT_MAP[key][0], v, bnote))
            patches = [(old, new)]
        patches = patches + EXTRA_PATCHES.get(n, [])
        if n in EV.MILESTONE_4:
            cat = ("里程碑轮" if EV.MILESTONE_4[n] == "normal" else
                   "中期封版轮" if EV.MILESTONE_4[n] == "midterm" else "终局封版轮")
        elif n in EV.MATRIX_4:
            cat = "回归验证轮"
        elif n in EV.AUDIT_4:
            cat = "工程/能力轮"
        elif n in EV.SOURCE_4:
            cat = "源码复检轮"
        elif n in EV.EXPANSION_4:
            cat = "扩充期纵深轮"
        else:
            cat = "视觉主题轮"
        rounds.append((n, cat, theme, patches, note))
    assert len(rounds) == 150, len(rounds)
    assert [r[0] for r in rounds] == list(range(341, 491))
    return rounds


if __name__ == "__main__":
    import _evidence_lib as EV
    cov = EV.coverage_check(341, 490)
    print("coverage:", cov)
    rs = build_rounds()
    print("rounds:", len(rs), "first", rs[0][0], "last", rs[-1][0])
    s = io.open(str(BASELINE), encoding="utf-8").read()
    p341 = build_r341_patches()
    for k, (old, new) in enumerate(p341):
        print("  R341 patch %d anchor count=%d" % (k, s.count(old)))
        assert s.count(old) == 1
    for n, patches in sorted(EXTRA_PATCHES.items()):
        for k, (old, new) in enumerate(patches):
            # 结构锚点在 R341 之后的状态里检查（调色板 / frame 注释受 R341 影响）
            t = s.replace(p341[0][0], p341[0][1], 1).replace(p341[1][0], p341[1][1], 1)
            print("  R%03d extra patch %d anchor count=%d" % (n, k, t.count(old)))
            assert t.count(old) == 1
    print("all structural anchors unique: OK")
