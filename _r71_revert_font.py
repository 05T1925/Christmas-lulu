# -*- coding: utf-8 -*-
"""R71 · XSY 字体回退到 R36 方块字。

用户明确决定：R41–R70 的书法级签名「更丑了」，要求「变回原来的样子」，
经澄清选择 **R36 方块字**（用户已被告知该版曾被评价「方正 / 不耐看 / 土」）。

严格只替换三处，其余 R37–R70 的工程 / 视觉 / 治理成果全部保留：
  1) 字体注释块
  2) buildLetters() 整段 IIFE —— 用 versions/round-36.html 的原实现
  3) 2D 降级 drawSignature2D() 整段 —— 改为与主线同源的位图采样方块字

书法方案不删除：快照 / 分支 / 证据 / D53–D61 开源取证全部归档保留，可随时回滚。
"""
import io
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HTML = ROOT / "pink-particle-tree-3d.html"
R36 = ROOT / "versions" / "round-36.html"
BACKUP = ROOT / "versions" / "_r70_pre_revert_backup.html"

NEW_HEAD = """  // 6) XSY：R36 方块字（R71 按用户决定回退）
  //    R41–R70 的书法级 / 连笔签名方案，用户实看后判定「更丑」，要求「变回原来的样子」。
  //    本轮整段回退到 R36 的 canvas 位图采样实现（Arial Black 900 + fillText + getImageData
  //    + 四邻域描边）。字体形态自本轮起**冻结**，R71–R140 不再对字形做主题轮。
  //    书法方案并未删除：快照 / 分支 / 证据完整保留在 versions/、审阅画廊与迭代日志，
  //    可随时按 §12 / §16 回滚；D53–D61 的开源取证同样保留为历史资产（取证诚实性）。
"""

FALLBACK_FN = """  // R71 · 2D 降级方块字签名：与主线同源（R36 位图采样），零外部字体依赖。
  //    CDN 全断时仍画出可辨的 XSY；书法化降级方案随主线一并回退，归档于 versions/。
  function drawSignature2D(c, w, h, bright) {
    if (bright === undefined) bright = 1.0;
    var oc = document.createElement('canvas');
    oc.width = 480; oc.height = 180;
    var g = oc.getContext('2d');
    g.fillStyle = '#fff';
    g.font = '900 150px "Arial Black", Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('XSY', 240, 95);
    var d = g.getImageData(0, 0, 480, 180).data;
    var k = Math.min(w * 0.27, h * 0.16) / 480;
    var ox = w / 2, oy = h * 0.905;
    for (var y = 0; y < 180; y += 2) {
      for (var x = 0; x < 480; x += 2) {
        if (d[(y * 480 + x) * 4 + 3] > 128) {
          var px = ox + (x - 240) * k;
          var py = oy - (y - 90) * k;
          var a = (0.10 + Math.random() * 0.14) * bright;
          c.fillStyle = 'rgba(232,182,198,' + a.toFixed(3) + ')';
          c.fillRect(Math.round(px), Math.round(py), 2, 2);
        }
      }
    }
  }

"""


def main():
    s = io.open(str(HTML), encoding="utf-8").read()
    r36 = io.open(str(R36), encoding="utf-8").read()

    # 批次前备份（可回滚到 R70 书法级精修版）
    shutil.copy2(str(HTML), str(BACKUP))

    # 抽取 R36 的 buildLetters() 完整 IIFE
    a = r36.find("(function buildLetters()")
    b = r36.find("})();", a) + 5
    assert a > 0 and b > a, "R36 buildLetters 未找到"
    r36_block = r36[a:b]
    assert "Arial Black" in r36_block and "getImageData" in r36_block
    assert len(r36_block) > 2000

    # 1) 注释块
    h0 = s.find("  // 6) XSY：")
    h1 = s.find("  let lettersGroup, letterMat;")
    assert h0 > 0 and h1 > h0, "R70 注释块锚点异常"
    s = s[:h0] + NEW_HEAD + s[h1:]

    # 2) buildLetters() 整段
    a = s.find("(function buildLetters()")
    b = s.find("})();", a) + 5
    assert a > 0 and b > a, "R70 buildLetters 未找到"
    s = s[:a] + r36_block + s[b:]

    # 3) 2D 降级函数（含前置 R51 注释）
    f0 = s.find("  // R51 · 2D 降级书法签名")
    f1 = s.find("  function ready(")
    assert f0 > 0 and f1 > f0, "R70 降级函数锚点异常"
    s = s[:f0] + FALLBACK_FN + s[f1:]

    # 契约自检
    assert s.count("(function buildLetters()") == 1
    assert s.count("function drawSignature2D") == 1
    assert s.count("drawSignature2D(c, w, h") == 2      # 定义 + still() 调用
    assert s.count("getImageData(") == 2                # 主线 + 降级
    assert s.count("const STROKES") == 0
    assert "12 条贝塞尔" not in s
    assert "u * 6.4" not in s
    assert "取证 D53–D58 全部实读源码" not in s          # 修正不实措辞

    io.open(str(HTML), "w", encoding="utf-8").write(s)

    print("R71 font revert installed. bytes:", len(s.encode("utf-8")))
    for k in ["Arial Black", "fillText(", "getImageData(", "function buildLetters",
              "const STROKES", "function drawSignature2D", "drawSignature2D(c, w, h",
              "书法级", "12 条贝塞尔", "u * 6.4"]:
        print("  %-30s %d" % (k, s.count(k)))
    print("backup:", BACKUP.name, BACKUP.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
