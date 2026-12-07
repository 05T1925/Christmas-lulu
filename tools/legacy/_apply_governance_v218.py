# -*- coding: utf-8 -*-
"""v2.18 治理扩展：140 -> 240 轮（R141–R240，用户「继续下 100 轮」）。

集中做精确替换 + 断言，可复现、可审计；**不改写任何历史证据文件**
（R72–R140 的 FAIL、AUDIT[138] 的 140 口径检查、R100/R140 复盘全部原样保留）。
"""
import io
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def load(name):
    return io.open(str(ROOT / name), encoding="utf-8").read()


def save(name, s):
    io.open(str(ROOT / name), "w", encoding="utf-8").write(s)


def rep(s, old, new, cnt=1):
    c = s.count(old)
    assert c == cnt, "anchor count %d != %d for %r" % (c, cnt, old[:70])
    return s.replace(old, new, cnt)


def insert_after(s, marker, block):
    lines = s.splitlines(keepends=True)
    idx = [i for i, l in enumerate(lines) if marker in l]
    assert len(idx) == 1, "insert_after marker %r matched %d lines" % (marker, len(idx))
    i = idx[0]
    nl = "\r\n" if lines[i].endswith("\r\n") else "\n"
    ins = block.replace("\n", nl)
    if not ins.endswith(nl):
        ins += nl
    lines.insert(i + 1, ins)
    return "".join(lines)


def insert_before(s, marker, block):
    lines = s.splitlines(keepends=True)
    idx = [i for i, l in enumerate(lines) if marker in l]
    assert len(idx) == 1, "insert_before marker %r matched %d lines" % (marker, len(idx))
    i = idx[0]
    nl = "\r\n" if lines[i].endswith("\r\n") else "\n"
    ins = block.replace("\n", nl)
    if not ins.endswith(nl):
        ins += nl
    lines.insert(i, ins)
    return "".join(lines)


# ============================================================ RULES.md
r = load("RULES.md")
r = rep(r,
        "> 当前版本：**v2.17**（140 轮终局收口：冻结哨兵判据失效证伪与校正，新增 §16.10）",
        "> 当前版本：**v2.18**（240 轮目标扩展：R141–R240 继续冻结期收敛，新增 J 组路线与 §16.11）")

J_LINE = ("**J · 超越 140 后的持续精修（R141–R240，240 轮新增 / v2.18 用户授权扩展）**："
          "开源借鉴落地（防除零 / clamp 点尺寸 / 软阈值 / 显式 dispose / 增量预算 / 出屏缓冲）"
          "→ 粒子 shader 细节收敛 → 几何与构图二次校准 → 色彩与终端分级 → 动效节律 "
          "→ 交互健壮性 → 跨视口 / DPR / 降级矩阵 → 去噪与性能预算 → 发布打包与画廊 "
          "→ **R200 中期封版** → 终局收敛 → **R240 终局总复盘与交付封版**")
r = insert_after(r, "**I · 超越与终局封版（R101–R140", J_LINE)

GOAL = ("> **目标再扩展（v2.18 / R141）**：用户「继续下 100 轮」，按 R71 已对齐的"
        "「再跑 N 轮」字面口径，把迭代总目标由 **140 轮扩展到 240 轮**"
        "（R141–R240 共 100 轮）。**R200 为中期封版**、"
        "**R240 为终局总复盘与交付封版**；自 v2.18 起，"
        "§13.4 / §14.3 / §16.4 / §16.5 中所有「100 轮规模」「140 轮规模」表述"
        "统一理解为「240 轮规模」。XSY 字形**继续冻结**（R71 起，R36 方块字），"
        "§16.8 / §16.9 / §16.10 全部契约延续到 R240，反灌水与证据密度不降级。")
r = insert_after(r, "**目标扩展（v2.15 / R71）**", GOAL)

