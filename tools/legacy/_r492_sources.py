# -*- coding: utf-8 -*-
"""M 组 R492 首轮 · 广泛开源检索与一手源码直取（RULES v2.23 / §16.20 / §16.15 同构）。

用户历次诉求：「去搜索相关开源仓库进行借鉴学习」「进一步检索相关特效、功能、
场景等画面的实现，从而复用借鉴、学习收纳」。M 组主题为「静态帧复验驱动的
修复与收敛」，故检索维度围绕：光柱/体积光软边、粒子渐隐与 depth fade、
shader 下缘羽化、god rays、bloom/tonemapping、冬夜/雪/星野场景、确定性随机。

设计要点（§16.7 / §16.15 教训）：
  * **独立证据库 references_m/**：L 组 `references/MANIFEST.json` 的 `"copies": 18`
    是 R490 终检与 AUDIT_4 的历史判据依赖，绝不回改。M 组副本另立目录与清单。
  * **唯一事实源 = 磁盘副本**：不采信任何一次运行的 HIT/MISS 字样，
    由 `_r492_finalize_sources.py` 枚举磁盘副本重算生成 `MANIFEST_M.json`。
  * **双通道取回**：GitHub raw 优先，jsdelivr `gh/` CDN 作备用；
    限流 403 / total=0 / 404 / 代理 502 全部如实留痕，不粉饰。
  * 只取「特效 / 功能 / 场景实现」源码；构建配置 / 类型声明标低价值。

产物：`_r492_sources_report.json`（检索原始记录） + `references_m/D1xx__*.js|glsl`。
"""
import io
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "references_m"
OUT.mkdir(exist_ok=True)
UA = "Mozilla/5.0 (compatible; XSY-Christmas-Research/1.0)"

# ---------------------------------------------------------------- 广泛检索维度
QUERIES = [
    ("D121", "soft particles depth fade shader webgl"),
    ("D122", "volumetric light shaft soft edge threejs"),
    ("D123", "god rays radial blur glsl shader"),
    ("D124", "particle dissolve fade out shader"),
    ("D125", "threejs christmas tree particle"),
    ("D126", "webgl snow winter night scene"),
    ("D127", "shader feather edge smoothstep alpha"),
    ("D128", "aurora borealis threejs shader"),
    ("D129", "bloom tonemapping glsl postprocessing"),
    ("D130", "procedural starfield glsl points"),
]

# ---------------------------------------------------------------- 指定路径直取候选
# 前若干条为 L 组 D111–D118 曾因代理 502 未取回的 three r128 / 原典文件，
# M 组网络恢复后重试；后若干条为 M 组主题强相关的全新一手源码。
DIRECT = [
    ("D131", "mrdoob/three.js", "r128", "examples/js/postprocessing/UnrealBloomPass.js"),
    ("D132", "mrdoob/three.js", "r128", "examples/js/shaders/LuminosityHighPassShader.js"),
    ("D133", "mrdoob/three.js", "r128", "examples/js/objects/Sky.js"),
    ("D134", "mrdoob/three.js", "r128", "src/renderers/shaders/ShaderChunk/fog_fragment.glsl.js"),
    ("D135", "jeromeetienne/threex.volumetricspotlight", "master", "threex.volumetricspotlight.js"),
    ("D136", "davidbau/seedrandom", "main", "seedrandom.js"),
    ("D137", "mrdoob/three.js", "r128", "examples/js/postprocessing/ShaderPass.js"),
    ("D138", "mrdoob/three.js", "r128", "examples/js/shaders/CopyShader.js"),
]


def curl(url, timeout=18):
    """返回 (http_code, body_bytes)；curl 走系统代理，历史上比 urllib 稳。"""
    try:
        r = subprocess.run(
            ["curl", "-sL", "-m", str(timeout), "-A", UA, "-w", "\n__CODE__%{http_code}", url],
            capture_output=True, timeout=timeout + 6)
        raw = r.stdout
        idx = raw.rfind(b"\n__CODE__")
        if idx < 0:
            return 0, b""
        body, code = raw[:idx], raw[idx + len(b"\n__CODE__"):].strip()
        return int(code or 0), body
    except Exception as e:
        return 0, ("curl exception: %s" % e).encode()


def gh_search(q):
    url = ("https://api.github.com/search/repositories?q=" +
           q.replace(" ", "+") + "&sort=stars&order=desc&per_page=3")
    code, body = curl(url)
    rec = {"query": q, "http": code}
    if code == 200:
        try:
            j = json.loads(body.decode("utf-8", "replace"))
            rec["total"] = j.get("total_count", 0)
            rec["items"] = [{"full_name": it["full_name"], "stars": it["stargazers_count"],
                             "default_branch": it.get("default_branch", "main"),
                             "html_url": it["html_url"]}
                            for it in j.get("items", [])[:3]]
        except Exception as e:
            rec["error"] = "json: %s" % e
    else:
        rec["error"] = "HTTP %s" % code
    return rec


