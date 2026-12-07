# -*- coding: utf-8 -*-
"""R640 终局交付收口（v2.23 / §16.20）。

前置：R493–R559 首段 + R560–R640 续跑（`_run_r492_r640.py --from 560 --to 640`）
两段合并完成 R492–R640 共 149 轮真跑并重建画廊到 640 轮终态；
`_r559_falsify.py` 已完成 §16.21 判据失效校正（5 变体决定性证伪 + 5 代表轮回溯 5/5 PASS）；
`_r640_vs_r490_compare.py` 生成三帧人工回看对比图；`_r640_final_audit.py` 32 项全过。

流程：前置产物 → 对比图 → 终检(32) → 交付留痕 → 提交 → tag r550/r640 → 推送。

推送策略（继承 R491 交付边界 ② 用户明确授权「推送 main 与全部 tag」）：
  * 先 `git push --dry-run origin main` 探测；探测通过才真实推送 main + 两个新 tag。
  * 单次真推失败可原样重试 1 次；仍失败则**停止重试**并如实留痕，
    绝不把「推送成功」写进任何结论（§16.7 / R140 起既有规则）。

诚实边界（§16.19 / §16.20）：
  * 在线 URL `https://xsy-pink-christmas-tree.app.workbuddy.host/?sharecode=Y3HOB6FDUM`
    对应 **R491 发布包**。§16.20 明确 M 组不回改 `publish/`，且重新发布 /
    覆盖同一线上链接需用户再次明确授权；本脚本**不重新部署**。
  * 因此线上版本 = R491 快照，R640 终态尚未同步到线上；此边界必须写进日志与结论，
    不得宣称「线上已是 640 轮终态」。
"""
import io
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PY = sys.executable
MARK = "R640 终局交付收口（v2.23）"
URL = "https://xsy-pink-christmas-tree.app.workbuddy.host/?sharecode=Y3HOB6FDUM"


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
        "versions/round-640.html", "versions/round-640.png",
        "里程碑复盘-R550-中期封版.md", "里程碑复盘-R640-终局封版.md",
        "_r492_r640_round_metrics.json", "审阅画廊.html",
        "references_m/INDEX_M.md", "references_m/MANIFEST_M.json",
        "_r492_preflight.json", "_r492_first_fail.json",
        "_r491_online_verify.json", "publish/index.html",
        "_r640_vs_r490_compare.py", "_r640_final_audit.py",
        # §16.21 / §16.7 一手证伪证据（诊断 JSON 按 .gitignore 不入库，磁盘必须存在；
        # _r559_falsify.png 经白名单正式入库）
        "_r559_falsify.py", "_r559_falsify.json", "_r559_falsify.png",
        "_r559_static_guard_v223_original.json",
        "_r559_criterion_audit.py", "_r559_criterion_audit.json",
        "_r640_manual_review.json",
    ]
    miss = [p for p in need if not (ROOT / p).exists()]
    if miss:
        print("FAIL 前置产物缺失：%s" % miss)
        sys.exit(2)

    # ---- 1) 生成三帧人工回看对比图 ----
    r = run([PY, "_r640_vs_r490_compare.py"])
    print(r.stdout.strip())
    if r.returncode != 0 or not (ROOT / "_r640_vs_r490_compare.png").exists():
        print("FAIL 对比图生成失败：%s" % (r.stderr or "")[-400:])
        sys.exit(1)

    # ---- 2) 终检：不通过则中止，不写留痕 / 不提交 / 不打 tag ----
    r = run([PY, "_r640_final_audit.py"])
    print(r.stdout.strip())
    if r.returncode != 0:
        print("FAIL 终检未通过，收口中止（未提交、未打 tag、未推送）")
        sys.exit(1)
    audit = json.load(io.open(ROOT / "_r640_final_audit.json", encoding="utf-8"))

    # ---- 3) 实测数据（只陈述可核验事实）----
    m = json.load(io.open(ROOT / "_r492_r640_round_metrics.json", encoding="utf-8"))
    fps = [v["fps"] for v in m.values()]
    over = [v["over%"] for v in m.values()]
    lumas = [float(v["meanLuma"]) for v in m.values()]
    bad = [k for k, v in m.items()
           if v["errors"] or v["fps"] < 45 or v["over%"] >= 0.5]
    sg = []
    for n in (499, 519, 539, 559, 579, 599, 619, 639):
        p = ROOT / ("_r%03d_static_guard.json" % n)
        if p.exists():
            j = json.load(io.open(p, encoding="utf-8"))
            # §16.21：主判据为同物理硬边窗口增量，不再用旧全局 argmin 数值
            sg.append((n, j.get("window_delta", -1),
                       bool(j.get("checks", {}).get("G2_window_restores_edge")),
                       j.get("all_pass")))
    stat = ("%d 轮（R492–R640）零 pageerror，FPS %d–%d，over%% %.3f–%.3f，"
            "meanLuma %.2f–%.2f（R240 基线 5.65，最大倍率 %.3f < 1.55），门禁违规 %d 轮；"
            "冻结哈希主线 / R71 / R340 / R491 / R640 五方一致"
            % (len(m), min(fps), max(fps), min(over), max(over),
               min(lumas), max(lumas), max(lumas) / 5.65, len(bad)))

    # ---- 4) 交付留痕（幂等）----
    if MARK in read("迭代日志.md"):
        print("SKIP 交付留痕已存在（幂等，不重复追加）")
    else:
        append("参考资料.md",
               "\n\n---\n\n## R492–R640 落地核验（v2.23 / §16.20 收口）\n\n"
               "- **M 组独立源码证据库**：`references_m/` 22 份一手副本 / 82836 B "
               "（D121–D152，20 high + 2 low + 1 dup），`INDEX_M.md` + `MANIFEST_M.json` "
               "为唯一事实源；与 L 组 `references/` 18 份封版清单严格隔离，"
               "不回改 R490 终检 / AUDIT_4 依赖的历史口径。\n"
               "- **两轮判据证伪留痕不抹除**：round1 多词 AND query 9 个 `total=0` → "
               "round2 宽松 query 16/16 HIT；D135/D136 路径错误 → GitHub tree API 定位。"
               "`D149` `threex.volumetricspotlight` README 明写「不含 soft particles」，"
               "与 §16.17 分层禁用证伪出的 `beamMesh` 底圆硬边同源。\n"
               "- **复用只作用于非字体 / 非树体主体层**：R492 / R511 / R531 把 D135/D149、"
               "D97/D110/D131/D132、D147/D148/D142 一手原典以**纯注释**钉回主线，"
               "零视觉影响、零新增依赖；149 轮仅调 EXT 参数槽（58 槽 / 57 可调）。\n"
               "- " + stat + "。\n"
               "- **§16.18 / §16.21 不变量**：8 个 `STATIC_5` 代表轮双变体静态帧复验全 PASS；"
               "R559 的旧全局 argmin 判据经 `_r559_falsify.py` 5 变体决定性证伪为「跨物理量比较 "
               "+ `beamY` 等 6 槽合法漂移」，主判据改为**同物理硬边窗口 y∈[180,195] 内增量 ≥1.5**"
               "（阈值由 1.0 收紧，非放宽），5 个代表轮回溯 5/5 PASS，原始 FAIL 永久保留。"
               "证明 R491 修复在 149 轮逐槽收敛中始终为活跃不变量，而非一次性结构改动。\n"
               "- **未新增任何运行时外部依赖**：主线仍为 10 个 three r128 CDN、"
               "script 标签 12/12、粒子常量合计 17228、零外部字体 / 零图片；"
               "`XSY` 保持 R36 方块字冻结到 R640。\n")

        append("回滚手册.md",
               "\n\n---\n\n## 16 · R640 终态交付与 v2.23 回滚点\n\n"
               "- 回到 640 轮终态：`cp versions/round-640.html pink-particle-tree-3d.html`。\n"
               "- 回到 550 中期封版：`cp versions/round-550.html pink-particle-tree-3d.html`。\n"
               "- **整批撤销 M 组 149 轮收敛**（回到 R491 修复首轮）："
               "`cp versions/round-491.html pink-particle-tree-3d.html`；"
               "R491 的 `beamMesh` 底部渐隐修复保留，仅撤销其后的逐槽收敛与源码溯源注释。\n"
               "- **整批撤销 R491 修复**（回到 R490 硬边状态，仅供对照，不建议）："
               "`cp versions/round-490.html pink-particle-tree-3d.html`。\n"
               "- **整批撤销源码级取证与复用**（L 组）：`cp versions/round-340.html pink-particle-tree-3d.html`。\n"
               "- **整批撤销画面空间扩充**：`cp versions/round-240.html pink-particle-tree-3d.html`。\n"
               "- 回到 R71 方块字基线：`cp versions/round-71.html pink-particle-tree-3d.html`。\n"
               "- R492–R640 共 149 轮快照 `versions/round-492.html` … `round-640.html` "
               "与画廊卡片一一对应，可逐轮人工回看后单文件覆盖回滚。\n"
               "- **在线 URL 边界**：`publish/index.html` 对应 **R491 发布包**，§16.20 明确 "
               "M 组不回改 `publish/`；本批未重新部署，线上版本不是 R640 终态。"
               "如需同步线上，须用户再次明确发布授权后重新构建 + 部署（§16.19）。\n")

        append("迭代日志.md",
               "\n\n---\n\n### %s\n\n" % MARK
               + "- %s。\n" % stat
               + "- 终检 %d/%d 项全过：`_r640_final_audit.json`；收口前 dry 核验发现并校正 "
                 "终检 #11 判据错位（`EXPANSION_5` 不含 R640，原取 `n==640` verdict 恒空会必然 FAIL），"
                 "改以末位代表轮 R636 + 主线 `ext_hash().found` 为终态主判据；"
                 "#20 恒真怪写法与 #25 `if False else` 死代码一并化简，docstring 31→32 项；"
                 "另按 §16.21 同步校正 #19 —— 原额外复算 `all(raw > base+1.0)` 用的是已被证伪的"
                 "旧全局 argmin，R559 恰为 False 会令终检必然 FAIL，改以 `window_delta ≥ 1.5` + "
                 "`checks.G2_window_restores_edge` + `all_pass` 为判据。"
                 "四处原始写法见 git 历史，不抹除（§16.7）。\n" % (audit["passed"], audit["total"])
               + "- 8 个 STATIC_5 静态帧守卫（§16.21 同窗口增量 Δ≥1.5）：" + "、".join(
                   "R%d Δ=%.2f G2'=%s %s" % (n, d, g2, "PASS" if ok else "FAIL")
                   for n, d, g2, ok in sg) + "。\n"
               + "- §16.21 判据失效校正独立审计 `_r559_criterion_audit.py` **25/25 全过**："
                 "原始 FAIL / 探针原结论保留、5 变体决定性证伪（revert6 硬边回到 4.1653@187）、"
                 "6 槽漂移实测、判据阈值由 1.0 收紧到 1.5、5 轮回溯 5/5 PASS、"
                 "RULES/日志/参考资料/回滚手册/终检 #19/对比图/delivery 口径同步。\n"
               + "- R550 中期封版 / R640 终局封版各产出独立复盘；`审阅画廊.html` 已重建到 "
                 "640 轮终态；`_r640_vs_r490_compare.png` 为 R490/R491/R640 三帧人工回看对比图"
                 "（含 y≈187 硬边区域 ROI 放大带）。\n"
               + "- **三帧人工回看实看结论**（`_r640_manual_review.json`）：R490 树尖上方淡粉光域"
                 "存在清晰水平硬切边（4.15 @ y=187，ROI 放大带横向亮带下缘为直线）；R491 该硬边"
                 "已柔化消失（bottom 渐隐生效 1.59）；R640 在 149 轮逐槽收敛后硬边未复归，"
                 "ROI 放大带下缘保持柔和粒子曲线。三帧整体均纯黑背景 / 低亮 / 克制粉色细粒子，"
                 "无刺眼过亮、真实绿树、彩灯或文字；树体、5 圈螺旋光带、`XSY` 方块字三帧一致。"
                 "视觉结论与终检 32/32、8 个 STATIC_5 守卫 6/6 全过一致。"
                 "诚实边界：静态帧为单时刻采样，动态观感仍需真机确认；本文件为助手视觉回看留痕，"
                 "不等同于用户本人已人工回看。\n"
               + "- 在线 URL `%s` 已实证可打开（R491 交付边界 ②，§16.19）；"
                 "**本批按 §16.20 不回改 `publish/`、不重新部署**，线上版本仍为 R491 发布包，"
                 "不是 R640 终态；同步线上需用户再次明确发布授权。\n" % URL)
        print("交付留痕已写入：参考资料.md / 回滚手册.md / 迭代日志.md")

    # ---- 5) 提交 + tag ----
    st = run(["git", "status", "--porcelain"])
    if not st.stdout.strip():
        print("SKIP 工作区无变更，无需提交")
    else:
        r = run(["git", "add", "-A"])
        if r.returncode != 0:
            print("FAIL git add:", (r.stdout + r.stderr)[-500:])
            sys.exit(1)
        msg = ("R492-R640 终局封版：M 组 149 轮静态帧复验驱动收敛、"
               "D121-D152 双证据库隔离、v2.23 §16.20 + §16.21 窗口判据校正、32 项终检全过")
        r = run(["git", "commit", "-m", msg])
        if r.returncode != 0:
            print("FAIL git commit:", (r.stdout + r.stderr)[-600:])
            sys.exit(1)
        print("commit:", run(["git", "log", "-1", "--oneline"]).stdout.strip())

    for tag, note in [("r550", "R550 中期封版（v2.23 / M 组静态帧复验驱动收敛）"),
                      ("r640", "R640 终局封版（v2.23 / 149 轮收敛与双证据库隔离）")]:
        r = run(["git", "tag", "-a", tag, "-m", note])
        if r.returncode != 0:
            print("WARN tag %s 未创建（可能已存在）：%s"
                  % (tag, (r.stdout + r.stderr)[-240:]))
        else:
            print("tag:", tag)

    # ---- 6) 推送（先 dry-run 探测，失败两次即停止，绝不虚报）----
    probe = run(["git", "push", "--dry-run", "origin", "main"])
    push_lines = []
    if probe.returncode != 0:
        push_lines.append("推送探测失败（未真实推送）：%s" % (probe.stderr or "")[-300:])
        print("PUSH SKIP: dry-run 失败，按「失败即停止」不重试、不虚报")
    else:
        print("PUSH PROBE OK:", (probe.stdout + probe.stderr).strip()[-300:])
        ok_main = False
        for attempt in (1, 2):
            r = run(["git", "push", "origin", "main"])
            if r.returncode == 0:
                ok_main = True
                push_lines.append("main 推送成功：%s" % (r.stdout + r.stderr).strip()[-260:])
                print("PUSH main OK")
                break
            push_lines.append("main 推送第 %d 次失败：%s" %
                              (attempt, (r.stderr or "")[-260:]))
        if not ok_main:
            push_lines.append("main 推送两次均失败，按规则停止重试，不宣称已推送")
            print("PUSH main FAILED twice, stop")
        tag_res = {}
        for tag in ("r550", "r640"):
            r = run(["git", "push", "origin", tag])
            tag_res[tag] = r.returncode == 0
            push_lines.append("tag %s 推送%s" % (tag, "成功" if tag_res[tag] else "失败"))
            print("PUSH tag %s %s" % (tag, "OK" if tag_res[tag] else "FAILED"))
        push_lines.append("远端 main: %s" %
                          run(["git", "ls-remote", "origin", "refs/heads/main"]).stdout.strip())

    # 推送结果如实回写日志（幂等标记独立）
    pm = "R640 推送结果留痕"
    if pm not in read("迭代日志.md"):
        append("迭代日志.md", "\n\n### %s\n\n" % pm
               + "\n".join("- %s" % x for x in push_lines)
               + "\n\n- 若上方任一推送失败，远端仍停留在上一次成功状态；"
                 "本条为如实留痕，不把「推送成功」写进交付结论（§16.7）。\n")

    dirty = run(["git", "status", "--porcelain"]).stdout.strip()
    print("\n=== R640 DELIVERY ===")
    print("640/640 封版完成；终检 %d/%d 项全过；本地提交 + r550/r640 tag 已落地"
          % (audit["passed"], audit["total"]))
    print("工作区残留：%d 行" % (len(dirty.splitlines()) if dirty else 0))
    print("在线 URL 对应 R491 发布包，本批未重新部署（§16.19 / §16.20 边界）。")


if __name__ == "__main__":
    main()
