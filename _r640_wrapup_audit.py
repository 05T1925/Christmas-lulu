# -*- coding: utf-8 -*-
"""R640 项目级最终收尾封卷核验（§16.7 / 最后一小轮）

定位：与 `_r640_final_audit.py`（M 组技术终检 32 项）互补，不重复其内部
判据，而是从「整个项目是否可以画句号」的角度做一次性封卷复核：
  W1   Git 工作区零残留 + 本地 HEAD 与远端 main 同步
  W2   关键 tag（r491 / r550 / r640）在远端
  W3   主线台账 2..640 连续、零重复、零门禁违规
  W4   R640 终检 32/32 与 §16.21 独立审计 25/25 结论在位
  W5   R640 快照 / 中期 / 终局复盘齐全，主线与 round-640 逐字节一致
  W6   审阅画廊 660 卡且与台账行数一致
  W7   8 个 STATIC_5 静态帧守卫全 PASS 且 6/6 判据齐全
  W8   冻结哈希 / ext_hash / beam 守卫三重断言当前主文件仍成立
  W9   149 轮 round_metrics 亮度 / FPS / over% / pageerror 零越界
  W10  发布包零外网 CDN、10 vendor src / 10 份文件 / SHA256 清单
  W11  §16.19 本地双协议验收 16/16 与反向还原等价
  W12  线上实证 all_pass（真实浏览器 iPhone/微信 UA）
  W13  L / M 双证据库隔离（18 / 22 份，各自 truth_source）
  W14  三帧人工回看证据 consistent 且图片字节一致
  W15  RULES v2.23 + §16.19 / §16.20 / §16.21 口径齐全
  W16  #80 诚实边界：M 组未回改 publish/，线上仍对应 R491 发布包

产物：`_r640_wrapup_audit.json`（按 .gitignore 不入库）。
本脚本只读，不修改任何主线文件、不重新部署、不推进轮次。
"""
import io
import json
import subprocess
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CHECKS = []


def git(*args):
    try:
        r = subprocess.run(["git"] + list(args), cwd=str(ROOT),
                           capture_output=True, text=True, encoding="utf-8")
        return (r.stdout or "").strip()
    except Exception as e:
        return "ERR:" + str(e)


def read(rel):
    p = ROOT / rel
    return p.read_text(encoding="utf-8") if p.exists() else None


def jload(rel):
    s = read(rel)
    return json.loads(s) if s else None


def ck(label, cond, detail=""):
    CHECKS.append({"label": label, "pass": bool(cond), "detail": detail})
    print("%s  %-58s  %s" % ("OK  " if cond else "FAIL", label, detail), flush=True)
    return bool(cond)


def zero(v):
    if v is None:
        return False
    if isinstance(v, (list, dict, tuple)):
        return len(v) == 0
    return v == 0


# ---------------------------------------------------------------- W1 / W2
status = git("status", "--porcelain")
head = git("rev-parse", "HEAD")
remote = git("ls-remote", "origin", "refs/heads/main").split()[0] if git(
    "ls-remote", "origin", "refs/heads/main") else ""
# §16.7 首轮校正：原判据把「本核验脚本自身新建的未跟踪行」误判为封版残留。
# 改判「已跟踪文件零改动 + 未跟踪白名单仅本轮核验脚本」，绑定正确对象、不放宽阈值。
tracked_changes = git("diff", "--name-only")
WRAPUP_WHITELIST = {"_r640_wrapup_audit.py"}
untracked = [ln[3:] for ln in status.splitlines() if ln.startswith("?? ")]
unexpected = [p for p in untracked if p not in WRAPUP_WHITELIST]
clean = tracked_changes == "" and not unexpected
synced = bool(remote) and head.startswith(remote[:12]) and remote.startswith(head[:12])
ck("W1 封版基线零改动（已跟踪文件）+ HEAD 与远端 main 同步", clean and synced,
   "tracked_changes=%s | 非白名单未跟踪=%s | HEAD=%s | remote=%s" % (
       tracked_changes or "无", unexpected or "无",
       head[:8], remote[:8] or "无"))

