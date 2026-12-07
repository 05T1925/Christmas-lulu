# -*- coding: utf-8 -*-
"""R241 批次：广泛开源检索（画面扩充 / 纵深分层 / 探索感 / 场景容器方向）。

通道：api.github.com REST（search / trees / contents base64），与 R141 已验证通道一致。
产物全部以 `_` 前缀，按 .gitignore 属诊断产物，不入库；结论写入 参考资料.md。
"""
import io, os, sys, json, time, base64, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.abspath(__file__))
UA = "WorkBuddy-Christmas-Research/1.0"
API = "https://api.github.com"

# R141 已覆盖：snow / christmas-tree particles / prefers-reduced-motion / delta clamp /
# bloom tone mapping / pointer gesture / instanced performance。本次 10 个方向全部为新维度。
QUERIES = [
    ("three.js parallax starfield",        "纵深视差星野"),
    ("webgl aurora shader",                "极光光幕"),
    ("three.js camera path animation",     "相机漫游路径"),
    ("three.js snow globe",                "玻璃雪景穹顶"),
    ("volumetric light three.js",          "体积光柱"),
    ("three.js galaxy particles",          "粒子星系 / 环绕"),
    ("three.js sky dome shader",           "天空穹顶渐变"),
    ("three.js fog depth layer",           "深度雾分层"),
    ("interactive 3d diorama three.js",    "可探索微缩景观"),
    ("three.js orbit ring particles",      "环绕粒子轨道"),
]

# 文件名相关性关键词（用于从 tree 里挑最值得精读的源码）
HOT = ("star", "aurora", "sky", "nebula", "galaxy", "parallax", "camera",
       "orbit", "fog", "snow", "dome", "light", "scene", "particle",
       "globe", "depth", "layer", "space", "world", "diorama", "trail")
COLD = ("node_modules", "/dist/", "/build/", "/vendor/", "three.min",
        ".min.js", "package-lock", "/test/", "/tests/", "/example/libs/")
EXT = (".js", ".html", ".glsl", ".frag", ".vert", ".ts", ".jsx", ".tsx")


def get_json(url):
    """urllib 优先；失败返回 (None, err)。api.github.com 在 R141 已验证可用。"""
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Accept": "application/vnd.github+json",
    })
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read().decode("utf-8", "replace")), None
    except Exception as e:
        return None, "%s: %s" % (type(e).__name__, e)


def dump(name, obj):
    io.open(os.path.join(ROOT, name), "w", encoding="utf-8").write(
        json.dumps(obj, ensure_ascii=False, indent=2))


def main():
    search_idx, errs = {}, []
    for q, label in QUERIES:
        url = API + "/search/repositories?q=" + urllib.parse.quote(q) + "&sort=stars&per_page=6"
        j, err = get_json(url)
        if err or not isinstance(j, dict):
            search_idx[q] = {"label": label, "error": err or "bad payload"}
            errs.append((q, err))
        else:
            items = [{
                "full_name": it["full_name"],
                "html_url": it["html_url"],
                "stars": it.get("stargazers_count", 0),
                "desc": (it.get("description") or "")[:180],
                "default_branch": it.get("default_branch", "main"),
            } for it in j.get("items", [])[:6]]
            search_idx[q] = {"label": label, "total": j.get("total_count", 0), "items": items}
            print("SEARCH %-38s total=%-5s top=%s" % (
                q, j.get("total_count", 0),
                ",".join(x["full_name"] for x in items[:3]) or "-"))
        time.sleep(1.2)  # search 配额 10/min，滑动窗口内留余量
    dump("_r241_gh_search.json", search_idx)

    # 每个 query 挑 2 个 repo（去重），取 tree 后按文件名相关性打分选源码
    cand = {}
    for q, rec in search_idx.items():
        if not rec.get("items"):
            continue
        for it in rec["items"][:2]:
            cand.setdefault(it["full_name"], it)
    print("\nCANDIDATE REPOS:", len(cand))

    trees, sources = {}, []
    for full, meta in cand.items():
        br = meta["default_branch"] or "main"
        j, err = get_json(API + "/repos/%s/git/trees/%s?recursive=1" % (full, urllib.parse.quote(br)))
        if err or not isinstance(j, dict) or "tree" not in j:
            trees[full] = {"error": err or "no tree", "branch": br}
            print("  TREE FAIL", full, err or "no tree")
            continue
        files = []
        for f in j["tree"]:
            p = f.get("path", "")
            if f.get("type") != "blob" or not p.lower().endswith(EXT):
                continue
            if any(c in p.lower() for c in COLD):
                continue
            sz = f.get("size", 0)
            if sz <= 0 or sz > 220000:
                continue
            score = sum(2 for k in HOT if k in p.lower()) + (1 if p.lower().endswith(".html") else 0)
            files.append({"path": p, "size": sz, "sha": f.get("sha", ""), "score": score})
        files.sort(key=lambda x: (-x["score"], x["size"]))
        trees[full] = {"branch": br, "files": files[:8]}
        print("  TREE OK  %-42s files=%d  top=%s" % (
            full, len(files), ",".join(x["path"].split("/")[-1] for x in files[:3]) or "-"))
    dump("_r241_gh_trees.json", trees)

    # 每个 repo 取 2 份最相关的源码（contents base64，绕开被阻断的 raw.githubusercontent.com）
    for full, t in trees.items():
        if not t.get("files"):
            continue
        for f in t["files"][:2]:
            url = API + "/repos/%s/contents/%s?ref=%s" % (
                full, urllib.parse.quote(f["path"]), t["branch"])
            j, err = get_json(url)
            if err or not isinstance(j, dict) or "content" not in j:
                print("  SRC FAIL", full, f["path"], err or "no content")
                continue
            try:
                raw = base64.b64decode(j["content"]).decode("utf-8", "replace")
            except Exception as e:
                print("  SRC DECODE FAIL", full, f["path"], e)
                continue
            safe = full.replace("/", "_") + "_" + f["path"].replace("/", "_")
            safe = "".join(c for c in safe if c.isalnum() or c in "._-")[:110]
            fn = "_r241_gh_src_" + safe + ".txt"
            io.open(os.path.join(ROOT, fn), "w", encoding="utf-8").write(raw)
            sources.append({
                "repo": full, "path": f["path"], "branch": t["branch"],
                "sha": j.get("sha", f["sha"]), "bytes": len(raw.encode("utf-8")),
                "lines": raw.count("\n") + 1, "local": fn,
            })
            print("  SRC OK   %-42s %-34s %5d lines  sha=%s" % (
                full, f["path"].split("/")[-1], raw.count("\n") + 1, j.get("sha", "")[:8]))
            time.sleep(0.4)
    dump("_r241_gh_sources.json", sources)

    print("\n=== R241 SCAN DONE ===")
    print("queries=%d  repos=%d  sources=%d  errors=%d" % (
        len(QUERIES), len(cand), len(sources), len(errs)))
    for q, e in errs:
        print("  ERR", q, e)
    zeros = [q for q, r in search_idx.items() if r.get("total") == 0]
    print("zero-hit queries:", zeros or "NONE")


if __name__ == "__main__":
    main()
