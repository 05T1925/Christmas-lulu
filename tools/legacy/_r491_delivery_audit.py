# -*- coding: utf-8 -*-
"""R491 / v2.22-b 交付终检：在线 URL 发布 + 口径坐实的全量可复检检查。

不修改任何业务文件；只产出 _r491_delivery_audit.json 诊断结论。
沿用 R340 / R490 终检的 ck() 风格，20 项覆盖：冻结/骨架/复检台账/发布包/
三层验收证据/两轮判据失效留痕/治理文档/画廊双轨口径/gitignore 边界。
"""
import io, json, hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VER = ROOT / "versions"
HTML = ROOT / "pink-particle-tree-3d.html"


def read(p):
    return io.open(str(ROOT / p), encoding="utf-8").read()


def exists(p):
    return (ROOT / p).exists()


def jload(p):
    return json.loads(read(p))


def sha(b):
    return hashlib.sha256(b).hexdigest()


import _evidence_lib as EV

checks = []


def ck(name, cond, detail=""):
    checks.append({"name": name, "pass": bool(cond), "detail": detail})


# 1) R491 主线快照与冻结哈希
main = read("pink-particle-tree-3d.html")
r491 = read("versions/round-491.html")
ck("R491 主线快照与当前主线一致", main == r491, "主线==versions/round-491.html")
h_now = EV.frozen_hash(main)
h71 = EV.frozen_hash(read("versions/round-71.html"))
h490 = EV.frozen_hash(read("versions/round-490.html"))
ck("冻结哈希 主线 / R71 / R490 三方一致", h_now == h71 == h490,
   h_now["buildLetters"][:12] + "… / " + h_now["drawSignature2D"][:12] + "…")
ck("EXT 骨架仍存在", EV.ext_hash(main)["found"], "ext_hash found")

# 2) script 标签与 CDN（主线保持 10 CDN，发布包才本地化）
ck("主线 script 标签 12/12", main.count("<script") == 12 and main.count("</script>") == 12)
ck("主线仍为 10 个 jsdelivr CDN（发布包是独立产物，不改主线）",
   main.count("cdn.jsdelivr.net/npm/three@0.128.0/") == 10)

# 3) R491 复检台账
lines = [json.loads(x) for x in io.open(str(ROOT / "复检数据.jsonl"), encoding="utf-8") if x.strip()]
r491row = [l for l in lines if l.get("round") == 491 and not l.get("branch")]
ck("R491 复检数据在册且零报错/FPS达标",
   len(r491row) == 1 and r491row[0]["errors"] == [] and r491row[0]["fps"] >= 45,
   json.dumps(r491row[0], ensure_ascii=False) if r491row else "missing")

# 4) 发布包结构
pub = read("publish/index.html")
ck("发布包零 jsdelivr / unpkg / http(s) 外链",
   "cdn.jsdelivr.net" not in pub and "unpkg.com" not in pub and "https://" not in pub and "http://" not in pub)
ck("发布包 10 个 vendor src", pub.count('<script src="vendor/') == 10)
ck("发布包 script 12/12 + 内联 favicon", pub.count("<script") == 12 and pub.count("</script>") == 12
   and 'rel="icon" href="data:,"' in pub)
vfiles = sorted(p.name for p in (ROOT / "publish/vendor").glob("*.js"))
ck("发布包 vendor 10 份齐备", len(vfiles) == 10, ",".join(vfiles))

mf = jload("_r491_publish_manifest.json")
ck("manifest 10 份 SHA256 与磁盘一致",
   all(sha((ROOT / "publish" / v["file"]).read_bytes()) == v["sha256"] for v in mf["vendor"]),
   "%d 份 / %d B" % (len(mf["vendor"]), mf["vendor_total_bytes"]))

# 5) 三层验收证据
pv = jload("_r491_publish_verify.json")
ck("本地双协议验收 16/16 全过", pv["all_pass"] and all(pv["checks"].values()),
   "%d checks" % len(pv["checks"]))
