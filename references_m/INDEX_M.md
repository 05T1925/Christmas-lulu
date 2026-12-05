# M 组源码级证据库索引（D121+ / RULES v2.23 §16.20）

> 唯一事实源：`references_m/` 磁盘副本 + `MANIFEST_M.json`（可重算 SHA256 / Git blob SHA1）。
> 与 L 组 `references/` 完全隔离，避免回改 R490 终检 / AUDIT_4 的历史口径（§16.7）。
> 复检：`python _r492_source_evidence.py`；M 组 `SOURCE_5` 轮次每 10 轮重算一次。

## 检索与证伪时间线

1. **round1**（`_r492_sources_report.json`）：10 个多词 query 9 个 `total=0`；6 份 three r128 一手源码直取 HIT；D135/D136/D141 MISS。原始报告不回改。
2. **证伪**：`total=0` 属 GitHub `search/repositories` 空格 AND 匹配过窄，非社区无实现；D135 正确文件名为 `threex.volumetricspotlightmaterial.js`（仓库 README 明示）；D136 应取 `v3.0.5/seedrandom.min.js`；D141 模板猜测路径改用 tree API。
3. **round2**（`_r492_sources_round2.json`）：6 个宽松 query 全部命中（`total` 9 / 31 / 221 / 63 / 119 / 104），`git/trees?recursive=1` 精确定位，**16/16 候选取回成功**。
4. **关键原典**：`jeromeetienne/threex.volumetricspotlight` README 明写「不含 soft particles，光柱穿地时缺深度淡出」——与 §16.17 证伪出的`CylinderGeometry` 底圆硬边同源；R491 用 `bottom = smoothstep(0.0, hem, vY)` 自补该缺口。
5. 构建配置 / 类型声明 / 测试文件（`.prettierrc.js` / `scene.spec.ts`）如实标 `low`，不计入「特效实现」。

## 副本清单（22 份 / 20 高价值 / 2 低价值 / 1 重复 / 82836 B）