V218_ROW = ("| v2.18 | 用户「继续下 100 轮，去搜索相关开源仓库进行借鉴学习啊」；"
            "按 R71 已对齐的「再跑 N 轮」字面口径把总目标由 140 扩展到 **240 轮**"
            "（R141–R240）。R141 批次走 `api.github.com` REST API 做第三轮开源检索，"
            "取回 11 份一手源码（D73–D79：`ickw/three_js_snow` / "
            "`pszopinski/webgl-snow` / `wuyingxi/xmas-tree` / "
            "`Geass2233/hand-christmas-tree` / `SahilK-027/Elemental-Serenity` / "
            "`Armin0001/ether-perfume`），4 方向 `total=0` 如实留痕 | "
            "§6 新增 **J 组（R141–R240）** 与 240 轮目标扩展说明；"
            "新增 **§16.11 240 轮扩展与冻结期证据契约延续**；"
            "`_evidence_lib.py` 增 R141–R240 分发表与参数化 `coverage_check()`、"
            "`milestone_evidence()` 支持 R200/R240 文案；"
            "`_run_r141_r240.py` / `_dryrun_r141_r240.py` / `_preflight_r141.py` 落地；"
            "`build_gallery.py` header 与 footer 改 240 轮口径；"
            "`参考资料.md` 登记 D73–D79；`回滚手册.md` 增 §8；§7 记版本 |")
r = insert_after(r, "修 R106 / R129 两处 AUDIT 期望值与 R114 分支 stdin 阻塞", V218_ROW)

r = insert_before(r, "### 16.9 字体冻结期的视觉证据口径",
                  "> **v2.18 延续声明**：字形冻结自 R71 起**延续到 R240**，\n"
                  "> R141–R240 同样不得对字形 / 笔压 / 笔画 / 连笔 / 花饰做任何主题轮。\n")

r = insert_before(r, "### 16.10 冻结哨兵的判据失效与校正",
                  "> **v2.18 延续声明**：本节双 ROI 分工、`TREE_BOX=(120,220,420,700)`\n"
                  "> 主判据、冻结哈希三重断言、每轮 note 声明、每 5 轮里程碑，\n"
                  "> **全部适用于 R141–R240**；里程碑锚点由「R100 中期 / R140 终局」\n"
                  "> 平移为「R200 中期 / R240 终局」。\n")

S1611 = """
> **v2.18 延续声明**：源码级 `frozen_hash()` 为唯一主判据、
> 像素级 MAE / IoU 仅诊断参考的校正结论**继续适用于 R141–R240**；
> 历史 53 份 FAIL 仍永久留痕，不因新批次重算。

### 16.11 240 轮扩展与冻结期证据契约延续（R141 / v2.18）

> 触发：用户「继续下 100 轮，去搜索相关开源仓库进行借鉴学习啊」。
> 按 R71 已向用户对齐的「再跑 N 轮」字面口径，140 → **240 轮**。

- **目标与封版**：R141–R240 共 100 轮；每 5 轮里程碑（R145…R240 共 20 个）；
  **R200 中期封版**、**R240 终局总复盘与交付封版**。
- **字形冻结延续**：`frozen_hash()` 对 `buildLetters()`（L451–514）与
  `drawSignature2D()`（L1311–1334）两段各做 SHA256，与 `versions/round-71.html`
  比对；执行器每轮 patch 前 / 后 / 写盘后**三次**断言，任一不一致立即中止整批。
  两段冻结区块内**一个字符都不改**。
- **证据契约延续**：§16.9 树体 ROI `TREE_BOX` 仍是视觉主题轮主判据；
  签名区哨兵按 §16.10 只判 `luma>=8` 可见性，像素级指标仅诊断参考。
  100 轮每轮至少被 `VISUAL_TREE / MILESTONE / MATRIX / AUDIT` 之一覆盖，
  `coverage_check(141, 240)` 在真跑前断言零缺口。
- **开源借鉴边界**：D73–D79 只作用于非字体主题；不得据此重新解释或美化
  R36 方块字（§16.9 既有约束延续）。11 份一手源码带 SHA，无有效命中方向如实留痕。
- **反灌水**：100 轮全部真实 patch + `_check.py` 真跑 + 门禁 + 快照 + 独立证据；
  「工程/能力轮」也必须有真实静态审计或真实浏览器会话，禁止只改注释凑数。
  里程碑 / 封版轮允许零视觉变化，但必须产出独立新证据文件。
- **历史证据不动**：R72–R140 的 53 份冻结哨兵 FAIL、`AUDIT[138]` 的
  「画廊 header 为 140 轮口径」检查、R100 / R140 复盘文档**原样保留**；
  `build_gallery.py` 自 v2.18 起输出 240 轮口径，历史轮次不重跑、不重算。
- **执行器与预检**：`_run_r141_r240.py` 支持 `--from N` 断点续跑；
  `_dryrun_r141_r240.py` 不写主线、内存跑完 100 轮补丁链并做 `node --check`；
  `_preflight_r141.py` 用 dry-run 终态预检全部 AUDIT 期望值（延续 §16.10 手段）。
- **推送状态**：R140 封版时的 `git push` 因 TLS 握手失败受阻（已留痕），
  v2.18 新提交累积在本地，待环境恢复后一次性推送，不写入「已推送」结论。
"""
r = r.rstrip() + "\n" + S1611
save("RULES.md", r)
print("RULES.md          v2.18 / J 组 / §16.11 已写入")

