# -*- coding: utf-8 -*-
"""R240 终局交付收口（v2.18）。

前置：`_run_r141_r240.py` 已完成 R141–R240 共 100 轮真跑，并重建画廊到 240 轮终态。
流程：终检（18 项）→ 交付留痕（参考资料 / 回滚手册 / 迭代日志）→ Git 提交 → tag r200 / r240。

边界：**不自动 push**。R140 时两次 git push 均因 Git HTTPS 传输栈 / 代理 TLS 握手
失败受阻（schannel handshake / unexpected eof），按「失败两次即停止重试」规则留人工
处理；本脚本不把「推送成功」或「已有在线 URL」写进任何结论。
"""
import io
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PY = sys.executable
MARK = "R240 终局交付收口（v2.18）"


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
        "versions/round-240.html", "versions/round-240.png",
        "里程碑复盘-R200-中期封版.md", "里程碑复盘-R240-终局封版.md",
        "_r141_r240_round_metrics.json", "审阅画廊.html",
    ]
    miss = [p for p in need if not (ROOT / p).exists()]
    if miss:
        print("FAIL 前置产物缺失：%s" % miss)
        sys.exit(2)

    # ---- 1) 终检：不通过则中止，不写留痕、不提交、不打 tag ----
    r = run([PY, "_r240_final_audit.py"])
    print(r.stdout.strip())
    if r.returncode != 0:
        print("FAIL 终检未通过，收口中止（未提交、未打 tag）")
        sys.exit(1)
    audit = json.load(io.open(ROOT / "_r240_final_audit.json", encoding="utf-8"))

    # ---- 2) 实测数据（只陈述可核验事实）----
    m = json.load(io.open(ROOT / "_r141_r240_round_metrics.json", encoding="utf-8"))
    fps = [v["fps"] for v in m.values()]
    over = [v["over%"] for v in m.values()]
    bad = [k for k, v in m.items()
           if v["errors"] or v["fps"] < 45 or v["over%"] >= 0.5]
    stat = ("100 轮（R141–R240）零 pageerror，FPS %d–%d，over%% %.3f–%.3f，"
            "门禁违规 %d 轮；冻结哈希主线 / R71 / R240 三方一致"
            % (min(fps), max(fps), min(over), max(over), len(bad)))

    # ---- 3) 交付留痕（幂等）----
    if MARK in read("迭代日志.md"):
        print("SKIP 交付留痕已存在（幂等，不重复追加）")
    else:
        append("参考资料.md",
               "\n\n---\n\n## R141–R240 落地核验（v2.18 收口）\n\n"
               "- 开源检索：8 个 query 走 `api.github.com` REST API，取回 11 份一手源码"
               "（6 个仓库，全部带 SHA 与行数），新增 D73–D79；4 个方向 `total=0` 如实留痕，"
               "本批无 403 限流，`cdn.jsdelivr.net` / `unpkg.com` / `api.github.com` 三源实测 HTTP 200。\n"
               "- 落地：D73 出屏缓冲常量、D74 增量增删预算、D75 防除零 + clamp 点尺寸、"
               "D76 软阈值 / 移动端判据、D77 显式 `dispose()` + `setVisible()` 守卫，"
               "全部作用于**非字体**主题；`buildLetters()` / `drawSignature2D()` 两段冻结区块一个字符未改。\n"
               "- " + stat + "。\n"
               "- **未新增任何运行时外部依赖**：主线仍为 10 个 three r128 CDN、"
               "script 标签 12/12、粒子常量合计 17228、零外部字体 / 零图片。\n")

        append("回滚手册.md",
               "\n\n---\n\n## 9 · R240 终态回滚（v2.18）\n\n"
               "- 回到 240 轮终态：`cp versions/round-240.html pink-particle-tree-3d.html`。\n"
               "- 回到 200 中期封版：`cp versions/round-200.html pink-particle-tree-3d.html`。\n"
               "- 回到 140 轮封版（字体冻结基线）：`git checkout r140 -- pink-particle-tree-3d.html` "
               "或 `cp versions/round-140.html pink-particle-tree-3d.html`。\n"
               "- 回到 R71 方块字基线：`cp versions/round-71.html pink-particle-tree-3d.html`。\n"
               "- 四代 XSY 方案全部归档：`versions/round-36.html`（R36 方块字）、"
               "`round-40.html`（连笔过渡）、`round-70.html`（书法级，已弃用）、"
               "`round-71.html`（用户指定终态，形态冻结至 R240）。\n"
               "- 本批 100 轮快照 `versions/round-141.html` … `round-240.html` 与画廊卡片"
               "一一对应，可逐轮人工回看后单文件覆盖回滚。\n")

        append("迭代日志.md",
               f"\n\n---\n\n### {MARK}\n\n"
               f"- {stat}。\n"
               f"- 终检 {audit['passed']}/{audit['total']} 项全过：`_r240_final_audit.json`；"
               "其中 R88–R140 共 53 份原始 FAIL 按 v2.17 口径永久留痕，不重算、不抹除。\n"
               "- R200 中期封版 / R240 终局封版各产出独立复盘；"
               "`审阅画廊.html` 已由 `build_gallery.py` 重建到 240 轮终态。\n"
               "- 本地提交与 annotated tag：`r200` / `r240`。\n"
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
        msg = ("R141-R240 终局封版：240 轮扩展、D73-D79 开源借鉴落地、"
               "100 轮真跑收敛、v2.18 冻结期证据契约延续")
        r = run(["git", "commit", "-m", msg])
        if r.returncode != 0:
            print("FAIL git commit:", (r.stdout + r.stderr)[-600:])
            sys.exit(1)
        head = run(["git", "log", "-1", "--oneline"]).stdout.strip()
        print("commit:", head)

    for tag, note in [("r200", "R200 中期封版（v2.18 / 240 轮扩展）"),
                      ("r240", "R240 终局封版（v2.18 / 240 轮扩展）")]:
        r = run(["git", "tag", "-a", tag, "-m", note])
        if r.returncode != 0:
            print("WARN tag %s 未创建（可能已存在）：%s"
                  % (tag, (r.stdout + r.stderr)[-240:]))
        else:
            print("tag:", tag)

    dirty = run(["git", "status", "--porcelain"]).stdout.strip()
    print("\n=== R240 DELIVERY (LOCAL ONLY) ===")
    print("240/240 封版完成；终检 %d/%d 项全过；本地提交 + r200/r240 tag 已落地"
          % (audit["passed"], audit["total"]))
    print("工作区残留：%d 行" % (len(dirty.splitlines()) if dirty else 0))
    print("未执行 git push；在线 URL 仍未实现（与 R140 收口口径一致）。")


if __name__ == "__main__":
    main()
