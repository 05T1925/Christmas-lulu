# -*- coding: utf-8 -*-
"""R341 · 源码级证据收口：以磁盘副本为**唯一事实源**重建索引与可复检清单。

背景：三次取证（指定路径 / 广泛检索 / 降级直取）中，代理 502 造成同一编号
在不同运行里时 HIT 时 MISS，出现「副本已在盘、索引标 MISS」的口径不一致。
本脚本不再信任任何一次运行的报告，而是：
  1. 枚举 `references/` 下所有一手副本；
  2. 重算 Git blob SHA1 / SHA256 / 行数；
  3. 从三份诊断报告里**尽力**补充 repo/path/借鉴点等元数据，补不到就如实标 disk-only；
  4. 产出 `references/MANIFEST.json`（正式入库的可复检清单）与 `references/INDEX.md`（最终版索引）；
  5. MISS 与低价值命中单独列「检索留痕」，不抹除、不改写任何副本。

RULES v2.21 / §16.15：证据的可信度来自「原始副本 + 可重算哈希」，不是来自报告里的 PASS 字样。
"""
import hashlib
import io
import json
import re
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REF = ROOT / "references"
REPORTS = ["_r341_sources.json", "_r341_wide_search.json", "_r341_direct_sources.json"]
LOW_VALUE = {"shader.d.ts", "webpack.config.js"}


def blob_sha(b):
    return hashlib.sha1(b"blob " + str(len(b)).encode() + b"\0" + b).hexdigest()


def sha256(b):
    return hashlib.sha256(b).hexdigest()


def load_meta():
    """把三份报告拉平成 (id, local_copy, meta) 索引；同副本以最后一次记录为准。"""
    out = {}
    for name in REPORTS:
        p = ROOT / name
        if not p.exists():
            continue
        j = json.loads(p.read_text(encoding="utf-8"))
        rows = j.get("records") or j.get("rows") or []
        for r in rows:
            key = r.get("local_copy") or ""
            if not key:
                continue
            out[key] = dict(r, _report=name)
    return out


