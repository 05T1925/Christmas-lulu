# -*- coding: utf-8 -*-
"""R41：XSY 从 R37 monoline cursive 升级为「书法级程序化签名」。

开源取证映射（详见 参考资料.md D53–D60）：
  D53 steveruizok/perfect-freehand  笔压半径 / 速度模拟压感 / taper 缓动 / MIN_RADIUS
  D54 23ag1/ink-wash-painting-skill 笔压曲线(顿起提收) / 按弧长噪声 / 侧锋 / 笔画族 / 断笔按笔画
  D55 Vishwasaidev/quill           shodo_profile 分笔画压感 + dry 飞白
  D56 cyberzilla/czsignature       速度→线宽 exp(-v*5) / tipWidth=minWidth*0.2 / taper eased=t*t
  D57 huashu-art-motion 17_ink     飞白笔毛「每缕一条连续折线 + butt cap」/ 按弧长重采样
  D58 签名设计原理                 entry stroke / joined letterforms / weight variation /
                                  descender / one flourish / steady slant / 首字母更重

只替换 buildLetters() 内部实现，保留 lettersGroup / letterMat / nameGlow 装配语义，
保持零外部字体依赖（P0）、aPhase 笔画顺序通道（v2.13 §4）、L4 长按彩蛋依赖。
"""
import io
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HTML = ROOT / "pink-particle-tree-3d.html"

START = "    // 每条笔画 [p0, p1, p2, p3, w0, w1]：w 为起/收半宽（世界单位），实现起粗收细"
END = "    addGlints(lettersGroup, pos, 0.010, [2.0, 3.6], [0.10, 0.22]);"

OLD_HEAD = """  // 6) XSY：手写连笔签名（R37）
  //    废弃 Arial Black 900 + fillText 位图填充采样（D48 反例：方正实体、无笔锋、不耐看）。
  //    借鉴 D45 Leon Sans 笔画坐标 / 书写顺序、D46 signature_pad 可变笔锋：
  //    用三次贝塞尔定义 monoline cursive「XSY」→ 折线弧长均匀重采样 → 法向铺细粒子，
  //    带起粗收细笔锋、暖粉→香槟流光、约 9° 右倾、收尾花饰；零外部字体依赖（守 P0）。"""

NEW_HEAD = """  // 6) XSY：书法级程序化签名（R41）
  //    R37 已废弃 Arial Black 900 + fillText 位图采样（D48 反例：方正实体、无笔锋、不耐看）。
  //    R41 再废弃 R37 的「等宽 monoline」：真实笔压曲线(顿起提收)、分笔画压感、
  //    侧锋墨芯、按弧长噪声的飞白笔毛、按笔画的断笔、路径级手写抖动、
  //    entry stroke / 牵丝 / 降部 / 唯一花饰 / 稳定右倾 / 首字母更重。
  //    取证 D53–D58 全部实读源码；零外部字体依赖（守 P0），aPhase 笔画顺序通道不变。"""

