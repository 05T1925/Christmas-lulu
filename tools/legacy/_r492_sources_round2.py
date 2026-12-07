# -*- coding: utf-8 -*-
"""M 组检索 round2 · 证伪修正 + 宽松 query 补命中 + 主题强相关一手源码。

round1 如实留痕的问题（§16.7 先证伪再重算，原始报告不回改）：
  1. 10 个多词 query 有 9 个 `total=0` —— GitHub `search/repositories` 对空格
     做 AND 匹配，词越多越窄，属**检索方法问题**而非「社区无此类实现」。
  2. D135 路径 `threex.volumetricspotlight.js` 不存在；实际文件名见仓库 README
     为 `threex.volumetricspotlightmaterial.js`（jsdelivr 实测 200/2471B）。
  3. D136 用 `main/seedrandom.js` 未取回；`v3.0.5/seedrandom.min.js` 实测 200。
  4. D141 派生路径 `src/main.js` 是模板猜测，需改用 tree API 定位真实文件。

本轮改用 6 个宽松 query + `git/trees?recursive=1` 精确定位，并对
全网检索命中的 `cullenwebber/three-volumetric-light`（解析锥 raymarching + soft
particles）取一手 `VolumetricBeam` / beam shader —— 与 R491 修复的
`bottom = smoothstep(0.0, hem, vY)` 底部渐隐是同一问题的两种解法。
"""
import io
import json
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "references_m"
OUT.mkdir(exist_ok=True)
UA = "Mozilla/5.0 (compatible; XSY-Christmas-Research/1.0)"

WIDE = [
    ("D121b", "volumetric light threejs"),
    ("D123b", "god rays shader"),
    ("D124b", "particle system webgl"),
    ("D125b", "christmas tree threejs"),
    ("D126b", "webgl snow"),
    ("D128b", "aurora shader"),
]

# 全网检索 + round1 命中得到的仓库，用 tree API 精确定位主实现文件
REPOS = [
    ("D142", "cullenwebber/three-volumetric-light"),
    ("D143", "Timo8848/gesture-Christmas_tree-3d_with_photo"),
    ("D144", "catwithtudou/christmas-tree"),
    ("D145", "2766792840/christmas-tree-gesture"),
    ("D146", "jeromeetienne/threex.volumetricspotlight"),
]

# round1 证伪后的修正路径
FIXED = [
    ("D135", "jeromeetienne/threex.volumetricspotlight", "master",
     "threex.volumetricspotlightmaterial.js"),
    ("D136", "davidbau/seedrandom", "v3.0.5", "seedrandom.min.js"),
    ("D147", "mrdoob/three.js", "r128", "examples/js/postprocessing/EffectComposer.js"),
    ("D148", "mrdoob/three.js", "r128", "examples/js/postprocessing/RenderPass.js"),
]


def curl(url, timeout=18):
    try:
        r = subprocess.run(
            ["curl", "-sL", "-m", str(timeout), "-A", UA, "-w", "\n__CODE__%{http_code}", url],
            capture_output=True, timeout=timeout + 6)
        raw = r.stdout
        idx = raw.rfind(b"\n__CODE__")
        if idx < 0:
            return 0, b""
        return int(raw[idx + len(b"\n__CODE__"):].strip() or 0), raw[:idx]
    except Exception as e:
        return 0, ("curl exception: %s" % e).encode()


def search(q):
    code, body = curl("https://api.github.com/search/repositories?q=" +
                      q.replace(" ", "+") + "&sort=stars&order=desc&per_page=3")
    rec = {"query": q, "http": code}
    if code == 200:
        try:
            j = json.loads(body.decode("utf-8", "replace"))
            rec["total"] = j.get("total_count", 0)
            rec["items"] = [{"full_name": it["full_name"], "stars": it["stargazers_count"],
                             "default_branch": it.get("default_branch", "main")}
                            for it in j.get("items", [])[:3]]
        except Exception as e:
            rec["error"] = str(e)
    else:
        rec["error"] = "HTTP %s" % code
    return rec


def tree_paths(repo):
    """用 tree API 拿全部路径，本地筛选特效/场景主实现文件。"""
    code, body = curl("https://api.github.com/repos/%s/git/trees/HEAD?recursive=1" % repo)
    if code != 200:
        try:
            j = json.loads(body.decode("utf-8", "replace"))
            br = j.get("default_branch")
        except Exception:
            br = None
        if br:
            code, body = curl("https://api.github.com/repos/%s/git/trees/%s?recursive=1"
                              % (repo, br))
    if code != 200:
        return []
    try:
        paths = [t["path"] for t in json.loads(body.decode("utf-8", "replace")).get("tree", [])
                 if t.get("type") == "blob"]
    except Exception:
        return []
    pat = re.compile(r"(beam|light|shader|particle|snow|aurora|tree|main|scene|sky|snow)", re.I)
    ext = re.compile(r"\.(js|mjs|glsl|frag|vert|ts)$", re.I)
    scored = []
    for p in paths:
        if not ext.search(p) or "node_modules" in p or "/test" in p or p.startswith("vendor/"):
            continue
        score = len(pat.findall(p)) * 2 - p.count("/")
        scored.append((score, p))
    scored.sort(key=lambda x: (-x[0], x[1]))
    return [p for _, p in scored[:2]]


