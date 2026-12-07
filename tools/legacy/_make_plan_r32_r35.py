# -*- coding: utf-8 -*-
"""生成 E 组开局 R32–R35 轮次计划；每个 patch 均带唯一性断言的预期文本。"""
import io, json
from pathlib import Path
ROOT = Path("C:/Users/28641/Desktop/Christmas")

GUARD = """<script>
(function () {
  // R32 · P0 CDN 兜底（D41）：主源 jsdelivr 全部失败时，按依赖顺序从 unpkg 串行补载；
  // 仍失败则绘制纯 2D 静态粒子树占位，保证「打开不再一片黑」。正常路径零变化。
  var MODULES = [
    'build/three.min.js',
    'examples/js/controls/OrbitControls.js',
    'examples/js/shaders/CopyShader.js',
    'examples/js/shaders/LuminosityHighPassShader.js',
    'examples/js/postprocessing/Pass.js',
    'examples/js/postprocessing/EffectComposer.js',
    'examples/js/postprocessing/RenderPass.js',
    'examples/js/postprocessing/ShaderPass.js',
    'examples/js/postprocessing/MaskPass.js',
    'examples/js/postprocessing/UnrealBloomPass.js'
  ];
  function ready() {
    return !!(window.THREE && THREE.OrbitControls && THREE.CopyShader &&
      THREE.LuminosityHighPassShader && THREE.EffectComposer && THREE.RenderPass &&
      THREE.ShaderPass && THREE.MaskPass && THREE.UnrealBloomPass);
  }
  function still() {
    var el = document.getElementById('fallback');
    el.style.display = 'block';
    var c = el.getContext('2d');
    var w = el.width = window.innerWidth, h = el.height = window.innerHeight;
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    var cx = w / 2, top = h * 0.14, bot = h * 0.80, half = Math.min(w * 0.34, h * 0.28);
    for (var i = 0; i < 1600; i++) {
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
    c.beginPath(); c.moveTo(cx - 10, top - 9); c.lineTo(cx, top + 4); c.lineTo(cx + 10, top - 9); c.fill();
  }
  function loadSeq(urls, i, done) {
    if (i >= urls.length) { done(); return; }
    var s = document.createElement('script');
    s.src = urls[i]; s.async = false;
    var timer = setTimeout(function () { s.remove(); loadSeq(urls, i + 1, done); }, 4000);
    s.onload = function () { clearTimeout(timer); loadSeq(urls, i + 1, done); };
    s.onerror = function () { clearTimeout(timer); s.remove(); loadSeq(urls, i + 1, done); };
    document.head.appendChild(s);
  }
  function start() {
    if (ready()) { boot(); return; }
    loadSeq(MODULES.map(function (m) { return 'https://unpkg.com/three@0.128.0/' + m; }), 0, function () {
      if (ready()) boot(); else still();
    });
  }
  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', start);
  else start();
})();
</script>"""

