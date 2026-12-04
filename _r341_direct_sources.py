# -*- coding: utf-8 -*-
"""R341 · 源码级取证第三阶段：search 限流 / total=0 后的降级直取（D110–D119）。

不经过 search API，直接对**高置信度的具体路径**用 raw.githubusercontent.com 试探；
HTTP 200 才收录，404 如实留痕。选源原则：本项目就跑在 three.js r128 上，
因此优先取 r128 的一手实现（BokehPass / OrbitControls / FogExp2 / dithering / ACES），
再加确定性随机与体积光柱原典 —— 这些正是 §16.12 / §16.13 与 EXT 层要借鉴的「功能实现」。

产物：`references/D11X__*` 一手副本、`references/INDEX.md` 追加章节、
`_r341_direct_sources.json` 诊断报告。
"""
import hashlib
import io
import json
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REF = ROOT / "references"
UA = "WorkBuddy-Christmas-source-evidence/1.0"

R128 = ("mrdoob/three.js", "r128")

# (编号, repo, refs, path候选列表, 借鉴主题, 对应本项目层)
TARGETS = [
    ("D110", R128[0], [R128[1]],
     ["examples/jsm/postprocessing/BokehPass.js",
      "examples/js/postprocessing/BokehPass.js"],
     "散景景深 Pass 的 focus/aperture/maxblur 与 CoC 实现", "EXT 近景 bokeh / D97"),
    ("D111", R128[0], [R128[1]],
     ["examples/jsm/controls/OrbitControls.js",
      "examples/js/controls/OrbitControls.js"],
     "相机环绕 / 极角夹限 / damping 低通 / autoRotate", "相机探索与回中 / D85"),
    ("D112", R128[0], [R128[1]],
     ["examples/jsm/shaders/LuminosityHighPassShader.js",
      "examples/js/shaders/LuminosityHighPassShader.js"],
     "Bloom 高通阈值与 smoothWidth（防过曝借鉴）", "§16.12 亮度门禁 / R32 Bloom"),
    ("D113", R128[0], [R128[1]],
     ["examples/jsm/postprocessing/UnrealBloomPass.js",
      "examples/js/postprocessing/UnrealBloomPass.js"],
     "多 mip 高斯金字塔合成 / strength-radius-threshold", "R32 后处理链 / D97"),
    ("D114", R128[0], [R128[1]],
     ["examples/jsm/objects/Sky.js", "examples/js/objects/Sky.js"],
     "Rayleigh / Mie 大气散射穹顶 shader", "EXT 极光穹顶 / D90"),
    ("D115", R128[0], [R128[1]], ["src/scenes/FogExp2.js"],
     "指数平方雾 FogExp2 的距离衰减", "主线纵深雾 / D81"),
    ("D116", R128[0], [R128[1]],
     ["src/renderers/shaders/ShaderChunk/dithering_fragment.glsl.js"],
     "抖动去色带（低亮渐变不出现硬边）", "穹顶直边 / 暗带去 banding"),
    ("D117", "davidbau/seedrandom", ["master", "main"],
     ["seedrandom.js", "lib/alea.js"],
     "可复现 PRNG：字符串种子 → 确定性序列", "主线 mulberry32 / D91 / §16.13"),
    ("D118", "jeromeetienne/threex.volumetricspotlight",
     ["master", "main"],
     ["threex.volumetricspotlight.js"],
     "开口锥体积光柱 + 视角衰减", "EXT 光柱 / D84"),
    ("D119", R128[0], [R128[1]],
     ["src/renderers/shaders/ShaderChunk/tonemapping_fragment.glsl.js",
      "src/renderers/shaders/ShaderChunk/tonemapping_pars_fragment.glsl.js"],
     "ACES / Reinhard tone mapping 片段（gradeShader 对照原典）",
     "主线终端 grade / ACES"),
]


def curl_raw(repo, ref, path):
    url = "https://raw.githubusercontent.com/%s/%s/%s" % (repo, ref, path)
    tmp = ROOT / "_curl_direct.tmp"
    cmd = ["curl", "-sS", "--max-time", "25", "-A", UA,
           "-o", str(tmp), "-w", "%{http_code}", url]
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8")
    try:
        code = int((r.stdout or "").strip()[-3:])
    except ValueError:
        code = 0
    body = tmp.read_bytes() if tmp.exists() else b""
    if tmp.exists():
        tmp.unlink()
    err = (r.stderr or "").strip().replace("\n", " ")[-160:]
    return code, body, err


def blob_sha(b):
    return hashlib.sha1(b"blob " + str(len(b)).encode() + b"\0" + b).hexdigest()


def safe(s):
    return re.sub(r"[^A-Za-z0-9._-]+", "_", s)


