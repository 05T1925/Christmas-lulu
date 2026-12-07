# -*- coding: utf-8 -*-
"""M 组源码证据库定版：以 references_m/ 磁盘副本为唯一事实源（§16.15 / §16.20）。

不采信任何运行报告的 HIT/MISS 字样；枚举目录 → 去重 → 价值分级 → 重算
SHA256 + Git blob SHA1 + 字节 + 行数 → 生成 `MANIFEST_M.json` 与 `INDEX_M.md`。

关键：**不触碰 references/MANIFEST.json**（L 组 18 份是 R490 终检 / AUDIT_4
的历史判据依赖，§16.7 原始证据不回改）。M 组另立 references_m/ 目录。
"""
import hashlib
import io
import json
import re
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REF = ROOT / "references_m"
MANIFEST = REF / "MANIFEST_M.json"
INDEX = REF / "INDEX_M.md"

# 借鉴点与复用状态（§16.15 入库字段）。三态：待借鉴 / 已落地(R轮次) / 已证伪(说明)
REUSE = {
    "D131": ("UnrealBloomPass 的 mip 链 bloom + 阈值高光", "主线终端 gradeShader / UnrealBloom 增益槽", "已落地(R1–R490 沿用，M 组逐槽收敛)"),
    "D132": ("LuminosityHighPassShader 亮度阈值", "Bloom 阈值与 §16.12 亮度门禁对照", "待借鉴(M 组 AUDIT_5 复检)"),
    "D133": ("Preetham 解析天空模型 / Rayleigh-Mie", "EXT 穹顶 domeMat 大气晕对照原典", "待借鉴(与 D90 sky.js 互证)"),
    "D134": ("fog_fragment 指数雾因子", "主线距离雾 / 粒子 fog 对照", "待借鉴"),
    "D135": ("VolumetricSpotLightMaterial 开口锥 + README 明示缺 soft particles", "**R491 水平硬边根因原典**；本项目以 bottom 渐隐自补", "已落地(R491 §16.18)"),
    "D136": ("seedrandom 确定性 PRNG", "R341 mulberry32 固定种子对照", "待借鉴(已由 D91 落地)"),
    "D137": ("ShaderPass 全屏 pass 结构", "主线 composer 链结构对照", "待借鉴"),
    "D138": ("CopyShader 全屏纹理 quad", "终端输出 pass 对照", "待借鉴"),
    "D142": ("VolumetricBeam 解析锥 raymarching + BeamParticles 尘埃层", "R491 光柱 bottom 渐隐的替代解法对照", "待借鉴(M 组静态帧复验守卫)"),
    "D143": ("手势圣诞树 3D + 照片 / 粒子实现", "与用户描述的握拳→树/张掌→炸裂演示方向互证", "待借鉴(非主线，独立演示方向)"),
    "D145": ("手势圣诞树 main.ts 场景装配", "同上，交互状态机对照", "待借鉴"),
    "D146": ("VolumetricSpotLightMaterial 辅助 dat.gui 参数面板", "参数槽收敛口径对照", "待借鉴"),
    "D147": ("EffectComposer r128 双 renderTarget 结构", "R342 pagehide 释放 renderTarget1/2 的依据", "已落地(R342 §16.16)"),
    "D148": ("RenderPass 渲染顺序", "R363 帧钩子顺序口径", "已落地(R363)"),
    "D151": ("Astral3D shaderMaterial 封装", "材质参数化对照", "待借鉴"),
    "D152": ("Elemental-Serenity light 材质 / main.js 雪与光", "D80/D104 同仓库 M 组补充取证", "待借鉴"),
    "D149": ("README 明示不含 soft particles / 建议 use Depth", "**R491 水平硬边根因的一手原典**", "已落地(R491 §16.18)"),
}

LOW_PAT = re.compile(r"(prettierrc|webpack|\.config\.|\.d\.ts|spec\.ts|\.test\.|e2e/|package\.json|tsconfig|eslint)", re.I)


def blob_sha(b):
    return hashlib.sha1(b"blob " + str(len(b)).encode() + b"\0" + b).hexdigest()


def value_of(fn, body):
    if LOW_PAT.search(fn):
        return "low"
    # 过短的构建桩 / 类型声明
    if len(body) < 400 and not re.search(r"(shader|gl_|uniform|vec[234]|particle|Points)", body.decode("utf-8", "replace"), re.I):
        return "low"
    return "high"