NEW = r"""    // 笔画：[p0,p1,p2,p3, baseW, kind]；kind 决定笔压曲线（D55 quill shodo_profile）
    // 构图（D58 签名设计）：X 首字母字形更大、S/Y 收在统一 x-height、Y 带降部、
    // 起笔 entry stroke、笔间牵丝 joined letterforms、只保留一处收尾花饰（One Flourish）。
    const STROKES = [
      // entry stroke：从左下轻挑入 X（游丝，极细）
      [[-1.62,-0.50],[-1.52,-0.34],[-1.44,-0.20],[-1.36,-0.40], 0.004, 'RISE'],
      // X 左撇（上→下，钉头鼠尾：起顿长尾）
      [[-1.36, 0.44],[-1.30, 0.14],[-1.20,-0.14],[-1.10,-0.40], 0.020, 'NAIL'],
      // X 右捺（下→上，撇式弹射出锋）
      [[-1.36,-0.40],[-1.18,-0.10],[-0.96, 0.16],[-0.74, 0.44], 0.019, 'SWEEP'],
      // X→S 牵丝（joined letterforms）
      [[-0.74, 0.44],[-0.62, 0.40],[-0.50, 0.34],[-0.42, 0.30], 0.003, 'HAIR'],
      // S 上弧（兰叶描：中段鼓）
      [[-0.42, 0.30],[-0.26, 0.40],[ 0.06, 0.40],[ 0.18, 0.24], 0.017, 'LAN'],
      // S 中折（横/竖：顿起稳收）
      [[ 0.18, 0.24],[ 0.14, 0.10],[-0.20, 0.12],[-0.24,-0.04], 0.016, 'TOME'],
      // S 下弧
      [[-0.24,-0.04],[-0.28,-0.22],[ 0.04,-0.36],[ 0.24,-0.28], 0.015, 'LAN'],
      // S→Y 牵丝上挑
      [[ 0.24,-0.28],[ 0.30,-0.16],[ 0.32, 0.02],[ 0.36, 0.30], 0.004, 'HAIR'],
      // Y 左臂（撇式出锋）
      [[ 0.36, 0.30],[ 0.50, 0.18],[ 0.62, 0.04],[ 0.70,-0.06], 0.017, 'SWEEP'],
      // Y 右臂
      [[ 1.02, 0.32],[ 0.92, 0.18],[ 0.80, 0.04],[ 0.70,-0.06], 0.016, 'TOME'],
      // Y 竖尾 + 左勾降部（钩：深按蓄势后左下飞出，descender）
      [[ 0.70,-0.06],[ 0.68,-0.28],[ 0.60,-0.52],[ 0.34,-0.58], 0.020, 'HOOK'],
      // 唯一花饰：底部细长上挑（更淡，One Flourish Not Five）
      [[ 0.34,-0.58],[ 0.66,-0.68],[ 1.04,-0.62],[ 1.22,-0.30], 0.006, 'RISE']
    ];
    const bez = (a, b, c, d, t) => {
      const u = 1 - t;
      return u*u*u*a + 3*u*u*t*b + 3*u*t*t*c + t*t*t*d;
    };
    const sstep = (a, b, x) => {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    // D54 笔压基线：起笔 55%→1（前 12% 顿），收笔降到约 30%（提）
    const pressBase = t => (t < 0.12 ? 0.55 + t * 3.75 : 1) *
      (1 - Math.pow(Math.max(0, t - 0.12) / 0.88, 2.4) * 0.7);
    // D55 分笔画压感（DOT/LEFT_SWEEP/RIGHT_SWEEP/HOOK/RISE/TOME 的本项目三字母映射）
    const press = (t, kind) => {
      const entry = 0.30 * (1 - sstep(0, 0.10, t));
      let p;
      switch (kind) {
        case 'LAN':   p = 0.62 + 0.62 * Math.pow(Math.sin(Math.PI * t), 0.7); break;  // 兰叶描
        case 'NAIL':  p = (1.05 + entry) * (1 - 0.82 * sstep(0.18, 1, t)); break;   // 钉头鼠尾
        case 'SWEEP': p = (0.92 + entry) * (1 - 0.88 * sstep(0.30, 1, t)); break;   // 撇
        case 'HOOK':  p = (0.95 + entry) * (1 - 0.80 * sstep(0.86, 1, t)); break;   // 钩
        case 'RISE':  p = 1.05 * (1 - 0.78 * sstep(0.12, 1, t)); break;             // 上挑
        case 'HAIR':  p = 0.34; break;                                               // 牵丝
        default:      p = 0.85 + entry + 0.20 * sstep(0.90, 1, t);                   // 横/竖
      }
      return Math.max(0.14, p * pressBase(t));
    };
    // D53 perfect-freehand taper：起 t*(2-t)、收 (t-1)^3+1，并设 MIN_RADIUS 下界
    const taper = t => {
      const a = Math.min(1, t / 0.10), b = Math.min(1, (1 - t) / 0.14);
      return Math.max(0.16, Math.min(a * (2 - a), b * (2 - b)));
    };
    // D46：先离散为折线求弧长，再按弧长均匀重采样，避免 t 均匀造成疏密不均
    const poly = [];
    let totalLen = 0;
    for (let si = 0; si < STROKES.length; si++) {
      const s = STROKES[si], pts = [];
      const N = 36;
      let prev = null, segLen = 0;
      for (let j = 0; j <= N; j++) {
        const t = j / N;
        const x = bez(s[0][0], s[1][0], s[2][0], s[3][0], t);
        const y = bez(s[0][1], s[1][1], s[2][1], s[3][1], t);
        if (prev) segLen += Math.hypot(x - prev[0], y - prev[1]);
        pts.push([x, y, segLen, t]);
        prev = [x, y];
      }
      poly.push({ s, pts, len: segLen, base: totalLen, seed: si * 7.13 });
      totalLen += segLen;
    }
    const pos = [], size = [], phase = [], col = [], alpha = [];
    const hPos = [], hSize = [], hPhase = [], hCol = [], hAlpha = [];
    const SHEAR = 0.17;        // 稳定右倾约 9.6°（D58 steady slant）
    const BASE_TILT = -0.035;  // 基线微倾：签名不机械水平
    const DRY = 0.62;          // 飞白强度（R43 调参）
    const TIP = 0.72;          // 侧锋偏移（R44 调参）
    const X_SCALE = 1.0;       // 首字母笔画权重（R45 调参）
    const NC = 5;              // 横截面笔毛分缕数（D57 每缕一条连续折线）
    const hash = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
    const pushDot = (P, S, Ph, C, A, x, y, u, a, sz, ink) => {
      P.push(x + y * SHEAR, y + BASE_TILT * x, rand(-0.03, 0.03));
      S.push(sz * rand(0.75, 1.25));
      // D45：以笔画进度 u 驱动 aPhase → VERT 的 seed=fract(aPhase*0.159) 沿笔画顺序
      Ph.push(u * 6.0 + rand(-0.08, 0.08));
      const gold = Math.pow(Math.sin(u * Math.PI), 0.9);
      C.push(0.82 + gold * 0.10, 0.48 + gold * 0.26, 0.62 - gold * 0.12);
      A.push(a * ink);          // D54 侧锋：墨芯浓、淡边淡，靠横截面 ink 实现
    };
    for (const seg of poly) {
      const { s, pts, len, base, seed } = seg;
      const kind = s[5], bw = s[4];
      const n = Math.max(16, Math.round(len / 0.006));
      const isFlourish = (kind === 'RISE' && s[0][0] > 0.3);
      const fade = isFlourish ? 0.5 : 1.0;
      // D54 断笔按笔画而非按点：每笔 0–2 个断口，避免「缝线感」
      const nb = Math.floor(hash(seed + 3.7) * 2.2);
      const breaks = [];
      for (let b = 0; b < nb; b++) breaks.push(0.55 + 0.35 * hash(seed + 11.3 + b * 2.7));
      for (let j = 0; j < n; j++) {
        const target = len * j / (n - 1);
        let k = 1;
        while (k < pts.length - 1 && pts[k][2] < target) k++;
        const p0 = pts[k - 1], p1 = pts[k];
        const f = p1[2] > p0[2] ? (target - p0[2]) / (p1[2] - p0[2]) : 0;
        let x = p0[0] + (p1[0] - p0[0]) * f;
        let y = p0[1] + (p1[1] - p0[1]) * f;
        const t = p0[3] + (p1[3] - p0[3]) * f;
        const tx = p1[0] - p0[0], ty = p1[1] - p0[1];
        const tl = Math.hypot(tx, ty) || 1;
        const nx = -ty / tl, ny = tx / tl;
        const arc = base + target;
        // D58 手写抖动：路径级低频扰动（按弧长，非逐点随机），每笔固定 seed
        const wob = 0.0045 * Math.sin(arc * 11.0 + seed) + 0.0022 * Math.sin(arc * 23.0 + seed * 1.7);
        x += nx * wob; y += ny * wob;
        // D58 首字母笔画更重，S/Y 收在统一 x-height
        const ls = x < -0.70 ? X_SCALE : 0.90;
        const w = bw * press(t, kind) * taper(t) * ls;
        const u = arc / totalLen;
        let broken = false;
        for (const bb of breaks) if (Math.abs(t - bb) < 0.012) broken = true;
        if (broken) continue;
        // D55 dry：飞白集中笔尾；D57 每缕独立慢噪声、按弧长采样避免竹节
        const dryT = DRY * sstep(0.45, 1, t);
        for (let q = 0; q < NC; q++) {
          const sc = (q / (NC - 1)) * 2 - 1;
          const core = 1 - Math.abs(sc);
          const side = 1 + TIP * sc * 0.55;
          const ink = Math.max(0.12, core * side);
          const nz = 0.5 + 0.5 * Math.sin(arc * Math.PI * 2 / 0.22 + q * 2.1 + seed);
          if (dryT > 0 && nz < dryT * 0.55) continue;   // 笔毛断墨，露黑底 = 飞白
          const off = sc * w + rand(-0.002, 0.002);
          pushDot(pos, size, phase, col, alpha,
                  x + nx * off, y + ny * off, u, rand(0.20, 0.34) * fade, 1.0, ink);
        }
        if (j % 2 === 0) {
          const off = rand(-1, 1) * w * 2.0;
          pushDot(hPos, hSize, hPhase, hCol, hAlpha,
                  x + nx * off, y + ny * off, u, rand(0.055, 0.12) * fade, 1.45, 1.0);
        }
      }
    }
    lettersGroup = new THREE.Group();
    lettersGroup.position.set(0, -3.08, 0);   // R27 与裙摆拉开间距，落款更稳
    letterMat = makeMaterial();                    // R5 独立材质：名字最后缓缓浮现
    lettersGroup.add(makePoints(hPos, hSize, hPhase, hCol, hAlpha, letterMat));
    lettersGroup.add(makePoints(pos, size, phase, col, alpha, letterMat));
    addGlints(lettersGroup, pos, 0.010, [2.0, 3.6], [0.10, 0.22]);"""


def main():
    s = io.open(str(HTML), encoding="utf-8").read()
    assert s.count(START) == 1, "START anchor not unique"
    assert s.count(END) == 1, "END anchor not unique"
    assert s.count(OLD_HEAD) == 1, "OLD_HEAD anchor not unique"
    i, j = s.index(START), s.index(END) + len(END)
    assert i < j, "anchor order broken"
    s = s.replace(OLD_HEAD, NEW_HEAD, 1)
    # 重新定位（OLD_HEAD 长度变化不影响 START/END 相对位置，但重新取索引更安全）
    i, j = s.index(START), s.index(END) + len(END)
    s = s[:i] + NEW + s[j:]
    io.open(str(HTML), "w", encoding="utf-8").write(s)
    print("R41 calligraphy engine installed. bytes:", len(s.encode("utf-8")))
    print("STROKES count:", s.count("const STROKES = ["))
    print("Arial Black runtime:", "g.font" in s)


if __name__ == "__main__":
    main()
