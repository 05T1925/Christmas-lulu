# -*- coding: utf-8 -*-
"""R341 · 源码级取证第二阶段：广泛检索补充材料（D100–D109）。

与 R241 的 D80–D89 十个维度不重复，本批聚焦「特效 / 功能 / 场景的具体源码实现」：
极光 shader、体积散射、bokeh 景深、确定性种子、雪粒子、星云噪声、点精灵光晕、
相机探索回中。每个 query 取 star 排名靠前仓库，再用 contents API 落到**具体源文件全文**，
而不是停在仓库名。404 / total=0 / 大文件 / 限流一律如实留痕。

产物：`references/D1XX__*.js|glsl|frag` 一手副本、`references/INDEX.md` 追加章节、
`_r341_wide_search.json` 诊断报告（按既往惯例不入库，结论写入 INDEX.md / 参考资料.md）。
"""
import hashlib
import io
import json
import re
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REF = ROOT / "references"
UA = "WorkBuddy-Christmas-source-evidence/1.0"
KNOWN = {
    "robinduckett/boo-mas", "Legerdo/threejs-vfx", "makefunstuff/strata-test",
    "emollick/ai-portals", "kstost/cokacmotion", "LemonFace0309/charles-skills",
}


def curl(url, timeout=25, out=None):
    # 统一走临时文件承载 body，避免 `-w %{http_code}` 把状态码拼进 stdout 污染 JSON。
    dest = Path(out) if out else ROOT / "_curl_tmp.bin"
    cmd = ["curl", "-sS", "--max-time", str(timeout), "-A", UA,
           "-o", str(dest), "-w", "%{http_code}", url]
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8")
    raw = (r.stdout or "").strip()
    try:
        code = int(raw[-3:])
    except ValueError:
        code = 0
    body = dest.read_bytes() if dest.exists() else b""
    if out is None and dest.exists():
        dest.unlink()
    return code, body


def api_json(url):
    code, body = curl(url)
    try:
        return code, json.loads(body.decode("utf-8"))
    except Exception:
        return code, None


def blob_sha(b):
    return hashlib.sha1(b"blob " + str(len(b)).encode() + b"\0" + b).hexdigest()


def safe(s):
    return re.sub(r"[^A-Za-z0-9._-]+", "_", s)


QUERIES = [
    ("D100", "threejs aurora shader", "极光 shader 的 GLSL 实现（幕帘 / 带状噪声）"),
    ("D101", "webgl volumetric light scattering", "体积光散射 / 光柱的具体着色器"),
    ("D102", "threejs bokeh depth of field", "散景 / 景深点精灵的能量守恒"),
    ("D103", "seeded procedural random javascript", "可复现随机数与确定性场景构建"),
    ("D104", "threejs snow particles shader", "降雪粒子系统的 GPU / CPU 实现"),
    ("D105", "glsl nebula cloud shader", "星云 fbm / domain warping 噪声"),
    ("D106", "threejs point sprite additive glow", "点精灵辉光 / 软边 alpha 贴图"),
    ("D107", "threejs orbitcontrols auto rotate idle", "相机空闲回中 / 自动巡航"),
    ("D108", "threejs fog exponential2 scene", "指数雾与纵深分层"),
    ("D109", "glsl dithering film grain shader", "抖动去色带 / 低亮画面的颗粒"),
]

SRC_EXT = (".js", ".mjs", ".ts", ".glsl", ".frag", ".vert", ".jsx", ".tsx")
HINT = ("shader", "sky", "aurora", "particle", "snow", "light", "effect",
        "vfx", "star", "noise", "galaxy", "space", "scene", "main", "world")


def pick_source_file(repo, branch):
    """列仓库根 / src / shaders，挑一个最相关的具体源文件（最多两层）。"""
    _, root = api_json("https://api.github.com/repos/%s/contents/" % repo)
    if not isinstance(root, list):
        return None, "根目录 contents 不可读"
    dirs = [x["name"] for x in root
            if isinstance(x, dict) and x.get("type") == "dir"]
    def usable(x):
        nm = x.get("name", "").lower()
        return (isinstance(x, dict) and x.get("type") == "file"
                and nm.endswith(SRC_EXT) and not nm.endswith(".d.ts")
                and not nm.endswith(".min.js") and x.get("size", 0) >= 400)

    files = [x for x in root if usable(x)]
    # 优先在常见源码目录里找
    for d in [x for x in dirs if x.lower() in
              ("src", "shaders", "js", "glsl", "lib", "source")][:2]:
        _, sub = api_json("https://api.github.com/repos/%s/contents/%s" % (repo, d))
        if isinstance(sub, list):
            files += [dict(x, _dir=d) for x in sub if usable(x)]
    if not files:
        return None, "无可用 JS/GLSL 源文件（排除 .d.ts / .min.js / <400B）"
    def score(x):
        nm = x.get("name", "").lower()
        shader_bonus = 8 if nm.endswith((".glsl", ".frag", ".vert")) else 0
        return (shader_bonus + sum(3 for h in HINT if h in nm),
                -x.get("size", 0) / 100000.0)
    files.sort(key=score, reverse=True)
    x = files[0]
    d = x.get("_dir", "")
    path = (d + "/" if d else "") + x["name"]
    return (path, x.get("size", 0), x.get("sha", "")), None


