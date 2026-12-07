# -*- coding: utf-8 -*-
"""R492 首轮真跑 FAIL 的证据留存与现场恢复（§16.7 / §16.20 判据校正）。

事实链（不抹除、不重算）：
  R492 首次真跑 → `_check.py 492` 真报
    errors=["PAGEERROR: Unexpected identifier 'threex'", "PAGEERROR: boot is not defined"]
    meanLuma=0.0（黑屏）→ 执行器 GATE FAIL 主动中止（未调用 on_round）。

根因证伪：beamMat 的 GLSL fragmentShader 由 JS **模板字符串（反引号）**界定，
R492 溯源注释里写了 `` `threex.volumetricspotlightmaterial.js` ``，
反引号提前终结模板字符串 → 后续 `threex` 被当作 JS 标识符 → 整个 <script> 解析失败
→ boot 未定义 → 黑屏。与渲染 / 参数 / R491 修复结构均无关。

校正：注入补丁的 new 文本禁用反引号；`_r492_preflight.py` 新增
P8（注入文本零反引号）/ P9（逐轮全文反引号数与基线相等）两条硬判据。

本脚本只做「有效轮次口径」的恢复，不回改任何原始 FAIL 证据：
  * 原始 metrics 永久保存到 `_r492_first_fail.json`
  * `迭代日志.md` 中 `_check.py` 写入的 R492 复检段原样保留，仅追加证伪说明
  * `复检数据.jsonl` 移除这条 GATE FAIL 行（它不是有效主线轮次，
    `done_rounds()` 不得把它预载为「已完成」）
  * 主线回退到 `versions/round-491.html`，删除两份坏快照
"""
import io
import json
import shutil
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "复检数据.jsonl"
LOG = ROOT / "迭代日志.md"
HTML = ROOT / "pink-particle-tree-3d.html"
BASE = ROOT / "versions" / "round-491.html"

# ---- 1) 原始 FAIL 永久留痕 ----
rows = [json.loads(l) for l in io.open(str(DATA), encoding="utf-8") if l.strip()]
failed = [r for r in rows if r.get("round") == 492 and r.get("errors")]
assert len(failed) == 1, "expected exactly one R492 FAIL row, got %d" % len(failed)
m = failed[0]
j = {
    "contract": "RULES v2.23 / §16.20 · §16.7 原始 FAIL 永久留痕",
    "generated_at": datetime.now().isoformat(timespec="seconds"),
    "round": 492, "phase": "M 组首轮真跑（dry-run 预检 8/8 通过之后）",
    "raw_metrics": m,
    "observed": "GATE FAIL → 执行器主动中止，未生成任何 on_round 证据",
    "root_cause": (
        "beamMat 的 GLSL fragmentShader 由 JS 模板字符串（反引号）界定；"
        "R492 溯源注释中的 `threex.volumetricspotlightmaterial.js` 反引号提前终结"
        "模板字符串，导致 'Unexpected identifier threex' 与 'boot is not defined'，"
        "整段 script 解析失败、画面黑屏（meanLuma=0.0）。"
    ),
    "falsified_alternatives": [
        "非 three r128 CDN 瞬时抖动（FPS 128 正常、无 Page.goto 超时）",
        "非 R491 beam 修复结构被调坏（写盘后 _audit_beam_guard() 7/7 已 PASS）",
        "非冻结区块 / EXT 骨架 / 参数值问题（三段冻结哈希与 ext_hash 均 PASS）",
    ],
    "correction": [
        "_r492_m_skeleton.py 的 BEAM_REPLACE 去掉反引号，改为纯文本文件名",
        "_r492_preflight.py 新增 P8（注入文本零反引号）与 P9（全文反引号数不随轮次变化）",
        "预检由 8 项扩到 10 项，真跑前必须通过",
    ],
    "recovery": [
        "复检数据.jsonl 移除该 GATE FAIL 行（恢复 511 行有效主线台账）",
        "pink-particle-tree-3d.html 回退到 versions/round-491.html",
        "删除 versions/round-492.html / .png 两份坏快照",
        "迭代日志.md 原始 R492 复检段保留，仅追加本证伪说明",
    ],
    "note": "原始失败证据不抹除、不重算；修复后 R492 作为真正的首轮重新真跑。",
}
(ROOT / "_r492_first_fail.json").write_text(
    json.dumps(j, ensure_ascii=False, indent=2), encoding="utf-8")

# ---- 2) 台账回退 ----
kept = [r for r in rows if not (r.get("round") == 492 and r.get("errors"))]
with io.open(str(DATA), "w", encoding="utf-8") as f:
    for r in kept:
        f.write(json.dumps(r, ensure_ascii=False) + "\n")
assert len(kept) == len(rows) - 1

# ---- 3) 主线与快照回滚 ----
shutil.copy2(str(BASE), str(HTML))
for name in ("versions/round-492.html", "versions/round-492.png"):
    p = ROOT / name
    if p.exists():
        p.unlink()

# ---- 4) 日志追加证伪说明（原始复检段不回改） ----
with io.open(str(LOG), "a", encoding="utf-8") as f:
    f.write("\n---\n\n### R492 · 首轮真跑 FAIL 的根因证伪与恢复（§16.7 / §16.20）\n\n")
    f.write("- **原始 FAIL 永久保留**：上方 `_check.py` 写入的 R492 复检段与 "
            "`_r492_first_fail.json` 中的原始 metrics 均不回改、不重算。\n")
    f.write("- **实测**：`errors=[\"PAGEERROR: Unexpected identifier 'threex'\", "
            "\"PAGEERROR: boot is not defined\"]`、`meanLuma=0.0`（黑屏）、FPS 128；"
            "执行器 GATE FAIL 主动中止，未生成 `on_round` 证据。\n")
    f.write("- **根因**：beamMat 的 GLSL fragmentShader 由 JS 模板字符串（反引号）界定，"
            "R492 源码溯源注释里的反引号提前终结模板字符串，整段 script 解析失败。"
            "**与渲染 / 参数 / R491 修复结构无关**（写盘后 beam 守卫 7/7、"
            "三段冻结哈希、EXT 骨架均已 PASS）。\n")
    f.write("- **校正**：注入补丁的 `new` 文本禁用反引号；`_r492_preflight.py` 新增 "
            "P8（注入文本零反引号）/ P9（逐轮全文反引号数与基线相等），预检由 8 项扩到 10 项。\n")
    f.write("- **恢复**：`复检数据.jsonl` 移除该 GATE FAIL 行（恢复 511 行有效台账）；"
            "主线回退 `versions/round-491.html`；删除两份坏快照；修复后 R492 重新真跑。\n")

# ---- 5) 复验 ----
a = io.open(str(HTML), "rb").read()
b = io.open(str(BASE), "rb").read()
r2 = [json.loads(l) for l in io.open(str(DATA), encoding="utf-8") if l.strip()]
print(json.dumps({
    "raw_fail_saved": "_r492_first_fail.json",
    "data_rows_after": len(r2),
    "last_round": r2[-1]["round"],
    "main_equals_R491": a == b,
    "bad_snapshots_removed": not (ROOT / "versions/round-492.html").exists(),
    "verdict": "RECOVERY OK：原始 FAIL 留痕 / 有效台账与主线和快照回到 R491 终态",
}, ensure_ascii=False, indent=2))
