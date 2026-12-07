# -*- coding: utf-8 -*-
"""R492–R640 总控执行器（149 轮，把迭代总目标推进到 640/640）。

治理契约（RULES v2.23 / §16.20 / §16.18 / §16.15 / §16.12 / §16.10）：
  * 每轮真实 patch（唯一锚点）+ 真跑 `_check.py` + 零报错/FPS/过曝/亮度门禁 + 日志留痕 + 快照
  * **冻结哈希三重断言**：patch 前 / patch 后 / 写盘后各算一次两段冻结区块 SHA256，
    必须与 R71 基线一致；任一不一致立即中止整批（§16.10 唯一源码级判据）。
  * **EXT 骨架哈希断言**：每轮 `ext_hash()` 必须 found，证明逐轮只调 EXT 参数、
    不误删 / 不误增层（§16.15 反灌水）；源码溯源注释轮的字节增长如实留痕。
  * **§16.18 beam 结构守卫（M 组专属）**：每轮写盘后断言 `_audit_beam_guard()` 7/7 在位，
    证明 R491 的 `bottom` 渐隐 / P57-P58 双槽 / 逐帧驱动在 149 轮收敛中从未被调坏。
  * **§16.18 静态帧复验守卫（M 组专属）**：`STATIC_5` 8 个代表轮由 `on_round()` 真实派生
    base / raw_bottom 双变体，执行器随后核验 `_rNNN_static_guard.json` 的 `all_pass`；
    任一 FAIL 立即中止，不允许「结构改了但硬边悄悄复归」混过整批。
  * XSY 全程保持 R36 方块字；两段冻结区块内**一个字符都不改**。
  * **§16.12 亮度增幅硬门禁**：每轮在 `_check.py` 之外再断言 `bright_gate()` ——
    meanLuma 相对 R240 基线倍率 ≤ 1.55 且 over% < 0.5。
  * 每轮门禁后强制调用 `_evidence_lib.on_round()`；SOURCE_5 轮次重算
    `references_m/` 全部 22 份副本 SHA256 / Git blob SHA1（§16.20 唯一事实源）。
  * R550 中期封版；R640 终局总复盘与交付封版；批末重建画廊到 640 轮终态。
  * 本批 149 轮**不动任何 `const N` 粒子常量**（预算 17228 恒定），
    **不新增任何 script 开/闭标签**（12/12 恒定），不新增外部依赖 / 字体 / 图片；
    `publish/` 线上发布包（§16.19）全程不回改。
"""
import io, json, os, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HTML = ROOT / "pink-particle-tree-3d.html"
DATA = ROOT / "复检数据.jsonl"
LOG = ROOT / "迭代日志.md"
VER = ROOT / "versions"
env = dict(os.environ)
env["PYTHONIOENCODING"] = "utf-8"
PY = sys.executable

import _evidence_lib as EV
import _r492_m_skeleton as SK


def read(p):
    return io.open(str(p), encoding="utf-8").read()


def write(p, s):
    io.open(str(p), "w", encoding="utf-8").write(s)


def append(p, s):
    with io.open(str(p), "a", encoding="utf-8") as f:
        f.write(s)