tags_remote = git("ls-remote", "--tags", "origin")
tag_names = [ln.split("refs/tags/")[-1].replace("^{}", "")
             for ln in tags_remote.splitlines() if "refs/tags/" in ln]
key_tags = [t for t in ("r491", "r550", "r640") if t in tag_names]
ck("W2 关键 tag r491 / r550 / r640 均在远端", len(key_tags) == 3,
   "命中=%s | 远端 tag 行=%d" % (key_tags, len(tag_names)))

# ------------------------------------------------------------------- W3
rows = [json.loads(l) for l in io.open(ROOT / "复检数据.jsonl", encoding="utf-8")
        if l.strip()]
main = [r for r in rows if not r.get("branch")]
rounds = [r["round"] for r in main]
seq_ok = rounds == list(range(2, 641))
gate_bad = [r["round"] for r in main
            if r.get("errors") or r.get("fps", 0) < 45
            or r.get("over%", 1) >= 0.5]
ck("W3 主线台账 2..640 连续、零重复、零门禁违规",
   seq_ok and not gate_bad and len(rows) == 660,
   "总行=%d | 主线=%d | 连续=%s | 违规=%s" % (
       len(rows), len(main), seq_ok, gate_bad or "无"))

# ------------------------------------------------------------------- W4
fa = jload("_r640_final_audit.json") or {}
ca = jload("_r559_criterion_audit.json") or {}
ck("W4 R640 终检 32/32 与 §16.21 审计 25/25 结论在位",
   fa.get("passed") == 32 and fa.get("total") == 32
   and ca.get("passed") == 25 and ca.get("total") == 25,
   "final=%s/%s | criterion=%s/%s" % (
       fa.get("passed"), fa.get("total"), ca.get("passed"), ca.get("total")))

# ------------------------------------------------------------------- W5
need5 = ["versions/round-640.html", "versions/round-640.png",
         "里程碑复盘-R550-中期封版.md", "里程碑复盘-R640-终局封版.md"]
miss5 = [p for p in need5 if not (ROOT / p).exists()]
main_html = (ROOT / "pink-particle-tree-3d.html").read_bytes()
r640_html = (ROOT / "versions/round-640.html").read_bytes()
same = main_html == r640_html
ck("W5 R640 快照 / 双复盘齐全，主线与 round-640 逐字节一致",
   not miss5 and same,
   "缺失=%s | byte_equal=%s | %d B" % (miss5 or "无", same, len(main_html)))

# ------------------------------------------------------------------- W6
g = read("审阅画廊.html") or ""
cards = g.count("data-rollback=")
ck("W6 审阅画廊 660 卡且与台账行数一致", cards == 660 and cards == len(rows),
   "cards=%d | jsonl=%d | %d B" % (cards, len(rows), len(g.encode("utf-8"))))

# ------------------------------------------------------------------- W7
sg_bad = []
sg_detail = []
for n in (499, 519, 539, 559, 579, 599, 619, 639):
    j = jload("_r%03d_static_guard.json" % n)
    if not j:
        sg_bad.append(n)
        continue
    npass = sum(j.get("checks", {}).values())
    if not (j.get("all_pass") and npass == len(j.get("checks", {})) and npass >= 6):
        sg_bad.append(n)
    sg_detail.append("R%d Δ%.2f" % (n, j.get("window_delta", -1)))
ck("W7 8 个 STATIC_5 静态帧守卫全 PASS（§16.21 窗口判据）",
   not sg_bad, "FAIL=%s | %s" % (sg_bad or "无", " / ".join(sg_detail)))