| 编号 | 文件 | 价值 | 字节 | 借鉴点 | 对应层 / 复用状态 |
|---|---|---|---|---|---|
| D131 | `D131__mrdoob_three.js__UnrealBloomPass.js` | high | 12612 | UnrealBloomPass 的 mip 链 bloom + 阈值高光 | 主线终端 gradeShader / UnrealBlo · 已落地(R1–R490 沿用，M 组逐槽收敛) |
| D132 | `D132__mrdoob_three.js__LuminosityHighPassShader.js` | high | 1228 | LuminosityHighPassShader 亮度阈值 | Bloom 阈值与 §16.12 亮度门禁对照 · 待借鉴(M 组 AUDIT_5 复检) |
| D133 | `D133__mrdoob_three.js__Sky.js` | high | 6894 | Preetham 解析天空模型 / Rayleigh-Mie | EXT 穹顶 domeMat 大气晕对照原典 · 待借鉴(与 D90 sky.js 互证) |
| D134 | `D134__mrdoob_three.js__fog_fragment.glsl.js` | high | 300 | fog_fragment 指数雾因子 | 主线距离雾 / 粒子 fog 对照 · 待借鉴 |
| D135 | `D135__jeromeetienne_threex.volumetricspotlight__threex.volumetricspotlightmaterial.js` | high | 2471 | VolumetricSpotLightMaterial 开口锥 + READ | **R491 水平硬边根因原典**；本项目以 botto · 已落地(R491 §16.18) |
| D136 | `D136__davidbau_seedrandom__seedrandom.min.js` | high | 1631 | seedrandom 确定性 PRNG | R341 mulberry32 固定种子对照 · 待借鉴(已由 D91 落地) |
| D137 | `D137__mrdoob_three.js__ShaderPass.js` | high | 1416 | ShaderPass 全屏 pass 结构 | 主线 composer 链结构对照 · 待借鉴 |
| D138 | `D138__mrdoob_three.js__CopyShader.js` | high | 606 | CopyShader 全屏纹理 quad | 终端输出 pass 对照 · 待借鉴 |
| D142 | `D142__cullenwebber_three-volumetric-light__BeamParticles.js` | high | 2027 | VolumetricBeam 解析锥 raymarching + BeamP | R491 光柱 bottom 渐隐的替代解法对照 · 待借鉴(M 组静态帧复验守卫) |
| D142 | `D142__cullenwebber_three-volumetric-light__Scene.js` | high | 5690 | VolumetricBeam 解析锥 raymarching + BeamP | R491 光柱 bottom 渐隐的替代解法对照 · 待借鉴(M 组静态帧复验守卫) |
| D143 | `D143__Timo8848_gesture-Christmas_tree-3d_with_photo__main.js` | high | 3401 | 手势圣诞树 3D + 照片 / 粒子实现 | 与用户描述的握拳→树/张掌→炸裂演示方向互证 · 待借鉴(非主线，独立演示方向) |
| D143 | `D143__Timo8848_gesture-Christmas_tree-3d_with_photo__particle.js` | high | 5766 | 手势圣诞树 3D + 照片 / 粒子实现 | 与用户描述的握拳→树/张掌→炸裂演示方向互证 · 待借鉴(非主线，独立演示方向) |
| D145 | `D145__2766792840_christmas-tree-gesture__main.ts` | high | 1820 | 手势圣诞树 main.ts 场景装配 | 同上，交互状态机对照 · 待借鉴 |
| D145 | `D145__2766792840_christmas-tree-gesture__scene.spec.ts` | low | 6796 | 手势圣诞树 main.ts 场景装配 | 同上，交互状态机对照 · 待借鉴 |
| D146 | `D146__jeromeetienne_threex.volumetricspotlight__threex.volumetricspotlightmaterialdatgui.js` | high | 866 | VolumetricSpotLightMaterial 辅助 dat.gui | 参数槽收敛口径对照 · 待借鉴 |
| D147 | `D147__mrdoob_three.js__EffectComposer.js` | high | 6271 | EffectComposer r128 双 renderTarget 结构 | R342 pagehide 释放 renderTarge · 已落地(R342 §16.16) |
| D148 | `D148__mrdoob_three.js__RenderPass.js` | high | 1746 | RenderPass 渲染顺序 | R363 帧钩子顺序口径 · 已落地(R363) |
| D149 | `D149__jeromeetienne_threex.volumetricspotlight__README.md` | high | 2891 | README 明示不含 soft particles / 建议 use De | **R491 水平硬边根因的一手原典** · 已落地(R491 §16.18) |
| D151 | `D151__mlt131220_Astral3D__.prettierrc.js` | low | 1390 | Astral3D shaderMaterial 封装 | 材质参数化对照 · 待借鉴 |
| D151 | `D151__mlt131220_Astral3D__SnowingShaderMaterial.ts` | high | 5791 | Astral3D shaderMaterial 封装 | 材质参数化对照 · 待借鉴 |
| D152 | `D152__SahilK-027_Elemental-Serenity__fragment.glsl` | high | 505 | Elemental-Serenity light 材质 / main.js  | D80/D104 同仓库 M 组补充取证 · 待借鉴 |
| D152 | `D152__SahilK-027_Elemental-Serenity__main.js` | high | 10718 | Elemental-Serenity light 材质 / main.js  | D80/D104 同仓库 M 组补充取证 · 待借鉴 |

## 复用硬约束

- 只作用于非字体、非树体主体层；`buildLetters()` / `drawSignature2D()` 冻结区块一个字符不改。
- §16.12 亮度增幅门禁 ≤1.55、§16.10 冻结哈希三段断言、§16.18 静态帧复验守卫全程生效。
- 零新增运行时外部依赖 / 字体 / 图片 / script 标签。
