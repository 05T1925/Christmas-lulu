# -*- coding: utf-8 -*-
"""R340 收口口径补遗（v2.20-b）——**真跑完成后**才执行。

发现于 R263 只读核验：`_evidence_lib._milestone_v219()` 的模板字符串仍写
`RULES v2.19` / `` `RULES.md` v2.19 ``，但 v2.20（§16.13 R241 dormant 判据校正）
在 R242–R340 真跑启动前就已生效。因此 R245 起每 5 轮生成的里程碑复盘文档，
其「生效规则版本」引用滞后一版，属于**解释性文档口径不一致**，不是判定证据错误
（判定证据是 `_rNNN_milestone.json`，其内容与本补遗无关）。

按 §16.7 / §16.13「原始产物永久留痕、不重算、不抹除」原则：
  * 不回改 20 份复盘文档原文；
  * 不修改任何 `_rNNN_*.json` 证据；
  * **不改动正在运行的执行器及其依赖模块**（`_run_r241_r340.py` /
    `_evidence_lib.py` / `_r241_ext_skeleton.py`）——避免进程内模块与磁盘不一致；
  * 只追加：本说明文档、结构化 JSON 留痕、`RULES.md` §7 一行、`迭代日志.md` 一段。

幂等：以 RULES §7 中 `| v2.20-b |` 为标记，重复执行只打印 SKIP。
"""
import io
import json
import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MARK = "| v2.20-b |"
LOG_MARK = "R340 口径补遗（v2.20-b）"


def read(name):
    return io.open(str(ROOT / name), encoding="utf-8").read()


def write(name, text):
    io.open(str(ROOT / name), "w", encoding="utf-8").write(text)


def append(name, text):
    with io.open(str(ROOT / name), "a", encoding="utf-8") as f:
        f.write(text)


def batch_reviews():
    """本批 R241–R340 生效期内生成的里程碑复盘文档。"""
    out = []
    for f in sorted(os.listdir(str(ROOT))):
        m = re.match(r"里程碑复盘-R(\d+)(.*)\.md$", f)
        if m and 241 <= int(m.group(1)) <= 340:
            out.append(f)
    return out


def main():
    reviews = batch_reviews()
    if not reviews:
        print("FAIL 未找到 R241–R340 里程碑复盘文档，说明真跑尚未完成；补遗中止。")
        return 2

    stale = []
    for f in reviews:
        t = read(f)
        if "RULES v2.19" in t or "`RULES.md` v2.19" in t:
            stale.append(f)

    rules = read("RULES.md")
    if MARK in rules:
        print("SKIP 口径补遗已存在（幂等，不重复追加）")
        return 0

    rec = {
        "round": 340,
        "category": "收口口径补遗 / v2.20-b",
        "detected_at": "R263 只读核验",
        "root_cause": ("_milestone_v219() 模板字符串在 v2.20 生效后仍引用 v2.19；"
                       "复盘文档属解释性产物，判定证据 _rNNN_milestone.json 不受影响"),
        "rules_version_in_effect": "v2.20（§16.12 + §16.13）",
        "batch_review_count": len(reviews),
        "reviews_with_stale_v2_19_reference": len(stale),
        "stale_files": stale,
        "policy": ("§16.7 / §16.13：原始复盘文档与证据 JSON 永久留痕、不回改；"
                   "以追加补遗方式解释口径差异"),
        "code_modules_modified": [],
        "evidence_json_modified": [],
        "verdict": "PASS: 口径差异已解释并留痕，原始产物完整保留",
    }
    write("_r340_version_consistency.json", json.dumps(rec, ensure_ascii=False, indent=2))

    write("_r340_version_consistency.md",
          "# R340 口径补遗 · 里程碑复盘版本引用（v2.20-b）\n\n"
          "> 本文件为**追加补遗**，不替代、不回改任何原始产物。\n\n"
          "## 1 · 发现\n\n"
          "R263 只读核验时发现：本批 `%d` 份里程碑复盘文档中有 `%d` 份的标题 / 交付物段写\n"
          "`RULES v2.19`，而 `RULES.md` 在 R242–R340 真跑启动前已升级为 **v2.20**\n"
          "（§16.13 R241 dormant 零增幅判据失效校正）。\n\n"
          "## 2 · 定性\n\n"
          "- 这是**解释性文档的版本引用滞后**，不是判定证据错误：每轮的判定结论在\n"
          "  `_rNNN_milestone.json` 中独立留痕，内容未受影响。\n"
          "- 成因：`_evidence_lib._milestone_v219()` 的模板字符串写死于 v2.19 批次；\n"
          "  v2.20 只升级了 RULES 与判据，未同步模板。\n\n"
          "## 3 · 处置（按 §16.7 / §16.13）\n\n"
          "- **不回改** `%d` 份复盘文档原文；\n"
          "- **不修改**任何 `_rNNN_*.json` 证据；\n"
          "- **不改动**正在运行的执行器及其依赖模块，避免进程内模块与磁盘不一致；\n"
          "- 仅追加：`RULES.md` §7 一行、本说明、`_r340_version_consistency.json`、\n"
          "  `迭代日志.md` 一段。\n\n"
          "## 4 · 后续批次建议\n\n"
          "R341+ 若继续，应把里程碑模板的版本串改为从 `RULES.md` 头部动态读取，\n"
          "或随每次规则升级同步更新模板，避免同类滞后复现。\n\n"
          "## 5 · 结论\n\n%s\n" % (len(reviews), len(stale), len(reviews), rec["verdict"]))

    lines = rules.splitlines(keepends=True)
    for i, l in enumerate(lines):
        if l.startswith("| v2.20 |"):
            lines.insert(i + 1,
                         "| v2.20-b | R340 收口口径补遗：R263 核验发现本批里程碑复盘模板仍引用 "
                         "`RULES v2.19`，而 v2.20 在真跑启动前已生效，属解释性文档版本引用滞后；"
                         "按 §16.7 / §16.13 原始复盘文档与证据 JSON 永久留痕、不回改，"
                         "以 `_r340_version_consistency.md/json` + 本行追加解释，"
                         "不改动执行器及其依赖模块 | §7 追加行 / 无代码改动 |\n")
            break
    write("RULES.md", "".join(lines))

    append("迭代日志.md",
           "\n\n---\n\n### %s\n\n"
           "- R263 只读核验发现：R241–R340 本批 %d 份里程碑复盘文档中有 %d 份仍写 "
           "`RULES v2.19`，但 v2.20（§16.13）在本批真跑启动前已生效，属**解释性文档"
           "版本引用滞后**，非判定证据错误（`_rNNN_milestone.json` 不受影响）。\n"
           "- 按 §16.7 / §16.13：原始复盘文档与全部证据 JSON **永久留痕、不回改**；"
           "不改动正在运行的执行器及 `_evidence_lib.py`；仅追加 RULES §7 `v2.20-b` 行、"
           "`_r340_version_consistency.md/json` 与本节。\n"
           "- 结构化留痕：`_r340_version_consistency.json`（本批复盘 %d 份 / 滞后 %d 份 / "
           "代码改动 0 / 证据改动 0）。\n"
           % (LOG_MARK, len(reviews), len(stale), len(reviews), len(stale)))

    print("口径补遗完成：本批复盘 %d 份，含 v2.19 滞后引用 %d 份" % (len(reviews), len(stale)))
    print("已追加：RULES §7 v2.20-b / 迭代日志 / _r340_version_consistency.md+json")
    print("未改动：复盘原文 / 证据 JSON / 执行器及其依赖模块")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
