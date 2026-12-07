# references/ · 源码级证据库（RULES v2.21 / §16.15）

> 用户要求：像 `robinduckett/boo-mas/src/sky.js` 一样落到**具体源文件全文**、
> 源码实现、证据 / 材料、特效 / 功能 / 场景画面，而非仓库名清单。

## 取证契约

- **双通道**：`raw.githubusercontent.com` 取全文 + `api.github.com` 取元数据；
  Git blob SHA1 离线复算与 API `sha` 交叉校验，本地 SHA256 固化。
- **唯一事实源**：本索引由 `references/` 磁盘副本重算生成，不采信任何一次运行的
  HIT/MISS 字样；副本**不改写、不截断**。
- **可复检清单**：`references/MANIFEST.json`（入库）；执行
  `python _r341_source_evidence.py` 重算全部哈希并输出证据 JSON。
- **失败如实留痕**：404 / `total=0` / 无源码 / 代理 502 / 限流 403 全部记录，
  不补写命中、不臆造路径。
- 生成时间：`2026-12-04T17:08:58.960771+00:00` ｜ 副本 `18` 份 / `425691` 字节 ｜ 高价值 `16` 份。

## 一手源码副本清单

| 编号 | 仓库 / 路径 | 字节 / 行 | Git blob SHA1 | 本地 SHA256 | API 校验 | 价值 | 借鉴点 | 对应本项目层 | 落地轮次 |
|---|---|---|---|---|---|---|---|---|---|
| D100 | `（disk-only，报告未覆盖）/（disk-only，报告未覆盖）` | 151 / 10 | `524dc24ef04f` | `6a637eed3cc3` | 无 API 元数据 | 低（构建/声明文件） | （补充材料：以源码全文为准） | 待归档 | 待归档 |
| D100 | `noliaki/aurora-webgl/webpack.config.js` | 1180 / 61 | `b499247fe46d` | `0a17c34040e1` | 一致 | 低（构建/声明文件） | 极光 shader 的 GLSL 实现（幕帘 / 带状噪声） | 待归档 | 待归档 |
| D101 | `Erkaman/glsl-godrays/index.glsl` | 1184 / 53 | `b204811bde76` | `52157f5f669e` | 一致 | 高 | 体积光散射 / 光柱的具体着色器 | 待归档 | 待归档 |
| D102 | `mrwaked/experiment-lens-lab/src/main.js` | 11884 / 335 | `7dd499a8bdce` | `9c175f9fe277` | 一致 | 高 | 散景 / 景深点精灵的能量守恒 | 待归档 | 待归档 |
| D104 | `SahilK-027/Elemental-Serenity/src/main.js` | 10718 / 392 | `26c3d60f934c` | `1c2bb6e97966` | 一致 | 高 | 降雪粒子系统的 GPU / CPU 实现 | 待归档 | 待归档 |
| D110 | `mrdoob/three.js/examples/js/postprocessing/BokehPass.js` | 3255 / 104 | `8df8d509c5e5` | `34ce26303ed4` | 一致 | 高 | 散景景深 Pass 的 focus/aperture/maxblur 与 CoC 实现 | EXT 近景 bokeh / D97 | 待归档 |
| D111 | `（disk-only，报告未覆盖）/（disk-only，报告未覆盖）` | 25887 / 1232 | `4aaab40fc404` | `69ab5639202b` | 无 API 元数据 | 高 | （补充材料：以源码全文为准） | 待归档 | 待归档 |
| D119 | `mrdoob/three.js/src/renderers/shaders/ShaderChunk/tonemapping_pars_fragment.glsl.js` | 1991 / 78 | `ae9597bea05c` | `6cb76b3ad245` | 一致 | 高 | ACES / Reinhard tone mapping 片段（gradeShader  | 主线终端 grade / ACES | 待归档 |
| D90 | `robinduckett/boo-mas/src/sky.js` | 15086 / 336 | `c4759faf1458` | `b6d64904b255` | 一致 | 高 | 极光穹顶 / 星野 / 大气晕 / 全球降雪 / curtain() / setDraw | EXT 穹顶 domeMat + 星野 extStarShe | R341/R342/R345 |
| D91 | `robinduckett/boo-mas/src/utils.js` | 11707 / 314 | `b26e5b05e270` | `b31eba4cbb43` | 一致 | 高 | mulberry32 / RNG / hashStr / GLSL_NOISE / fb | 主线确定性随机 + 穹顶 fbm 噪声 | R341/R343 |
| D92 | `robinduckett/boo-mas/src/config.js` | 9257 / 198 | `f5b294b69489` | `9b182c68c5bf` | 一致 | 高 | CFG / BIOMES / WEATHER / nightParams 线性调色板驱动 | EXT 调色板与亮度门禁参数 | R344/R346 |
| D93 | `robinduckett/boo-mas/src/fx.js` | 15413 / 365 | `90cdf22b92eb` | `7bce1ecf8038` | 一致 | 高 | CPU 粒子池 / spawn / swap-remove / setDrawRange | EXT 增量预算与粒子池 | R347/R350 |
| D94 | `Legerdo/threejs-vfx/src/vfx/Curtain.js` | 62353 / 1488 | `1579a89e6232` | `0f80d2e85de4` | 一致 | 高 | Instanced curtain sheets / lower hem / foot  | EXT 穹顶下缘（修 R340 直边） | R341/R348 |
| D95 | `makefunstuff/strata-test/eyecandy/1-aurora/aurora.js` | 22390 / 480 | `eaf75e002c31` | `0ba790edbacf` | 一致 | 高 | nightSky 三层 hash 星野 / Milky Way / class Auro | EXT 星野分层 + 极光幕帘 | R349/R352 |
| D96 | `emollick/ai-portals/src/worlds/aurora-fjord.js` | 59157 / 945 | `3f0c968ec924` | `e65e547109c7` | 一致 | 高 | polar-night fjord / fbm3 / aurora ribbons /  | EXT 纵深光门 / 镜面层 | R353/R356 |
| D97 | `kstost/cokacmotion/skills/aimotion/demos/09-gpu-galaxy/main.js` | 29026 / 584 | `429b69d66039` | `bc128fb94a39` | 一致 | 高 | GPU galaxy 216k point sprites / flux-conserv | EXT 近景 bokeh 能量守恒 | R357/R360 |
| D98 | `LemonFace0309/charles-skills/skills/editing/charles-3d-explainers/kit/engine/props/space.js` | 77387 / 1039 | `265a0e48248d` | `e15c5dd9cbd9` | 一致 | 高 | seeded procedural props / same frame every t | 主线确定性种子 + 轨道 | R341/R361 |
| D99 | `robinduckett/boo-mas/src/main.js` | 67665 / 1532 | `c1d12990c906` | `1d4c81f958c7` | 一致 | 高 | 主循环 / 渲染顺序 / 天气驱动 / 生命周期（补充材料） | frame() 钩子顺序与 dispose | R363 |

