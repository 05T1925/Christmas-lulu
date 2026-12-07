# -*- coding: utf-8 -*-
"""R241–R340 纯文本 dry-run：不启动浏览器、不写盘，逐轮模拟 100 个 patch 并全量断言。

验证项（与 `_run_r241_r340.py` 真跑同一套契约）：
  * 每个 old 在该轮开始时唯一匹配；patch 后冻结区块 SHA256 与轮前一致（§16.10）
  * `<script` / `</script>` 恒 12/12；外部依赖恒 10 个 three r128 CDN
  * EXT_BEGIN / EXT_END / const EXT = { / THREE.BackSide / 2.399963 / PORTAL_Z /
    EXT_RINGS / EXT_BEAM / EXT_IDLE / extFar.position.copy(camera.position) 各恒 1
  * setDrawRange( 1..10；controls.minDistance = 恒 1
  * smoothstep(a,b,..) 边界严格递增；rand(a,b) 无反向区间
  * 粒子 `const N` 预算 17228 不变；coverage_check(241,340) 全覆盖
"""
import io, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HTML = ROOT / "pink-particle-tree-3d.html"
# 以批次起点快照为基线，与真跑进度解耦：R241 骨架真跑插入主线后，
# 从当前主线再模拟一次 R241 patch 会产生重复的 EXT-SCENE 标记。
BASE_HTML = ROOT / "versions" / "round-240.html"
import _evidence_lib as EV
import _r241_ext_skeleton as SK


def read(p):
    return io.open(str(p), encoding="utf-8").read()


ANCHORS_1 = [EV.EXT_BEGIN, EV.EXT_END, "const EXT = {", "THREE.BackSide",
             "2.399963", "PORTAL_Z", "EXT_RINGS", "EXT_BEAM", "EXT_IDLE",
             "extFar.position.copy(camera.position)"]


def check_static(s, n, h0):
    assert EV.frozen_hash(s) == h0, "R%03d FROZEN VIOLATION" % n
    assert s.count("<script") == 12, "R%03d <script count %d" % (n, s.count("<script"))
    assert s.count("</script>") == 12, "R%03d </script count %d" % (n, s.count("</script>"))
    srcs = re.findall(r'<script\s+src="([^"]+)"', s)
    assert len(srcs) == 10 and all("three@0.128.0" in u for u in srcs), \
        "R%03d external deps changed" % n
    assert s.count("controls.minDistance =") == 1, \
        "R%03d controls.minDistance anchor count" % n
    if n >= 241:
        for a in ANCHORS_1:
            assert s.count(a) == 1, "R%03d anchor %r count=%d" % (n, a, s.count(a))
        dr = s.count("setDrawRange(")
        assert 1 <= dr <= 10, "R%03d setDrawRange count=%d" % (n, dr)
        assert EV.ext_hash(s)["found"], "R%03d EXT skeleton missing" % n
    pairs = re.findall(r"smoothstep\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,", s)
    bad = [(a, b) for a, b in pairs if float(a) >= float(b)]
    assert not bad, "R%03d smoothstep non-increasing %s" % (n, bad)
    rp = re.findall(r"rand\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)", s)
    rbad = [(a, b) for a, b in rp if float(a) > float(b)]
    assert not rbad, "R%03d rand reversed %s" % (n, rbad)
    nums = [int(x) for x in re.findall(r"const N = (?:Math\.round\()?(\d+)", s)]
    assert sum(nums) == 17228, "R%03d particle budget %d" % (n, sum(nums))


def main():
    rounds = SK.build_rounds()
    cov = EV.coverage_check(241, 340)
    print("coverage:", json.dumps(cov, ensure_ascii=False), flush=True)
    assert cov["all_covered"]
    assert BASE_HTML.exists(), "batch baseline versions/round-240.html missing"
    s = read(BASE_HTML)
    h0 = EV.frozen_hash(s)
    print("frozen baseline:", {k: v[:12] for k, v in h0.items()}, flush=True)
    check_static(s, 240, h0)
    rows = []
    for (n, cat, theme, patches, note) in rounds:
        before = len(s)
        for k, (old, new) in enumerate(patches):
            c = s.count(old)
            assert c == 1, "R%03d patch %d matched %d times: %r" % (n, k, c, old[:110])
            s = s.replace(old, new, 1)
        check_static(s, n, h0)
        if n == 241:
            for key in SK.GAIN_KEYS:
                line = SK.fmt_line(key, 0.0)
                assert s.count(line) == 1, "R241 dormant gain not zero: %s" % key
            print("R241 dormant: all 8 layer gains = 0.0000 (verified)", flush=True)
        rows.append({"round": n, "category": cat, "theme": theme[:36],
                     "patches": len(patches), "bytes_delta": len(s) - before})
        print("R%03d OK  patches=%d  bytes=%+6d  %s" %
              (n, len(patches), len(s) - before, cat), flush=True)
    eh = EV.ext_hash(s)
    print("=== DRY-RUN ALL GREEN ===", flush=True)
    print("final EXT skeleton:", json.dumps(eh, ensure_ascii=False), flush=True)
    print("final frozen hash :", json.dumps({k: v[:12] for k, v in EV.frozen_hash(s).items()},
                                            ensure_ascii=False), flush=True)
    print("final bytes       :", len(s.encode("utf-8")), flush=True)
    print("GAIN_SCALE        :", SK.GAIN_SCALE, flush=True)
    io.open(str(ROOT / "_r241_r340_dryrun.json"), "w", encoding="utf-8").write(
        json.dumps({"coverage": cov, "rounds": rows, "ext_skeleton": eh,
                    "gain_scale": SK.GAIN_SCALE, "verdict": "PASS"},
                   ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
