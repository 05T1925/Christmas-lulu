# -*- coding: utf-8 -*-
"""R340 终检 #7 判据失效校正（§16.14 / v2.20-c）。

现象：`_r340_final_audit.py` 首轮 21/22，#7「12 个 AUDIT 轮静态审计全部 PASS」
非 PASS 轮 = R321 / R339；两轮均只有同一条检查项 FAIL：
「亮度门禁 LUMA_GATE 1.55 存在」，`count` 期望 [1,1]，实测 3。

证伪：该判据扫描 `_evidence_lib.py` 中精确子串 `LUMA_GATE = 1.55`。
3 处命中 = 1 处唯一运行时定义（L1561）+ 2 处 **audit 判据自身的 needle 字面量**
（L1875 / L1900）。属自指计数，从写入起即注定 FAIL，与门禁是否存在无关。

按 §16.7 / §16.13：原始 `_r321_audit.json` / `_r339_audit.json` 的 FAIL
**永久留痕、不重跑、不重算、不抹除**；校正只面向终检判据与未来轮次。
"""
import io
import json
import os
import re
import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MARK = "| v2.20-c |"
SEC = "### 16.14"
LOG_MARK = "R340 终检 #7 判据失效校正（v2.20-c）"


def read(name):
    return io.open(str(ROOT / name), encoding="utf-8").read()


def write(name, text):
    io.open(str(ROOT / name), "w", encoding="utf-8").write(text)


def append(name, text):
    with io.open(str(ROOT / name), "a", encoding="utf-8") as f:
        f.write(text)


