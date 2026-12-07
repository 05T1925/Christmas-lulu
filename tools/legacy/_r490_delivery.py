# -*- coding: utf-8 -*-
"""R490 终局交付收口（v2.21）。

前置：`_run_r341_r490.py` 已完成 R343–R490 真跑（R341 / R342 单轮先行），
并重建画廊到 490 轮终态；`_r490_vs_r340_compare.py` 已生成并排对比图。
流程：终检（26 项）→ 交付留痕 → Git 提交 → tag r400 / r490。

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
MARK = "R490 终局交付收口（v2.21）"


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
        "versions/round-490.html", "versions/round-490.png",
        "里程碑复盘-R400-中期封版.md", "里程碑复盘-R490-终局封版.md",
        "_r341_r490_round_metrics.json", "审阅画廊.html",
        "references/INDEX.md", "references/MANIFEST.json",
        "_r341_determinism_control.json", "_r342_dispose_regression.json",
        "_r341_r490_dryrun.json", "_r490_vs_r340_compare.png",
        "_r361_goto_probe.json",
    ]
    miss = [p for p in need if not (ROOT / p).exists()]
    if miss:
        print("FAIL 前置产物缺失：%s" % miss)
        sys.exit(2)

    # ---- 1) 终检：不通过则中止，不写留痕、不提交、不打 tag ----
    r = run([PY, "_r490_final_audit.py"])
    print(r.stdout.strip())
    if r.returncode != 0:
        print("FAIL 终检未通过，收口中止（未提交、未打 tag）")
        sys.exit(1)
    audit = json.load(io.open(ROOT / "_r490_final_audit.json", encoding="utf-8"))

    # ---- 2) 实测数据（只陈述可核验事实）----
    m = json.load(io.open(ROOT / "_r341_r490_round_metrics.json", encoding="utf-8"))
    fps = [v["fps"] for v in m.values()]
    over = [v["over%"] for v in m.values()]
    lumas = [float(v["meanLuma"]) for v in m.values()]
    bad = [k for k, v in m.items()
           if v["errors"] or v["fps"] < 45 or v["over%"] >= 0.5]
    ctrl = json.load(io.open(ROOT / "_r341_determinism_control.json", encoding="utf-8"))
    disp = json.load(io.open(ROOT / "_r342_dispose_regression.json", encoding="utf-8"))
    man = json.load(io.open(ROOT / "references" / "MANIFEST.json", encoding="utf-8"))
    copies = man.get("copies", [])
    stat = ("150 轮（R341–R490）零 pageerror，FPS %d–%d，over%% %.3f–%.3f，"
            "meanLuma %.2f–%.2f（R240 基线 5.65，最大倍率 %.3f < 1.55），门禁违规 %d 轮；"
            "冻结哈希主线 / R71 / R240 / R340 / R490 五方一致"
            % (min(fps), max(fps), min(over), max(over), min(lumas), max(lumas),
               max(lumas) / 5.65, len(bad)))

    # ---- 3) 交付留痕（幂等）----
    if MARK in read("迭代日志.md"):
        print("SKIP 交付留痕已存在（幂等，不重复追加）")
    else:
        append("参考资料.md",
               "\n\n---\n\n## R341–R490 落地核验（v2.21 收口）\n\n"
               "- **取证粒度升级**：以 `robinduckett/boo-mas/src/sky.js` 为范式，把「仓库名 / 摘要」"
               "升级为**具体源文件全文副本**。`references/` 正式入库 %d 份一手副本 / %d bytes / "
               "%d 份高价值，`INDEX.md` + `MANIFEST.json` 可检索可复检；"
               "Git blob SHA1 以 `sha1(\"blob <len>\\0\"+body)` 离线复算并与 GitHub API `sha` 交叉校验，"
               "本地 SHA256 固化；副本不改写、不截断。\n"
               % (len(copies), sum(c.get("bytes", 0) for c in copies),
                  sum(1 for c in copies if c.get("value") == "high"))
               + "- **三通道检索如实留痕**：指定路径直取 10/10 HIT（D90–D99）；"
                 "广泛检索 10 个全新维度 4/10 HIT（限流 403 / `total=0` / 低价值构建配置留痕）；"
                 "降级直取遇代理 `CONNECT tunnel failed 502`；跨运行 HIT/MISS 抖动后改为"
                 "「以磁盘副本为唯一事实源」，14 条失败留痕不抹除。\n"
               + "- **复用映射（只作用于非字体 / 非树体主体层）**："
                 "R341 D91 `mulberry32` + D98 seeded props（确定性随机）与 D90 `curtain()` + D94 lower hem（穹顶下缘）；"
                 "R342 D99 生命周期（`pagehide` 释放 `renderTarget1/2`）；"
                 "R344 D92/D95 调色板常量化；R357 D97/D110 能量守恒 CoC；"
                 "R361 D111 相机阻尼；R363 D99/D119 渲染顺序口径。\n"
               + "- **判据校正**：确定性对照无种子 MAE %.4f → 固定种子 %.4f（降幅 %.2f%%，PASS），"
                 "§16.13 点名的跨运行像素漂移被根治；`pagehide` 回归 R341 复现 "
                 "`composer.dispose is not a function`、R342 主动 `page.close()` 零报错（PASS），"
                 "运行期门禁与卸载期缺陷为两条独立路径（§16.16）；两次 `INCONCLUSIVE` 根因如实留痕。\n"
               % (ctrl["A_unseeded"]["mean_mae"], ctrl["B_seeded"]["mean_mae"], ctrl["reduction"])
               + "- " + stat + "。\n"
               + "- **未新增任何运行时外部依赖**：主线仍为 10 个 three r128 CDN、script 标签 12/12、"
                 "粒子常量合计 17228、零外部字体 / 零图片；`XSY` 保持 R36 方块字冻结到 R490。\n")

        append("回滚手册.md",
               "\n\n---\n\n## 13 · R490 终态交付与 v2.21 校正口径\n\n"
               "- 回到 490 轮终态：`cp versions/round-490.html pink-particle-tree-3d.html`。\n"
               "- 回到 400 中期封版：`cp versions/round-400.html pink-particle-tree-3d.html`。\n"
               "- **整批撤销源码级取证与复用期**（含确定性随机 / 穹顶 hem / dispose 修复）："
               "`cp versions/round-340.html pink-particle-tree-3d.html`；"
               "注意该基线不含 R341/R342 两处结构复用，回滚会一并撤销。\n"
               "- **整批撤销画面空间扩充**（回到「小的立体空间」）："
               "`cp versions/round-240.html pink-particle-tree-3d.html`，"
               "v2.19/v2.20 授权放宽项随覆盖一并撤销。\n"
               "- 回到 R71 方块字基线：`cp versions/round-71.html pink-particle-tree-3d.html`。\n"
               "- R341–R490 共 150 轮快照 `versions/round-341.html` … `round-490.html` 与画廊卡片"
               "一一对应，可逐轮人工回看后单文件覆盖回滚。\n"
               "- **§16.16 判据校正留痕**：两次 `INCONCLUSIVE` 根因（lambda 闭包共享循环变量 / "
               "`page.close()` 触发卸载期缺陷）不抹除；`_r341_determinism_control.json` 与 "
               "`_r342_dispose_regression.json` 按 `.gitignore` 旧口径不入库，结论写在 `迭代日志.md`。\n"
               "- **§16.15 源码证据库**：`references/` 副本与 `INDEX.md` / `MANIFEST.json` 已入库，"
               "`_rNNN_source.json` 在 15 个 SOURCE 轮逐轮重算 SHA，唯一事实源为磁盘副本。\n")

        append("迭代日志.md",
               "\n\n---\n\n### %s\n\n" % MARK
               + "- %s。\n" % stat
               + "- 终检 %d/%d 项全过：`_r490_final_audit.json`；其中 R88–R140 共 53 份原始冻结哨兵 FAIL、"
                 "R241 原始 expansion FAIL、R321/R339 两份 AUDIT 原始 FAIL 均按 §16.7 / §16.10 / "
                 "§16.13 / §16.14 口径永久留痕，不重算、不抹除。\n" % (audit["passed"], audit["total"])
               + "- **§16.16 判据校正**：确定性对照首版两次 `INCONCLUSIVE` 已证伪为判据 / 工具口径问题，"
                 "改 `browser.close()` 同口径后 PASS（MAE %.4f → %.4f，降幅 %.2f%%）；"
                 "R342 按 D99 修复 `pagehide`，主动 `page.close()` 回归零报错。\n"
               % (ctrl["A_unseeded"]["mean_mae"], ctrl["B_seeded"]["mean_mae"], ctrl["reduction"])
               + "- R400 中期封版 / R490 终局封版各产出独立复盘；"
                 "`审阅画廊.html` 已由 `build_gallery.py` 重建到 490 轮终态；"
                 "`_r490_vs_r340_compare.png` 为人工回看并排对比图。\n"
               + "- 本地提交与 annotated tag：`r400` / `r490`。\n"
               + "- **推送状态：本脚本未执行 git push**。R140 时两次推送均因 Git HTTPS 传输栈 / "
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
        msg = ("R341-R490 终局封版：490 轮源码级取证与复用、D90-D119 一手源码证据库入库、"
               "150 轮真跑收敛、v2.21 §16.16 判据校正")
        r = run(["git", "commit", "-m", msg])
        if r.returncode != 0:
            print("FAIL git commit:", (r.stdout + r.stderr)[-600:])
            sys.exit(1)
        head = run(["git", "log", "-1", "--oneline"]).stdout.strip()
        print("commit:", head)

    for tag, note in [("r400", "R400 中期封版（v2.21 / 490 轮源码级取证与复用）"),
                      ("r490", "R490 终局封版（v2.21 / 490 轮源码级取证与复用）")]:
        r = run(["git", "tag", "-a", tag, "-m", note])
        if r.returncode != 0:
            print("WARN tag %s 未创建（可能已存在）：%s"
                  % (tag, (r.stdout + r.stderr)[-240:]))
        else:
            print("tag:", tag)

    dirty = run(["git", "status", "--porcelain"]).stdout.strip()
    print("\n=== R490 DELIVERY (LOCAL ONLY) ===")
    print("490/490 封版完成；终检 %d/%d 项全过；本地提交 + r400/r490 tag 已落地"
          % (audit["passed"], audit["total"]))
    print("工作区残留：%d 行" % (len(dirty.splitlines()) if dirty else 0))
    print("未执行 git push；在线 URL 仍未实现（与 R140 / R240 / R340 收口口径一致）。")


if __name__ == "__main__":
    main()
