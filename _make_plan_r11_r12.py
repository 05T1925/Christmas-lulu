# -*- coding: utf-8 -*-
"""生成 R11–R12 插修轮计划。
触发：R07–R10 视觉深检发现三项问题（署名倾斜 / 涟漪过淡 / 绽放不可见）。
按 §6 插修轮机制，单一职责分两轮修复，路线图 B 组顺延至 R13。
"""
import io, json
from pathlib import Path

ROOT = Path("C:/Users/28641/Desktop/Christmas")
OUT = ROOT / "轮次计划-R11-R12.json"

NOTE_R11 = r'''**变更单 CHG-R11 · 插修轮：XSY 署名稳定化（P0 审美契约）**
- 基线：`versions/round-10.html`；影响面：仅 `lettersGroup` 的父节点与每帧朝向，零新增粒子/材质
- 风险：署名脱离 `world` 的呼吸缩放与微风轻晃、位置偏移、彩蛋 `rotation.z` 失效；回滚点 `versions/round-10.html`
- 验证：静态截图检查字母是否水平清晰；`--hold` 复检彩蛋仍可用

**问题来源（视觉深检，非猜测）**：`versions/round-10.png`、`_diag_ripple.png`、`_diag_bloom.png` 三张截图中 XSY 均明显倾斜、有透视变形。根因：`buildLetters()` 里 `world.add(lettersGroup)`，而 `world.rotation.y` 每帧自转 0.12 rad/s、还有 `rotation.z` 微风；`lettersGroup.lookAt(camera.position)` 在**有旋转父节点**时无法完全补偿，字母随树一起歪。这直接违反 §11.2「XSY 是收件人姓名缩写，必须清晰可辨、被温柔呈现」。

**修复**：`world.add(lettersGroup)` → `scene.add(lettersGroup)`；`lettersGroup.lookAt(camera.position)` → `lettersGroup.rotation.set(0, 0, 0)`。位置 `(0, -3.15, 0)` 不变（原本就在旋转轴上），署名从此始终正面朝向相机，不再随树转。R10 彩蛋的 `rotation.z = k*0.05` 位于本行之后，仍正常生效。

**三重身份结论**
- **技术总监**：这是「父子变换耦合」的经典隐患 —— R5 加 `lookAt` 时只解决了朝向，没意识到父节点在自转。**修复成本 2 行，但暴露出「谁拥有署名」的归属问题**：树是节日主体可以转，落款是私人签名不该转，二者本就不该同属一个 Group。
- **顶级程序员**：`rotation.set(0,0,0)` 每帧执行，R10 彩蛋在其后写回 `rotation.z`，顺序已核对无覆盖；`scene` 下无父级旋转/缩放，字母不再变形；零新增全局量，无 TDZ。
- **设计总监**：署名从「跟着树晃的装饰」变回「稳稳落在画面下方的落款」，情绪语义正确了；这是本批最重要的一处修复，优先级高于任何新特效。

**全维度打分（1–5）**：功能 5 ｜ 效果 5 ｜ 场景 5 ｜ 特效 4 ｜ 美感 5 ｜ 舒适度 5 ｜ 性能 5 ｜ 稳定性 5 ｜ 可维护性 5 ｜ 可交付性 4 → 最低 4（T1 未解）。

**经验沉淀**：**「谁在转」比「朝哪看」更根本** —— 有旋转父节点时，子对象的 `lookAt` 不是稳定解；稳定的做法是把它移出旋转层级。以后新增任何独立 UI/署名/文字元素，先问「它该不该随主体动」。

**下轮方向**：R12 修复互动反馈可读性（涟漪过淡、绽放不可见）；随后 B 组场景叙事从 R13 顺延开始。

**知识/规则变更**：§11.2 补记「署名不得挂在自旋转组下」；无新增外部手法（内部实证驱动轮，§2 通道 B）。'''

