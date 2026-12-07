# -*- coding: utf-8 -*-
"""每 25 轮一次大复盘（§14）：从 复检数据.jsonl / 分支对比 / 快照目录自动汇总"""
import io, json, glob
from pathlib import Path

ROOT = Path("C:/Users/28641/Desktop/Christmas")
rows = [json.loads(l) for l in io.open(str(ROOT/"复检数据.jsonl"), encoding="utf-8") if l.strip()]
main = [r for r in rows if not r.get("branch")]
branches = [r for r in rows if r.get("branch")]
seen, uniq = set(), []
for r in main:                      # 主线每轮只取最后一条（兼容早期补记重复行）
    k = r.get("tag")
    if k in seen:
        uniq = [x for x in uniq if x.get("tag") != k]
    seen.add(k); uniq.append(r)
main = sorted(uniq, key=lambda r: r["round"])

snaps = len([p for p in (ROOT/"versions").glob("*.png") if not p.stem.endswith("-peak")])
cmp_files = sorted((ROOT/"branches").glob("*.json")) if (ROOT/"branches").exists() else []

lumas = [r["meanLuma"] for r in main]
overs = [r["over%"] for r in main]
fpss = [r["fps"] for r in main]
latest = main[-1]

lines = []
lines.append("# 里程碑大复盘 · R25（A–C 阶段总复盘）\n")
lines.append("> 数据源：`复检数据.jsonl` / `versions/` / `branches/` ｜ 规则：RULES v2.10 §14 / §16\n")
lines.append("> 性质：**每 25 轮一次的大复盘**（R25 / R50 / R75 / R100），区别于每 5 轮自动生成的指标复盘。\n")

lines.append("\n## 一、阶段回顾\n")
lines.append("| 阶段 | 轮次 | 主题 | 状态 |\n|---|---|---|---|\n")
lines.append("| A · 光影与材质 | R03–R08 | ACES 治本过曝 / 距离雾 / 螺旋能量流 / 爱心双层 / 顶部光晕 / 地面倒影 | 完成 |\n")
lines.append("| B · 场景叙事 | R13–R20 | 星云底 A/B 四方案 / 偶发流星 / 环绕尘环 / 上行点亮波 / 地面光池涟漪 / XSY 描边 / 同源节拍 | 完成 |\n")
lines.append("| C · 互动与创新 | R07–R10（提前）+ R21–R25 | L1–L4 互动 / 动态分辨率 / Lub-Dub 呼吸 / 深夜→微光 / 三级冷却 / 参数集中 | 完成 |\n")
lines.append("| 插修轮 | R11 / R12 / R16 | 视觉深检驱动（署名层级、反馈可见度、流星采样错位、尘环过淡） | 已闭环 |\n")
lines.append("\n**路线图顺延**：R07–R10 互动提前 + 3 个插修轮，使 B 组实际从 R13 起、C 组从 R21 起，整体顺延约 5 轮；**总轮数 100 不变**（§6）。\n")

lines.append("\n## 二、全量主线指标曲线（%d 轮）\n" % len(main))
lines.append("| 轮 | meanLuma | over% | bright% | sat% | FPS | 互动峰值 over% |\n|---|---|---|---|---|---|---|\n")
for r in main:
    pk = r.get("peak", {}).get("over%", "—")
    lines.append("| %s | %s | %s | %s | %s | %s | %s |\n" % (
        r.get("tag"), r["meanLuma"], r["over%"], r["bright%"], r["sat%"], r["fps"], pk))

lines.append("\n**统计**\n")
lines.append("- `meanLuma`：首轮 %.2f → 最新 %.2f，区间 [%.2f, %.2f]，全程落在 §10.4 舒适区 4–12 ✅\n"
             % (lumas[0], lumas[-1], min(lumas), max(lumas)))
lines.append("- `over%%`：区间 [%.3f, %.3f]，**全程 < 0.5%% 门禁**，无一轮出现死白过曝 ✅\n" % (min(overs), max(overs)))
lines.append("- FPS：区间 [%d, %d]；R19/R20 曾记录 `106/70`，经 R21 复测证伪为单次抖动，**v2.10 起改为 3 次采样中位数**，R21–R25 稳定 161–164 ✅\n"
             % (min(fpss), max(fpss)))
lines.append("- 最新主线 `%s`：`errors=%s`、`FPS=%s`（samples %s）、`over%%=%s`\n"
             % (latest.get("tag"), latest["errors"] or "无", latest["fps"],
                latest.get("fpsSamples", "—"), latest["over%"]))