def run_round(n, category, theme, patches, note):
    s = read(HTML)
    h_before = EV.frozen_hash(s)
    eh_before = EV.ext_hash(s)
    assert eh_before["found"], "R%03d EXT skeleton missing BEFORE patch" % n
    for k, (old, new) in enumerate(patches):
        c = s.count(old)
        if c != 1:
            raise RuntimeError("R%03d patch %d matched %d times: %r" % (n, k, c, old[:110]))
        s = s.replace(old, new, 1)
    # §16.10：patch 后立刻断言两段冻结区块哈希不变，失败即中止整批
    h_after = EV.frozen_hash(s)
    if h_before != h_after:
        raise RuntimeError("R%03d FROZEN VIOLATION: before=%s after=%s" %
                           (n, h_before, h_after))
    # §16.15：EXT 骨架必须仍在（逐轮只调参数 / 溯源注释只增不删层）
    eh_after = EV.ext_hash(s)
    assert eh_after["found"], "R%03d EXT skeleton missing AFTER patch" % n
    write(HTML, s)
    # 写盘再读一次，确保 CRLF 往返没有改变冻结区块（第三次断言）
    if EV.frozen_hash() != h_before:
        raise RuntimeError("R%03d FROZEN VIOLATION after disk write" % n)
    # §16.18 / §16.20 M 组专属：R491 修复结构在每轮写盘后必须 7/7 在位
    beam_checks, beam_ok, beam_detail = EV._audit_beam_guard()
    if not beam_ok:
        raise RuntimeError("R%03d §16.18 BEAM GUARD VIOLATION: %s" %
                           (n, json.dumps(beam_checks, ensure_ascii=False)))

    full_note = (note + "\n\n> **字形未变（冻结哈希不变）**：本轮仅改非字体参数 / 扩展层；"
                 "`buildLetters()` / `drawSignature2D()` 两段冻结区块 SHA256 与轮前一致，"
                 "见 `_r%02d_frozen.json`（v2.23 §16.10 / §16.20）。\n\n"
                 "> **R491 修复结构守卫**：`_audit_beam_guard()` 7/7 在位（§16.18）。" % n)
    cmd = [PY, "_check.py", str(n), "6000", "note"]
    r = subprocess.run(cmd, input=full_note, text=True, encoding="utf-8",
                       capture_output=True, cwd=str(ROOT), env=env)
    # §16.16 / v2.21-c · 运行期导航抖动与运行期门禁分离：
    # 仅对导航 / 会话级瞬时错误原样重试 1 次并留痕；门禁类失败与 patch 唯一匹配失败
    # 绝不重试（它们发生在更早阶段或由 GATE FAIL 显式抛出），避免掩盖真实问题。
    if r.returncode != 0:
        transient = any(k in (r.stderr or "") for k in
                        ("Page.goto", "TimeoutError", "Target closed", "net::ERR",
                         "Timeout 30000ms exceeded"))
        if transient:
            append(LOG, "\n> **R%03d 运行期导航抖动（v2.21-c / §16.16 沿用）**：`_check.py` 首次 "
                   "`Page.goto` 超时（远程 three r128 CDN 瞬时抖动）；补丁与门禁口径不变，"
                   "原样重试 1 次。\n" % n)
            r = subprocess.run(cmd, input=full_note, text=True, encoding="utf-8",
                               capture_output=True, cwd=str(ROOT), env=env)
        if r.returncode != 0:
            raise RuntimeError("R%03d _check.py failed: %s" % (n, r.stderr[-900:]))
    m = json.loads(r.stdout.strip())
    if m["errors"] or m["fps"] < 45 or m["over%"] >= 0.5:
        raise RuntimeError("R%03d GATE FAIL: %s" % (n, json.dumps(m, ensure_ascii=False)))
    # §16.12 扩充期专属硬门禁：相对 R240 基线亮度增幅 ≤ +55%
    gate_ok, gate_detail = EV.bright_gate(m)
    if not gate_ok:
        raise RuntimeError("R%03d §16.12 BRIGHT GATE FAIL: %s" %
                           (n, json.dumps(gate_detail, ensure_ascii=False)))
    append(LOG, "\n> 轮次类别：**%s** ｜ 主题：%s ｜ 冻结哈希 `%s…` 轮前轮后一致 ｜ "
           "EXT 骨架 `%s…` (%d→%d 字节) ｜ §16.18 beam 守卫 7/7 ｜ §16.12 亮度倍率 %s（上限 1.55）\n" %
           (category, theme, h_before["buildLetters"][:12],
            eh_after["sha256"][:12], eh_before["bytes"], eh_after["bytes"],
            gate_detail["ratio"]))
    ev_files = EV.on_round(n, category, m)
    # §16.18 / §16.20：静态帧复验代表轮必须真实 PASS，否则整批中止
    guard_note = ""
    if n in EV.STATIC_5:
        gj = json.loads(read(ROOT / ("_r%03d_static_guard.json" % n)))
        if not gj.get("all_pass") or not all(gj.get("checks", {}).values()):
            raise RuntimeError("R%03d §16.18 STATIC GUARD FAIL: %s" %
                               (n, gj.get("verdict", "")))
        guard_note = " [静态帧守卫 %.2f/%.2f PASS]" % (
            gj["base_edge_drop"], gj["raw_bottom_edge_drop"])
    print("R%03d OK  fps=%-3s luma=%-5s over%%=%-6s ratio=%-6s  %-28s [证据 %d 份]%s" %
          (n, m["fps"], m["meanLuma"], m["over%"], gate_detail["ratio"],
           theme[:28], len(ev_files), guard_note))
    sys.stdout.flush()
    return m


def seal(n, label, text):
    append(LOG, "\n---\n\n### %s · %s\n\n%s\n" % ("R%03d" % n, label, text))


def done_rounds():
    """从 复检数据.jsonl 读取已完成的主线轮次（断点续跑时重建 results）。"""
    if not DATA.exists():
        return {}
    rows = [json.loads(l) for l in io.open(str(DATA), encoding="utf-8") if l.strip()]
    return {r["round"]: r for r in rows
            if not r.get("branch") and 492 <= r.get("round", 0) <= 640}