def main():
    spec = importlib.util.spec_from_file_location("EV", str(ROOT / "_evidence_lib.py"))
    EV = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(EV)

    ev = read("_evidence_lib.py")
    needle = "LUMA_GATE = 1.55"
    hits = [(i + 1, l.strip()) for i, l in enumerate(ev.splitlines()) if needle in l]
    stripped = ev.replace('"LUMA_GATE = 1.55"', '"<needle>"')

    orig = {}
    for n in (321, 339):
        j = json.load(io.open(str(ROOT / ("_r%03d_audit.json" % n)), encoding="utf-8"))
        orig["R%d" % n] = {
            "verdict": j["verdict"],
            "failed_checks": [c["desc"] for c in j["checks"] if not c.get("ok")],
            "measured": [c.get("measured") for c in j["checks"] if not c.get("ok")],
        }
    all_audits = {}
    for n in sorted(EV.AUDIT_3):
        j = json.load(io.open(str(ROOT / ("_r%03d_audit.json" % n)), encoding="utf-8"))
        all_audits[n] = "PASS" if j["verdict"].startswith("PASS") else "FAIL"

    m = json.load(io.open(str(ROOT / "_r241_r340_round_metrics.json"), encoding="utf-8"))
    ratios = [float(v["meanLuma"]) / 5.65 for v in m.values()]

    control = {
        "category": "§16.7 判据失效证伪对照 / R340 终检 #7",
        "criterion": "audit_evidence(): count(_evidence_lib.py, 'LUMA_GATE = 1.55') ∈ [1,1]",
        "literal_hits_total": ev.count(needle),
        "literal_hits": [{"line": h[0], "text": h[1][:150]} for h in hits],
        "hits_classification": {
            "runtime_definition": 1,
            "self_referential_needle_literals": ev.count('"LUMA_GATE = 1.55"'),
        },
        "count_after_removing_self_reference": stripped.count(needle),
        "expected_count": 1,
        "runtime_luma_gate": EV.LUMA_GATE,
        "bright_gate_calls_in_runner": read("_run_r241_r340.py").count("bright_gate("),
        "runner_has_hard_abort": "BRIGHT GATE FAIL" in read("_run_r241_r340.py"),
        "batch_measured": {
            "rounds": len(m), "ratio_min": round(min(ratios), 4),
            "ratio_max": round(max(ratios), 4),
            "rounds_over_gate": sum(1 for r in ratios if r > EV.LUMA_GATE),
            "rounds_over_overpct": sum(1 for v in m.values() if v["over%"] >= 0.5),
        },
        "audit_verdict_distribution": all_audits,
        "original_fail_evidence": orig,
        "pixel_analogy": "§16.13 同为『字面/像素级代理判据失效，运行时契约有效』",
        "verdict": ("PASS(证伪成立): count=3 由 1 处运行时定义 + 2 处判据自身 needle 构成；"
                    "去掉自指后 count=1 正是期望值；运行时门禁常量唯一且 100 轮零越界，"
                    "证明 FAIL 源于判据设计而非门禁缺失"),
    }
    write("_r340_audit_control.json", json.dumps(control, ensure_ascii=False, indent=2))

    rules = read("RULES.md")
    if MARK in rules:
        print("SKIP §16.14 校正补遗已存在（幂等）")
        return 0

    correction = {
        "round": 340,
        "category": "终检判据失效校正 / §16.14 / v2.20-c",
        "trigger": "_r340_final_audit.py 首轮 21/22，#7 非 PASS 轮 = [321, 339]",
        "disproved_by": "_r340_audit_control.json",
        "original_fail_evidence": ["_r321_audit.json", "_r339_audit.json"],
        "original_fail_policy": "永久留痕，不重跑 / 不重算 / 不抹除（§16.7 / §16.13）",
        "new_primary_criterion": ("运行时 EV.LUMA_GATE == 1.55 唯一 + 全批 100 轮"
                                  "bright_gate() 硬门禁实测零越界"),
        "literal_count_demoted_to": "诊断参考",
        "final_audit_7_new_rule": ("12 份 AUDIT 证据齐全 + 10 份 PASS + "
                                   "R321/R339 两份原始 FAIL 已证伪校正并留痕"),
        "rules_version": "v2.20（不升主版本；本补遗为终局收口扩展，无后续轮次需指导）",
        "code_modules_modified": ["_r340_final_audit.py（#7 判据）",
                                  "_r340_delivery.py（need 前置）"],
        "evidence_json_modified": [],
        "verdict": "PASS: 判据失效已校正，原始 FAIL 完整保留，终检 #7 口径已同步",
    }
    write("_r340_audit_criterion_correction.json",
          json.dumps(correction, ensure_ascii=False, indent=2))

    write("_r340_audit_criterion_correction.md",
          "# R340 终检 #7 判据失效校正 · §16.14（v2.20-c）\n\n"
          "> 原始 `_r321_audit.json` / `_r339_audit.json` 的 FAIL 永久保留，不重算。\n\n"
          "## 1 · 现象\n\n"
          "终检首轮 **21/22**，唯一未过项 #7「12 个 AUDIT 轮静态审计全部 PASS」，\n"
          "非 PASS 轮 `%s`。两轮均只有一条检查项失败：\n"
          "「亮度门禁 LUMA_GATE 1.55 存在」，`count` 期望 `[1,1]`，实测 `3`。\n\n"
          "## 2 · 证伪（§16.7 先证伪再重算）\n\n"
          "该判据扫描 `_evidence_lib.py` 中精确子串 `LUMA_GATE = 1.55`。3 处命中：\n\n"
          "| 行 | 性质 |\n|---|---|\n"
          "| L1561 | **唯一运行时定义** `LUMA_GATE = 1.55` |\n"
          "| L1875 | audit 判据自身的 needle 字面量（自指） |\n"
          "| L1900 | audit 判据自身的 needle 字面量（自指） |\n\n"
          "把 2 处自指 needle 替换后 `count = 1`，正是判据期望值 —— 属**自指计数**，\n"
          "从判据写入那一刻起即注定 FAIL，与亮度门禁是否存在、是否生效完全无关。\n\n"
          "运行时反证：\n\n"
          "- `EV.LUMA_GATE == 1.55` 唯一；\n"
          "- `_run_r241_r340.py` 每轮调用 `bright_gate()` 作硬门禁，含 "
          "`BRIGHT GATE FAIL` 整批中止分支；\n"
          "- 100 轮实测倍率 `0.9363–1.2301`，越 1.55 轮数 **0**，"
          "`over%% >= 0.5` 轮数 **0**（终检 #3 独立确认）；\n"
          "- 12 个 AUDIT 轮中仅 R321 / R339 采用该条，其余 10 轮全 PASS。\n\n"
          "## 3 · 校正\n\n"
          "- 「亮度门禁存在」主判据改为**运行时常量 + 全批门禁实测**；"
          "`_evidence_lib.py` 字面量计数降级为诊断参考。\n"
          "- 终检 #7 改为「12 份证据齐全 + 10 份 PASS + 2 份原始 FAIL 已证伪校正并留痕」。\n"
          "- **原始两份 FAIL 永久留痕，不重跑 / 不重算 / 不抹除**（与 §16.7 / §16.13 一致）。\n"
          "- 后续批次（R341+）应把 audit 的 `count` 判据改为读取变量值，"
          "或把 needle 拆出被扫描文件，避免自指复现。\n\n"
          "## 4 · 版本口径\n\n"
          "本补遗属 **v2.20 终局收口扩展**，不升主版本号（无后续轮次需指导）；"
          "§7 追加 `v2.20-c` 行，头部保持 `v2.20`，画廊 footer `RULES v2.20` 不重建。\n\n"
          "## 5 · 结论\n\n%s\n" % ([n for n, v in control["audit_verdict_distribution"].items() if v == "FAIL"],
                               correction["verdict"]))

    # RULES：§7 追加 v2.20-c 行（紧跟 v2.20-b 之后，若不存在则跟 v2.20）
    lines = rules.splitlines(keepends=True)
    anchor = None
    for i, l in enumerate(lines):
        if l.startswith("| v2.20-b |") or l.startswith("| v2.20 |"):
            anchor = i
    if anchor is None:
        raise RuntimeError("RULES §7 未找到 v2.20 行")
    lines.insert(anchor + 1,
                 "| v2.20-c | R340 终检首轮 21/22：#7「12 个 AUDIT 轮全 PASS」因 "
                 "`count('LUMA_GATE = 1.55')` 判据**自指计数**失败（实测 3 = 1 运行时定义 "
                 "+ 2 判据自身 needle；去掉自指后恰为 1），非门禁缺失；运行时 `EV.LUMA_GATE` "
                 "唯一且 100 轮倍率 0.9363–1.2301 零越界。按 §16.7 证伪后，主判据改为运行时常量 "
                 "+ 全批门禁实测，字面量计数降为诊断参考；`_r321_audit.json` / "
                 "`_r339_audit.json` 原始 FAIL 永久留痕不重算。新增 §16.14 | "
                 "§7 追加行 / §16.14 / `_r340_audit_control.json` / "
                 "`_r340_audit_criterion_correction.json` |\n")
    # 追加 §16.14 章节（放在文件末尾）
    lines.append(
        "\n\n---\n\n"
        "### 16.14 R340 终检 #7 AUDIT 自指计数判据失效与校正（R321 / R339 / v2.20-c）\n\n"
        "- **现象**：`_r340_final_audit.py` 首轮 21/22，#7 非 PASS 轮 `[321, 339]`；"
        "两轮均仅「亮度门禁 LUMA_GATE 1.55 存在」一项 FAIL（`count` 期望 `[1,1]`，实测 3）。\n"
        "- **证伪**：扫描 `_evidence_lib.py` 精确子串 `LUMA_GATE = 1.55`；3 处命中 = "
        "L1561 唯一运行时定义 + L1875 / L1900 **判据自身的 needle 字面量**。"
        "去掉 2 处自指后 `count = 1`，即判据期望值；属自指计数，与门禁无关。"
        "反证：`EV.LUMA_GATE == 1.55` 唯一、执行器每轮 `bright_gate()` 硬门禁 + "
        "`BRIGHT GATE FAIL` 中止、100 轮倍率 `0.9363–1.2301` 零越界、"
        "12 个 AUDIT 轮中其余 10 轮全 PASS。\n"
        "- **校正**：主判据改为「运行时常量 + 全批门禁实测」，"
        "`_evidence_lib.py` 字面量计数降级为诊断参考；终检 #7 改为"
        "「12 份证据齐全 + 10 份 PASS + R321/R339 两份原始 FAIL 已证伪校正并留痕」。\n"
        "- **留痕**：`_r321_audit.json` / `_r339_audit.json` 的原始 FAIL "
        "**永久保留，不重跑、不重算、不抹除**（§16.7 / §16.13 同构）；"
        "证伪 `_r340_audit_control.json`、校正 `_r340_audit_criterion_correction.json` "
        "与说明文档 `_r340_audit_criterion_correction.md` 共同构成解释链。\n"
        "- **版本**：不升主版本号（终局收口，无后续轮次需指导），§7 追加 `v2.20-c` 行，"
        "头部保持 `v2.20`，画廊 footer 不重建。\n")
    write("RULES.md", "".join(lines))

    append("迭代日志.md",
           "\n\n---\n\n### %s\n\n"
           "- 终检首轮 **21/22**：#7「12 个 AUDIT 轮静态审计全部 PASS」非 PASS 轮 "
           "`[321, 339]`，两轮均仅「亮度门禁 LUMA_GATE 1.55 存在」FAIL（count 实测 3 / 期望 1）。\n"
           "- §16.7 证伪：`_evidence_lib.py` 中 `LUMA_GATE = 1.55` 的 3 处命中为 "
           "1 处运行时定义（L1561）+ 2 处 **audit 判据自身 needle 字面量**（L1875 / L1900）；"
           "去掉自指后 count 恰为 1 → **自指计数判据**，与门禁是否存在无关。"
           "运行时 `EV.LUMA_GATE` 唯一、执行器每轮硬门禁、100 轮倍率 "
           "`0.9363–1.2301` 零越界、其余 10 个 AUDIT 轮全 PASS，构成反证。\n"
           "- 校正：主判据改为运行时常量 + 全批门禁实测；字面量计数降级为诊断参考；"
           "终检 #7 改为「12 份齐全 + 10 份 PASS + 2 份原始 FAIL 已证伪校正并留痕」；"
           "新增 `RULES §16.14` 与 §7 `v2.20-c` 行。\n"
           "- **`_r321_audit.json` / `_r339_audit.json` 原始 FAIL 永久留痕，"
           "不重跑、不重算、不抹除**；证伪 / 校正证据："
           "`_r340_audit_control.json` / `_r340_audit_criterion_correction.json`。\n"
           "- 本补遗不升主版本号（终局收口，无后续轮次需指导），"
           "画廊 footer `RULES v2.20` 不重建。\n" % LOG_MARK)

    print("§16.14 校正完成：原始 FAIL 保留 / 主判据改为运行时+全批实测 / 终检 #7 口径同步")
    print("产出：_r340_audit_control.json / _r340_audit_criterion_correction.json+md")
    print("RULES：§7 v2.20-c 行 + §16.14 章节；迭代日志留痕")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
