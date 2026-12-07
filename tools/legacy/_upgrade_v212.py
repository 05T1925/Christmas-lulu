# -*- coding: utf-8 -*-
"""v2.12 规则/知识台账升级：E 组前半（R32–R36）收口。"""
import io, json
from pathlib import Path
ROOT = Path("C:/Users/28641/Desktop/Christmas")


def read(n):
    return io.open(str(ROOT / n), encoding="utf-8").read()


def write(n, s):
    io.open(str(ROOT / n), "w", encoding="utf-8").write(s)


def append(n, s):
    with io.open(str(ROOT / n), "a", encoding="utf-8") as f:
        f.write(s)


# ---------------- RULES.md ----------------
s = read("RULES.md")
assert s.count("> 当前版本：**v2.11**") == 1
s = s.replace("> 当前版本：**v2.11**", "> 当前版本：**v2.12**", 1)

SEC2 = """- **外部依赖失败路径证据契约（v2.12 / R32、R36 教训）**：凡依赖外部 CDN，必须产出**可注入的失败路径证据**（拦截主源、全阻断两种），且降级画面不得只用 `not_black` 布尔量验收，须设**可辨亮度区间**（本项目 1.5–4，主画面舒适区 4–12）。R32 首版全阻断 `meanLuma 0.196` 虽 `not_black=true` 仍近乎全黑 → R36 插修轮提亮到 1.749（9×）。注入测试里「资源加载失败」的 `console.error` 属预期，**只以 `pageerror` 判失败**。
- **默认路径等价性以同版本帧间噪声为锚点（v2.12 / R34 教训）**：声称「默认路径零视觉差异」的时间源 / 状态机改动，跨版本像素 MAE 必须与**同版本连续两帧的 MAE 基线**比较；若同量级，判相位 / 环境漂移，不回滚、不开插修轮。R34 `default_path_equivalence.pixel_mae 6.2232` vs `reduced_motion.no_preference.frame_diff_mae 5.4254`（比值 1.15），跨版本 `meanLuma 6.23–7.54` 亦在同一波动带 → 证伪为漂移。

"""
anchor = "**v1.1 变更理由**："
assert s.count(anchor) == 1
s = s.replace(anchor, SEC2 + anchor, 1)

SEC4_OLD = "- **渲染分辨率倍率与粒子点尺寸倍率解耦（v2.11 / R31）**"
i = s.index(SEC4_OLD)
j = s.index("\n", i)
SEC4_ADD = ("\n- **降级 canvas 与 WebGL canvas 必须物理隔离（v2.12 / R32）**：同一 canvas 取过 `2d` 上下文后 "
            "`getContext('webgl')` 返回 null，2D 占位须用独立元素且默认 `display:none`。主逻辑 IIFE 若改为具名 "
            "`boot()`，启动守卫必须在 `DOMContentLoaded` 后检查全部依赖符号再调用，保证正常路径零回归面。")
s = s[:j] + SEC4_ADD + s[j:]

SEC5_OLD = "| 同环境复测「旧稳定版锚点」证伪跨批次 FPS 漂移，比只复测新版本更抗环境噪声 | R26–R30 + D39 | ✅ 已用 |\n"
SEC5_NEW = SEC5_OLD + """| 外部依赖三级降级：主源不动 → 备用源按依赖顺序串行补载（`async=false` + 超时 + onerror 清 timer）→ 2D 静态占位 | R32 + D41 | ✅ 已用 |
| 2D 降级画面用整数像素坐标 + ≥2px 点尺寸；浮点亚像素会被抗锯齿吃掉亮度 | R36 | ✅ 已用 |
| 降级画面复用主视觉语言（细粉粒子 / 空心锥 / 螺旋 / 爱心 / 裙摆），零文字 | R32 / R36 | ✅ 已用 |
| reduced motion 用 `simDt` 冻结常驻演进、`dt` 保留互动反馈，`t` 固定代表帧相位（8.0s） | R34 + D42 | ✅ 已用 |
| 自累积 `simT` 取代 `clock.elapsedTime`：后台恢复不跳变且保留 `?phase=` 诊断钩子 | R34 | ✅ 已用 |
| 等价性判废用「同版本连续两帧噪声」作锚点，而非仅看跨版本 MAE | R34 / R36 + §2 v2.12 | ✅ 已用 |
"""
assert s.count(SEC5_OLD) == 1
s = s.replace(SEC5_OLD, SEC5_NEW, 1)