def fetch(did, repo, ref, path, tag=""):
    cdn = "https://cdn.jsdelivr.net/gh/%s@%s/%s" % (repo, ref, path)
    code, body = curl(cdn)
    channel = "cdn.jsdelivr.net/gh"
    if code != 200 or len(body) < 200:
        raw = "https://raw.githubusercontent.com/%s/%s/%s" % (repo, ref, path)
        c2, b2 = curl(raw)
        if c2 == 200 and len(b2) >= 200:
            code, body, channel = c2, b2, "raw.githubusercontent.com"
    rec = {"id": did, "repo": repo, "ref": ref, "path": path, "http": code,
           "channel": channel, "bytes": len(body), "tag": tag}
    if code == 200 and len(body) >= 200:
        safe = re.sub(r"[^A-Za-z0-9_.-]", "_", repo)
        fn = "%s__%s__%s" % (did, safe, Path(path).name)
        (OUT / fn).write_bytes(body)
        rec.update(file="references_m/" + fn, status="HIT")
    else:
        rec.update(status="MISS", error="HTTP %s / bytes %d" % (code, len(body)))
    return rec


def main():
    print("=== M 组检索 round2（证伪修正 / v2.23 §16.20）===", flush=True)
    sr = []
    with ThreadPoolExecutor(max_workers=4) as ex:
        fs = {ex.submit(search, q): (d, q) for d, q in WIDE}
        for f in as_completed(fs):
            d, q = fs[f]
            r = f.result()
            r["id"] = d
            sr.append(r)
    sr.sort(key=lambda x: x["id"])
    for r in sr:
        print("  %s %-34s http=%s total=%s %s" %
              (r["id"], r["query"][:34], r["http"], r.get("total", "-"),
               [i["full_name"] for i in r.get("items", [])] or r.get("error", "")), flush=True)

    # 从宽松检索命中里补充仓库（去重）
    extra = []
    for r in sr:
        for it in r.get("items", [])[:1]:
            if it["full_name"] not in [x[1] for x in REPOS]:
                extra.append(("D1%02d" % (50 + len(extra)), it["full_name"],
                              it.get("default_branch") or "main"))
    jobs = []
    for did, repo in REPOS:
        jobs.append((did, repo))
    for did, repo, br in extra:
        jobs.append((did, repo))

    # tree 定位 + 修正路径直取，并发
    located = []
    with ThreadPoolExecutor(max_workers=5) as ex:
        fs = {ex.submit(tree_paths, repo): (did, repo) for did, repo in jobs}
        for f in as_completed(fs):
            did, repo = fs[f]
            try:
                ps = f.result()
            except Exception:
                ps = []
            located.append({"id": did, "repo": repo, "paths": ps})

    tasks = [(d, r, "HEAD", p, "tree-located") for d, r, ps in
             [(x["id"], x["repo"], x["paths"]) for x in located]
             for p in ps[:2]]
    tasks += [(a, b, c, d, "round1-fixed") for (a, b, c, d) in FIXED]

    res = []
    with ThreadPoolExecutor(max_workers=6) as ex:
        fs = {ex.submit(fetch, *t): t for t in tasks}
        for f in as_completed(fs):
            try:
                res.append(f.result())
            except Exception as e:
                t = fs[f]
                res.append({"id": t[0], "repo": t[1], "path": t[3],
                            "status": "MISS", "error": str(e)})
    res.sort(key=lambda x: (x["id"], x.get("path", "")))
    hits = [x for x in res if x["status"] == "HIT"]
    for x in res:
        print("  %s %-56s %s %s" %
              (x["id"], (x.get("repo", "") + "/" + x.get("path", ""))[:56],
               x["status"], x.get("bytes", x.get("error", ""))), flush=True)

    report = {
        "contract": "RULES v2.23 / §16.20 M 组检索 round2（证伪修正）",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "round1_falsification": [
            "9/10 多词 query total=0 属 GitHub AND 匹配过窄，非社区无实现；改用宽松 query",
            "D135 正确文件名为 threex.volumetricspotlightmaterial.js（README 明示）",
            "D136 正确取 v3.0.5/seedrandom.min.js",
            "D141 模板猜测 src/main.js 改为 tree API 精确定位",
        ],
        "wide_searches": sr,
        "tree_locations": sorted(located, key=lambda x: x["id"]),
        "fetch_results": res,
        "hits": len(hits), "candidates": len(tasks),
        "note": "原始 round1 报告 _r492_sources_report.json 不回改，本轮为追加证伪补取",
    }
    (ROOT / "_r492_sources_round2.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print("=== round2 完成：命中 %d / 候选 %d ===" % (len(hits), len(tasks)), flush=True)


if __name__ == "__main__":
    main()
