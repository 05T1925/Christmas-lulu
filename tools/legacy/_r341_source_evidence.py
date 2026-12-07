# -*- coding: utf-8 -*-
"""§16.15 源码级证据复检模块（可 import / 可 CLI）。

`references/MANIFEST.json` 是入库的可复检清单；本模块每轮**重算磁盘副本**的
SHA256 与 Git blob SHA1，断言与清单一致，并按需检查关键源码片段真实存在。
产出的 `_rXXX_source.json` 是「本轮确实复检过证据」的留痕，不是硬编码 PASS。

设计：不依赖 `_evidence_lib.py`，避免循环 import；由证据引擎在 SOURCE_4 轮次调用。
"""
import hashlib
import io
import json
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REF = ROOT / "references"
MANIFEST = REF / "MANIFEST.json"


def _blob_sha(b):
    return hashlib.sha1(b"blob " + str(len(b)).encode() + b"\0" + b).hexdigest()


def _sha256(b):
    return hashlib.sha256(b).hexdigest()


def load_manifest():
    return json.loads(MANIFEST.read_text(encoding="utf-8"))


def verify_all():
    """返回 (ok, rows)：逐份副本重算哈希 / 字节数 / 行数。"""
    man = load_manifest()
    rows = []
    for c in man["copies"]:
        p = ROOT / c["file"]
        if not p.exists():
            rows.append({"id": c["id"], "file": c["file"], "ok": False,
                         "reason": "副本缺失"})
            continue
        b = p.read_bytes()
        checks = {
            "exists": True,
            "sha256": _sha256(b) == c["sha256"],
            "git_blob_sha": _blob_sha(b) == c["git_blob_sha"],
            "bytes": len(b) == c["bytes"],
            "lines": b.count(b"\n") + 1 == c["lines"],
        }
        rows.append({"id": c["id"], "file": c["file"],
                     "ok": all(checks.values()), "checks": checks,
                     "bytes": len(b), "value": c.get("value", "high")})
    return all(r["ok"] for r in rows), rows


def fragment(did, needles):
    """检查指定编号副本中是否真实存在关键源码片段（供 AUDIT_4 使用）。"""
    man = load_manifest()
    hits = [c for c in man["copies"] if c["id"] == did]
    if not hits:
        return False, {"reason": "MANIFEST 中无此编号副本"}
    found = {}
    for needle in needles:
        found[needle] = any(
            needle in (ROOT / c["file"]).read_text(encoding="utf-8", errors="replace")
            for c in hits)
    return all(found.values()), found


def source_audit(n):
    """证据引擎调用入口：产出 `_rXXX_source.json`，返回产出文件列表。"""
    ok, rows = verify_all()
    man = load_manifest()
    j = {
        "round": n,
        "category": "源码级取证复检 / §16.15",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "contract": man["contract"],
        "truth_source": man["truth_source"],
        "copies": len(rows),
        "verified": sum(1 for r in rows if r["ok"]),
        "high_value": sum(1 for r in rows if r.get("value") == "high" and r["ok"]),
        "total_bytes": sum(r.get("bytes", 0) for r in rows),
        "miss_records_kept": len(man.get("misses", [])),
        "failed": [r for r in rows if not r["ok"]],
        "verdict": ("PASS: %d/%d 副本 SHA256 + Git blob SHA1 重算一致"
                    % (sum(1 for r in rows if r["ok"]), len(rows))) if ok else
                   "FAIL: 存在副本哈希不一致或缺失，须按 §16.7 先证伪",
    }
    out = ROOT / ("_r%03d_source.json" % n)
    out.write_text(json.dumps(j, ensure_ascii=False, indent=2), encoding="utf-8")
    return [out.name]


def main():
    ok, rows = verify_all()
    print("copies=%d verified=%d verdict=%s" %
          (len(rows), sum(1 for r in rows if r["ok"]), "PASS" if ok else "FAIL"))
    for r in rows:
        if not r["ok"]:
            print("  FAIL", r)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
