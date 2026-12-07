# -*- coding: utf-8 -*-
"""R31 插修轮计划（§6 视觉深检驱动；E 组顺延至 R32，总轮数 100 不变）"""
import io, json
from pathlib import Path
ROOT = Path("C:/Users/28641/Desktop/Christmas")

NOTE = """**R31 · 插修轮：视觉深检驱动的双缺陷修复（§6 插修轮顺延，E 组顺延至 R32，总轮数 100 不变）**
- 复盘：D 组 R26–R30 收口后，两份额外证据暴露真实缺陷：
  ① `_r29_edge_zoom.png` + `_r29_edge.json`：R29 的 `gl_PointCoord` 羽化使高频能量 **+19.15%（全图）/ +20.21%（XSY 区）**，XSY 局部 3× 放大后颗粒更碎更锐 —— 羽化把粒子裁小而非变柔，**方案失败**；
  ② `_r30_matrix.png` + `_r30_matrix.json`：360×640 小视口 `meanLuma 19.42~21.66`，远超 §10.4 舒适区 4–12；390×844 为 13.46~14.33；540×960 为 6.94~7.28 —— **粒子像素尺寸固定、视口越小覆盖率越高**，跨设备亮度不一致，正是用户初期「太亮太刺眼」的风险复现。
- 取证（通道 B 实证，本轮不重复外部检索）：`_fps_falsify.json` —— 旧稳定版 `round-25` 同环境 FPS 63（历史记录 164）、R30 为 58，比值 0.92，证伪为 headless 环境级漂移；`_fps_dpr_recheck.json` —— 540×960@DPR1.75 单独复测 51/60/50（中位 51 ≥ 45），证伪矩阵里 27 为连续 8 个上下文累积负载。两者均按 v2.10「趋势异常先证伪再插修」处理，**不砍粒子、不动 R21 动态分辨率**。
- 规划（变更单）：主改进 = **回滚 R29 羽化**（共享 `FRAG` 恢复原始输出），把 R29 如实重定性为「失败尝试」；副改进 = **跨视口粒子尺寸归一化**：把「渲染分辨率倍率」与「粒子点尺寸倍率」解耦 —— 新增全局 `RENDER_DPR` 供 renderer / composer，`DPR` 改为 `RENDER_DPR * (stageH / 960)` 供全部 `uPixelRatio`。复用 R21「单一改动点驱动全局」手法，11 处 `uPixelRatio` 引用零改动。540×960 时归一化因子 = 1，**主线基线零变化**。风险：`RENDER_DPR` 未提前声明会 TDZ；composer 初始化处也须换用新变量 —— 已逐处核对。回滚点 `versions/round-30.html`。
- 实施：7 处 patch，单一职责；不动粒子数、不动配色、不动相机与 controls。
- 三重身份：架构师「解耦后渲染清晰度与粒子视觉尺度各自独立可调，多分辨率回归有干净接口」；程序员「`RENDER_DPR` 顶部 `let` 提前声明，`layout()` 每次重算、resize 无累积；composer 初始化处同步换变量，避免静默失配」；设计师「XSY 恢复柔和连贯，小屏不再过亮刺眼，回到 §11 的安静私密」。
- 全维度打分（§10.2）：功能5 效果4 场景5 特效5 美感5 舒适度5 性能5 稳定性5 可维护性5 可交付性5（最低 效果 4 —— R29 回滚使该轮视觉改进归零，如实记低分）。
- 自我批评：程序员 —— R29 只凭「羽化会变柔」的直觉就落地，没有先量化高频能量，证据流程执行不到位；审美家 —— 归一化只解决粒子尺度，Bloom / CSS 暗角在不同视口下的观感仍需真机确认。
- 留痕：`_r31_matrix.png`（修复后同矩阵）、`_r31_fix_compare.png`（R30/R31 小屏 + R29/R31 XSY 放大）、`_r31_matrix.json`；诊断产物不入库（§16.4），结论写入日志。
- 规则沉淀：v2.11 新增三条 —— 「跨批次环境级 FPS 基线漂移须同环境复测旧稳定版作锚点」「视觉主题轮须同时产出主观拼图 + 客观高频能量，方向相反即判失败」「跨视口回归矩阵以 `meanLuma` 舒适区为门禁，不只查零报错」。
- 下一轮方向：R32 起 E 组深度体验（P0 CDN 兜底提前评估、微信内置浏览器适配回归、减弱动效偏好、长时舒适度）。
"""

plan = [{
    "round": 31,
    "check_args": ["--tap"],
    "patches": [
        # 1) 回滚失败的 R29 羽化
        ["      vec4 tex = texture2D(uTex, gl_PointCoord);\n      // R29 边缘抗锯齿（D28）：gl_PointCoord 圆形羽化，细尘由硬像素点变圆润微粒；\n      // mix 保留 30% 角部能量，十字星芒贴图不会被裁成圆点（D38）。\n      float d = length(gl_PointCoord - vec2(0.5));\n      float feather = mix(1.0, 1.0 - smoothstep(0.30, 0.50, d), 0.70);\n      gl_FragColor = vec4(vColor, tex.a * vAlpha * feather);",
         "      vec4 tex = texture2D(uTex, gl_PointCoord);\n      gl_FragColor = vec4(vColor, tex.a * vAlpha);   // R31 回滚 R29 羽化：高频能量 +19%、XSY 颗粒化，方案失败"],
        # 2) 新增全局 RENDER_DPR（§4 提前声明，避免 TDZ）
        ["  let renderScale = 1.0;   // R21 动态分辨率倍率（只经 layout 的 DPR 生效）",
         "  let renderScale = 1.0;   // R21 动态分辨率倍率（只经 layout 的 DPR 生效）\n  let RENDER_DPR = 1.0;   // R31 渲染分辨率倍率：与粒子点尺寸倍率 DPR 解耦（§4 提前声明）"],
        # 3) 原 DPR 赋值改为渲染倍率
        ["    DPR = Math.min(window.devicePixelRatio || 1, 1.75) * renderScale;   // R21 单一改动点",
         "    RENDER_DPR = Math.min(window.devicePixelRatio || 1, 1.75) * renderScale;   // R31 真实渲染倍率"],
        # 4) 粒子点尺寸倍率按视口高度归一化（唯一改动点驱动全部材质）
        ["    stageW = sw; stageH = sh;",
         "    stageW = sw; stageH = sh;\n    DPR = RENDER_DPR * (stageH / 960);   // R31 粒子占屏比例在任意 9:16 视口恒定，修小屏过亮"],
        # 5)(6) renderer / composer 用真实渲染倍率
        ["    if (renderer) { renderer.setSize(sw, sh, false); renderer.setPixelRatio(DPR); }",
         "    if (renderer) { renderer.setSize(sw, sh, false); renderer.setPixelRatio(RENDER_DPR); }"],
        ["    if (composer) { composer.setSize(sw, sh); composer.setPixelRatio(DPR); }",
         "    if (composer) { composer.setSize(sw, sh); composer.setPixelRatio(RENDER_DPR); }"],
        # 7) composer 初始化处同步
        ["  composer.setPixelRatio(DPR);",
         "  composer.setPixelRatio(RENDER_DPR);   // R31：composer 初始化也用真实渲染倍率"],
    ],
    "note": NOTE,
}]
io.open(str(ROOT / "轮次计划-R31.json"), "w", encoding="utf-8").write(json.dumps(plan, ensure_ascii=False, indent=2))
print("wrote 轮次计划-R31.json patches", len(plan[0]["patches"]))