def main():
    REF.mkdir(exist_ok=True)
    rows = []
    print("=== R341 降级直取：权威依赖与特效原典 ===", flush=True)
    for did, repo, refs, paths, theme, layer in TARGETS:
        rec = {"id": did, "repo": repo, "refs": refs, "candidates": paths,
               "theme": theme, "layer": layer, "status": "MISS", "http": None,
               "ref": "", "path": "", "bytes": 0, "lines": 0,
               "blob_sha": "", "local_sha256": "", "local_copy": "",
               "symbols": [], "head": [], "note": ""}
        done = False
        last = []
        for ref in refs:
            for path in paths:
                code, body, err = curl_raw(repo, ref, path)
                last.append("%s/%s HTTP=%s %s" % (ref, path, code, err))
                if code == 200 and body:
                    rec.update({"status": "HIT", "http": 200, "ref": ref,
                                "path": path, "bytes": len(body),
                                "lines": body.count(b"\n") + 1,
                                "blob_sha": blob_sha(body),
                                "local_sha256": hashlib.sha256(body).hexdigest()})
                    txt = body.decode("utf-8", "replace")
                    rec["head"] = [l.rstrip() for l in txt.splitlines()[:6]]
                    rec["symbols"] = re.findall(
                        r"(?:function|class|const|uniform|varying)\s+\w+", txt)[:10]
                    ext = Path(path).suffix or ".js"
                    fn = "%s__%s__%s%s" % (did, safe(repo.replace("/", "-")),
                                           safe(Path(path).stem), ext)
                    (REF / fn).write_bytes(body)
                    rec["local_copy"] = "references/" + fn
                    done = True
                    break
            if done:
                break
        if not done:
            rec["last_attempts"] = last[-3:]
            if any("CONNECT tunnel failed" in x or "timed out" in x for x in last):
                rec["note"] = ("取证通道临时故障（curl 代理 CONNECT tunnel 502 / 超时），"
                               "非源码 404；末次尝试：" + " ｜ ".join(last[-2:]))
            else:
                rec["note"] = ("全部候选路径 / ref 均未取回全文（raw 非 200），如实留痕；"
                               "末次尝试：" + " ｜ ".join(last[-2:]))
        rows.append(rec)
        print("  %s %-4s %-46s %7d B / %4d L  blob=%s" %
              (did, rec["status"], ((repo + "/" + rec["path"]) or "-")[:46],
               rec["bytes"], rec["lines"], rec["blob_sha"][:12]), flush=True)

    rep = {"generated_at": datetime.now(timezone.utc).isoformat(),
           "channel": "raw.githubusercontent.com 直取（不经 search API）",
           "reason": "search/repositories 未认证限流 / 部分维度 total=0 后的降级通道",
           "hits": sum(1 for r in rows if r["status"] == "HIT"), "rows": rows}
    (ROOT / "_r341_direct_sources.json").write_text(
        json.dumps(rep, ensure_ascii=False, indent=2), encoding="utf-8")

    idx = REF / "INDEX.md"
    txt = idx.read_text(encoding="utf-8")
    head = "\n## 降级直取：项目依赖与特效原典（D110–D119）\n"
    if head.strip() in txt:
        txt = txt.split(head.strip())[0].rstrip() + "\n"
    L = [head,
         "> 触发原因：`search/repositories` 未认证限流（HTTP 403）与部分维度 `total=0`；",
         "> 改走 raw 直取**具体文件全文**，HTTP 200 才收录，404 如实留痕。",
         "> 本项目运行于 `three.js r128`，优先取 r128 一手实现，复用价值最高。",
         "> 生成时间：%s ｜ 命中 %d / %d" %
         (rep["generated_at"], rep["hits"], len(TARGETS)), "",
         "| 编号 | 仓库 / 具体文件 | 状态 | 字节 / 行 | Git blob SHA | 本地 SHA256 | 借鉴点 | 对应层 |",
         "|---|---|---|---|---|---|---|---|"]
    for r in rows:
        L.append("| %s | `%s/%s` | %s | %s / %s | `%s` | `%s` | %s | %s |" % (
            r["id"], r["repo"], r["path"] or "-", r["status"], r["bytes"], r["lines"],
            (r["blob_sha"] or "-")[:12], (r["local_sha256"] or "-")[:12],
            (r["theme"] if r["status"] == "HIT" else r["note"])[:46],
            (r["layer"] if r["status"] == "HIT" else "-")[:34]))
    L += ["", "### 一手副本与关键片段", ""]
    for r in rows:
        if r["status"] == "HIT":
            L += ["- `%s` → `%s`（SHA256 `%s…`）" %
                  (r["id"], r["local_copy"], r["local_sha256"][:16]),
                  "  - 符号：`%s`" % ("`, `".join(r["symbols"]) or "无"),
                  "  - 首行：", "```js"] + r["head"] + ["```", ""]
        else:
            L += ["- `%s` **未取回**：%s" % (r["id"], r["note"]), ""]
    L += ["### 与广泛检索结果的口径说明", "",
          "- 第二阶段 `D100` 命中的是 `webpack.config.js`（构建配置，非特效实现）、",
          "  `D101` 命中的是 `Erkaman/glsl-godrays/index.glsl`（真实体积光 shader）；",
          "  `D103/D105` 无可用源文件、`D106–D109` 为 `total=0`，均如实留痕，不补写命中。",
          "- 本阶段不覆盖、不改写第二阶段任何留痕，仅追加可复检的一手副本。", ""]
    idx.write_text(txt + "\n".join(L), encoding="utf-8")
    print("=== DONE %d/%d HIT ===" % (rep["hits"], len(TARGETS)), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