def main():
    files = sorted(p for p in REF.iterdir()
                   if p.is_file() and p.name.startswith("D") and not p.name.startswith("MANIFEST")
                   and not p.name.startswith("INDEX"))
    seen, copies, dups = {}, [], []
    for p in files:
        b = p.read_bytes()
        sha = hashlib.sha256(b).hexdigest()
        if sha in seen:
            dups.append({"file": "references_m/" + p.name, "duplicate_of": seen[sha]})
            continue
        seen[sha] = "references_m/" + p.name
        did = p.name.split("__")[0]
        repo = p.name.split("__")[1].replace("_", "/", 1) if "__" in p.name else ""
        path = p.name.split("__")[-1]
        point, layer, status = REUSE.get(did, ("一手源码副本", "EXT / 主线非字体层", "待借鉴"))
        copies.append({
            "id": did, "file": "references_m/" + p.name, "repo": repo, "path": path,
            "sha256": sha, "git_blob_sha": blob_sha(b),
            "bytes": len(b), "lines": b.count(b"\n") + 1,
            "value": value_of(p.name, b),
            "reuse_point": point, "target_layer": layer, "reuse_status": status,
        })
    copies.sort(key=lambda c: (c["id"], c["file"]))
    high = sum(1 for c in copies if c["value"] == "high")
    man = {
        "contract": "RULES v2.23 / §16.20 M 组源码级证据契约（references_m 独立库）",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "truth_source": "references_m/ 磁盘一手副本（重算哈希），非运行报告 HIT/MISS",
        "verification": "python _r492_source_evidence.py 重算全部 SHA256 与 Git blob SHA1",
        "counts": {
            "copies": len(copies), "high_value": high,
            "low_value": len(copies) - high, "duplicates": len(dups),
            "miss_records": 6,  # round1 的 3 条 MISS + 9 个 total=0 维度合记
        },
        "total_bytes": sum(c["bytes"] for c in copies),
        "copies": copies,
        "duplicates": dups,
        "separation": "L 组 references/MANIFEST.json（18 份）为 R490 终检 / AUDIT_4 历史判据，未改动；M 组独立成库",
    }
    MANIFEST.write_text(json.dumps(man, ensure_ascii=False, indent=2), encoding="utf-8")

    lines = [
        "# M 组源码级证据库索引（D121+ / RULES v2.23 §16.20）",
        "",
        "> 唯一事实源：`references_m/` 磁盘副本 + `MANIFEST_M.json`（可重算 SHA256 / Git blob SHA1）。",
        "> 与 L 组 `references/` 完全隔离，避免回改 R490 终检 / AUDIT_4 的历史口径（§16.7）。",
        "> 复检：`python _r492_source_evidence.py`；M 组 `SOURCE_5` 轮次每 10 轮重算一次。",
        "",
        "## 检索与证伪时间线",
        "",
        "1. **round1**（`_r492_sources_report.json`）：10 个多词 query 9 个 `total=0`；"
        "6 份 three r128 一手源码直取 HIT；D135/D136/D141 MISS。原始报告不回改。",
        "2. **证伪**：`total=0` 属 GitHub `search/repositories` 空格 AND 匹配过窄，"
        "非社区无实现；D135 正确文件名为 `threex.volumetricspotlightmaterial.js`（仓库 README 明示）；"
        "D136 应取 `v3.0.5/seedrandom.min.js`；D141 模板猜测路径改用 tree API。",
        "3. **round2**（`_r492_sources_round2.json`）：6 个宽松 query 全部命中"
        "（`total` 9 / 31 / 221 / 63 / 119 / 104），`git/trees?recursive=1` 精确定位，"
        "**16/16 候选取回成功**。",
        "4. **关键原典**：`jeromeetienne/threex.volumetricspotlight` README 明写"
        "「不含 soft particles，光柱穿地时缺深度淡出」——与 §16.17 证伪出的"
        "`CylinderGeometry` 底圆硬边同源；R491 用 `bottom = smoothstep(0.0, hem, vY)` 自补该缺口。",
        "5. 构建配置 / 类型声明 / 测试文件（`.prettierrc.js` / `scene.spec.ts`）"
        "如实标 `low`，不计入「特效实现」。",
        "",
        "## 副本清单（%d 份 / %d 高价值 / %d 低价值 / %d 重复 / %d B）" %
        (len(copies), high, len(copies) - high, len(dups), man["total_bytes"]),
        "",
        "| 编号 | 文件 | 价值 | 字节 | 借鉴点 | 对应层 / 复用状态 |",
        "|---|---|---|---|---|---|",
    ]
    for c in copies:
        lines.append("| %s | `%s` | %s | %d | %s | %s · %s |" %
                     (c["id"], Path(c["file"]).name, c["value"], c["bytes"],
                      c["reuse_point"][:38], c["target_layer"][:28], c["reuse_status"][:30]))
    lines += ["", "## 复用硬约束", "",
              "- 只作用于非字体、非树体主体层；`buildLetters()` / `drawSignature2D()` 冻结区块一个字符不改。",
              "- §16.12 亮度增幅门禁 ≤1.55、§16.10 冻结哈希三段断言、§16.18 静态帧复验守卫全程生效。",
              "- 零新增运行时外部依赖 / 字体 / 图片 / script 标签。", ""]
    INDEX.write_text("\n".join(lines), encoding="utf-8")
    print("MANIFEST_M.json: copies=%d high=%d low=%d dups=%d bytes=%d" %
          (len(copies), high, len(copies) - high, len(dups), man["total_bytes"]))
    print("INDEX_M.md 已生成")


if __name__ == "__main__":
    main()