def fetch_one(did, repo, ref, path):
    """双通道取回；命中即落盘，返回登记项。"""
    raw_url = "https://raw.githubusercontent.com/%s/%s/%s" % (repo, ref, path)
    code, body = curl(raw_url)
    channel = "raw.githubusercontent.com"
    if code != 200 or len(body) < 200:
        cdn_url = "https://cdn.jsdelivr.net/gh/%s@%s/%s" % (repo, ref, path)
        c2, b2 = curl(cdn_url)
        if c2 == 200 and len(b2) >= 200:
            code, body, channel = c2, b2, "cdn.jsdelivr.net/gh"
    rec = {"id": did, "repo": repo, "ref": ref, "path": path,
           "http": code, "channel": channel, "bytes": len(body)}
    if code == 200 and len(body) >= 200:
        safe = re.sub(r"[^A-Za-z0-9_.-]", "_", repo)
        fn = "%s__%s__%s" % (did, safe, Path(path).name)
        (OUT / fn).write_bytes(body)
        rec["file"] = "references_m/" + fn
        rec["status"] = "HIT"
    else:
        rec["status"] = "MISS"
        rec["error"] = "HTTP %s / bytes %d" % (code, len(body))
    return rec


def main():
    print("=== M 组 R492 广泛开源检索（v2.23 / §16.20）===", flush=True)
    # 1) 10 个全新维度广泛检索（并发，避免串行超时叠加）
    searches = []
    with ThreadPoolExecutor(max_workers=4) as ex:
        futs = {ex.submit(gh_search, q): (did, q) for did, q in QUERIES}
        for f in as_completed(futs):
            did, q = futs[f]
            try:
                r = f.result()
            except Exception as e:
                r = {"query": q, "http": 0, "error": str(e)}
            r["id"] = did
            searches.append(r)
    searches.sort(key=lambda x: x["id"])
    for r in searches:
        names = [i["full_name"] for i in r.get("items", [])]
        print("  %s %-46s http=%s total=%s %s" %
              (r["id"], r["query"][:46], r["http"], r.get("total", "-"),
               names or r.get("error", "")), flush=True)

    # 2) 从命中仓库派生「场景/特效主实现文件」直取（优先 src/main.js、index.js）
    derived = []
    did_n = 141
    for r in searches:
        for it in r.get("items", [])[:1]:
            for cand in ("src/main.js", "main.js", "src/index.js", "index.js",
                         "src/sketch.js", "app.js", "src/App.js"):
                derived.append(("D%d" % did_n, it["full_name"],
                                it.get("default_branch") or "main", cand))
                did_n += 1
                break  # 每个仓库只登记 1 个最可能路径，避免噪声刷量

    # 3) 指定路径直取 + 派生直取，并发
    direct = []
    jobs = [(a, b, c, d) for (a, b, c, d) in DIRECT] + derived
    with ThreadPoolExecutor(max_workers=6) as ex:
        futs = {ex.submit(fetch_one, *j): j for j in jobs}
        for f in as_completed(futs):
            try:
                direct.append(f.result())
            except Exception as e:
                j = futs[f]
                direct.append({"id": j[0], "repo": j[1], "path": j[3],
                               "status": "MISS", "error": str(e)})
    direct.sort(key=lambda x: x["id"])
    hits = [d for d in direct if d["status"] == "HIT"]
    for d in direct:
        print("  %s %-52s %s %s" %
              (d["id"], (d.get("repo", "") + "/" + d.get("path", ""))[:52],
               d["status"], d.get("bytes", d.get("error", ""))), flush=True)

    report = {
        "contract": "RULES v2.23 / §16.20 M 组广泛开源检索",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "search_dimensions": len(QUERIES),
        "search_results": searches,
        "direct_candidates": len(jobs),
        "direct_results": direct,
        "hits": len(hits),
        "misses": len(direct) - len(hits),
        "unique_files": len(set(d["file"] for d in hits)),
        "truth_source": "references_m/ 磁盘副本（由 _r492_finalize_sources.py 重算）",
        "honesty": "total=0 / 403 / 404 / 502 / 低价值命中全部如实留痕，不粉饰为取证成果",
    }
    (ROOT / "_r492_sources_report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print("=== 检索完成：命中 %d / 候选 %d，副本落 references_m/ ===" %
          (len(hits), len(jobs)), flush=True)


if __name__ == "__main__":
    main()