SEC6_OLD = "> 路线图是**方向不是军令状**"
SEC6_NEW = """> **E 组前半收口（v2.12）**：R32–R35 完成 P0 CDN 兜底 / 微信内置浏览器适配 / 减弱动效偏好与后台暂停 / 互动全流程与 20s 长时舒适度回归；**R36 为证据驱动的插修轮**（修复 2D 降级画面近乎全黑）。E 组实际已占 R32–R36 共 5 轮，剩余「多视角叙事 / 深度走查 / 真机级长时舒适度」顺延至 **R37 起**，总轮数 100 不变。**P0 主源单点风险已在 R32 缓解**（unpkg 备用 + 2D 占位），H 组「离线包」仍保留。

""" + SEC6_OLD
assert s.count(SEC6_OLD) == 1
s = s.replace(SEC6_OLD, SEC6_NEW, 1)

SEC7_ROW = """| v2.12 | R32–R36 完成 E 组前半与插修轮；三处方法论教训：① 外部依赖须有可注入失败路径且降级画面设可辨亮度区间（R32 首版 0.196 近乎全黑 → R36 修复到 1.749）；② 声称零视觉差异的改动须以同版本帧间噪声为锚点证伪（R34 MAE 6.22 vs 5.43）；③ 降级 2D canvas 与 WebGL canvas 必须物理隔离 | §2 +2 条（依赖失败路径证据契约 / 同版本帧间噪声锚点）；§4 +1 条（canvas 隔离与启动守卫）；§5 手法库 +6 条；§6 记 E 组前半收口与 R37 顺延；§7 记版本；`参考资料.md` 登记 D41–D44；`里程碑复盘-R35.md` 补 R36 与 P0 状态更正；`回滚手册.md` 补 r35/r36 |
"""
SEC7_ANCHOR = "\n\n---\n\n## 8. 中断恢复协议"
assert s.count(SEC7_ANCHOR) == 1
s = s.replace(SEC7_ANCHOR, "\n" + SEC7_ROW + SEC7_ANCHOR, 1)
write("RULES.md", s)
print("RULES.md -> v2.12")

# ---------------- 参考资料.md ----------------
r = read("参考资料.md")
D_ROWS = """| D41 | 前端工程文档 | zeeklog《前端 JS 加载失败处理方案:重试与多源备份策略》、jb51《前端引入的 JS 加载失败原因分析与解决方案》、cdnping《CDN 加载失败回退本地怎么写》、php.cn《HTML 中使用 CDN 引入第三方库》 | 多源备份列表依次尝试；`onerror` 链 + 短超时（2–3 次足够）；不能处理挂起时须自己加超时；**上线前用 DevTools「Block request URL」模拟 CDN 不通**，否则回退代码平时不执行、真出事才发现写错；加载失败白屏根因是网络策略拦截而非代码错误；`document.write` 在现代浏览器禁用 | 已用（R32 三级降级 + `page.route` 注入测试） | R32 |
| D42 | 可访问性 / 性能规范 | frontend.beauty《Reduced Motion Preferences》、luminary19/atelier《WCAG 2.2 AA》、arla6ka/skills `perf.md`、striktly《Performance and accessibility》、OpenReplay《添加简单的飘雪效果》 | WCAG 2.3.3：**Reduce, don't blanket-disable** —— 移除大幅运动与无限装饰循环，**保留含义性反馈**；reduced 时 `never call start()`，改调 `renderStill()` 画一帧代表画面；`matchMedia` + `change` 监听动态响应；`visibilitychange` / `document.hidden` 暂停并保持时钟跨暂停连续；不要自动恢复用户主动暂停的动画 | 已用（R34 `simDt` / `simT` / `t=8.0` 代表帧 + 后台暂停） | R34 |
| D43 | 移动端 WebView 适配 | iOS `viewport-fit=cover` + `env(safe-area-inset-*)` 规范、MDN `100dvh`、MDN `VisualViewport.resize` | 刘海屏须 `viewport-fit=cover`；`100dvh` 跟随地址栏伸缩的可视高度（老浏览器回退 `100%`/`100vh`）；地址栏显隐可能不触发 `window.resize`，须补 `visualViewport.resize` 监听 | 已用（R33 三处 patch） | R33 |
| D44 | 内部实证 | `_r32_r35_evidence.json` / `_r36_fallback.json` / `_r36_fallback.png` | 「非黑」不等于「可辨」：全阻断 `meanLuma 0.194` 肉眼近乎全黑；整数像素 + 2px + 密粒子 + 螺旋光带提升至 1.749（9×）落入 1.5–4 可辨且克制区间。同版本连续两帧 MAE 5.43 可作跨版本 MAE 6.22 的噪声锚点 | 已用（R36 插修轮 + R34 等价性证伪） | R34 / R36 |
"""
D_ANCHOR = "\n## 源码级深读记录"
assert r.count(D_ANCHOR) == 1
r = r.replace(D_ANCHOR, "\n" + D_ROWS + D_ANCHOR, 1)
write("参考资料.md", r)
print("参考资料.md -> D41-D44")