def main():
    cov = EV.coverage_check(492, 640)
    print("coverage:", json.dumps(cov, ensure_ascii=False), flush=True)
    assert cov["all_covered"]
    ROUNDS = SK.build_rounds()
    assert len(ROUNDS) == 149, "ROUNDS must be 149, got %d" % len(ROUNDS)
    assert [r[0] for r in ROUNDS] == list(range(492, 641)), "round numbers not 492..640"
    h0 = EV.frozen_hash()
    print("frozen baseline:", {k: v[:12] for k, v in h0.items()}, flush=True)
    print("EXT skeleton baseline:", EV.ext_hash(), flush=True)
    print("beam guard baseline:", EV._audit_beam_guard()[1], flush=True)

    start = 492
    if "--from" in sys.argv:
        start = int(sys.argv[sys.argv.index("--from") + 1])
    assert 492 <= start <= 640, "--from must be in 492..640"
    stop = 640
    if "--to" in sys.argv:
        stop = int(sys.argv[sys.argv.index("--to") + 1])
    assert start <= stop <= 640, "--to must be in [start, 640]"
    results = {k: v for k, v in done_rounds().items() if k < start}
    print("resume from R%03d to R%03d, preloaded %d round(s)" %
          (start, stop, len(results)), flush=True)

    for (n, cat, theme, patches, note) in ROUNDS:
        if n < start or n > stop:
            continue
        results[n] = run_round(n, cat, theme, patches, note)
        if n == 550:
            seal(550, "R550 中期封版结论",
                 "R492–R550 共 59 轮全部真实 patch + 真跑 + 门禁 + 证据留痕；"
                 "XSY 自 R71 起保持 R36 方块字，冻结哈希全程不变（§16.10 源码级判据）。"
                 "本批为**静态帧复验驱动的修复与收敛期**（§16.18 / §16.20）：R491 已按四步法"
                 "真正修掉 D84 光柱底圆水平直边（P1–P5 因果链闭合），M 组每轮断言 beam 守卫 7/7、"
                 "STATIC_5 代表轮派生 base / raw_bottom 双变体验证硬边未复归——"
                 "「修复」不是一次性结构改动，而是 149 轮全程可复检的不变量。"
                 "M 组独立源码证据库 `references_m/` 22 份一手副本 / 82836 B（D121–D152，"
                 "20 high + 2 low），SHA256 与 Git blob SHA1 双通道逐轮重算；"
                 "R492 / R511 / R531 把 D135/D149、D131/D132/D97/D110、D147/D148/D142 "
                 "一手原典以纯注释钉回主线代码，零视觉影响、零新增依赖。"
                 "在线 URL 已于 R491 交付边界 ② 落地（§16.19），M 组不改动 `publish/`。"
                 "中期未覆盖技术债：真机微信 X5 WebView、长时发热降频（延续 R70 起的结论）。"
                 "后半程 R551–R640 按 §6 M 组继续：逐槽收敛 → 静态帧守卫 → "
                 "跨视口 / DPR / 降级矩阵 → 去噪与帧预算 → R640 终局封版。")
        if n == 640:
            seal(640, "R640 终局封版结论",
                 "R492–R640 共 149 轮（合并 R491 修复首轮即 M 组 150 轮，"
                 "迭代总目标由 490 扩到 **640 轮**）全部完成；R550 中期封版、R640 终局封版"
                 "各产出独立复盘。本批把「假设驱动修复 + 静态帧复验」从单轮样本升级为"
                 "整批不变量：每轮 beam 结构守卫 + 8 个代表轮双变体静态帧复验，"
                 "证明 149 轮逐槽收敛未令水平硬边复归。`references_m/` 与 L 组 `references/` "
                 "双证据库隔离留痕，广泛检索两轮证伪（多词 AND 过窄 → 宽松 query；"
                 "D135/D136 路径错误 → tree API 定位）原始报告不回改。"
                 "复用只作用于非字体、非树体主体层；R36 方块字（用户最终选择）自 R71 起"
                 "**冻结到 R640**。§16.10 / §16.12 / §16.13 / §16.14 / §16.15 / §16.17 / "
                 "§16.18 / §16.19 全部契约延续。批末重建审阅画廊到 640 轮终态；"
                 "一键撤销为 `cp versions/round-491.html pink-particle-tree-3d.html`（§12）。")

    print("=== 149 ROUNDS DONE ===", flush=True)
    write(ROOT / "_r492_r640_round_metrics.json",
          json.dumps(results, ensure_ascii=False, indent=2))
    subprocess.run([PY, "build_gallery.py"], cwd=str(ROOT), env=env, check=True)
    print("=== GALLERY REBUILT TO R640 ===", flush=True)
    assert EV.frozen_hash() == h0, "FINAL FROZEN HASH MISMATCH"
    assert EV.ext_hash()["found"], "FINAL EXT SKELETON MISSING"
    assert EV._audit_beam_guard()[1], "FINAL BEAM GUARD MISSING"
    print("=== FINAL FROZEN HASH + EXT SKELETON + BEAM GUARD OK ===", flush=True)


if __name__ == "__main__":
    main()
