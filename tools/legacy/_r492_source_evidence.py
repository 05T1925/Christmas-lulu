# -*- coding: utf-8 -*-
"""M 组源码证据复检模块（§16.20 / §16.15 同构，独立于 L 组）。

`references_m/MANIFEST_M.json` 是可复检清单；本模块每轮重算磁盘副本的
SHA256 与 Git blob SHA1，`source_audit(n)` 产出 `_rNNN_source_m.json` 留痕。
由 `_evidence_lib.on_round()` 在 SOURCE_5 轮次调用。
"""
import hashlib
import io
import json
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REF = ROOT / "references_m"
MANIFEST = REF / "MANIFEST_M.json"


def _blob_sha(b):
    return hashlib.sha1(b"blob " + str(len(b)).encode() + b"\0" + b).hexdigest()


def _sha256(b):
    return hashlib.sha256(b).hexdigest()


def load_manifest():
    return json.loads(MANIFEST.read_text(encoding="utf-8"))


def verify_all():
    """返回 (ok, rows)：逐份副本重算哈希 / 字节 / 行数。"""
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
    """检查指定编号副本中是否真实存在关键源码片段（供 AUDIT_5 使用）。"""
    man = load_manifest()
    hits = [c for c in man["copies"] if c["id"] == did]
    if not hits:
        return 0, []
    found = []
    for c in hits:
        s = (ROOT / c["file"]).read_text(encoding="utf-8", errors="replace")
        found += [nd for nd in needles if nd in s]
    return len(found), sorted(set(found))


def source_audit(n):
    ok, rows = verify_all()
    man = load_manifest()
    j = {
        "round": n, "category": "源码复检轮 / M 组独立证据库",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "contract": "RULES v2.23 / §16.20",
        "truth_source": "references_m/ 磁盘副本重算（不采信运行报告 HIT/MISS）",
        "copies": len(rows), "verified": sum(1 for r in rows if r["ok"]),
        "high_value": sum(1 for r in rows if r.get("value") == "high" and r["ok"]),
        "low_value": sum(1 for r in rows if r.get("value") == "low"),
        "total_bytes": man["total_bytes"],
        "failed": [r for r in rows if not r["ok"]],
        "verdict": ("PASS: %d/%d 份副本 SHA256 / Git blob SHA1 重算一致" %
                    (sum(1 for r in rows if r["ok"]), len(rows))) if ok else
                   ("FAIL: %d 份副本哈希不一致" % sum(1 for r in rows if not r["ok"])),
    }
    out = ROOT / ("_r%03d_source_m.json" % n)
    out.write_text(json.dumps(j, ensure_ascii=False, indent=2), encoding="utf-8")
    return [out.name]


if __name__ == "__main__":
    import sys
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 492
    ok, rows = verify_all()
    print("verify_all ok=%s copies=%d verified=%d" %
          (ok, len(rows), sum(1 for r in rows if r["ok"])), flush=True)
    print(source_audit(n))