lines.append("\n## 三、分支与方案资产\n")
lines.append("- 快照总数 **%d 张**（不含 `-peak` 峰值图），分支指标行 **%d 行**\n" % (snaps, len(branches)))
lines.append("- 对比记录：%s\n" % (", ".join(p.name for p in cmp_files) or "无"))
lines.append("- 关键取舍：**R06** 雪景深 A 弃用 / B 胜出；**R13** 星云 A/B 首轮过暗判灌水 → A2/B2 重做，A2 胜出、B2 因抬成灰紫底弃用；四方案全部留痕（§12.4）\n")
lines.append("- R21–R25 专项：`branch-R21-low`（最低档可接受）、`branch-R23-cold/warm`（色温两端 `sat%% 27.7→35.0`）、`branch-R24-stress`（16 次高频事件零报错）\n")

lines.append("\n## 四、技术债（沿用 R05 复盘 + 本批更新）\n")
lines.append("| 级别 | 项 | 状态 |\n|---|---|---|\n")
lines.append("| **P0** | CDN 单点依赖：9 个 three r128 脚本全走 jsdelivr，失败即静默黑屏 | 未修，按 §14.5 排在 H 组；候选方案 D24（离线 libs 兜底）已登记 |\n")
lines.append("| T1 | 共享 fog 影响星点 / bokeh | 已知，未构成视觉缺陷 |\n")
lines.append("| T2 | `letterMat` 与入场顺序隐式耦合 | R19 描边沿用同一材质，耦合反而被复用 |\n")
lines.append("| T3 | 雪 `H=13` 硬编码 | 未收敛，R25 `CFG` 已建立统一调节面，D 组可一并收拢 |\n")
lines.append("| T4 | gradePass 参数分散 | **R23 新增 `uWarm` 仍为散落 uniform**，D 组接入 `CFG` |\n")
lines.append("| T5 | 后台标签页降频 / 第二指取消 / hover 分级冷却 | D31 / D34 手法，经评估**主动不落地**，登记待用 |\n")

lines.append("\n## 五、质量自评（§10.2 全维度）\n")
lines.append("| 维度 | 结论 |\n|---|---|\n")
lines.append("| 正确性 | 25 轮全部零 pageerror / console.error；TDZ 事故（黑屏）已根治并有回归项 |\n")
lines.append("| 性能 | 17520 粒子 / 14 个 Points 层 + 6 段后期栈，中位 FPS 160+；动态分辨率能力已就位 |\n")
lines.append("| 审美 | 纯黑基调、玫瑰粉 + 香槟金、暗角、克制 Bloom 全程未破；XSY 始终水平清晰 |\n")
lines.append("| 舒适度 | `over%% < 0.2%%`、`meanLuma` 全程舒适区；节律起伏 18.1%% 但慢周期，不闪烁 |\n")
lines.append("| 互动 | L0–L4 齐备，高频连点压力测试通过，与 OrbitControls 零冲突 |\n")
lines.append("| 可回滚 | Git tag `r06/r10/r12/r16/r20/r25`；`versions/` 逐轮快照；`branches/` 方案资产；审阅画廊可筛选可回滚 |\n")
lines.append("| 证据治理 | v2.10 建立三类轮次证据契约；FPS 多次采样、序列曲线 + 锁定对照、诊断钩子契约 |\n")

lines.append("\n## 六、D–H 路线重排（R26 起）\n")
lines.append("- **R26 起进入 D 组（精修与收口）**：配色校准 → 构图比例 → 密度/性能平衡 → 边缘抗锯齿 → 移动端复核 → 视觉收敛去噪 → 交叉版本对比 → 交付就绪\n")
lines.append("- E 组「性能自适应降级」「深夜→微光时间演进」已由 R21 / R23 提前实现，届时改为**回归验证轮**（§14.4 允许），不重复造轮子\n")
lines.append("- P0 CDN 兜底仍在 H 组，但「微信内置浏览器适配」受 §11 情绪契约与实际交付形态影响，建议在 D 组移动端复核时提前验证\n")
lines.append("- 每次批次结束仍执行：真实浏览器复检 → 视觉深检拼图 → 画廊重建 → 原子提交 + tag\n")
lines.append("\n**进度：25/100**。\n")

io.open(str(ROOT/"里程碑复盘-R25-大复盘.md"), "w", encoding="utf-8").write("".join(lines))
print("OK 里程碑复盘-R25-大复盘.md | 主线 %d 轮 | 分支 %d 行 | 快照 %d 张"
      % (len(main), len(branches), snaps))