# ---------------- 迭代日志.md ----------------
LOG = """

---

## 治理复盘 · v2.12 规则自迭代（R32–R36 批次收尾）

**本批把进度从 31/100 推到 36/100；主线首次从「让画面更美」转向「让礼物在任何情况下都打得开、看得久、看得舒服」。**

1. **P0 可靠性落地（R32）**：three r128 全家桶 10 个脚本原全部指向 `cdn.jsdelivr.net` 单一源。把主逻辑 IIFE 改为具名 `boot()`，末尾加启动守卫：依赖齐全则立即启动（正常路径零回归面），缺任一模块则从 `unpkg.com` 按依赖顺序串行补载，仍失败则启用**独立** `#fallback` canvas 画 2D 静态粉色粒子树。注入证据 `cdn_primary_blocked`：拦截 jsdelivr 后 `three_loaded=true` / `fallback=none` / `pageerrors=[]` / `meanLuma 7.878` → 备用源接管成功；`console.error` 的资源失败属预期，只以 `pageerror` 判失败。
2. **「改了但看不见」再次被拦下（R36 插修轮）**：`cdn_all_blocked` 首版虽 `not_black=true`，**`meanLuma 仅 0.194`**，纯黑底上肉眼近乎全黑 —— 等于没解决用户最初「打开一片黑」的投诉。按 §16.4 判废并开 R36：粒子 1600→4200、1.3px→2px 整数坐标、alpha 0.08–0.24→0.22–0.48，新增 5 圈螺旋光带 / 顶部爱心 / 地面星尘。`_r36_fallback.json` 复测 **0.194 → 1.749（9.02×）**，落入预设可辨且克制区间 1.5–4，`_r36_fallback.png` 视觉确认螺旋 / 爱心 / 裙摆一眼可辨、不过亮、零文字。
3. **默认路径等价性证伪（R34 不改）**：R34 把 `clock.elapsedTime + T0` 换成自累积 `simT`，`default_path_equivalence.pixel_mae 6.2232` 看似有视觉差异。但同文件 `reduced_motion.no_preference.frame_diff_mae 5.4254` 是**同版本连续两帧的噪声基线**，两者比值仅 1.15；跨版本 `meanLuma 6.23–7.54` 亦在同一波动带 → 判相位 / 环境漂移，非视觉退化，**不回滚、不开第二轮插修**。

**其余四轮**：R33 微信适配（`viewport-fit=cover` + `100dvh` + `visualViewport.resize`）；R34 减弱动效（`simDt` 冻结常驻演进、`dt` 保留 L1/L3/L4 互动、`t=8.0` 静态代表帧、`simT` 防后台跳变），证据 `freeze_ratio 0.0`、reduce 帧差 `0.0` vs no-preference `5.43`；R35 互动状态机补 `visibilitychange` 复位 + L0–L4 全流程走查 + 20s 挂机（`luma_drift 0.982` / `fps_min 137` / 零报错）。

**规则变更（v2.12）**：§2 +2 条（外部依赖失败路径证据契约且降级画面设可辨亮度区间 / 默认路径等价性以同版本帧间噪声为锚点）；§4 +1 条（降级 canvas 与 WebGL canvas 物理隔离、启动守卫约束）；§5 手法库 +6 条；§6 记 E 组前半收口与 R37 顺延；§7 记 v2.12。

**取证沉淀**：D41（CDN 多源兜底与 Block-request 注入验证）、D42（WCAG 2.3.3 / renderStill / visibilitychange）、D43（微信 WebView 安全区与 dvh）、D44（「非黑≠可辨」亮度门禁 + 帧间噪声锚点）入 `参考资料.md`。

**专项证据**：`_r32_r35_evidence.json` / `.png`（6 节）、`_r36_fallback.json` / `.png`、`里程碑复盘-R35.md`（`run_rounds.py` 自动生成 + 本补记）、`审阅画廊.html`（48 张快照 / 48 行指标）。全部 `errors=[]`；R32–R36 主线 `FPS 125/149/159/159/148`、`meanLuma 7.03–8.20`、`over% 0.060–0.110` 全程达标。诊断产物按 §16.4 不入库。

**技术债更新**：P0 单点风险已由 R32 缓解，H 组「离线包」仍保留；沿用 T6（高分屏 FPS 贴近门禁）/ T7（微信真机观感）；新增 **T8**「降级 2D 画面偏螺旋线性、锥体填充感弱于主画面」、**T9**「真实微信 X5 内核与 10 分钟级长时发热 / 降频未覆盖」。

**进度**：主线 **36/100**（`r30` / `r31` / `r35` / `r36` tag）；下一批 R37 起 E 组剩余主题。
"""
append("迭代日志.md", LOG)
print("迭代日志.md -> 治理复盘")

