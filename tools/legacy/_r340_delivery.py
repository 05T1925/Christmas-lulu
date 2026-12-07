# -*- coding: utf-8 -*-
"""R340 终局交付收口（v2.20）。

前置：`_run_r241_r340.py` 已完成 R242–R340 真跑（R241 单轮先行），
并重建画廊到 340 轮终态。流程：终检（22 项）→ 交付留痕 → Git 提交 → tag r300 / r340。

边界：**不自动 push**。R140 时两次 git push 均因 Git HTTPS 传输栈 / 代理 TLS 握手
失败受阻，按「失败两次即停止重试」规则留人工处理；本脚本不把「推送成功」或
「已有在线 URL」写进任何结论。
"""
import io
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PY = sys.executable
MARK = "R340 终局交付收口（v2.20）"


def read(name):
    return io.open(str(ROOT / name), encoding="utf-8").read()


def append(name, text):
    with io.open(str(ROOT / name), "a", encoding="utf-8") as f:
        f.write(text)


def run(cmd):
    return subprocess.run(cmd, cwd=str(ROOT), text=True,
                          encoding="utf-8", capture_output=True)


def main():
    # ---- 0) 前置产物 ----
    need = [
        "versions/round-340.html", "versions/round-340.png",
        "里程碑复盘-R300-中期封版.md", "里程碑复盘-R340-终局封版.md",
        "_r241_r340_round_metrics.json", "审阅画廊.html",
        "_r241_dormant_control.json", "_r241_expansion_correction.json",
        # §16.13 / §16.14 / v2.20-b 收口补遗前置（缺一即中止，不提交、不打 tag）
        "_r340_audit_control.json", "_r340_audit_criterion_correction.json",
        "_r340_version_consistency.json",
    ]
    miss = [p for p in need if not (ROOT / p).exists()]
    if miss:
        print("FAIL 前置产物缺失：%s" % miss)
        sys.exit(2)

    # ---- 1) 终检：不通过则中止，不写留痕、不提交、不打 tag ----
    r = run([PY, "_r340_final_audit.py"])
    print(r.stdout.strip())
    if r.returncode != 0:
        print("FAIL 终检未通过，收口中止（未提交、未打 tag）")
        sys.exit(1)
    audit = json.load(io.open(ROOT / "_r340_final_audit.json", encoding="utf-8"))

    # ---- 2) 实测数据（只陈述可核验事实）----
    m = json.load(io.open(ROOT / "_r241_r340_round_metrics.json", encoding="utf-8"))
    fps = [v["fps"] for v in m.values()]
    over = [v["over%"] for v in m.values()]
    lumas = [float(v["meanLuma"]) for v in m.values()]
    bad = [k for k, v in m.items()
           if v["errors"] or v["fps"] < 45 or v["over%"] >= 0.5]
    cal = json.load(io.open(ROOT / "_r241_calibrate.json", encoding="utf-8"))
    ctrl = json.load(io.open(ROOT / "_r241_dormant_control.json", encoding="utf-8"))
    stat = ("100 轮（R241–R340）零 pageerror，FPS %d–%d，over%% %.3f–%.3f，"
            "meanLuma %.2f–%.2f（R240 基线 5.65，最大倍率 %.3f < 1.55），门禁违规 %d 轮；"
            "冻结哈希主线 / R71 / R240 / R340 四方一致"
            % (min(fps), max(fps), min(over), max(over), min(lumas), max(lumas),
               max(lumas) / 5.65, len(bad)))

    # ---- 3) 交付留痕（幂等）----
    if MARK in read("迭代日志.md"):
        print("SKIP 交付留痕已存在（幂等，不重复追加）")
    else:
        append("参考资料.md",
               "\n\n---\n\n## R241–R340 落地核验（v2.20 收口）\n\n"
               "- 开源检索：10 个全新维度 query 走 `api.github.com` REST API，取回 15 仓库 / "
               "26 份一手源码（全部带 SHA 与行数），新增 D80–D89；2 方向 `total=0`、"
               "1 次 409、5 类无运行时源码如实留痕；`cdn.jsdelivr.net` / `unpkg.com` / "
               "`api.github.com` 三源实测 HTTP 200。\n"
               "- 落地：D80 远景层随相机 + 极光穹顶 + `setDrawRange` 增量预算、D81 Fibonacci "
               "球 / 多倾角轨道 / 低通视差、D82 递进 z 纵深光门、D83 球面点阵 / 环境尘、"
               "D84 开口锥体积光柱、D85 探索后 6s 缓慢回中、D86 景深分层、D87 fallback 层隔离、"
               "D88 可配置八度噪声，全部作用于**新增远景 / 近景层**，不触碰树体主体与两段 XSY 冻结区块。\n"
               "- 画面空间扩充结论：由「只有一个小的立体空间」变为近 / 中 / 远三层景深；"
               "远景穹顶 + 三层星野 + 递进光门 + 多环 + 光柱落上带，近景大 bokeh 落下带。\n"
               "- " + stat + "。\n"
               "- 亮度定标：`_r241_calibrate.py` 实测 12/20/30/45/60 五档，仅 60.0 全项 PASS "
               "（ratio 1.193 / 上带 +3.169 / 下带 +0.942 / p95 45.7 / 零报错）；"
               "旧「全球面 + 绝对大半径」几何因视锥裁切导致 5 档全 FAIL、recommended=None，已证伪后改 "
               "`extRel/extAbs` 屏幕方向 + 深度映射。\n"
               "- **未新增任何运行时外部依赖**：主线仍为 10 个 three r128 CDN、script 标签 12/12、"
               "粒子常量合计 17228、零外部字体 / 零图片。\n")

        append("回滚手册.md",
               "\n\n---\n\n## 11 · R340 终态交付与 v2.20 校正口径\n\n"
               "- 回到 340 轮终态：`cp versions/round-340.html pink-particle-tree-3d.html`。\n"
               "- 回到 300 中期封版：`cp versions/round-300.html pink-particle-tree-3d.html`。\n"
               "- **整批撤销画面空间扩充**（回到「小的立体空间」）："
               "`cp versions/round-240.html pink-particle-tree-3d.html`，"
               "v2.19/v2.20 授权放宽项（新增远景层 / 相机范围 / 探索回中）随覆盖一并撤销。\n"
               "- 回到 R71 方块字基线：`cp versions/round-71.html pink-particle-tree-3d.html`。\n"
               "- R241–R340 共 100 轮快照 `versions/round-241.html` … `round-340.html` 与画廊卡片"
               "一一对应，可逐轮人工回看后单文件覆盖回滚。\n"
               "- **§16.13 判据校正留痕**：`_r241_expansion.json` 的原始像素级 FAIL 永久保留，"
               "不重跑、不重算；证伪对照 `_r241_dormant_control.json`、补遗 "
               "`_r241_expansion_correction.json` 与 RULES §16.13 共同构成完整解释链。\n")

        append("迭代日志.md",
               f"\n\n---\n\n### {MARK}\n\n"
               f"- {stat}。\n"
               f"- 终检 {audit['passed']}/{audit['total']} 项全过：`_r340_final_audit.json`；"
               "其中 R88–R140 共 53 份原始冻结哨兵 FAIL 按 v2.17 口径永久留痕，不重算、不抹除。\n"
               "- **终检首轮 21/22 → 校正后 22/22**：#7 因 "
               "`count('LUMA_GATE = 1.55')` **自指计数判据**失效（R321 / R339 两份原始 FAIL）；"
               "经 §16.7 证伪（3 处命中 = 1 运行时定义 + 2 判据自身 needle，去掉自指后恰为 1）"
               "后主判据改为运行时常量 + 全批 100 轮门禁实测；两份原始 FAIL 永久保留，"
               "详见 `RULES §16.14`、`_r340_audit_control.json`、"
               "`_r340_audit_criterion_correction.json`。\n"
               "- **§16.13 / v2.20 判据失效校正**：R241 dormant 骨架的像素级「三带 Δ≤0.35」"
               f"零增幅判据被证伪（无骨架对照组跨 5 次会话三带 Δ 极差 "
               f"{ctrl['groups']['A_R240_no_skeleton']['delta_range_per_band']}，"
               f"根因是无种子 `Math.random()` 重采样）；主判据改为结构级，"
               "原始 `_r241_expansion.json` FAIL 完整保留。\n"
               "- R300 中期封版 / R340 终局封版各产出独立复盘；"
               "`审阅画廊.html` 已由 `build_gallery.py` 重建到 340 轮终态。\n"
               "- 本地提交与 annotated tag：`r300` / `r340`。\n"
               "- **推送状态：本脚本未执行 git push**。R140 时两次推送均因 Git HTTPS 传输栈 / "
               "代理 TLS 握手失败受阻（`schannel: failed to receive handshake` / "
               "`unexpected eof while reading`），按「失败两次即停止重试」规则留人工处理；"
               "**不宣称已推送、不宣称已有微信内可打开的在线 URL**。\n")
        print("交付留痕已写入：参考资料.md / 回滚手册.md / 迭代日志.md")

    # ---- 4) 提交 + tag（不 push）----
    st = run(["git", "status", "--porcelain"])
    if not st.stdout.strip():
        print("SKIP 工作区无变更，无需提交")
    else:
        r = run(["git", "add", "-A"])
        if r.returncode != 0:
            print("FAIL git add:", (r.stdout + r.stderr)[-500:])
            sys.exit(1)
        msg = ("R241-R340 终局封版：340 轮画面空间扩充、D80-D89 开源借鉴落地、"
               "100 轮真跑收敛、v2.20 R241 零增幅判据失效校正")
        r = run(["git", "commit", "-m", msg])
        if r.returncode != 0:
            print("FAIL git commit:", (r.stdout + r.stderr)[-600:])
            sys.exit(1)
        head = run(["git", "log", "-1", "--oneline"]).stdout.strip()
        print("commit:", head)

    for tag, note in [("r300", "R300 中期封版（v2.20 / 340 轮画面空间扩充）"),
                      ("r340", "R340 终局封版（v2.20 / 340 轮画面空间扩充）")]:
        r = run(["git", "tag", "-a", tag, "-m", note])
        if r.returncode != 0:
            print("WARN tag %s 未创建（可能已存在）：%s"
                  % (tag, (r.stdout + r.stderr)[-240:]))
        else:
            print("tag:", tag)

    dirty = run(["git", "status", "--porcelain"]).stdout.strip()
    print("\n=== R340 DELIVERY (LOCAL ONLY) ===")
    print("340/340 封版完成；终检 %d/%d 项全过；本地提交 + r300/r340 tag 已落地"
          % (audit["passed"], audit["total"]))
    print("工作区残留：%d 行" % (len(dirty.splitlines()) if dirty else 0))
    print("未执行 git push；在线 URL 仍未实现（与 R140 / R240 收口口径一致）。")


if __name__ == "__main__":
    main()