# ------------------------------------------------------------------- W8
import _evidence_lib as EV
fh_now = EV.frozen_hash()
# §16.7 首轮校正：frozen_hash() 内部用 read_text（universal newlines，CRLF→LF），
# 首轮用 bytes.decode 保留 CRLF 导致字符口径不一致、哈希假性不等；统一 read_text 口径。
fh_640 = EV.frozen_hash(read("versions/round-640.html"))
eh = EV.ext_hash()
bc, bok, _ = EV._audit_beam_guard()
ck("W8 冻结哈希 / ext_hash / beam 守卫三重断言当前仍成立",
   fh_now == fh_640 and eh.get("found") is True and bok,
   "frozen_equal=%s | ext_found=%s | beam=%d/7" % (
       fh_now == fh_640, eh.get("found"), sum(bc.values())))

# ------------------------------------------------------------------- W9
met = jload("_r492_r640_round_metrics.json") or {}
bad9 = [k for k, v in met.items()
        if v.get("errors") or v.get("fps", 0) < 45
        or float(v.get("over%", 1)) >= 0.5
        or float(v.get("meanLuma", 0)) / 5.65 > EV.LUMA_GATE]
fpss = [v["fps"] for v in met.values()]
ck("W9 149 轮 round_metrics 亮度/FPS/over%/pageerror 零越界",
   len(met) == 149 and not bad9,
   "rounds=%d | bad=%s | FPS %d..%d | LUMA_GATE=%s" % (
       len(met), bad9 or "无", min(fpss) if fpss else -1,
       max(fpss) if fpss else -1, EV.LUMA_GATE))

# ------------------------------------------------------------------ W10
pub = read("publish/index.html") or ""
vend = list((ROOT / "publish/vendor").glob("*.js"))
man = jload("_r491_publish_manifest.json") or {}
# §16.7 首轮校正：manifest 顶层键实为 `vendor`（10 项，逐项含 sha256），
# 首轮误猜 `files`/`copies` 得 0；改为核 vendor 列表及每条 SHA256 字段。
vlist = man.get("vendor", []) if isinstance(man, dict) else []
man_ok = len(vlist) == 10 and all(
    isinstance(it, dict) and "sha256" in it for it in vlist)
ck("W10 发布包零外网 CDN / 10 vendor src / 10 份文件 / 10 条 SHA256",
   "cdn.jsdelivr.net" not in pub and "unpkg.com" not in pub
   and pub.count('src="vendor/') == 10 and len(vend) == 10 and man_ok,
   "jsdelivr=0 unpkg=0 | src=%d | files=%d | manifest_vendor=%d sha256_ok=%s | %d B" % (
       pub.count('src="vendor/'), len(vend), len(vlist), man_ok,
       len(pub.encode("utf-8"))))

# ------------------------------------------------------------------ W11
pv = jload("_r491_publish_verify.json") or {}
ck("W11 §16.19 本地双协议验收 16/16 与反向还原等价",
   pv.get("all_pass") is True and bool(pv.get("byte_equivalence"))
   and bool(pv.get("external_cdn_eliminated")),
   "all_pass=%s | byte_equiv=%s | cdn_eliminated=%s | checks=%d" % (
       pv.get("all_pass"), pv.get("byte_equivalence"),
       pv.get("external_cdn_eliminated"), len(pv.get("checks", {}))))

# ------------------------------------------------------------------ W12
ov = jload("_r491_online_verify.json") or {}
ck("W12 线上实证 all_pass（真实浏览器 iPhone / 微信 UA）",
   ov.get("all_pass") is True and zero(ov.get("vendor_4xx"))
   and bool(ov.get("three_ready")) and zero(ov.get("errors"))
   and "none" in str(ov.get("fallback_display", "")).lower(),
   "all_pass=%s | home=%s | vendor=%s | 4xx=%s | three=%s | fallback=%s" % (
       ov.get("all_pass"), ov.get("home_status"), ov.get("vendor_requests"),
       ov.get("vendor_4xx"), ov.get("three_ready"), ov.get("fallback_display")))

# ------------------------------------------------------------------ W13
ml = jload("references/MANIFEST.json") or {}
mm = jload("references_m/MANIFEST_M.json") or {}
nl = len(ml.get("copies", []))
nm = len(mm.get("copies", []))
isolated = "references_m" in str(mm.get("truth_source", "")) and \
           "references_m" not in str(ml.get("truth_source", ""))