# ---------------- 里程碑复盘-R35.md ----------------
MS = """

---

## R36 插修轮与 P0 状态更正（v2.12 补记）

> 本文件由 `run_rounds.py` 在 R35 当时自动生成；以下为批次后注入测试发现的问题与修复，结论以 `迭代日志.md` 治理复盘为准。
- **更正**：自动生成的「P0 仍为 CDN 单点依赖，按 §14.5 在 E 组处理」已过时 —— **R32 已落地三级兜底**（主源 jsdelivr / 备用 unpkg 串行补载 / 独立 2D 占位），单点风险缓解；H 组「离线包」仍保留。
- **发现**：`_r32_r35_evidence.json` 全阻断节 `meanLuma 0.194`，虽 `fallback=block`、零 `pageerror`、`not_black=true`，肉眼仍近乎全黑 → 按 §16.4「改了但看不见」判废，开 **R36 插修轮**。
- **修复**：`still()` 绘制改为 4200 点 / 2px 整数坐标 / alpha 0.22–0.48 + 5 圈螺旋光带 + 更亮爱心 + 地面星尘；3D 正常路径不执行该函数，零回归面。
- **复验**：`_r36_fallback.json` — 全阻断 `meanLuma 0.194 → 1.749`（9.02×），落入目标区间 1.5–4、零 `pageerror`；`_r36_fallback.png` 视觉确认树形 / 螺旋 / 爱心 / 裙摆可辨、不过亮、零文字。
- **等价性证伪**：R34 `pixel_mae 6.2232` vs 同版本帧间噪声 `5.4254`（比值 1.15）→ 判相位 / 环境漂移，非视觉退化，不回滚。
- **R36 主线复检**：`fps 148` / `meanLuma 7.64` / `over% 0.084` / `errors []` / 互动峰值 `over% 0.074`。
"""
append("里程碑复盘-R35.md", MS)
print("里程碑复盘-R35.md -> R36 补记")

# ---------------- 回滚手册.md ----------------
RB = """

---

## R32–R36 新增回滚点（v2.12）

- git tag `r35`：E 组前半收口版（**插修轮之前**，2D 降级画面仍近乎全黑）。
- git tag `r36`：R36 插修轮后的当前主线（**推荐基线**：CDN 全断时降级画面已可辨）。
- 文件级：`versions/round-32.html` … `versions/round-36.html`。
- 若需复现 R32 首版降级缺陷用于取证：`cp versions/round-35.html pink-particle-tree-3d.html` 后拦截全部外部 CDN（见 `_check_r36_fallback.py`）。
- 回滚后仍须按 §16.3 跑 `python _check.py <轮次> 6000` 复检并追加「回滚轮」日志。
"""
append("回滚手册.md", RB)
print("回滚手册.md -> r35/r36")

# ---------------- 证据 JSON：补记等价性证伪 ----------------
ev = json.loads(read("_r32_r35_evidence.json"))
ev["falsification"] = {
    "r34_default_path": {
        "cross_version_mae": ev["default_path_equivalence"]["pixel_mae"],
        "same_version_frame_noise_mae": ev["reduced_motion"]["no_preference"]["frame_diff_mae"],
        "ratio": round(ev["default_path_equivalence"]["pixel_mae"] /
                       ev["reduced_motion"]["no_preference"]["frame_diff_mae"], 3),
        "cross_version_meanLuma_range": [6.23, 7.54],
        "verdict": "相位 / 环境漂移，非视觉退化；按 v2.12「同版本帧间噪声锚点」证伪，不回滚 R34",
    },
    "r32_fallback_visibility": {
        "first_meanLuma": 0.194,
        "fixed_meanLuma": 1.749,
        "ratio": 9.02,
        "verdict": "首版「非黑但不可辨」判废，R36 插修轮修复并落入 1.5–4 可辨区间",
    },
}
write("_r32_r35_evidence.json", json.dumps(ev, ensure_ascii=False, indent=2))
print("_r32_r35_evidence.json -> falsification")