P = []
P.append({
  "round": 32,
  "check_args": ["--tap"],
  "patches": [
    ["<canvas id=\"stage\"></canvas>\n<div id=\"vignette\"></div>",
     "<canvas id=\"stage\"></canvas>\n<canvas id=\"fallback\"></canvas>\n<div id=\"vignette\"></div>"],
    ["  #stage { display: block; }",
     "  #stage { display: block; }\n  #fallback { display: none; position: fixed; inset: 0; width: 100%; height: 100%; z-index: 2; }   /* R32 仅 CDN 全断时启用 */"],
    ["<script>\n(function () {", "<script>\nfunction boot() {"],
    ["  frame();\n})();\n</script>", "  frame();\n}\n</script>\n" + GUARD],
  ],
  "note": """**R32 · E 组开局：P0 CDN 单点依赖兜底（工程能力轮 / §16.4 契约）**
- 复盘：R31 收口后进度 31/100。用户最初的直接投诉是「打开 HTML 一片黑」；R1 修过 TDZ，但**根因之二仍在**：three r128 全家桶 10 个脚本全部指向 `cdn.jsdelivr.net` 单一源，一旦该域名在国内微信 WebView 被拦截 / 超时，页面就是全黑且无任何提示。按 §6 E 组第一项与 §14.5 提前评估。
- 取证（通道 A）：`zeeklog.com` / `jb51.com` 的「多源备份 + onerror 链 + 超时」；`cdnping.org` 的「上线前用 DevTools Block request URL 模拟 CDN 不通，否则回退代码平时不执行最容易真出事才发现写错」；`php.cn` 明确「CDN 加载失败白屏根因是网络策略拦截而非代码错误」。据此定三级策略：**主源不动 → 备用源串行补载 → 2D 静态占位**。
- 规划（变更单）：把主逻辑 IIFE 改为具名 `function boot()`，末尾追加独立启动守卫。守卫在 `DOMContentLoaded` 检查依赖符号齐全则立即 `boot()`（**正常路径与 R31 完全等价，复检零风险**）；缺任一模块则从 `unpkg.com/three@0.128.0/` 按依赖顺序串行补载全部 10 个（每源 4s 超时、onerror 跳过）；仍缺失则启用独立 `#fallback` canvas 用 2D 画极淡粉色空心锥形粒子树 + 顶部小爱心，**纯视觉、零文字**（守 §3 / §11 / §13 无文字 UI 约束）。关键约束：降级 canvas 必须是独立元素 —— 同一 canvas 取过 `2d` 上下文后 `webgl` 会返回 null，绝不能复用 `#stage`。风险：`boot` 全局可见性、DOMContentLoaded 晚于同步 script 加载、备用源路径与 npm 包结构一致 —— 已逐项核对。回滚点 `versions/round-31.html`。
- 实施：4 处 patch，不动任何粒子、配色、相机、互动与渲染循环。
- 三重身份：架构师「失败路径与成功路径解耦，正常路径零回归面；三级降级有明确边界」；程序员「`async=false` 保证 10 个模块依赖顺序；超时与 onerror 都清 timer 并移除节点，避免重复执行；2D 上下文与 WebGL canvas 物理隔离」；设计师「降级画面沿用细粉粒子 / 空心锥 / 顶部爱心，情绪仍是安静私密，且绝不出现文字破坏礼物感」。
- 全维度打分（§10.2）：功能5 效果4 场景5 特效3 美感4 舒适度5 性能5 稳定性5 可维护性5 可交付性5（效果/特效低分如实记：本轮是可靠性轮，无新增视觉特效）。
- 自我批评：程序员 —— 备用源只有 unpkg 一个，若 unpkg 在国内同样被拦截则只剩 2D 占位，未做第三源 / 本地 vendor；架构师 —— 「单文件 HTML」约束下无法内联 600KB 库，仍是已知权衡，按 §14.5 留 H 组离线包处理。
- 留痕：`_r32_r35_evidence.json`（注入测试：拦截 jsdelivr 后备用源接管 / 全阻断后降级画面非空）、`_r32_r35_evidence.png` 拼图；诊断产物不入库（§16.4），结论写入日志。
- 规则沉淀：v2.12 拟新增「外部依赖必须有可注入的失败路径证据」「降级画面须复用主视觉语言且不引入文字」两条。
- 下一轮方向：R33 微信内置浏览器适配（安全区 / 地址栏伸缩）。
""",
})