## 高价值副本的关键片段（一手源码前几行）

### D101 · `Erkaman/glsl-godrays/index.glsl`

```js
vec3 godrays(
    float density,
    float weight,
    float decay,
```

### D102 · `mrwaked/experiment-lens-lab/src/main.js`

```js
import * as THREE from 'three';
import { createStage, MM } from './core/stage.js';
import { Tweens, smoothstep } from './core/tween.js';
import { createStore, PARAMS, derive, LENSES } from './state.js';
```

### D104 · `SahilK-027/Elemental-Serenity/src/main.js`

```js
import Game from './Game/Game.class.js';
import ResourceLoader from './Game/Utils/ResourceLoader.class.js';
import SeasonManager from './Game/World/Managers/SeasonManager/SeasonManager.class.js';
import EnvironmentTimeManager from './Game/World/Managers/EnvironmentManager/EnvironmentManager.class.js';
```

### D110 · `mrdoob/three.js/examples/js/postprocessing/BokehPass.js`

```js
( function () {

	/**
 * Depth-of-field post-process with bokeh shader
```

### D111 · `（disk-only，报告未覆盖）/（disk-only，报告未覆盖）`

```js
import {
	EventDispatcher,
	MOUSE,
	Quaternion,
```

### D119 · `mrdoob/three.js/src/renderers/shaders/ShaderChunk/tonemapping_pars_fragment.glsl.js`

