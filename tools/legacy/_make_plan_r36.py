# -*- coding: utf-8 -*-
"""R36 插修轮：视觉深检发现 2D 降级画面近乎全黑（meanLuma 0.196），提亮到可辨。"""
import io, json
from pathlib import Path
ROOT = Path("C:/Users/28641/Desktop/Christmas")

OLD = """    for (var i = 0; i < 1600; i++) {
      var u = Math.random(), y = top + (bot - top) * u;
      var r = half * u * (0.90 + Math.random() * 0.10);
      var ang = u * Math.PI * 10 + Math.random() * 0.40;
      var x = cx + Math.cos(ang) * r * 0.50;
      var a = (0.08 + Math.random() * 0.16).toFixed(3);
      c.fillStyle = 'rgba(214,162,180,' + a + ')';
      c.fillRect(x, y + Math.sin(ang) * r * 0.12, 1.3, 1.3);
    }
    c.fillStyle = 'rgba(226,176,192,0.30)';
    c.beginPath(); c.arc(cx - 5, top - 12, 5, 0, 6.284); c.arc(cx + 5, top - 12, 5, 0, 6.284); c.fill();
    c.beginPath(); c.moveTo(cx - 10, top - 9); c.lineTo(cx, top + 4); c.lineTo(cx + 10, top - 9); c.fill();"""

NEW = """    // R36 提亮：原 1600 点 / 1.3px / alpha 0.08–0.24 实测 meanLuma 仅 0.196，肉眼近乎全黑；
    // 改为密粒子 + 整数像素 + 5 圈螺旋光带，让「树」在 CDN 全断时一眼可辨，仍远低于主画面亮度。
    for (var i = 0; i < 4200; i++) {
      var u = Math.random(), y = top + (bot - top) * u;
      var r = half * u * (0.90 + Math.random() * 0.10);
      var ang = u * Math.PI * 10 + Math.random() * 0.40;
      var x = cx + Math.cos(ang) * r * 0.50;
      var a = (0.22 + Math.random() * 0.26).toFixed(3);
      c.fillStyle = 'rgba(214,162,180,' + a + ')';
      c.fillRect(Math.round(x), Math.round(y + Math.sin(ang) * r * 0.12), 2, 2);
    }
    for (var k = 0; k < 5; k++) {
      var v0 = k / 5, v1 = (k + 0.82) / 5;
      for (var j = 0; j < 260; j++) {
        var s = v0 + (v1 - v0) * (j / 260);
        var yy = top + (bot - top) * s;
        var rr = half * s * 0.86;
        var aa = s * Math.PI * 2.0 + k * 0.4;
        c.fillStyle = 'rgba(228,180,194,0.34)';
        c.fillRect(Math.round(cx + Math.cos(aa) * rr * 0.5),
                   Math.round(yy + Math.sin(aa) * rr * 0.12), 2, 2);
      }
    }
    c.fillStyle = 'rgba(232,182,198,0.58)';
    c.beginPath(); c.arc(cx - 5, top - 12, 5, 0, 6.284); c.arc(cx + 5, top - 12, 5, 0, 6.284); c.fill();
    c.beginPath(); c.moveTo(cx - 10, top - 9); c.lineTo(cx, top + 4); c.lineTo(cx + 10, top - 9); c.fill();
    for (var g = 0; g < 420; g++) {
      c.fillStyle = 'rgba(206,158,176,0.20)';
      c.fillRect(Math.round(cx + (Math.random() - 0.5) * w * 0.86),
                 Math.round(bot + Math.random() * h * 0.10), 2, 2);
    }"""

src = io.open(str(ROOT / "pink-particle-tree-3d.html"), encoding="utf-8").read()
assert src.count(OLD) == 1, "R36 patch anchor count=%d" % src.count(OLD)

