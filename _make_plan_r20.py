# -*- coding: utf-8 -*-
"""R20 节拍整合轮：把 R17 上行点亮波（7s）与 R18 地面光池涟漪（原 6s 独立周期）
统一为同源 7s 叙事节拍 —— 波爬到树顶（waveCyc≈0.85）时地面才泛起回应涟漪，
形成「光升顶 → 大地回应」的上下对偶叙事闭环（从上一轮学习的设计整合）。
"""
import io, json
from pathlib import Path

ROOT = Path(__file__).parent

plan = [{
    "round": 20,
    "patches": [(
        "        float cyc = mod(uTime / 6.0, 1.0);",
        "        float waveCyc = mod(uTime / 7.0, 1.0);\n"
        "        float cyc = fract(waveCyc - 0.85);   // R20 节拍整合：与上行点亮波同源 7s，波至顶时地面泛起回应"
    )],
    "note": """**R20 · 节拍整合：上行波与地面涟漪同源叙事（B 组收尾 ⑥）**
- 设计意图：R17（7s 上行点亮波）与 R18（6s 地面涟漪）原为两个独立周期，42s 才重合一次、上下节奏互不呼应。本轮把涟漪改为与波同源的 7s 节拍，且相位偏移 0.85：**波爬到树顶的瞬间，地面光池才泛起回应涟漪**，形成「光升顶 → 大地回应」的完整叙事句读
- 实现：`cyc = fract(waveCyc - 0.85)`（GLSL fract 对负数同样正确回绕）；涟漪可见段 cyc 0–0.95 ≈ 6.65s，比原 6s 略慢更安静，随后 0.13 周期空档再等下一道波
- 采样对齐：t≈8s 时 waveCyc≈0.143 → 涟漪 cyc≈0.29 中段可见，静态证据可捕获
- 取证吸收：D27（anvaka/atree）弧长均匀分布佐证主线 helix 采样合理性；D22 双坐标 Lerp 与主线 uGather 同构互证
- 回滚点：versions/round-19.html""",
    "check_args": ["--tap"]
}]

out = ROOT / "轮次计划-R20.json"
io.open(str(out), "w", encoding="utf-8").write(json.dumps(plan, ensure_ascii=False, indent=1))
print("OK", out.name)