```js
export default /* glsl */`
#ifndef saturate
// <common> may have defined saturate() already
#define saturate(a) clamp( a, 0.0, 1.0 )
```

### D90 · `robinduckett/boo-mas/src/sky.js`

```js
// Everything above the snow: aurora sky dome, stars, moon, atmosphere halo, planet-wide snowfall.
import * as THREE from 'three';
import { CFG } from './config.js';
import { U, RENDER_ORDER } from './materials.js';
```

### D91 · `robinduckett/boo-mas/src/utils.js`

```js
// Shared math, RNG, noise and geometry helpers.
import * as THREE from 'three';

export const TAU = Math.PI * 2;
```

### D92 · `robinduckett/boo-mas/src/config.js`

```js
// Tunables. Everything gameplay-feel related lives here so it is easy to poke at.
import { RNG } from './utils.js';

export const CFG = {
```

### D93 · `robinduckett/boo-mas/src/fx.js`

```js
// Juice: particles, shockwave rings, the flash that fills a closed loop, fireworks.
import * as THREE from 'three';
import { CFG } from './config.js';
import { U, poolGeometry, RENDER_ORDER } from './materials.js';
```

### D94 · `Legerdo/threejs-vfx/src/vfx/Curtain.js`

```js
import {
  AddEquation,
  Color,
  CustomBlending,
```

### D95 · `makefunstuff/strata-test/eyecandy/1-aurora/aurora.js`

```js
// The aurora itself: a night sky with procedural stars and a Milky Way, additive light curtains
// that wave and ray, a moon, silhouette ridgelines and pines, and a planar mirror — the lake
// samples a second render of the world from below, distorted by ripples and mixed with frost.
import * as THREE from "three";
```

### D96 · `emollick/ai-portals/src/worlds/aurora-fjord.js`

```js
// AURORA FJORD: a polar-night glide down a mirror-still fjord under a sky-wide aurora, past a stilt hamlet,
// a pod of orcas and an avenue of blue icebergs to the Glacier Gate (src/parts/aurora-fjord.js).
//
// Layout: the hero sits at the world origin facing +Z; the camera flies from z ~ +965 toward -Z.
```

### D97 · `kstost/cokacmotion/skills/aimotion/demos/09-gpu-galaxy/main.js`

```js
/*
 * 09 · 20만 개의 별 — a spiral galaxy as ~216,000 GPU point sprites.
 * Every star's position is a closed-form function of (its attributes, t) evaluated in the vertex shader:
 * differential rotation ω(r) moves it around the centre, and a density-wave map squeezes its angle toward
```

### D98 · `LemonFace0309/charles-skills/skills/editing/charles-3d-explainers/kit/engine/props/space.js`

```js
// Space props: a GPS-style satellite, the Moon, a star, a spiral galaxy (with an optional quasar), orbits, a satellite
// constellation, a swarm of thousands of satellites, range spheres and the circle where two of them cross, and an
// asteroid belt. All procedural and seeded: no downloads, the same frame every time.
// Anything that moves has .at(t) or a setter that is a pure function of its input, so the camera body can sample it
```

### D99 · `robinduckett/boo-mas/src/main.js`

```js
// Boo-mas — a small game about a ghost in a Santa hat.
// This file is the conductor: renderer, camera, rules, scoring, and the flow of a night.
import * as THREE from 'three';
import { UnrealBloomPass } from '../vendor/three/addons/postprocessing/UnrealBloomPass.js';
```

## 检索留痕（未取回 / 低价值 / 通道故障）

| 编号 | 检索维度或仓库 | 原因 |
|---|---|---|
| D103 | `seeded procedural random javascript` | 无可用 JS/GLSL 源文件（排除 .d.ts / .min.js / <400B）；候选仓库 `kai9987kai/Neural-network-animation` |
| D105 | `glsl nebula cloud shader` | 无可用 JS/GLSL 源文件（排除 .d.ts / .min.js / <400B）；候选仓库 `LeroyJuanaJenkinz/interstellar-warp-sequence` |
| D106 | `threejs point sprite additive glow` | total_count=0 / 无命中仓库（如实留痕） |
| D107 | `threejs orbitcontrols auto rotate idle` | total_count=0 / 无命中仓库（如实留痕） |
| D108 | `threejs fog exponential2 scene` | total_count=0 / 无命中仓库（如实留痕） |
| D109 | `glsl dithering film grain shader` | total_count=0 / 无命中仓库（如实留痕） |
| D111 | `mrdoob/three.js` | 取证通道临时故障（curl 代理 CONNECT tunnel 502 / 超时），非源码 404；末次尝试：r128/examples/jsm/controls/OrbitControls.js HTTP=0 curl: (28) Operation timed out after 25011 m |
| D112 | `mrdoob/three.js` | 取证通道临时故障（curl 代理 CONNECT tunnel 502 / 超时），非源码 404；末次尝试：r128/examples/jsm/shaders/LuminosityHighPassShader.js HTTP=0 curl: (7) CONNECT tunnel failed, r |
| D113 | `mrdoob/three.js` | 取证通道临时故障（curl 代理 CONNECT tunnel 502 / 超时），非源码 404；末次尝试：r128/examples/jsm/postprocessing/UnrealBloomPass.js HTTP=0 curl: (7) CONNECT tunnel failed, res |
| D114 | `mrdoob/three.js` | 取证通道临时故障（curl 代理 CONNECT tunnel 502 / 超时），非源码 404；末次尝试：r128/examples/jsm/objects/Sky.js HTTP=0 curl: (7) CONNECT tunnel failed, response 502 ｜ r128/ex |
| D115 | `mrdoob/three.js` | 取证通道临时故障（curl 代理 CONNECT tunnel 502 / 超时），非源码 404；末次尝试：r128/src/scenes/FogExp2.js HTTP=0 curl: (7) CONNECT tunnel failed, response 502 |
| D116 | `mrdoob/three.js` | 取证通道临时故障（curl 代理 CONNECT tunnel 502 / 超时），非源码 404；末次尝试：r128/src/renderers/shaders/ShaderChunk/dithering_fragment.glsl.js HTTP=0 curl: (7) CONNECT tunn |
| D117 | `davidbau/seedrandom` | 取证通道临时故障（curl 代理 CONNECT tunnel 502 / 超时），非源码 404；末次尝试：main/seedrandom.js HTTP=0 curl: (7) CONNECT tunnel failed, response 502 ｜ main/lib/alea.js HTTP |
| D118 | `jeromeetienne/threex.volumetricspotlight` | 取证通道临时故障（curl 代理 CONNECT tunnel 502 / 超时），非源码 404；末次尝试：master/threex.volumetricspotlight.js HTTP=0 curl: (7) CONNECT tunnel failed, response 502 ｜ mai |
| D100 | `D100__noliaki-aurora-webgl__shader.d.ts` | 命中但非特效实现（构建配置 / 类型声明），如实标注低价值 |
| D100 | `D100__noliaki-aurora-webgl__webpack.config.js` | 命中但非特效实现（构建配置 / 类型声明），如实标注低价值 |

## 取证时间线与口径校正

1. **指定路径取证**（`_r341_sources.py`）：D90–D99 共 10/10 HIT，369,441 字节，
   10 份 Git blob SHA 与 API `sha` **全部一致**。
2. **广泛检索**（`_r341_wide_search.py`）：10 个全新维度走 `search/repositories`；
   首轮因脚本 stdout 混入状态码导致 0/10（已修复），次轮因未认证 search 限流
   出现 403，节流与筛选修正后 4/10 HIT，`total=0` / 无可用源文件如实留痕。
3. **降级直取**（`_r341_direct_sources.py`）：不经 search，direct raw 取
   `three.js r128` / `seedrandom` / `threex.volumetricspotlight` 具体文件；
   期间代理出现 `CONNECT tunnel failed 502`，同一编号跨运行 HIT/MISS 抖动，
   **据此改为以磁盘副本为唯一事实源**（本文件 + `MANIFEST.json`）。
4. 低价值命中（`D100` 的 `shader.d.ts` / `webpack.config.js`）保留副本但不计入
   「特效实现」，避免把构建配置误称取证成果。