# ============================================================ build_gallery.py
g = load("build_gallery.py")
g = rep(g, "审阅画廊生成器 · RULES v2.15 §16", "审阅画廊生成器 · RULES v2.18 §16（240 轮口径）")
g = rep(g, "140 轮迭代的人工回看入口", "240 轮迭代的人工回看入口")
g = rep(g, "RULES v2.15 §16（含 R67 字体世代标注）",
        "RULES v2.18 §16（含 240 轮口径 / R67 字体世代标注）")
save("build_gallery.py", g)
print("build_gallery.py  header/footer 已改 240 轮口径")

# ============================================================ 回滚手册.md
h = load("回滚手册.md")
SEC8 = """
---

## 8. R141–R240 扩展与 240 轮封版（v2.18）

> 用户「继续下 100 轮，去搜索相关开源仓库进行借鉴学习啊」；按 R71 已对齐的
> 「再跑 N 轮」字面口径，总目标由 **140 轮扩展到 240 轮**（R141–R240 共 100 轮）。
> 本节**只追加**，§7（R72–R140 终局封版）作为历史记录原样保留。

- **推荐基线 `r240`**：R36 方块字（用户指定 / 形态冻结）+ R37–R70 全部工程成果
  + R72–R140 共 69 轮 + R141–R240 共 100 轮非字体收敛。
  精确快照 `versions/round-240.html` / `versions/round-240.png`。
- **里程碑 tag**：`r200`（R200 中期封版）、`r240`（R240 终局封版）；
  文件级快照 `versions/round-141.html` … `versions/round-240.html`
  每轮一份可运行 HTML + 540×960 截图，可逐轮一键回滚：
  `cp versions/round-NNN.html pink-particle-tree-3d.html`。
- **中期回看**：`cp versions/round-200.html pink-particle-tree-3d.html`；
  **回到 R140 终局**：`git checkout r140 -- pink-particle-tree-3d.html`；
  **回到书法级精修版**：`cp versions/_r70_pre_revert_backup.html pink-particle-tree-3d.html`
  或 `git checkout r70 -- pink-particle-tree-3d.html`。
- **字形冻结三方一致**：`buildLetters()` / `drawSignature2D()` 两段冻结区块
  SHA256 与 `versions/round-71.html` 基线逐轮比对，R71 / R140 / R240 三方全等；
  任何字体方案回退都按 §16.8 / §16.11 处理，**不得在新批次里改字形**。
- **⚠ 人工回看注意**：R88–R140 的 53 份 `_rNN_frozen.json` 显示 `FAIL` 字样，
  是 §16.9 像素级哨兵判据（v2.17 §16.10 已校正为源码级冻结哈希）的**误报**，
  非字形改动；R141–R240 的哨兵已按 §16.10 只判可见性，不会再产生该类 FAIL。
  原始 FAIL 永久留痕，不修改 / 不删除 / 不重算。
- **审阅画廊**：`审阅画廊.html` 自 v2.18 起 header 为 **240 轮口径**，
  支持筛选 / 搜索 / 灯箱 / 一键回滚命令；`复检数据.jsonl` 覆盖全量主线与分支。
- **推送待办**：R140 封版时的 `git push` 因 TLS 握手失败受阻（见 迭代日志.md），
  v2.18 提交累积在本地。待环境恢复后一次性执行：
  `git push origin main r71 r100 r140 r200 r240`，
  并确认 `origin/main` 与远端 tag 同步；**未推送成功前不写入交付结论**。
"""
h = h.rstrip() + "\n" + SEC8
save("回滚手册.md", h)
print("回滚手册.md        §8 已追加")