def main():
    meta = load_meta()
    copies, misses = [], []
    for p in sorted(REF.iterdir()):
        if p.name in ("INDEX.md", "MANIFEST.json") or p.is_dir():
            continue
        b = p.read_bytes()
        rel = "references/" + p.name
        m = meta.get(rel, {})
        did = p.name.split("__", 1)[0]
        stem = p.name.split("__")[-1] if "__" in p.name else p.name
        value = "low" if any(x in stem for x in LOW_VALUE) else "high"
        rec = {
            "id": did,
            "file": rel,
            "repo": m.get("repo", "（disk-only，报告未覆盖）"),
            "path": m.get("path", "（disk-only，报告未覆盖）"),
            "ref": m.get("ref", ""),
            "bytes": len(b),
            "lines": b.count(b"\n") + 1,
            "git_blob_sha": blob_sha(b),
            "sha256": sha256(b),
            "api_sha": m.get("api_sha") or m.get("blob_sha") or "",
            "sha_match": None,
            "theme": m.get("theme", "（补充材料：以源码全文为准）"),
            "layer": m.get("layer", "待归档"),
            "rounds": m.get("rounds", "待归档"),
            "value": value,
            "metadata_source": m.get("_report", "disk-only"),
        }
        if rec["api_sha"]:
            rec["sha_match"] = (rec["api_sha"] == rec["git_blob_sha"])
        copies.append(rec)

    # MISS 留痕：从三份报告里抽取所有非 HIT 记录（去重按 id+原因）
    seen = set()
    for name in REPORTS:
        p = ROOT / name
        if not p.exists():
            continue
        j = json.loads(p.read_text(encoding="utf-8"))
        for r in (j.get("records") or j.get("rows") or []):
            if r.get("status") == "HIT":
                continue
            key = (r.get("id"), (r.get("note") or "")[:60])
            if key in seen:
                continue
            seen.add(key)
            misses.append({"id": r.get("id"), "query": r.get("query", ""),
                           "repo": r.get("repo", ""), "note": r.get("note", ""),
                           "report": name})

    high = [c for c in copies if c["value"] == "high"]
    manifest = {
        "contract": "RULES v2.21 / §16.15 源码级取证契约",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "truth_source": "references/ 磁盘一手副本（重算哈希），非运行报告",
        "verification": "python _r341_source_evidence.py 重算全部 SHA256 与 Git blob SHA1",
        "counts": {"copies": len(copies), "high_value": len(high),
                   "low_value": len(copies) - len(high), "miss_records": len(misses)},
        "total_bytes": sum(c["bytes"] for c in copies),
        "copies": copies,
        "misses": misses,
    }
    (REF / "MANIFEST.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    # ---------------- INDEX.md（最终版，单一事实源 = 磁盘副本） ----------------
    L = ["# references/ · 源码级证据库（RULES v2.21 / §16.15）", "",
         "> 用户要求：像 `robinduckett/boo-mas/src/sky.js` 一样落到**具体源文件全文**、",
         "> 源码实现、证据 / 材料、特效 / 功能 / 场景画面，而非仓库名清单。", "",
         "## 取证契约", "",
         "- **双通道**：`raw.githubusercontent.com` 取全文 + `api.github.com` 取元数据；",
         "  Git blob SHA1 离线复算与 API `sha` 交叉校验，本地 SHA256 固化。",
         "- **唯一事实源**：本索引由 `references/` 磁盘副本重算生成，不采信任何一次运行的",
         "  HIT/MISS 字样；副本**不改写、不截断**。",
         "- **可复检清单**：`references/MANIFEST.json`（入库）；执行",
         "  `python _r341_source_evidence.py` 重算全部哈希并输出证据 JSON。",
         "- **失败如实留痕**：404 / `total=0` / 无源码 / 代理 502 / 限流 403 全部记录，",
         "  不补写命中、不臆造路径。",
         "- 生成时间：`%s` ｜ 副本 `%d` 份 / `%d` 字节 ｜ 高价值 `%d` 份。" %
         (manifest["generated_at"], len(copies), manifest["total_bytes"], len(high)), "",
         "## 一手源码副本清单", "",
         "| 编号 | 仓库 / 路径 | 字节 / 行 | Git blob SHA1 | 本地 SHA256 | API 校验 | 价值 | 借鉴点 | 对应本项目层 | 落地轮次 |",
         "|---|---|---|---|---|---|---|---|---|---|"]
    for c in copies:
        L.append("| %s | `%s/%s` | %s / %s | `%s` | `%s` | %s | %s | %s | %s | %s |" % (
            c["id"], c["repo"], c["path"], c["bytes"], c["lines"],
            c["git_blob_sha"][:12], c["sha256"][:12],
            ("一致" if c["sha_match"] else
             ("不一致" if c["sha_match"] is False else "无 API 元数据")),
            ("高" if c["value"] == "high" else "低（构建/声明文件）"),
            c["theme"][:44], c["layer"][:30], c["rounds"][:16]))

    L += ["", "## 高价值副本的关键片段（一手源码前几行）", ""]
    for c in high:
        txt = (REF / Path(c["file"]).name).read_text(encoding="utf-8", errors="replace")
        head = [l.rstrip()[:150] for l in txt.splitlines()[:4]]
        L += ["### %s · `%s/%s`" % (c["id"], c["repo"], c["path"]), "",
              "```js"] + head + ["```", ""]

    L += ["## 检索留痕（未取回 / 低价值 / 通道故障）", "",
          "| 编号 | 检索维度或仓库 | 原因 |",
          "|---|---|---|"]
    for m in misses:
        L.append("| %s | `%s` | %s |" %
                 (m["id"], (m["query"] or m["repo"])[:52], m["note"][:150]))
    for c in copies:
        if c["value"] == "low":
            L.append("| %s | `%s` | 命中但非特效实现（构建配置 / 类型声明），如实标注低价值 |" %
                     (c["id"], Path(c["file"]).name[:52]))
    L += ["", "## 取证时间线与口径校正", "",
          "1. **指定路径取证**（`_r341_sources.py`）：D90–D99 共 10/10 HIT，369,441 字节，",
          "   10 份 Git blob SHA 与 API `sha` **全部一致**。",
          "2. **广泛检索**（`_r341_wide_search.py`）：10 个全新维度走 `search/repositories`；",
          "   首轮因脚本 stdout 混入状态码导致 0/10（已修复），次轮因未认证 search 限流",
          "   出现 403，节流与筛选修正后 4/10 HIT，`total=0` / 无可用源文件如实留痕。",
          "3. **降级直取**（`_r341_direct_sources.py`）：不经 search，direct raw 取",
          "   `three.js r128` / `seedrandom` / `threex.volumetricspotlight` 具体文件；",
          "   期间代理出现 `CONNECT tunnel failed 502`，同一编号跨运行 HIT/MISS 抖动，",
          "   **据此改为以磁盘副本为唯一事实源**（本文件 + `MANIFEST.json`）。",
          "4. 低价值命中（`D100` 的 `shader.d.ts` / `webpack.config.js`）保留副本但不计入",
          "   「特效实现」，避免把构建配置误称取证成果。", ""]
    (REF / "INDEX.md").write_text("\n".join(L) + "\n", encoding="utf-8")
    print("=== FINALIZED: %d copies (%d high), %d miss records, %d bytes ===" %
          (len(copies), len(high), len(misses), manifest["total_bytes"]), flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