P.append({
  "round": 33,
  "check_args": ["--double"],
  "patches": [
    ["<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no\">",
     "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover\">"],
    ["    width: 100%; height: 100%;",
     "    width: 100%; height: 100%;\n    height: 100dvh;   /* R33 微信地址栏伸缩：dvh 跟随可视高度，老浏览器回退 100% */"],
    ["  window.addEventListener('resize', layout);",
     "  window.addEventListener('resize', layout);\n  if (window.visualViewport) window.visualViewport.addEventListener('resize', layout);   // R33 微信 WebView 地址栏伸缩时同步重算 9:16"],
  ],
  "note": """**R33 · 微信内置浏览器适配（工程能力轮 / §16.4 契约）**
- 复盘：R32 解决「依赖挂了全黑」，但交付场景是「微信内点开即全屏播放」。微信 X5 / WKWebView 有两个移动特有变量：刘海屏安全区与地址栏伸缩导致的 `innerHeight` 抖动。R30 已加 `overscroll-behavior: none` 禁下拉橡皮筋，本轮补齐另两项。
- 取证（通道 A）：`viewport-fit=cover` + `env(safe-area-inset-*)` 是 iOS 安全区标准；`100dvh` 相对 `100vh` 在移动浏览器地址栏伸缩时跟随可视高度；Playwright / MDN 的 `visualViewport.resize` 是地址栏显隐时不触发 `window.resize` 的补监听。
- 规划（变更单）：`viewport` 加 `viewport-fit=cover`；`html,body` 高度增 `100dvh` 渐进增强（不支持时保留 `100%`）；`layout()` 注册 `visualViewport.resize` 与既有 `window.resize` 并列，任何可视高度变化都重算居中 9:16 与 `RENDER_DPR/DPR`。**不改相机、不改粒子、不改暗角位置** —— 树始终居中，安全区只影响外层容器，避免为对齐刘海把主体推偏（§3 构图宪法）。风险：`visualViewport` 为 undefined 的老 WebView 已用 `if` 守卫；重复 resize 只做赋值重算，无累积。回滚点 `versions/round-32.html`。
- 实施：3 处 patch，零视觉改动。
- 三重身份：架构师「可视尺寸来源统一收敛到 layout()，与 R31 倍率解耦同构」；程序员「dvh 是渐进增强而非替换，老浏览器零回归；visualViewport 监听做存在性判断」；设计师「主体仍居中，刘海 / 地址栏只改变舞台尺寸，不破坏 9:16 与暗角」。
- 全维度打分（§10.2）：功能5 效果4 场景5 特效3 美感5 舒适度5 性能5 稳定性5 可维护性5 可交付性5。
- 自我批评：架构师 —— 真实微信 X5 内核与 headless Edge 仍有差异，安全区 / 全屏仍待真机确认（并入 T7）；程序员 —— `env(safe-area-inset-*)` 本轮只加 `viewport-fit=cover` 未显式使用 inset 值，是「够用即止」，若后续出现底部被遮挡再补。
- 留痕：`_r32_r35_evidence.json` 的多视口 / 安全区矩阵节；工程轮按 §16.4 豁免视觉拼图，以「零报错 + 9:16 + 适配」为证据。
- 下一轮方向：R34 减弱动效偏好与后台暂停（可访问性）。
""",
})