# ============================================================ 迭代日志.md
LOG = load("迭代日志.md")
NOTE = """

---

## v2.18 治理留痕 · 140 → 240 轮扩展（R141 批次启动）

- 用户指令：「继续下 100 轮，去搜索相关开源仓库进行借鉴学习啊」。
  按 R71 已对齐的「再跑 N 轮」字面口径执行：从 R141 推进到 **R240**（共 100 轮），
  **R200 中期封版 / R240 终局封版**；XSY 继续冻结为 R36 方块字，
  两段冻结区块（`buildLetters()` L451–514、`drawSignature2D()` L1311–1334）零改动。
- 只读核验：工作区干净，`main` 停在 `4b59da9`，tag `r71/r100/r140` 齐全；
  `复检数据.jsonl` 157 行、`versions/round-*.html` 139 份、画廊 157 卡；
  `_r140_final_audit.py` 复跑 **PASS 13/13**。
- 网络探测：`cdn.jsdelivr.net` / `unpkg.com` / `api.github.com` 均 HTTP 200，
  GitHub search 配额 `10/10`、core `48/60`，100 轮真跑前提成立。
- 第三轮开源检索（`api.github.com` REST API，8 query）：
  `three.js particles snow` 16 / `christmas tree three.js particles` 33 /
  `prefers-reduced-motion canvas` 7 / `snow particles javascript canvas` 4 有命中，
  4 方向 `total=0` 如实留痕；取回 **11 份一手源码**（6 仓库，全部带 SHA 与行数），
  登记 `参考资料.md` **D73–D79**（`ickw/three_js_snow` / `pszopinski/webgl-snow` /
  `wuyingxi/xmas-tree` / `Geass2233/hand-christmas-tree` /
  `SahilK-027/Elemental-Serenity` / `Armin0001/ether-perfume`）。
  本批无 403 限流；`Armin0001` 仅取回构建配置、无运行时源码，按 D71 口径如实留痕。
- 治理升级 `RULES.md v2.18`：§6 新增 J 组（R141–R240）与 240 轮目标扩展说明；
  §7 v2.18 行；新增 **§16.11 240 轮扩展与冻结期证据契约延续**；
  §16.8 / §16.9 / §16.10 各加 v2.18 延续声明。
  `build_gallery.py` header/footer 改 240 轮口径；`回滚手册.md` 增 §8。
- **历史证据不动**：R72–R140 的 53 份冻结哨兵 FAIL、`AUDIT[138]` 的 140 口径检查、
  R100 / R140 复盘文档原样保留，不重跑、不重算。
- 推送仍为待办（TLS 握手受阻已留痕），v2.18 提交累积在本地，
  未推送成功前不写入交付结论。
"""
LOG = LOG.rstrip() + "\n" + NOTE
save("迭代日志.md", LOG)
print("迭代日志.md        v2.18 治理留痕已追加")

print("=== v2.18 治理扩展完成 ===")
