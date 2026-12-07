# -*- coding: utf-8 -*-
"""生成 R37 单轮计划：把 XSY 从 Arial Black 位图填充字改为程序化手写连笔签名。

old 段直接从主文件按起止标记切片，保证与磁盘内容逐字一致、且唯一。
"""
import io, json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = "pink-particle-tree-3d.html"
OUT = "轮次计划-R37.json"

START = "  // 6) XSY：细颗粒、柔粉白、低亮度"
END_MARK = "    scene.add(lettersGroup);   // R11 署名脱离自转层级，始终正面\n  })();"

NEW = """  // 6) XSY：手写连笔签名（R37）
  //    废弃 Arial Black 900 + fillText 位图填充采样（D48 反例：方正实体、无笔锋、不耐看）。
  //    借鉴 D45 Leon Sans 笔画坐标 / 书写顺序、D46 signature_pad 可变笔锋：
  //    用三次贝塞尔定义 monoline cursive「XSY」→ 折线弧长均匀重采样 → 法向铺细粒子，
  //    带起粗收细笔锋、暖粉→香槟流光、约 9° 右倾、收尾花饰；零外部字体依赖（守 P0）。
  let lettersGroup, letterMat;   // R5 署名独立材质，独立入场节奏
  (function buildLetters() {
    // 每条笔画 [p0, p1, p2, p3, w0, w1]：w 为起/收半宽（世界单位），实现起粗收细
    const STROKES = [
      // X：引入牵丝 / 撇 / 捺（收笔出锋向右上）
      [[-1.34,-0.28],[-1.30,-0.04],[-1.27, 0.16],[-1.20, 0.32], 0.006, 0.014],
      [[-1.20, 0.32],[-0.98, 0.10],[-0.72,-0.13],[-0.48,-0.33], 0.020, 0.010],
      [[-1.20,-0.28],[-0.98,-0.08],[-0.70, 0.13],[-0.45, 0.33], 0.020, 0.010],
      [[-0.45, 0.33],[-0.41, 0.20],[-0.40, 0.30],[-0.33, 0.30], 0.010, 0.012],
      // S：上弧 / 中折 / 下弧 / 收笔上挑接 Y
      [[-0.33, 0.30],[-0.18, 0.46],[ 0.12, 0.46],[ 0.25, 0.27], 0.014, 0.016],
      [[ 0.25, 0.27],[ 0.21, 0.10],[-0.20, 0.13],[-0.25,-0.02], 0.016, 0.014],
      [[-0.25,-0.02],[-0.29,-0.22],[ 0.06,-0.44],[ 0.29,-0.31], 0.014, 0.013],
      [[ 0.29,-0.31],[ 0.35,-0.16],[ 0.35, 0.15],[ 0.40, 0.29], 0.013, 0.011],
      // Y：左臂 / 右臂 / 竖尾带左勾
      [[ 0.40, 0.29],[ 0.54, 0.19],[ 0.67, 0.05],[ 0.76,-0.04], 0.014, 0.020],
      [[ 1.11, 0.33],[ 0.99, 0.19],[ 0.86, 0.05],[ 0.76,-0.04], 0.013, 0.020],
      [[ 0.76,-0.04],[ 0.74,-0.22],[ 0.69,-0.40],[ 0.51,-0.42], 0.020, 0.008],
      // 收尾花饰：底部细长上挑（签名感，更淡）
      [[ 0.51,-0.42],[ 0.80,-0.54],[ 1.14,-0.50],[ 1.30,-0.22], 0.007, 0.004]
    ];
    const bez = (a, b, c, d, t) => {
      const u = 1 - t;
      return u*u*u*a + 3*u*u*t*b + 3*u*t*t*c + t*t*t*d;
    };
    // D46：先把每条笔画离散为折线求弧长，再按弧长均匀重采样，避免 t 均匀造成的疏密不均
    const poly = [];
    let totalLen = 0;
    for (const s of STROKES) {
      const pts = [];
      const N = 28;
      let prev = null, segLen = 0;
      for (let j = 0; j <= N; j++) {
        const t = j / N;
        const x = bez(s[0][0], s[1][0], s[2][0], s[3][0], t);
        const y = bez(s[0][1], s[1][1], s[2][1], s[3][1], t);
        if (prev) segLen += Math.hypot(x - prev[0], y - prev[1]);
        pts.push([x, y, segLen, t]);
        prev = [x, y];
      }
      poly.push({ s, pts, len: segLen, base: totalLen });
      totalLen += segLen;
    }
    const pos = [], size = [], phase = [], col = [], alpha = [];
    const hPos = [], hSize = [], hPhase = [], hCol = [], hAlpha = [];
    const SHEAR = 0.16;   // 约 9° 右倾，手写体特征
    const pushDot = (P, S, Ph, C, A, x, y, u, a, sz) => {
      P.push(x + y * SHEAR, y, rand(-0.03, 0.03));   // 整体右倾
      S.push(sz * rand(0.75, 1.25));
      // D45：以笔画进度 u 驱动 aPhase → VERT 的 seed=fract(aPhase*0.159) 沿笔画顺序，
      //      uGather 聚合时呈现「一笔笔从星尘中写出」，而非整块浮现（零 shader 改动）
      Ph.push(u * 6.0 + rand(-0.10, 0.10));
      const gold = Math.pow(Math.sin(u * Math.PI), 1.6);   // 暖粉→香槟→暖粉流光
      C.push(0.85 + gold * 0.05, 0.50 + gold * 0.20, 0.62 - gold * 0.08);
      A.push(a);
    };
    for (const seg of poly) {
      const { s, pts, len, base } = seg;
      const n = Math.max(14, Math.round(len / 0.008));
      const isFlourish = (seg === poly[poly.length - 1]);
      for (let j = 0; j < n; j++) {
        const target = len * j / (n - 1);
        let k = 1;
        while (k < pts.length - 1 && pts[k][2] < target) k++;
        const p0 = pts[k - 1], p1 = pts[k];
        const f = p1[2] > p0[2] ? (target - p0[2]) / (p1[2] - p0[2]) : 0;
        const x = p0[0] + (p1[0] - p0[0]) * f;
        const y = p0[1] + (p1[1] - p0[1]) * f;
        const t = p0[3] + (p1[3] - p0[3]) * f;
        const tx = p1[0] - p0[0], ty = p1[1] - p0[1];
        const tl = Math.hypot(tx, ty) || 1;
        const nx = -ty / tl, ny = tx / tl;          // 法向：把粒子铺成有宽度的笔画
        const w = s[4] + (s[5] - s[4]) * t;         // D46 起粗收细笔锋
        const u = (base + target) / totalLen;       // 全局书写进度 0→1
        const fade = isFlourish ? 0.55 : 1.0;       // 花饰更淡，不抢三字母
        for (let q = 0; q < 3; q++) {
          const off = (q / 2 - 0.5) * 2 * w + rand(-0.003, 0.003);
          pushDot(pos, size, phase, col, alpha,
                  x + nx * off, y + ny * off, u, rand(0.19, 0.34) * fade, 1.0);
        }
        // 柔晕伴生：更宽更淡，替代旧「四邻域像素描边」，保留 R19 的可辨度意图
        if (j % 2 === 0) {
          const off = rand(-1, 1) * w * 1.9;
          pushDot(hPos, hSize, hPhase, hCol, hAlpha,
                  x + nx * off, y + ny * off, u, rand(0.055, 0.12) * fade, 1.45);
        }
      }
    }
    lettersGroup = new THREE.Group();
    lettersGroup.position.set(0, -3.08, 0);   // R27 与裙摆拉开间距，落款更稳
    letterMat = makeMaterial();                    // R5 独立材质：名字最后缓缓浮现
    lettersGroup.add(makePoints(hPos, hSize, hPhase, hCol, hAlpha, letterMat));
    lettersGroup.add(makePoints(pos, size, phase, col, alpha, letterMat));
    addGlints(lettersGroup, pos, 0.010, [2.0, 3.6], [0.10, 0.22]);
    // R5 署名被树的余光轻轻托住：极淡暖粉柔光，绝不抢戏
    const nameGlowMat = new THREE.SpriteMaterial({
      map: TEX_SOFT, color: 0xd98bad, transparent: true,
      opacity: 0.030, blending: THREE.AdditiveBlending, depthWrite: false
    });
    const nameGlow = new THREE.Sprite(nameGlowMat);
    nameGlow.scale.set(3.2, 0.85, 1);   // R37 适配签名宽高比（旧 3.0×1.1 对应方块字）
    lettersGroup.add(nameGlow);
    lettersGroup.userData.glowMat = nameGlowMat;
    scene.add(lettersGroup);   // R11 署名脱离自转层级，始终正面
  })();"""