def main():
    REF.mkdir(exist_ok=True)
    rows = []
    print("=== R341 广泛检索（10 个全新维度）===", flush=True)
    for did, q, theme in QUERIES:
        time.sleep(3.0)  # search/repositories 未认证限 10 req/min，主动节流留足余量
        surl = ("https://api.github.com/search/repositories?q=%s"
                "&sort=stars&order=desc&per_page=5" % q.replace(" ", "+"))
        scode, sj = api_json(surl)
        rec = {"id": did, "query": q, "theme": theme, "search_http": scode,
               "total_count": (sj or {}).get("total_count"),
               "repo": "", "path": "", "status": "MISS", "http": None,
               "bytes": 0, "lines": 0, "blob_sha": "", "api_sha": "",
               "sha_match": None, "local_sha256": "", "local_copy": "", "note": ""}
        items = (sj or {}).get("items") or []
        if scode != 200 or not isinstance(sj, dict):
            rec["note"] = "search API HTTP %s（如实留痕）" % scode
            rows.append(rec)
            print("  %s SEARCH HTTP=%s" % (did, scode), flush=True)
            continue
        if not items:
            rec["note"] = "total_count=0 / 无命中仓库（如实留痕）"
            rows.append(rec)
            print("  %s total=0" % did, flush=True)
            continue
        # 取第一个未收录且非 fork 的仓库
        cand = next((it for it in items
                     if it.get("full_name") not in KNOWN and not it.get("fork")), items[0])
        repo = cand["full_name"]
        branch = cand.get("default_branch") or "main"
        rec["repo"] = repo
        rec["total_count"] = sj.get("total_count")
        picked, err = pick_source_file(repo, branch)
        if err:
            rec["note"] = "%s；候选仓库 `%s`" % (err, repo)
            rows.append(rec)
            print("  %s MISS %s : %s" % (did, repo, err), flush=True)
            continue
        path, size, api_sha = picked
        rec["path"] = path
        rec["api_sha"] = api_sha
        if size > 220000:
            rec["note"] = "候选源文件 %d B 超过 220 KB 预算，只留元数据不取全文" % size
            rows.append(rec)
            print("  %s BIG  %s/%s %d B" % (did, repo, path, size), flush=True)
            continue
        got = False
        for ref in (branch, "main", "master"):
            url = "https://raw.githubusercontent.com/%s/%s/%s" % (repo, ref, path)
            code, body = curl(url)
            if code == 200 and body:
                got = True
                break
        if not got:
            rec["note"] = "raw 未取回 `%s`（HTTP %s）" % (path, code)
            rows.append(rec)
            print("  %s RAW-MISS %s" % (did, path), flush=True)
            continue
        rec.update({"status": "HIT", "http": 200, "bytes": len(body),
                    "lines": body.count(b"\n") + 1,
                    "blob_sha": blob_sha(body),
                    "local_sha256": hashlib.sha256(body).hexdigest(),
                    "sha_match": (api_sha == blob_sha(body))})
        ext = Path(path).suffix or ".js"
        fn = "%s__%s__%s%s" % (did, safe(repo.replace("/", "-")),
                               safe(Path(path).stem), ext)
        (REF / fn).write_bytes(body)
        rec["local_copy"] = "references/" + fn
        rows.append(rec)
        print("  %s HIT  %-42s %7d B / %4d L  blob=%s" %
              (did, (repo + "/" + path)[:42], len(body), rec["lines"],
               rec["blob_sha"][:12]), flush=True)

    rep = {"generated_at": datetime.now(timezone.utc).isoformat(),
           "channel": "api.github.com/search/repositories + contents + raw",
           "queries": len(QUERIES), "hits": sum(1 for r in rows if r["status"] == "HIT"),
           "rows": rows}
    (ROOT / "_r341_wide_search.json").write_text(
        json.dumps(rep, ensure_ascii=False, indent=2), encoding="utf-8")

    # 追加到 INDEX.md（幂等：若已存在同标题章节则整段替换）
    idx = REF / "INDEX.md"
    txt = idx.read_text(encoding="utf-8")
    head = "\n## 广泛检索补充材料（D100–D109）\n"
    if head.strip() in txt:
        txt = txt.split(head.strip())[0].rstrip() + "\n"
    L = [head,
         "> 检索通道：`api.github.com/search/repositories`（10 个全新维度）→ `contents`（具体文件）"
         "→ `raw`（全文）。",
         "> `total=0` / 无源码 / 大文件 / 限流一律如实留痕，不臆造命中。",
         "> 生成时间：%s ｜ 命中 %d / %d" % (rep["generated_at"], rep["hits"], len(QUERIES)), "",
         "| 编号 | 检索维度 | 仓库 / 具体文件 | 状态 | 字节 / 行 | Git blob SHA | API 校验 | 说明 |",
         "|---|---|---|---|---|---|---|---|"]
    for r in rows:
        L.append("| %s | `%s` | `%s/%s` | %s | %s / %s | `%s` | %s | %s |" % (
            r["id"], r["query"], r["repo"] or "-", r["path"] or "-", r["status"],
            r["bytes"], r["lines"], (r["blob_sha"] or "-")[:12],
            ("一致" if r["sha_match"] else ("不一致" if r["sha_match"] is False else "-")),
            (r["theme"] if r["status"] == "HIT" else r["note"])[:70]))
    L += ["", "### 一手副本清单", ""]
    for r in rows:
        if r["status"] == "HIT":
            L.append("- `%s` → `%s`（SHA256 `%s`）" %
                     (r["id"], r["local_copy"], r["local_sha256"][:16]))
    L.append("")
    idx.write_text(txt + "\n".join(L), encoding="utf-8")
    print("=== DONE %d/%d HIT, INDEX.md +%d 行 ===" %
          (rep["hits"], len(QUERIES), len(L)), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