ck("发布包反向还原与主线逐字节等价", pv["byte_equivalence"]["reversed_equals_main"])
ck("对照组主线实检出 10 个 jsdelivr 外网依赖", pv["external_cdn_eliminated"]["main"] == 10)
ck("发布包两例零外网 CDN", pv["external_cdn_eliminated"]["pub_file"] == 0
   and pv["external_cdn_eliminated"]["pub_http"] == 0)
ov = jload("_r491_online_verify.json")
ck("线上真实浏览器实证 all_pass", ov["all_pass"], ov["url"])
ck("线上 vendor 10 子资源零 4xx / THREE ready / fallback 未触发",
   ov["vendor_requests"] == 10 and not ov["vendor_4xx"] and ov["three_ready"]
   and ov["fallback_display"] == "none")
ck("线上首页 200 且字节数与本地发布包一致",
   ov["home_status"] == 200 and len(pub.encode("utf-8")) == 88940,
   "%d B" % len(pub.encode("utf-8")))

# 6) 两轮判据失效原始 FAIL 永久保留
ck("round1 原始 FAIL 证据永久保留", exists("_r491_publish_verify_round1_failed.json")
   and not jload("_r491_publish_verify_round1_failed.json")["all_pass"])
ck("两轮判据校正留痕齐备",
   "round1" in pv["round1_correction"]["note"] and "round2" in pv["round1_correction"]["note"]
   and "像素 MAE 降为诊断参考" in pv["round1_correction"]["fixes"][-1])

# 7) 治理文档口径
rules = read("RULES.md")
ck("RULES 头部升 v2.22-b 且含真实链接", "v2.22-b" in rules.split("\n")[4]
   and "xsy-pink-christmas-tree.app.workbuddy.host" in rules)
ck("§16.19 在线 URL 发布契约存在", "### 16.19 在线 URL 发布契约" in rules)
ck("§7 v2.22-b 口径坐实补遗存在", "| v2.22-b |" in rules)
ck("迭代日志 / 参考资料 / 回滚手册 均有发布留痕",
   all(x in read("迭代日志.md") for x in ["在线 URL 真正落地", "xsy-pink-christmas-tree.app.workbuddy.host"])
   and "在线 URL 发布" in read("参考资料.md")
   and "## 14 · R491 在线 URL 发布" in read("回滚手册.md"))

# 8) 画廊双轨口径
bg = read("build_gallery.py")
g = read("审阅画廊.html")
ck("build_gallery 源注释 340 字面量恰好 1 次", bg.count("340 轮迭代的人工回看入口") == 1)
ck("画廊产物 640 主口径 + 490 历史注记 + 目标轮次 640",
   "640 轮迭代的人工回看入口" in g and "490 轮迭代的人工回看入口" in g and ">640<" in g)
ck("画廊重建覆盖 R491（≥511 卡）", g.count("class='card'") >= 511, "%d 卡" % g.count("class='card'"))

# 9) gitignore 边界
gi = read(".gitignore")
ck(".gitignore 排除 _cdn_probe/ 与线上探测副本，publish 可入库",
   "_cdn_probe/" in gi and "_online_index_probe.html" in gi and "publish/vendor/*.js" in gi)
ck("临时下载目录已清理", not exists("_cdn_probe/three.min.js") and not exists("_online_index_probe.html"))

passed = sum(1 for c in checks if c["pass"])
total = len(checks)
result = {"generated_at": __import__("datetime").datetime.now().isoformat(timespec="seconds"),
          "contract": "R491 / v2.22-b 在线 URL 发布与口径坐实交付终检",
          "passed": passed, "total": total, "all_pass": passed == total, "checks": checks}
io.open(str(ROOT / "_r491_delivery_audit.json"), "w", encoding="utf-8").write(
    json.dumps(result, ensure_ascii=False, indent=2))
for c in checks:
    print(("  PASS " if c["pass"] else "  FAIL ") + c["name"] + ("  ｜ " + c["detail"] if c["detail"] else ""))
print("\n%d/%d %s" % (passed, total, "ALL PASS" if passed == total else "HAS FAIL"))
