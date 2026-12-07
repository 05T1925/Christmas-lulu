# -*- coding: utf-8 -*-
"""R241–R340 总控执行器（100 轮，把迭代总目标推进到 340/340）。

治理契约（RULES v2.19 / §16.12 / §16.4 / §16.8 / §16.10 / §16.11）：
  * 每轮真实 patch（唯一锚点）+ 真跑 `_check.py` + 零报错/FPS/过曝门禁 + 日志留痕 + 快照
  * **冻结哈希三重断言**：patch 前 / patch 后 / 写盘后各算一次
    `buildLetters()` / `drawSignature2D()` 两段冻结区块 SHA256，必须与 R71 基线一致；
    任一不一致立即中止整批（§16.10 唯一源码级判据）。
  * XSY 全程保持 R36 方块字；两段冻结区块内**一个字符都不改**。
  * **§16.12 亮度增幅硬门禁**：每轮在 `_check.py` 之外再断言
    `bright_gate()` —— meanLuma 相对 R240 基线倍率 ≤ 1.55 且 over% < 0.5；
    任一越界即整批中止，把该轮标为口径越界 FAIL 永久留痕。
  * 每轮门禁后强制调用 `_evidence_lib.on_round()`，note 声称的证据必须真实生成；
    视觉主题轮追加远景 ROI，扩充期轮次产出三带纵深判定。
  * R300 中期封版；R340 终局总复盘与交付封版；批末重建画廊到 340 轮终态。
  * 本批 100 轮**不动任何 `const N` 粒子常量**（预算 17228 恒定），
    **不新增任何 script 开/闭标签**（12/12 恒定），不新增外部依赖 / 字体。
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
import _r241_ext_skeleton as SK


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
    write(HTML, s)
    # 写盘再读一次，确保 CRLF 往返没有改变冻结区块（第三次断言）
    if EV.frozen_hash() != h_before:
        raise RuntimeError("R%03d FROZEN VIOLATION after disk write" % n)

    full_note = (note + "\n\n> **字形未变（冻结哈希不变）**：本轮仅改非字体参数；"
                 "`buildLetters()` / `drawSignature2D()` 两段冻结区块 SHA256 与轮前一致，"
                 "见 `_r%02d_frozen.json`（v2.19 §16.10 / §16.12）。" % n)
    cmd = [PY, "_check.py", str(n), "6000", "note"]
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
           "§16.12 亮度倍率 %s（上限 1.55）\n" %
           (category, theme, h_before["buildLetters"][:12], gate_detail["ratio"]))
    ev_files = EV.on_round(n, category, m)
    print("R%03d OK  fps=%-3s luma=%-5s over%%=%-6s ratio=%-6s  %-26s [证据 %d 份]" %
          (n, m["fps"], m["meanLuma"], m["over%"], gate_detail["ratio"],
           theme[:26], len(ev_files)))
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
            if not r.get("branch") and 241 <= r.get("round", 0) <= 340}


def main():
    cov = EV.coverage_check(241, 340)
    print("coverage:", json.dumps(cov, ensure_ascii=False), flush=True)
    assert cov["all_covered"]
    ROUNDS = SK.build_rounds()
    assert len(ROUNDS) == 100, "ROUNDS must be 100, got %d" % len(ROUNDS)
    assert [r[0] for r in ROUNDS] == list(range(241, 341)), "round numbers not 241..340"
    assert SK.GAIN_SCALE == 60.0, "GAIN_SCALE must be the calibrated 60.0, got %s" % SK.GAIN_SCALE
    h0 = EV.frozen_hash()
    print("frozen baseline:", {k: v[:12] for k, v in h0.items()}, flush=True)
    print("GAIN_SCALE:", SK.GAIN_SCALE, flush=True)

    # 断点续跑：--from N 跳过已完成轮次，results 从 jsonl 重建，保证批末 metrics 仍为全 100 轮
    start = 241
    if "--from" in sys.argv:
        start = int(sys.argv[sys.argv.index("--from") + 1])
    assert 241 <= start <= 340, "--from must be in 241..340"
    # --to N：单轮 / 分段试跑用；批末仍会重建画廊并复核冻结哈希
    stop = 340
    if "--to" in sys.argv:
        stop = int(sys.argv[sys.argv.index("--to") + 1])
    assert start <= stop <= 340, "--to must be in [start, 340]"
    results = {k: v for k, v in done_rounds().items() if k < start}
    print("resume from R%03d to R%03d, preloaded %d round(s)" %
          (start, stop, len(results)), flush=True)

    for (n, cat, theme, patches, note) in ROUNDS:
        if n < start or n > stop:
            continue
        results[n] = run_round(n, cat, theme, patches, note)
        if n == 300:
            seal(300, "R300 中期封版结论",
                 "R241–R300 共 60 轮全部真实 patch + 真跑 + 门禁 + 证据留痕；"
                 "XSY 自 R71 起保持 R36 方块字，冻结哈希全程不变（§16.10 源码级判据）。"
                 "本批为**画面空间扩充期**：R241 搭建 dormant 扩展骨架（远景穹顶 / 三层星野 / "
                 "递进光门 / 多环 / 光柱 / 近景景深），此后逐层点亮；D80–D89 的 26 份一手源码"
                 "只作用于非字体、非树体主体的新增层。§16.12 亮度增幅门禁全程生效，"
                 "保证「丰富」不滑向「刺眼」。中期未覆盖技术债：真机微信 X5 WebView、长时发热降频。"
                 "后半程 R301–R340 按 §6 K 组继续。")
        if n == 340:
            seal(340, "R340 终局封版结论",
                 "R241–R340 共 100 轮（用户字面「再进行一百轮」→ 240 扩到 340）全部完成；"
                 "R300 中期封版、R340 终局封版各产出独立复盘。"
                 "本批把「只有一个小的立体空间」扩充为近 / 中 / 远三层景深，"
                 "主线字形仍为用户指定的 R36 方块字，冻结到 R340。"
                 "批末重建审阅画廊到 340 轮终态；一键撤销为 "
                 "`cp versions/round-240.html pink-particle-tree-3d.html`（§10）。")

    print("=== 100 ROUNDS DONE ===", flush=True)
    write(ROOT / "_r241_r340_round_metrics.json",
          json.dumps(results, ensure_ascii=False, indent=2))
    subprocess.run([PY, "build_gallery.py"], cwd=str(ROOT), env=env, check=True)
    print("=== GALLERY REBUILT TO R340 ===", flush=True)
    assert EV.frozen_hash() == h0, "FINAL FROZEN HASH MISMATCH"
    print("=== FINAL FROZEN HASH OK ===", flush=True)


if __name__ == "__main__":
    main()