NOTE_R12 = r'''**变更单 CHG-R12 · 插修轮：互动反馈可读性增强**
- 基线：`versions/round-11.html`；影响面：涟漪与绽放两层的粒子数 / alpha / 位移 / 环厚度，**仍是独立层，不改主树**
- 风险：峰值亮度与 `over%` 越界（Bloom threshold 0.30 可能把新亮点泛开）、环变大后抢戏；回滚点 `versions/round-11.html`
- 验证：`--double` 峰值门禁 + 空白处点击的定点视觉复检

**问题来源（视觉深检）**：`versions/round-07-peak.png` 峰值 `meanLuma` 仅从 5.30 → 5.32（+0.4%），`_diag_ripple.png` 空白处只看到一圈**规整的虚线圆**；`_diag_bloom.png` 双击后几乎看不出粒子上升。L1「光尘环」与 L3「全场唯一高潮」都未达设计意图 —— 上一轮过度保守，把「不夸张」做成了「看不见」。

**取证**：复用 D16 的「扩散环 + 衰减」与 §14.4 反灌水条款；无新增检索（精修轮，如实标注手法库复用，§14.3）。

**实现（6 处定点参数）**：
- 涟漪：粒子 180→320；环半径加 `(aSize-0.8)*0.18` 的径向抖动（复用已有 attribute 做抖动源，避免新增 attribute）—— 从「规整虚线圆」变成有厚度的光尘环；FRAG 系数 0.42→0.55（实际 alpha 上限约 0.495，仍 ≤ §3.4 的 0.55）
- 绽放：粒子 220→360；上升 `uBloom*(0.9+s*1.7)` → `(1.1+s*2.2)`；FRAG 系数 0.30→0.42（实际上限约 0.378）

**三重身份结论**
- **技术总监**：全部改动集中在两个独立材质的参数与构建循环，主树与后期栈零改动；用 `aSize` 复用做抖动源，避免为「一个视觉细节」新增 attribute/uniform，保持 §4「新增 uniform/attribute 必须同步」的工程约束不被触发。
- **顶级程序员**：已核对 alpha 理论上限均 < 0.55；粒子总数 +280（约 +2%），FPS 由复检确认；峰值 `over%` 由门禁实测兜底，不靠估算。
- **设计总监**：这次是「从看不见调到刚好看得见」，不是加亮爆发 —— 涟漪靠密度与厚度、绽放靠数量与位移，仍遵守 §13.1「震撼来自规模感而非亮度」。

**全维度打分（1–5）**：功能 5 ｜ 效果 5 ｜ 场景 5 ｜ 特效 5 ｜ 美感 5 ｜ 舒适度 5 ｜ 性能 5 ｜ 稳定性 5 ｜ 可维护性 5 ｜ 可交付性 4 → 最低 4（T1 未解）。

**经验沉淀**：**「克制」与「可见」是两条独立的线** —— R07 把 alpha 压到 0.42 却忘了粒子只有 180、半径零抖动，结果既克制又看不见。正确顺序是：先保证形态可读（密度/厚度/位移），再用 alpha 与包络去收敛强度；而不是反过来。

**下轮方向**：R13 起回到 B 组场景叙事（低透明星云底 / 偶发流星 / 环绕尘环）；R15 为下一个里程碑。

**知识/规则变更**：§5 手法库补「复用已有 attribute 做抖动源」；互动峰值双证据（§13.3）本轮再次验证有效。'''

plan = [
    {
        "round": 11,
        "check_args": ["--hold"],
        "patches": [
            ("    world.add(lettersGroup);",
             "    scene.add(lettersGroup);   // R11 署名脱离自转层级，始终正面"),
            ("    lettersGroup.lookAt(camera.position);",
             "    lettersGroup.rotation.set(0, 0, 0);   // R11 签名不随树转，落款稳稳落下"),
        ],
        "note": NOTE_R11,
    },
    {
        "round": 12,
        "check_args": ["--double"],
        "patches": [
            ("    const N = 180;", "    const N = 320;"),
            ("        float r = 0.16 + uRipple * 1.30;",
             "        float r = 0.16 + uRipple * 1.30 + (aSize - 0.8) * 0.18;   // R12 复用 aSize 做径向抖动"),
            ("        gl_FragColor = vec4(0.95, 0.70, 0.81, t.a * vA * 0.42);",
             "        gl_FragColor = vec4(0.95, 0.70, 0.81, t.a * vA * 0.55);"),
            ("    const N = 220;", "    const N = 360;"),
            ("        float rise = uBloom * (0.9 + s * 1.7);",
             "        float rise = uBloom * (1.1 + s * 2.2);"),
            ("        gl_FragColor = vec4(0.96, 0.76, 0.84, tex.a * vA * 0.30);",
             "        gl_FragColor = vec4(0.96, 0.76, 0.84, tex.a * vA * 0.42);"),
        ],
        "note": NOTE_R12,
    },
]

io.open(OUT, "w", encoding="utf-8").write(json.dumps(plan, ensure_ascii=False, indent=2))
print("OK", OUT.name, "rounds", [p["round"] for p in plan],
      "patches", sum(len(p["patches"]) for p in plan))