ck("W13 L / M 双证据库隔离（18 / 22 份，各自 truth_source）",
   nl == 18 and nm == 22 and isolated,
   "L=%d B=%s | M=%d B=%s | isolated=%s" % (
       nl, ml.get("total_bytes"), nm, mm.get("total_bytes"), isolated))

# ------------------------------------------------------------------ W14
mr = jload("_r640_manual_review.json") or {}
img = ROOT / "_r640_vs_r490_compare.png"
img_ok = img.exists() and img.stat().st_size == mr.get("image_bytes")
ck("W14 三帧人工回看证据 consistent 且图片字节一致",
   mr.get("verdict_alignment", {}).get("consistent") is True and img_ok,
   "consistent=%s | json_bytes=%s | disk_bytes=%s" % (
       mr.get("verdict_alignment", {}).get("consistent"),
       mr.get("image_bytes"), img.stat().st_size if img.exists() else -1))

# ------------------------------------------------------------------ W15
ru = read("RULES.md") or ""
refs_ok = all(x in ru for x in ["**v2.23**", "| v2.23 |", "| v2.23-b |",
                                 "### 16.19", "### 16.20", "### 16.21"])
lg = read("迭代日志.md") or ""
rf = read("参考资料.md") or ""
rb = read("回滚手册.md") or ""
docs_ok = ("R640" in lg and "R640" in rf and "R640" in rb) and "D121" in rf
ck("W15 RULES v2.23 + §16.19/20/21 与三份交付文档口径齐全",
   refs_ok and docs_ok,
   "rules_literals=%s | docs=%s" % (refs_ok, docs_ok))

# ------------------------------------------------------------------ W16
last_pub = git("log", "-1", "--format=%s", "--", "publish/index.html")
m_touch = git("log", "--format=%h", "9581104..HEAD", "--", "publish/")
url = "https://xsy-pink-christmas-tree.app.workbuddy.host/?sharecode=Y3HOB6FDUM"
url_in_docs = url in (ru + lg + rf + rb)
ck("W16 #80 边界：M 组未回改 publish/，线上仍对应 R491 发布包",
   "R491" in last_pub and m_touch == "" and url_in_docs,
   "publish_last=%s | M组改动=%s | URL留痕=%s" % (
       last_pub[:42], m_touch or "无", url_in_docs))

# ------------------------------------------------------------------ 汇总
passed = sum(1 for c in CHECKS if c["pass"])
total = len(CHECKS)
all_pass = passed == total
out = {
    "contract": "RULES v2.23 / §16.7 · R640 项目级最终收尾封卷核验（最后一小轮）",
    "generated_at": datetime.now().isoformat(timespec="seconds"),
    "round": 640,
    "head": head[:12], "remote_main": remote[:12],
    "online_url": url,
    "online_corresponds_to": "R491 发布包（§16.20 明确 M 组不回改 publish/）",
    "checks": CHECKS, "passed": passed, "total": total, "all_pass": all_pass,
    "honesty_boundary": [
        "本核验只读，不重新部署、不推进轮次、不修改主线画面。",
        "在线 URL 已实证可打开，但其内容对应 R491 发布包，不是 R640 终态。",
        "同步线上需用户再次明确发布授权（台账 #80），按 §16.19 重走完整发布与线上实证。",
        "三帧人工回看为静态帧单时刻采样，动态观感仍需真机确认。",
    ],
    "verdict": ("PASS：R640 项目已完整封卷 —— 工作区干净、远端同步、640 轮台账连续、"
                "终检与审计全过、双证据库隔离、发布包与线上实证在位；"
                "唯一未闭环项为 #80（线上同步，需用户授权）。"
                if all_pass else "FAIL：封卷核验存在未过项，须按 §16.7 留痕排查"),
}
(ROOT / "_r640_wrapup_audit.json").write_text(
    json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
print("\nWRAPUP: %d/%d %s" % (passed, total, "ALL PASS" if all_pass else "HAS FAIL"))
print(out["verdict"])