NOTE = """**R37 · 字体重构轮（视觉主题轮）：XSY 从「方正实体」改为「手写连笔签名」**

- 用户直接反馈（本轮）：「能不能让 XSY 字体有美感一点，现在这种方正的实体字体就很普通、很不耐看、很土」+「继续下一轮，去搜索相关开源仓库进行借鉴学习」。按 §3 美学宪法，XSY 是**签名不是普通文字**；原实现 `g.font='900 300px \"Arial Black\"'` + `fillText` + 位图四邻域描边，正是「超粗无衬线实心块」，与细粒子 / 克制 / 私密的整体语言冲突。
- 通道 A 取证（本轮真实执行，非沿用旧摘要）：
  · GitHub `search_repositories` 实查 `particle text in:name stars:>30`、`christmas-tree in:name stars:>30`、`leonsans OR signature_pad in:name`；`get_file_contents` 实读 `cmiscm/leonsans/src/core/paths.js`、`szimek/signature_pad/src/bezier.ts`、`RelaxItsAryan/Particle-Text-Morphing/script.js`、`cmiscm/leonsans/README.md`。star 数 10.2k / 12.1k / 1.1k 等均取自返回 JSON。详见 `参考资料.md` **D45–D49**。
  · 结论：Leon Sans 用「字形笔画坐标 + 沿贝塞尔采样 + 每点切向 + `drawing[]` 书写动画」；signature_pad 用「弧长近似 + `startWidth/endWidth` 可变笔锋」；而 Particle-Text-Morphing 的 `900 … Arial` 位图采样恰是我们要淘汰的普通做法。Troika/opentype.js 虽能解析字体轮廓，但需 `.woff` 与外部依赖，按 P0（R32 三级兜底、R33 微信 WebView）**否决**，改程序化笔画，零新增网络请求。
- 规划（变更单）：只替换 `buildLetters()` 一个 IIFE，其余渲染 / 互动 / 降级 / shader **全部不动**。① 12 段三次贝塞尔定义 cursive X–S–Y（含引入牵丝、X 出锋接 S、S 收笔接 Y、Y 左勾 + 底部上挑花饰）；② 折线求弧长 → 按 0.008 世界单位均匀重采样；③ 每采样点沿法向铺 3 颗主线粒子 + 隔点 1 颗柔晕伴生粒子（替代旧描边），半宽 `w0→w1` 起粗收细；④ `aPhase = u*6.0 + jitter` 令 `seed=fract(aPhase*0.159)` 沿笔画顺序，实现「一笔笔写出」入场，**零 shader 改动**；⑤ 颜色沿 `u` 走暖粉→哑光香槟→暖粉；⑥ 整体 `x += y*0.16` 约 9° 右倾；⑦ 柔光 scale 改 3.2×0.85 匹配签名宽高比。保留 `lettersGroup` 脱离自转、R27 位置、R5 独立入场、L4 长按散开彩蛋、零文字 UI。
- 风险与门禁：粒子数从约 2.6 万降到约 3 千，XSY 局部可能过暗 → 按 §16.4「视觉主题轮须有拼图双证据」，R38 用**同框局部亮度 + XSY 放大拼图**判定；若不可辨则开插修轮提亮，绝不靠 `meanLuma` 全局指标蒙混。整体 `meanLuma` 应仍在 4–12 舒适区，零 `pageerror`，FPS ≥45。回滚点 `versions/round-36.html`。
- 实施：1 处 patch（整段替换），old 由脚本按起止标记从磁盘切片，保证逐字唯一。
- 三重身份：架构师「外部字体是最脆弱的单点，程序化笔画同时解决美感与 P0 可靠性」；程序员「复用 `makePoints` 的 `aPhase→seed` 既有通道实现书写顺序，不动公共 shader，回归面最小」；设计师「签名贵在有笔锋、有牵丝、有收尾，不是把字加粗加亮；细线 + 低 alpha + 右倾才配得上安静私密的语气」。
- 全维度打分（§10.2）：功能5 效果4 场景5 特效4 美感5 舒适度4 性能5 稳定性5 可维护性4 可交付性5。
- 自我批评：程序员 —— 12 段贝塞尔坐标是手写调的，A/B 分支必须验证「仍可辨为 XSY」，不能只看指标；审美家 —— 花饰上挑若过强会像 Logo 而非手写签名，故先给 0.55 淡权重，留待拼图复核。
- 留痕：`轮次计划-R37.json`、`versions/round-37.html/.png/-peak.png`、`复检数据.jsonl` 新增行、`迭代日志.md` 追加轮次；R38 另出 `_r38_font_compare.png` 与 `_r38_font_metrics.json`（诊断产物不入库）。
- 下一轮方向：R38 派生 A/B/C 字体分支（倾斜 / 花饰 / 配色）独立复检 + 局部拼图选优并回灌；R39 书写入场节奏与小视口可辨度；R40 E 组剩余回归 + 里程碑复盘。
"""

def main():
    s = io.open(str(ROOT / SRC), encoding="utf-8").read()
    assert s.count(START) == 1, "START not unique"
    i = s.index(START)
    j = s.index(END_MARK, i) + len(END_MARK)
    OLD = s[i:j]
    assert s.count(OLD) == 1, "OLD slice not unique"
    assert "Arial Black" in OLD and "getImageData" in OLD, "OLD is not the legacy block"
    assert "STROKES" not in s, "R37 already applied"

    plan = [{
        "round": 37,
        "check_args": ["--tap"],
        "patches": [[OLD, NEW]],
        "note": NOTE,
    }]
    io.open(str(ROOT / OUT), "w", encoding="utf-8").write(
        json.dumps(plan, ensure_ascii=False, indent=2))
    print("OK: %s written | OLD %d chars -> NEW %d chars | note %d chars"
          % (OUT, len(OLD), len(NEW), len(NOTE)))


if __name__ == "__main__":
    main()