plan = [{
    "round": 36,
    "check_args": ["--tap"],
    "patches": [[OLD, NEW]],
    "note": """**R36 · 插修轮：2D 降级画面「非黑但看不见」修复（§6 插修轮，E 组剩余主题顺延 R37，总轮数 100 不变）**
- 复盘：R32–R35 批次 4 轮全绿、R35 里程碑已生成。但 `_r32_r35_evidence.json` 的 **CDN 全阻断节**暴露真实缺陷：`fallback_display=block`、零 pageerror、`not_black=true`，可 **meanLuma 仅 0.196** —— 纯黑底上 1600 个 1.3px、alpha 0.08–0.24 的浮点坐标粒子几乎不可见。按 §16.4「改了但看不见」判废：**技术上没有全黑，体验上仍是一片黑**，正是用户最初的投诉，R32 只解决了一半。
- 取证（通道 B 实证）：`_r32_r35_evidence.json` → `cdn_all_blocked.meanLuma 0.196`；同文件 `reduced_motion.no_preference.frame_diff_mae 5.4254` 作为**同版本帧间噪声基线**，证明 `default_path_equivalence.pixel_mae 6.2232` 与之同量级 → **R34 默认路径差异证伪为相位 / 环境漂移，非视觉退化**，按 v2.11「同环境锚点」处理，不开第二轮插修、不回滚 R34。跨版本 R25 7.54 / R31 6.23 / R35 6.70 亦在同一波动带内。
- 规划（变更单）：只改 `still()` 的 2D 绘制，不动任何 3D 渲染路径。① 粒子 1600→4200、1.3px→2px、alpha 0.08–0.24→0.22–0.48，坐标 `Math.round` 避免亚像素渲染把亮度再吃掉；② 新增 5 圈螺旋光带（5×260 点，alpha 0.34）让「空心锥 + 螺旋」结构一眼可读，与主画面视觉语言一致；③ 顶部小爱心 alpha 0.30→0.58；④ 补 420 点地面星尘呼应裙摆。**目标区间 meanLuma 1.5–4**：可辨、克制、仍远低于主画面 6–8，且零文字（§3 / §11 / §13）。风险：提亮过头会刺眼 —— 用同一注入脚本复测，若 >4 则再降 alpha；3D 正常路径完全不执行 `still()`，零回归面。回滚点 `versions/round-35.html`。
- 实施：1 处 patch，单一职责。
- 三重身份：架构师「失败路径也必须有可验收的亮度门禁，不能只用 `not_black` 布尔量」；程序员「整数像素坐标 + 2px 是 canvas 2D 抗锯齿下的可靠下限；螺旋带复用了主画面的锥体参数 `half/top/bot`，无重复魔法数」；设计师「降级画面沿用细粉粒子 / 空心锥 / 螺旋 / 爱心 / 裙摆，情绪仍是安静私密，不做任何文字或按钮」。
- 全维度打分（§10.2）：功能5 效果4 场景5 特效4 美感5 舒适度5 性能5 稳定性5 可维护性5 可交付性5。
- 自我批评：程序员 —— R32 当时只写了 `not_black = meanLuma > 0.15`，门禁阈值定得太松，差点让「几乎全黑」通过，规则应改为「降级画面须有可辨亮度区间」；审美家 —— 静态 2D 画面没有呼吸 / 闪烁，与主画面的动态质感仍有落差，属 CDN 全断时的必要取舍。
- 留痕：`_r36_fallback.json`（注入复测：全阻断 meanLuma 前后对比）、`_r36_fallback.png`；诊断产物不入库（§16.4），结论写入日志与里程碑补记。
- 规则沉淀：v2.12 拟新增「外部依赖失败路径须可注入且降级画面有亮度下界」「默认路径等价性以同版本帧间噪声为锚点」「降级 canvas 与 WebGL canvas 必须物理隔离」三条。
- 下一轮方向：R37 起 E 组剩余（多视角叙事 / 互动全流程深度走查 / 长时舒适度真机级），并继续 P0 离线包评估。
""",
}]
io.open(str(ROOT / "轮次计划-R36.json"), "w", encoding="utf-8").write(
    json.dumps(plan, ensure_ascii=False, indent=2))
print("wrote 轮次计划-R36.json, anchor unique, patches", len(plan[0]["patches"]))
