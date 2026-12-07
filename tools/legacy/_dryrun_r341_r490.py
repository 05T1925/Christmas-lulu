# -*- coding: utf-8 -*-
"""R341–R490 纯文本 dry-run：不启动浏览器、不写盘，逐轮模拟 150 个 patch 并全量断言。

验证项（与 `_run_r341_r490.py` 真跑同一套契约）：
  * 每个 old 在该轮开始时唯一匹配；patch 后冻结区块 SHA256 与 R71 基线一致（§16.10）
  * `<script` / `</script>` 恒 12/12；外部依赖恒 10 个 three r128 CDN
  * EXT_BEGIN / EXT_END / const EXT = { / THREE.BackSide / 2.399963 / PORTAL_Z /
    EXT_RINGS / EXT_BEAM / EXT_IDLE / extFar.position.copy(camera.position) 各恒 1
  * R341 后：Math.random = 恒 1、0x58535921 恒 1、mulberry32 恒 2、hemBand ≥ 2
  * smoothstep(a,b,..) 边界严格递增；rand(a,b) 无反向区间
  * 粒子 `const N` 预算 17228 不变；coverage_check(341,490) 全覆盖
  * 终态内联 JS 交给 `node --check` 做语法校验（GLSL 在模板字符串内）
"""
import io, json, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
# 以批次起点快照为基线，与真跑进度解耦。
BASE_HTML = ROOT / "versions" / "round-340.html"
import _evidence_lib as EV
import _r341_l_skeleton as SK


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
    for a in ANCHORS_1:
        assert s.count(a) == 1, "R%03d anchor %r count=%d" % (n, a, s.count(a))
    dr = s.count("setDrawRange(")
    assert 1 <= dr <= 10, "R%03d setDrawRange count=%d" % (n, dr)
    assert EV.ext_hash(s)["found"], "R%03d EXT skeleton missing" % n
    if n >= 341:
        assert s.count("Math.random =") == 1, "R%03d Math.random override count" % n
        assert s.count("0x58535921") == 1, "R%03d seed literal count" % n
        assert s.count("mulberry32") == 2, "R%03d mulberry32 count" % n
        assert s.count("hemBand") >= 2, "R%03d hemBand count" % n
    pairs = re.findall(r"smoothstep\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,", s)
    bad = [(a, b) for a, b in pairs if float(a) >= float(b)]
    assert not bad, "R%03d smoothstep non-increasing %s" % (n, bad)
    rp = re.findall(r"rand\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)", s)
    rbad = [(a, b) for a, b in rp if float(a) > float(b)]
    assert not rbad, "R%03d rand reversed %s" % (n, rbad)
    nums = [int(x) for x in re.findall(r"const N = (?:Math\.round\()?(\d+)", s)]
    assert sum(nums) == 17228, "R%03d particle budget %d" % (n, sum(nums))


def js_syntax_check(s):
    """抽取两个内联 <script> 的 JS，交给 node --check 校验语法。"""
    blocks = re.findall(r"<script>\s*(.*?)\s*</script>", s, re.S)
    assert len(blocks) == 2, "expected 2 inline script blocks, got %d" % len(blocks)
    js = "\n;\n".join(blocks)
    tmp = ROOT / "_dryrun_r341_r490_syntax.js"
    io.open(str(tmp), "w", encoding="utf-8").write(js)
    r = subprocess.run(["node", "--check", str(tmp)], capture_output=True,
                       text=True, encoding="utf-8", cwd=str(ROOT))
    if r.returncode != 0:
        raise RuntimeError("JS SYNTAX FAIL: " + (r.stderr or "")[-800:])
    return len(js.encode("utf-8"))


def main():
    rounds = SK.build_rounds()
    cov = EV.coverage_check(341, 490)
    print("coverage:", json.dumps(cov, ensure_ascii=False), flush=True)
    assert cov["all_covered"]
    assert BASE_HTML.exists(), "batch baseline versions/round-340.html missing"
    s = read(BASE_HTML)
    h0 = EV.frozen_hash(s)
    h71_path = ROOT / "versions" / "round-71.html"
    assert h0 == EV.frozen_hash(read(h71_path)), "baseline frozen hash != R71"
    print("frozen baseline:", {k: v[:12] for k, v in h0.items()}, flush=True)
    check_static(s, 340, h0)
    rows = []
    for (n, cat, theme, patches, note) in rounds:
        before = len(s)
        for k, (old, new) in enumerate(patches):
            c = s.count(old)
            assert c == 1, "R%03d patch %d matched %d times: %r" % (n, k, c, old[:110])
            s = s.replace(old, new, 1)
        check_static(s, n, h0)
        if n == 341:
            print("R341 structural reuse: mulberry32 + curtain()/hem landed; "
                  "frozen hash unchanged (runtime override, not source edit)", flush=True)
        rows.append({"round": n, "category": cat, "theme": theme[:44],
                     "patches": len(patches), "bytes_delta": len(s) - before})
        if n % 25 == 0 or n in (341, 344, 357, 361, 363, 400, 490):
            print("R%03d OK  patches=%d  bytes=%+6d  %s" %
                  (n, len(patches), len(s) - before, cat), flush=True)
    js_bytes = js_syntax_check(s)
    eh = EV.ext_hash(s)
    print("=== DRY-RUN ALL GREEN ===", flush=True)
    print("final EXT skeleton:", json.dumps(eh, ensure_ascii=False), flush=True)
    print("final frozen hash :", json.dumps({k: v[:12] for k, v in EV.frozen_hash(s).items()},
                                            ensure_ascii=False), flush=True)
    print("final bytes       :", len(s.encode("utf-8")), flush=True)
    print("inline JS bytes   :", js_bytes, "(node --check OK)", flush=True)
    io.open(str(ROOT / "_r341_r490_dryrun.json"), "w", encoding="utf-8").write(
        json.dumps({"coverage": cov, "rounds": rows, "ext_skeleton": eh,
                    "js_syntax_bytes": js_bytes, "verdict": "PASS"},
                   ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
