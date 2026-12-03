# -*- coding: utf-8 -*-
"""R37 通道 A 取证：把本轮真实检索 / 源码深读的开源仓库写入参考资料.md 台账。

证据均为本次会话实际调用 GitHub 仓库检索与 get_file_contents 读到的内容，
star 数取自 search_repositories 返回值（2026-12-04）。不臆造、不把搜索摘要当源码。
"""
import io
from pathlib import Path

ROOT = Path(__file__).resolve().parent
F = "参考资料.md"
ANCHOR = "\n\n## 源码级深读记录"

ROWS = """| D45 | 开源仓库 / 源码深读 | `cmiscm/leonsans`（10,180★）`src/core/paths.js` + `README.md` | 字体由「每个字形的笔画坐标数据」构成：`isPath=true` → `paths`（笔画上的坐标点）；`getDotPos()` 按 `pathGap` 沿三次贝塞尔采样（`getCubicBezierXYatT` / `CubicN`），每点用 `bezierTangent` 得到 `rotation`（笔画切向），`direction` 决定 `paths2.reverse()` 书写方向；`drawing[]` 每字符 0→1 可做书写动画，`weight 1–900` 动态字重，`drawingPaths` 为 WebGL 提供 1px 间距点 | 已用（R37 以贝塞尔笔画替代位图、沿弧长采样、以笔画进度驱动 `aPhase` 实现书写入场、起止宽度笔锋） | R37 |
| D46 | 开源仓库 / 源码深读 | `szimek/signature_pad`（12,084★）`src/bezier.ts` | Square「Smoother Signatures」：`Bezier.fromPoints()` 用相邻三点中点反求 c1/c2 控制点；`length()` 以 10 段折线近似贝塞尔弧长；构造参数 `startWidth/endWidth` 让单笔起收宽度渐变（快写细、慢写粗），得到自然笔锋而非等宽线 | 已用（R37 折线弧长均匀重采样 + `w0→w1` 起粗收细 + 法向铺粒子形成笔画宽度） | R37 |
| D47 | 开源仓库 / 技术选型 | `opentypejs/opentype.js` `Font.getPath()`；`protectwise/troika` `troika-three-text`（SDF + web worker） | 字体轮廓可解析为 M/L/C/Q/Z 路径命令，SDF 可得到清晰文字；但两者都需引入 `.ttf/.woff` 字体文件与额外运行时。本项目 P0「CDN 三级兜底 / 微信 WebView」要求零外部字体依赖，故**只借轮廓路径思路，否决引入字体文件与 SDF 运行库** | 已用（R37 改程序化笔画，不新增任何外部请求） | R37 |
| D48 | 开源仓库 / 反例实证 | `RelaxItsAryan/Particle-Text-Morphing` `script.js`（实读）、`pepedd864/Galaxy2Text`、`Yasic/ParticleTextView`（1,325★）、`supperjet/text-particles`（57★） | 行业通用做法仍是 `ctx.font='900 … Arial'` + `fillText` + `getImageData` 位图采样，或 GPU 粒子向位图目标聚合；`color.setHSL(0.04 + normalizedY*0.02, …)` 的「按空间位置渐变」可借鉴。检索证实「无衬线粗体位图采样」正是本项目 R1–R36 的「方正实体字」来源，属最普通一档，撑不起签名感 | 已用（R37 判废位图方案；借鉴沿笔画/高度的颜色渐变，压在克制区间） | R37 |
| D49 | 开源仓库 / 方向复核 | GitHub `christmas-tree in:name`：`moleculemmeng020425/christmas-tree`（1,126★）、`echoezy9527/christmas-tree-generated-by-gemini-3`（159★）、`blackboxo/christmas-tree`（154★）、`Timo8848/gesture-Christmas_tree-3d_with_photo`（138★） | 2025–2026 高热度圣诞树项目集中在「3D 粒子树 + MediaPipe 手势 + 照片」，与本会话独立演示 `gesture-gold-tree.html` 同向，验证该分支不是孤岛；但主线仍严守「无文字 UI / 安静私密」，不引入手势与照片，避免破坏原始视觉契约 | 已用（独立演示方向复核；主线零改动） | R37 |
"""


def main():
    p = ROOT / F
    s = io.open(str(p), encoding="utf-8").read()
    if "| D45 |" in s:
        print("SKIP: D45-D49 already present")
        return
    assert s.count(ANCHOR) == 1, "anchor not unique"
    assert s.count("| D44 |") == 1, "D44 row not unique"
    s = s.replace(ANCHOR, "\n" + ROWS.rstrip("\n") + ANCHOR, 1)
    io.open(str(p), "w", encoding="utf-8").write(s)
    print("OK: D45-D49 appended, +%d chars" % len(ROWS))


if __name__ == "__main__":
    main()