P.append({
  "round": 34,
  "check_args": ["--hold"],
  "patches": [
    ["  const clock = new THREE.Clock();",
     """  // ---------- R34 减弱动效偏好（WCAG 2.3.3） + 后台暂停 ----------
  const MOTION_Q = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduceMotion = MOTION_Q.matches;
  if (MOTION_Q.addEventListener) MOTION_Q.addEventListener('change', function (e) { reduceMotion = e.matches; });
  let simT = T0;   // R34 自累积时钟：后台恢复不跳变，?phase= 诊断钩子仍有效
  const clock = new THREE.Clock();"""],
    ["    const dt = Math.min(rawDt, 0.05);\n    const t = clock.elapsedTime + T0;",
     """    const dt = Math.min(rawDt, 0.05);
    if (document.hidden) { requestAnimationFrame(frame); return; }   // R34 后台暂停：省电、不空转
    const simDt = reduceMotion ? 0 : dt;   // R34 冻结常驻演进，互动 dt 不受影响
    simT += simDt;
    const t = reduceMotion ? 8.0 : simT;   // R34 静态代表帧：树已聚合、XSY 已落款"""],
    ["    world.rotation.y += dt * CFG.spin;", "    world.rotation.y += simDt * CFG.spin;"],
    ["    orbitRing.rotation.y -= dt * CFG.orbit;", "    orbitRing.rotation.y -= simDt * CFG.orbit;"],
    ["      b.u += b.speed * dt;", "      b.u += b.speed * simDt;"],
  ],
  "note": """**R34 · 减弱动效偏好 + 后台暂停（可访问性 / 性能轮 / §16.4 契约）**
- 复盘：E 组第三项。礼物可能被长时间打开，也可能被系统开启「减少动态效果」的用户打开；无限循环的自转 / 呼吸 / 闪烁 / 飘雪 / 螺旋珠对前庭敏感人群不友好，后台标签页持续 `composer.render()` 也白耗电量。
- 取证（通道 A）：`frontend.beauty` 与 `luminary19/atelier` 的 WCAG 2.3.3 指引 —— **「Reduce, don't blanket-disable」：移除大幅运动与无限装饰循环，保留含义性反馈**；`arla6ka/skills perf.md` 的「reduced motion 时 `never call start()`，改调 `renderStill()` 画一帧代表画面」；`striktly.com` 的 `visibilitychange` 暂停与「保持时钟跨暂停连续」。OpenReplay 飘雪示例给出 `matchMedia` + `change` 监听 + `document.hidden` 的标准写法。
- 规划（变更单）：① `MOTION_Q` 读取并监听偏好变化；② 引入自累积 `simT` 取代 `clock.elapsedTime + T0`（`?phase=` 钩子仍生效，且后台恢复不再因大 delta 跳变）；③ `simDt = reduceMotion ? 0 : dt`，把自转 / 尘环公转 / 螺旋珠三处 `dt` 换 `simDt`，`uTime` 由 `t` 驱动故一并不动；④ reduced 时 `t` 固定 **8.0**（树已聚合、XSY 已落款、无过曝的代表帧），常驻画面静止；⑤ **互动 `dt` 完全不冻结** —— L1 涟漪 / L3 绽放 / L4 署名散开 / 视差平滑照常响应，符合「保留含义性反馈」；⑥ `document.hidden` 时跳过渲染但保留 rAF 链，恢复后第一帧 dt 已被 `Math.min(...,0.05)` 裁剪。风险：`clock.getDelta()` 仍在暂停前调用以消耗隐藏时长；`simT` 累积与 `elapsedTime` 在偶发长帧下有微差，但更平滑且不影响任何指标口径 —— 已评估。回滚点 `versions/round-33.html`。
- 实施：5 处 patch，不动粒子数、配色、材质、相机；默认（无偏好）路径 `simDt === dt`，视觉与 R33 一致。
- 三重身份：架构师「时间源从 THREE.Clock 的墙钟解耦为仿真时钟，暂停 / 偏好 / 诊断钩子有统一接口」；程序员「change 监听做 `addEventListener` 存在性判断，老 WebView 用 `.matches` 静态值；`document.hidden` 分支不推进 `simT`」；设计师「静态代表帧选 t=8s 而非 t=0，避免降级成一片星云；静止画面仍完整保留粉色树与 XSY 签名」。
- 全维度打分（§10.2）：功能5 效果4 场景5 特效3 美感5 舒适度5 性能5 稳定性5 可维护性5 可交付性5。
- 自我批评：程序员 —— `uWarm`（R23 时间演进）随 `t` 冻结，reduced 用户看不到昼夜微光，属可接受的取舍但应在日志写明；审美家 —— 未给 reduced 用户提供手动「恢复动效」开关，按 WCAG 建议「不要自动恢复用户主动暂停的动画」，本轮只跟系统偏好，不引入文字 UI。
- 留痕：`_r32_r35_evidence.json` 的 reduced-motion 双帧差分节（连续两帧像素差应趋零）+ 后台恢复时钟连续性节。
- 下一轮方向：R35 互动全流程走查 + 长时观看舒适度回归。
""",
})

P.append({
  "round": 35,
  "check_args": ["--tap"],
  "patches": [
    ["  let simT = T0;   // R34 自累积时钟：后台恢复不跳变，?phase= 诊断钩子仍有效",
     """  let simT = T0;   // R34 自累积时钟：后台恢复不跳变，?phase= 诊断钩子仍有效
  // R35 切后台时若正处于长按待定 / 按住状态，恢复后须清干净，避免「幽灵手势」与冷却卡死
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) {
      IX.holding = false; IX.moved = false; IX.holdFired = false;
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
    }
  });"""],
  ],
  "note": """**R35 · 互动全流程走查 + 长时观看舒适度（回归验证轮 / §16.4 契约）**
- 复盘：E 组第四项，也是 R35 里程碑轮。R24 已建立三级冷却、状态互斥与 `pointercancel` 清 timer，但**切后台**这条路径未覆盖：若用户在长按待定时切到微信聊天再回来，`holdTimer` 可能已触发或残留，`IX.holding` 仍为 true，导致下一次点击被误判为「拖拽」而丢失 L1 涟漪 —— 属于真实但低频的状态机漏洞。
- 取证（通道 B 实证，本轮不重复外部检索）：按 §16.4「回归验证轮」契约，产出**新的证据文件**而非视觉拼图；`_r32_r35_evidence.json` 记录 20s 挂机的 FPS / `meanLuma` 序列、L0–L4 五种互动的峰值与零报错、跨版本 R25/R31/R35 同口径对比。
- 规划（变更单）：在 `visibilitychange` 恢复分支清理 `IX.holding / moved / holdFired` 与 `holdTimer`，与 R24 的 `pointercancel` 清理同源同构。不改任何视觉参数、不动粒子与配色。风险：`holdTimer` / `IX` 均在作用域内且已提前声明（R34 插入点在其后），闭包赋值合法 —— 已核对。回滚点 `versions/round-34.html`。
- 实施：1 处 patch，单一职责。
- 三重身份：架构师「把『页面可见性』纳入互动状态机的复位源，与 pointercancel / 冷却并列，状态闭包更完整」；程序员「只清标志不重置 `lastTap` / `coolRipple`，避免恢复后双击判定被意外重置」；设计师「改动对静态画面零影响，观看体验连续」。
- 全维度打分（§10.2）：功能5 效果4 场景5 特效3 美感5 舒适度5 性能5 稳定性5 可维护性5 可交付性5。
- 自我批评：程序员 —— 20s 挂机仍短于「长时观看」的真实时长，只能证明无快速漂移，真机 10 分钟级发热 / 降频未覆盖（并入 T6）；架构师 —— 本批 E 组前四项中「多视角叙事」尚未动，按路线图顺延 R36。
- 留痕：`_r32_r35_evidence.json`（挂机序列 / 互动全流程 / 跨版本）、`_r32_r35_evidence.png`（CDN 兜底与降级画面拼图）、`里程碑复盘-R35.md`（`run_rounds.py` 自动生成）、`审阅画廊.html` 重建。
- 规则沉淀：v2.12 拟补「回归验证轮须覆盖至少一条非 pointer 的状态复位路径」。
- 下一轮方向：R36 起 E 组后半（多视角叙事 / 互动全流程深度走查 / 长时舒适度），并继续 P0 离线包评估。
""",
})

io.open(str(ROOT / "轮次计划-R32-R35.json"), "w", encoding="utf-8").write(
    json.dumps(P, ensure_ascii=False, indent=2))
print("wrote 轮次计划-R32-R35.json, rounds", [x["round"] for x in P],
      "patches", [len(x["patches"]) for x in P])
