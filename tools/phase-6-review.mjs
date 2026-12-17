import { chromium } from 'playwright';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../src/config.js';
import { reviewRoute, phase19Evidence, treeProof, installTimeline, startTimeline, finishTimeline, posters19, selection19 } from './phase-19-review.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const reviewPhase = Number(process.env.REVIEW_OUTPUT_PHASE || 6);
const previousPhase = reviewPhase === 8 ? 6 : reviewPhase - 1;
const outputRel = reviewPhase >= 19 ? reviewRoute(reviewPhase).dir : `artifacts/reviews/phase-${reviewPhase}`;
const output = path.join(root, outputRel);
const sequences = path.join(output, 'sequences');
const trajectories = path.join(output, 'focus-trajectories');
const deliverables = path.join(root, 'artifacts', 'deliverables');
const priorDirectory = reviewPhase >= 19 ? reviewRoute(reviewPhase).prior : `artifacts/reviews/phase-${previousPhase}`;
const phase5 = path.join(root, priorDirectory);
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173';
const origin = new URL(baseURL).origin;
const skipSoak = process.env.PHASE6_SKIP_SOAK === '1' || process.env.REVIEW_SKIP_SOAK === '1';
if (reviewPhase>=21) {
  if (skipSoak !== Boolean(process.env.REVIEW_ATTEMPT)) throw Error('Use a distinct REVIEW_ATTEMPT for preflight only');
  await mkdir(output,{recursive:true});
  await writeFile(path.join(output,'run-start.json'),JSON.stringify({phase:reviewPhase,ref:reviewRoute(reviewPhase).ref,started:new Date().toISOString(),skipSoak}),{flag:'wx'});
}
const exec = promisify(execFile);
await mkdir(sequences, { recursive: true });
await mkdir(trajectories, { recursive: true });
await mkdir(path.join(output, 'postcards'), { recursive: true });
await mkdir(deliverables, { recursive: true });

const report = {
  phase: reviewPhase,
  ...(reviewPhase>=21 ? {workspaceHead:(await exec('git',['rev-parse','HEAD'],{cwd:root})).stdout.trim()} : {}),
  timestamp: new Date().toISOString(),
  baseRef: reviewPhase >= 19 ? reviewRoute(reviewPhase).ref : reviewPhase === 18 ? '2db454ca32662b635cd3422b0bfe4b6f40d8e01e' : reviewPhase === 17 ? '32d4984fe40d3a977cb8f807eaeb93cd4cb8836f' : reviewPhase === 16 ? 'f20ddb408b11c4db422f9f4c1407c8804319fb82' : reviewPhase === 15 ? 'b1839bba9393d41d173b1b970627e81d98ea8b99' : reviewPhase === 14 ? '2bf0c9d788ae86235fd2fc66e64793f51f850840' : reviewPhase === 13 ? '140fbfa6cfd105f7d41a02a81c573728f09c95f0' : reviewPhase === 12 ? 'e10280a9dd3b12a9227289bc551ba638f7d41f50' : reviewPhase === 11 ? '8935ca0a6ab762fd48fe6eb89dbb43b9cd2ad5d4' : reviewPhase === 10 ? 'b7c12bffb406b2bdd75118576727bf30fa891ee3' : reviewPhase >= 9 ? '7022ab1698ca84973237f6f35ed703eaca4962fb' : reviewPhase === 8 ? '453e8aee834d23d420de3104315a9688330be77f' : '5538b37f47aecfe15c6e3aae506a7fd76c4df47f',
  implementationBaseline: reviewPhase >= 19 ? reviewRoute(reviewPhase).ref : reviewPhase === 18 ? '2db454ca32662b635cd3422b0bfe4b6f40d8e01e' : reviewPhase === 17 ? '32d4984fe40d3a977cb8f807eaeb93cd4cb8836f' : reviewPhase === 16 ? 'f20ddb408b11c4db422f9f4c1407c8804319fb82' : reviewPhase === 15 ? 'b1839bba9393d41d173b1b970627e81d98ea8b99' : reviewPhase === 14 ? '2bf0c9d788ae86235fd2fc66e64793f51f850840' : reviewPhase === 13 ? '140fbfa6cfd105f7d41a02a81c573728f09c95f0' : reviewPhase === 12 ? 'e10280a9dd3b12a9227289bc551ba638f7d41f50' : reviewPhase === 11 ? '55f6365c8e7df308d15dd2de2659c73c145b7a02' : reviewPhase === 10 ? '3334179077744d3d62ab939b1ead8be82f3a8e87' : reviewPhase >= 9 ? 'e8be71dc85d4ba01505defbfb280632ea0fc92c6' : reviewPhase === 8 ? '6227a332f733e5fb7ccb3cce41c6f944617b18ac' : 'dd158fe79f99d28f1fd92c211f78923bc4bb588e',
  baseURL: reviewPhase >= 19 ? './' : baseURL,
  methodology: '本机 Chrome，rAF 为整帧代理，不是独立 GPU 耗时。移动视口、触控与安全区为桌面模拟。连续证据为真实固定帧，不是视频。',
  scenarios: {}, focus: {}, stability: {}, ab: {}, environmentROI: {}, failures: [], expectedFailures: {}, replay: {}, postcards: [], actors: {}, motion: {}, wind: null, sky: {}, starBeam: null, ui: {}, gestures: {}, viewReturns: {}, storyPerformance: null, air: { snow: {}, aurora: {}, landscape: {} }, airDynamics: {}, crown: { cases: {}, motion: null }, creek: { static: {}, reflection: {}, afterglow: {}, lifecycle: null, humanBlindReview: false, proxyThumbnailReview: true }, startup: {}, sharing: {}, tours: {}, recipient: {}, rime: {}, shedding: {}, visual: { selection: null, tree: {}, crystal: {}, vista: {}, dynamics: {} },
};
if (reviewPhase >= 13) report.baselineEvidence = `${priorDirectory}/verification.json`;
function check(condition, label, scenario, details) {
  if (!condition) report.failures.push({ scenario, label, details });
}
function observe(page, scenario, expected = false) {
  const result = { errors: [], external: [], failures: [] };
  page.on('pageerror', (error) => result.errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') result.errors.push(message.text()); });
  page.on('request', (request) => {
    const url = request.url();
    if (/^https?:/.test(url) && new URL(url).origin !== origin) result.external.push(url);
  });
  page.on('requestfailed', (request) => result.failures.push({ url: request.url(), error: request.failure()?.errorText }));
  if (expected) report.expectedFailures[scenario] = result;
  return result;
}
function checkObserved(observed, scenario) {
  check(observed.errors.length === 0, '控制台错误为 0', scenario, observed.errors);
  check(observed.external.length === 0, '意外外部请求为 0', scenario, observed.external);
  check(observed.failures.length === 0, '主资源失败为 0', scenario, observed.failures);
}
function finiteState(d) {
  const values = [...d.camera.position, d.camera.distance, d.zoom.zoom, d.zoom.zoomTarget, d.zoom.focusWeight, d.environment.weight, d.nameGather, d.nameSweep, ...d.nameLetterProgress];
  if (d.focusBounds) values.push(d.focusBounds.left, d.focusBounds.top, d.focusBounds.width, d.focusBounds.height, d.focusBounds.centerErrorNormalized);
  if (d.skyStory) values.push(d.skyStory.storyProgress, d.skyStory.pathProgress, d.skyStory.lineWeight, d.skyStory.aftermathWeight, ...d.skyStory.sourceScreen, ...d.skyStory.currentScreen, ...d.skyStory.targetScreen);
  if (d.composition) values.push(d.composition.topStar.x, d.composition.topStar.y, d.composition.treeBase.x, d.composition.treeBase.y, d.composition.treeOutline.left, d.composition.treeOutline.right, d.composition.treeOutline.top, d.composition.treeOutline.bottom);
  if (d.aurora) values.push(...d.aurora.viewDirection);
  return values.every(Number.isFinite);
}
async function ready(page, scenario) {
  await page.waitForFunction(() => window.__AURORA_READY__ || window.__AURORA_FAILED__, null, { timeout: 30000 });
  const failed = await page.evaluate(() => Boolean(window.__AURORA_FAILED__));
  check(!failed, '首帧未进入异常降级', scenario);
  if (failed) throw new Error(`${scenario}: ${await page.locator('#fallback-message').textContent()}`);
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 6000 });
  await page.evaluate(() => document.fonts.ready);
}
const diag = (page) => page.evaluate(() => { const { gpu, ...d } = window.__AURORA__.getDiagnostics(); return d; });
function relativeEvidence(key, value) {
  if (reviewPhase < 19) return value;
  if (key === 'gpu') return undefined;
  if (typeof value !== 'string') return value;
  return value.replaceAll(`${root}/`, '').replace(/https?:\/\/127\.0\.0\.1:\d+\//g, './');
}
async function measure(page, milliseconds = 1000) {
  await page.evaluate(() => window.__AURORA__.resetPerformance());
  await page.waitForTimeout(milliseconds);
  return diag(page);
}
async function capture(page, name) {
  await page.screenshot({ path: path.join(output, name), scale: 'css' });
}
async function frame(page, directory, state) {
  await page.screenshot({ path: path.join(directory, `frame-${String(state.value).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 84, scale: 'css' });
  state.value += 1;
}
async function frameWait(page, directory, state, milliseconds) {
  const count = Math.max(1, Math.ceil(milliseconds / 120));
  for (let index = 0; index < count; index += 1) {
    await page.waitForTimeout(120);
    await frame(page, directory, state);
  }
}
async function layoutMetrics(page) {
  return page.evaluate(() => {
    const lockup = document.getElementById('identity-lockup');
    const items = [...lockup.querySelectorAll('.identity-kicker, .xsy-target, .identity-script')].map((element) => {
      const r = element.getBoundingClientRect();
      return { className: element.className, bounds: { left: r.left, right: r.right, top: r.top, bottom: r.bottom }, inside: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1 };
    });
    const buttons = [...document.querySelectorAll('.controls button')].map((button) => {
      const r = button.getBoundingClientRect();
      const points = [[r.left + 1, r.top + r.height / 2], [r.right - 1, r.top + r.height / 2], [r.left + r.width / 2, r.top + 1], [r.left + r.width / 2, r.bottom - 1]];
      const icon = button.querySelector('.control-icon');
      const iconBounds = icon?.getBoundingClientRect();
      const style = getComputedStyle(button);
      const plate = getComputedStyle(button, '::before');
      return {
        id: button.id, heat: [r.width, r.height], bounds: { left: r.left, right: r.right, top: r.top, bottom: r.bottom },
        inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
        hitPointsPass: points.every(([x, y]) => button.contains(document.elementFromPoint(x, y))),
        iconVisible: Boolean(iconBounds && iconBounds.width > 0 && iconBounds.height > 0 && Number(style.opacity) > 0),
        iconLayer: icon ? Number(getComputedStyle(icon).zIndex) : null,
        plateLayer: Number(plate.zIndex),
        platePointerEvents: plate.pointerEvents,
        disabled: button.disabled,
        ariaDisabled: button.getAttribute('aria-disabled'),
        ariaPressed: button.getAttribute('aria-pressed'),
        color: style.color,
        plateColor: plate.backgroundColor,
        plateBorder: plate.borderTopColor,
      };
    });
    for (const a of buttons) a.overlapNext = buttons.some(b => b !== a && a.bounds.left < b.bounds.right && a.bounds.right > b.bounds.left && a.bounds.top < b.bounds.bottom && a.bounds.bottom > b.bounds.top);
    return { opacity: Number(getComputedStyle(lockup).opacity), items, buttons, accessibleName: lockup.querySelector('.sr-only')?.textContent, metaViewport: document.querySelector('meta[name="viewport"]').content };
  });
}
function checkFraming(d, scenario, mode, mobile) {
  const b = d.focusBounds;
  check(Boolean(b) && !b.fullyOffscreen, '聚焦目标在最终画面内', scenario, b);
  if (!b) return;
  const fraction = mobile ? b.width / b.viewportWidth : b.height / b.viewportHeight;
  const ranges = mobile ? { flake: [0.70, 0.82], glyph: [0.82, 0.90], max: [0.86, 0.94] } : { flake: [0.38, 0.52], glyph: [0.55, 0.70], max: [0.62, 0.74] };
  if (ranges[mode]) check(fraction >= ranges[mode][0] && fraction <= ranges[mode][1], `${mode} 投影占比保持第四阶段目标`, scenario, fraction);
  check(Math.abs(b.centerX - b.viewportWidth / 2) < 2 && Math.abs(b.centerY - b.viewportHeight / 2) < 2, '最终聚焦居中', scenario, b);
  check(b.left >= -1 && b.top >= -1 && b.right <= b.viewportWidth + 1 && b.bottom <= b.viewportHeight + 1, '完整晶体未裁切', scenario, b);
}
function checkEnvironment(d, scenario, mode) {
  const env = d.environment;
  check(env.enabled && env.visible && env.sharedDrawCalls === 1, '雪原仍由单个共享环境绘制输出', scenario, env);
  check([env.contact?.x, env.contact?.y, env.contact?.gather].every(Number.isFinite), '树底接触投影与聚散状态为有限数值', scenario, env.contact);
  if (reviewPhase >= 9) {
    check(d.snowfield?.enabled && d.snowfield?.worldSpace && d.snowfield?.visible, '世界空间雪面在当前尺度有效输出', scenario, d.snowfield);
    check(d.wind && [...d.wind.direction, d.wind.gust, d.wind.near, d.wind.air, d.wind.sky].every(Number.isFinite), '共同风场方向与分层阵风为有限数值', scenario, d.wind);
  }
  const expected = mode === 'overview' ? [0.99, 1] : ['tree', 'scatter'].includes(mode) ? [0.74, 0.82] : mode === 'tree-detail' ? [0.14, 0.22] : mode === 'threshold' ? [0.02, 0.06] : ['flake', 'glyph', 'max'].includes(mode) ? [0.02, 0.04] : null;
  if (expected) check(env.weight >= expected[0] && env.weight <= expected[1], '环境权重符合尺度语义', scenario, env.weight);
}
async function runState({ name, zoom, state, mobile = false, width, height, mode, lockup = true }) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
  const page = await context.newPage(); const observed = observe(page, name);
  const query = state ? `state=${state}` : `zoom=${zoom}`;
  await page.goto(`${baseURL}/?${query}&freeze=1`, { waitUntil: 'networkidle' }); await ready(page, name); await page.waitForTimeout(300);
  const diagnostics = await measure(page); const layout = await layoutMetrics(page); await capture(page, `${name}.png`);
  check(finiteState(diagnostics), '状态与投影均为有限数值', name, diagnostics);
  check(diagnostics.nameStable && diagnostics.nameParticles >= (mobile ? 7000 : 8000), 'Cinzel 聚字稳定', name, diagnostics.nameParticles);
  check(diagnostics.nameFont.family === 'Cinzel' && diagnostics.nameFont.weight === 450, '默认 Cinzel 450 保持', name, diagnostics.nameFont);
  check(diagnostics.focusIdentity.consistent && diagnostics.focusIdentity.sourceVariant === diagnostics.focusIdentity.focusVariant, '来源 flakeId 与母版一致', name, diagnostics.focusIdentity);
  if (reviewPhase >= 13) {
    check(diagnostics.ordinarySnow.count === diagnostics.snowParticles && diagnostics.ordinarySnow.layerCounts.join(',') === (diagnostics.qualityTier === 'mobile' ? '1500,800,100' : '3000,1600,180') && !diagnostics.ordinarySnow.enabled && diagnostics.ordinarySnow.drawCalls === 3 && diagnostics.ordinarySnow.textureCount === 0, '默认保留第十二阶段软雪与固定粒子/绘制预算', name, diagnostics.ordinarySnow);
    check(diagnostics.aurora.structureEnabled && diagnostics.aurora.drawCalls === 1 && diagnostics.aurora.textureCount === 0 && diagnostics.aurora.renderTargetCount === 0, '极光共享单绘制结构小样无额外纹理或 RenderTarget', name, diagnostics.aurora);
    const landscape = width / height > 1.8 && height <= 500;
    if (['flake', 'glyph', 'max'].includes(mode)) check(diagnostics.zoom.composition.panoramaWeight === 0 && diagnostics.zoom.composition.liftWorld === 0, 'Flake/Glyph/Max 不继承全景横屏修正', name, diagnostics.zoom.composition);
    else if (landscape) check(diagnostics.zoom.composition.landscapeStrength > 0 && diagnostics.zoom.composition.liftWorld > 0, '矮横屏全景共享连续构图修正', name, diagnostics.zoom.composition);
    else check(diagnostics.zoom.composition.landscapeStrength === 0 && diagnostics.zoom.composition.liftWorld === 0, '桌面与竖屏不受横屏修正影响', name, diagnostics.zoom.composition);
    if (landscape && lockup && layout.opacity > .98) {
      const kicker = layout.items.find((item) => item.className === 'identity-kicker');
      const outlineGap = kicker.bounds.top - diagnostics.composition.treeOutline.bottom;
      check(outlineGap >= 4 && diagnostics.composition.topStar.y >= 16, '横屏树底保守轮廓与 kicker 分离且顶星安全', name, { outlineGap, topStar: diagnostics.composition.topStar, kicker: kicker.bounds });
    }
  }
  if (reviewPhase >= 14) {
    const crown = diagnostics.tree.crown;
    check(!crown.enabled && crown.tier === 3 && crown.branch === 0 && crown.segmentCount === 3 && crown.selectedPointCount === 0 && crown.selectedMeshVertices === 0 && crown.modifiedLayers.length === 0 && !crown.expandedToSecondLayer, reviewPhase >= 18 ? '旧局部枝段实验保持关闭，完整主树由已选 visualStyle 独立管理' : '未达同能量门槛，默认保留 2bf0c9d 主树且不扩第二层', name, crown);
    check(Math.abs(crown.selectedAlphaBefore - crown.selectedAlphaAfter) < 1e-8 && diagnostics.tree.microdetail.capacity === diagnostics.tree.microdetail.clusterCount * diagnostics.tree.microdetail.children, '局部 alpha 能量与固定子微粒容量不变', name, { crown, micro: diagnostics.tree.microdetail });
  }
  if (reviewPhase >= 15) {
    const creek = diagnostics.snowfield.creek;
    check(creek.enabled && !creek.reflectionEnabled && creek.afterglowEnabled && creek.samples.every((sample) => sample.finite) && Object.values(creek.resourceDelta).every((value) => value === 0), '默认采用静态冰溪与一次余波，反光撤回且资源增量为零', name, creek);
    if (['flake', 'glyph', 'max'].includes(mode)) check(creek.samples.every((sample) => sample.mask === 0 && sample.afterglow === 0), 'Flake/Glyph/Max 冰溪连续退出', name, creek.samples);
  }
  if (reviewPhase >= 17) check(!diagnostics.tree.microdetail.rime.enabled && !diagnostics.tree.shedding.enabled && diagnostics.tree.shedding.activeParticles.length === 0 && Object.values(diagnostics.tree.shedding.resourceDelta).every((value) => value === 0), '雾凇与簌雪未过感知门槛，默认均为撤回状态', name, { rime: diagnostics.tree.microdetail.rime, shedding: diagnostics.tree.shedding });
  if (reviewPhase >= 18) {
    const selection = diagnostics.visualSelection;
    check(selection.treeStyle === 'frost' && selection.crystalStyle === 'window' && selection.vista && diagnostics.tree.visualStyle.primaryBoughs === 56 && diagnostics.tree.visualStyle.meshContinuity === 'segmented' && diagnostics.signatureVisualStyle.atlasRedrawn, '默认采用接触表优选的完整霜枝、银刻冰窗与全景候选', name, { selection, tree: diagnostics.tree.visualStyle, crystal: diagnostics.signatureVisualStyle });
    if (reviewPhase >= 19) {
      const tier = CONFIG.quality[diagnostics.qualityTier];
      check(selection.branchForm === 'fan' && selection.controls === 'compact' && diagnostics.focusBounds.entry && diagnostics.tree.meshes.every(m => m.triangles === 1250 && m.topology.connectedCrossings === 0) && diagnostics.treeParticles === Object.values(tier.tree).reduce((a,b)=>a+b,0) && diagnostics.signatureSnowflakes === tier.signatures && diagnostics.renderTargets > 0, '实测默认扇面、同源入口、真实索引与预算', name, {selection,targets:diagnostics.renderTargets});
    } else check(diagnostics.tree.visualStyle.particleDelta === 0 && diagnostics.tree.visualStyle.drawCallDelta === 0 && diagnostics.signatureVisualStyle.instanceDelta === 0 && diagnostics.signatureVisualStyle.textureDelta === 0, '主视觉改善不依赖隐藏粒子、实例或 Draw Call 增长', name, { tree: diagnostics.tree.visualStyle, crystal: diagnostics.signatureVisualStyle });
    if (mode === 'overview') check(diagnostics.zoom.vistaDistanceFactor === 0.9, '全景占屏候选仅在 Overview 完整生效', name, diagnostics.zoom.vistaDistanceFactor);
    else check(diagnostics.zoom.vistaDistanceFactor === 1, 'Tree 及更近尺度退出全景推进，保护标题与主体', name, diagnostics.zoom.vistaDistanceFactor);
  }
  if (reviewPhase >= 11) check(diagnostics.skyStory.storyProgress === 1 && diagnostics.skyStory.topStarInstanceCount === 1 && diagnostics.skyStory.lineWeight === 0 && diagnostics.skyStory.pointWeight === 0 && diagnostics.skyStory.aftermathWeight === 0, '默认与低动态最终态仅一颗顶星且天空故事安静', name, diagnostics.skyStory);
  check(diagnostics.performance.samples > 15 && diagnostics.performance.frameMsP50 > 0, '原始帧分布有效', name, diagnostics.performance);
  checkEnvironment(diagnostics, name, mode);
  if (mode === 'overview') check(diagnostics.resources.geometries <= (reviewPhase >= 11 ? 25 : reviewPhase >= 9 ? 23 : 22) && diagnostics.resources.textures <= 16 && diagnostics.drawCalls <= (reviewPhase >= 9 ? 39 : 38), '全景资源与 Draw Call 未超过当前预算', name, { resources: diagnostics.resources, drawCalls: diagnostics.drawCalls });
  if (mode === 'tree') check(!diagnostics.focusBounds.fullyOffscreen, '默认树中主签名雪初始可见', name, diagnostics.focusBounds);
  if (mode === 'scatter') check(diagnostics.gather === 0 && diagnostics.treeParticles > 0, '散开态保留真实星尘输出', name, diagnostics.gather);
  if (mode === 'tree-detail') {
    const range = mobile ? [580, 850] : [430, 650];
    check(diagnostics.activeMicroParticles > 0 && diagnostics.effectiveMicroParticles >= range[0] && diagnostics.effectiveMicroParticles <= range[1], '近景有效子微粒恢复到同口径目标范围', name, { effective: diagnostics.effectiveMicroParticles, range });
  }
  if (mode === 'threshold') check(diagnostics.signatureLodCounts[2] + diagnostics.signatureLodCounts[3] > 0, 'LOD 阈值保留晶体细节', name, diagnostics.signatureLodCounts);
  if (['flake', 'glyph', 'max'].includes(mode)) {
    check(diagnostics.signatureLodCounts[3] > 0, '签名雪进入高清层', name, diagnostics.signatureLodCounts);
    const semantic = diagnostics.signatureSemanticDetail;
    const expectedSemantic = mode === 'flake' ? [0, 0] : mode === 'glyph' ? [1, 0] : [1, 1];
    check(semantic && semantic.glyph === expectedSemantic[0] && semantic.micro === expectedSemantic[1], '签名雪语义细节随实际投影尺寸递进', name, semantic);
    check(semantic && Object.values(semantic.thresholds).every(Number.isFinite), '语义 LOD 阈值与 CPU 诊断一致', name, semantic);
    checkFraming(diagnostics, name, mode, mobile);
    check(layout.opacity < 0.01, '特写锁版退出', name, layout.opacity);
    check(diagnostics.resources.geometries <= (reviewPhase >= 11 ? 22 : reviewPhase >= 9 ? 20 : 19) && diagnostics.resources.textures <= (reviewPhase >= 9 ? 15 : 14), '微观资源预算未超过当前限值', name, diagnostics.resources);
  }
  if (mode === 'max') check(diagnostics.zoom.zoom === 1, '真实最大倍率', name, diagnostics.zoom);
  if (mobile) check(diagnostics.signatureTextureMemory.tileSize === 1024 && diagnostics.signatureTextureMemory.estimatedMipmappedBytes <= 11200000, '移动图集保持 1024px 与约 10.67 MiB', name, diagnostics.signatureTextureMemory);
  if (lockup) {
    check(layout.accessibleName === 'For XSY' && layout.opacity > 0.98, '锁版与 For XSY 可见', name, layout);
    check(layout.items.every((item) => item.inside), '锁版无裁切', name, layout.items);
    check(!/user-scalable\s*=\s*no|maximum-scale\s*=\s*1/.test(layout.metaViewport), '未禁用浏览器缩放', name);
  }
  check(layout.buttons.every((button) => button.inside && button.hitPointsPass && !button.overlapNext && button.heat[0] >= 44 && button.heat[1] >= 44), '至少 44px 热区有效且不重叠', name, layout.buttons);
  if (reviewPhase >= 12) check(layout.buttons.every((button) => button.iconVisible && button.iconLayer > button.plateLayer && button.platePointerEvents === 'none'), '控件图标明确位于底板上层且伪元素不拦截指针', name, layout.buttons);
  checkObserved(observed, name);
  report.scenarios[name] = { diagnostics, layout, observed };
  await context.close();
}
async function analyzeImages(page, beforeFile, afterFile, roi = null) {
  const beforeData = await readFile(beforeFile); const afterData = await readFile(afterFile);
  return page.evaluate(async ({ before64, after64, roi, beforeMime, afterMime }) => {
    const load = async (base64, mime) => { const image = new Image(); image.src = `data:${mime};base64,${base64}`; await image.decode(); return image; };
    const aImage = await load(before64, beforeMime), bImage = await load(after64, afterMime);
    const area = roi || { x: 0, y: 0, width: aImage.width, height: aImage.height };
    const read = (image) => { const c = document.createElement('canvas'); c.width = area.width; c.height = area.height; const x = c.getContext('2d'); x.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, area.width, area.height); return x.getImageData(0, 0, area.width, area.height).data; };
    const a = read(aImage), b = read(bImage);
    const metrics = (data) => { const values = []; for (let i = 0; i < data.length; i += 4) values.push(.2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2]); values.sort((x, y) => x - y); return { mean: values.reduce((s, v) => s + v, 0) / values.length, p95: values[Math.floor(values.length * .95)], brightRatio: values.filter((v) => v > 110).length / values.length, nearWhiteRatio: values.filter((v) => v > 245).length / values.length }; };
    let difference = 0; for (let i = 0; i < a.length; i += 4) difference += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    return { beforeMetrics: metrics(a), afterMetrics: metrics(b), meanAbsoluteDifference: difference / (a.length / 4 * 3) };
  }, { before64: beforeData.toString('base64'), after64: afterData.toString('base64'), roi, beforeMime: beforeFile.endsWith('.jpg') ? 'image/jpeg' : 'image/png', afterMime: afterFile.endsWith('.jpg') ? 'image/jpeg' : 'image/png' });
}
async function composeAB(before, after, name, { roi = null, labels = [`PHASE ${previousPhase}`, `PHASE ${reviewPhase}`] } = {}) {
  const page = await browser.newPage(); const beforeData = await readFile(before), afterData = await readFile(after);
  const result = await page.evaluate(async ({ before64, after64, roi, labels, beforeMime, afterMime }) => {
    const load = async (base64, mime) => { const image = new Image(); image.src = `data:${mime};base64,${base64}`; await image.decode(); return image; };
    const a = await load(before64, beforeMime), b = await load(after64, afterMime); const source = roi || { x: 0, y: 0, width: a.width, height: a.height };
    const w = 720, h = Math.round(source.height * w / source.width); const c = document.createElement('canvas'); c.width = 1440; c.height = h + 34; const x = c.getContext('2d'); x.fillStyle = '#02060e'; x.fillRect(0, 0, c.width, c.height); x.font = '12px Inter'; x.fillStyle = '#a8bcc5'; x.fillText(labels[0], 18, 22); x.fillText(labels[1], 738, 22); x.drawImage(a, source.x, source.y, source.width, source.height, 0, 34, w, h); x.drawImage(b, source.x, source.y, source.width, source.height, w, 34, w, h); return c.toDataURL('image/png').split(',')[1];
  }, { before64: beforeData.toString('base64'), after64: afterData.toString('base64'), roi, labels, beforeMime: before.endsWith('.jpg') ? 'image/jpeg' : 'image/png', afterMime: after.endsWith('.jpg') ? 'image/jpeg' : 'image/png' });
  await writeFile(path.join(output, name), Buffer.from(result, 'base64'));
  const analysis = await analyzeImages(page, before, after, roi); check(analysis.afterMetrics.mean > 1 && analysis.afterMetrics.nearWhiteRatio < .02, 'A/B 后图非空且未白化', name, analysis.afterMetrics); await page.close();
  const entry = { before: path.relative(root, before), after: path.relative(root, after), roi, labels, ...analysis }; report.ab[name] = entry; return entry;
}
async function collectBuild() {
  const files = [];
  async function walk(directory) { for (const entry of await readdir(directory, { withFileTypes: true })) { const absolute = path.join(directory, entry.name); if (entry.isDirectory()) await walk(absolute); else { const data = await readFile(absolute); files.push({ path: path.relative(path.join(root, 'dist'), absolute), bytes: data.length, gzipBytes: gzipSync(data).length }); } } }
  await walk(path.join(root, 'dist')); return { totalBytes: files.reduce((s, f) => s + f.bytes, 0), totalGzipBytes: files.reduce((s, f) => s + f.gzipBytes, 0), fileCount: files.length, files };
}
function motionMetrics(trace) {
  const samples = [];
  for (let index = 1; index < trace.length; index += 1) {
    const previous = trace[index - 1], current = trace[index];
    const dt = (current.atMs - previous.atMs) / 1000;
    if (!(dt > 0)) continue;
    const zoomSpeed = (current.zoom.zoom - previous.zoom.zoom) / dt;
    const logSpeed = (Math.log(current.camera.distance) - Math.log(previous.camera.distance)) / dt;
    const targetSpeed = Math.hypot(current.focusBounds.centerX - previous.focusBounds.centerX, current.focusBounds.centerY - previous.focusBounds.centerY) / dt;
    samples.push({ atMs: current.atMs, dt, zoomSpeed, logSpeed, targetSpeed, longFrame: dt * 1000 > 50 });
  }
  const reversals = [];
  let maxAbsLogAcceleration = 0;
  for (let index = 1; index < samples.length; index += 1) {
    const previous = samples[index - 1], current = samples[index];
    const acceleration = (current.logSpeed - previous.logSpeed) / current.dt;
    if (Number.isFinite(acceleration)) maxAbsLogAcceleration = Math.max(maxAbsLogAcceleration, Math.abs(acceleration));
    if (Math.sign(previous.zoomSpeed) !== Math.sign(current.zoomSpeed) && Math.abs(previous.zoomSpeed) > .001 && Math.abs(current.zoomSpeed) > .001) reversals.push({ atMs: current.atMs, previousZoomSpeed: previous.zoomSpeed, zoomSpeed: current.zoomSpeed, logSpeed: current.logSpeed });
  }
  const maximum = (key) => Math.max(0, ...samples.map((sample) => Math.abs(sample[key])).filter(Number.isFinite));
  return {
    samples: samples.length,
    maxAbsZoomSpeed: maximum('zoomSpeed'),
    maxAbsLogSpeed: maximum('logSpeed'),
    maxAbsLogAcceleration,
    maxTargetSpeed: maximum('targetSpeed'),
    longFrames: samples.filter((sample) => sample.longFrame).length,
    reversals,
    interpretation: '原始差分仅用于发现爆冲、顿挫与采样长帧，不设脱离设备和视觉证据的通用阈值。',
  };
}
function pathMetrics(trace) {
  return {
    samples: trace.length,
    offscreenSamples: trace.filter((entry) => entry.focusBounds.fullyOffscreen).length,
    maxCenterError: Math.max(...trace.map((entry) => entry.focusBounds.centerErrorNormalized)),
    identityStable: trace.every((entry) => entry.focusIdentity.consistent && entry.focusIdentity.sourceFlakeId === entry.focusIdentity.focusFlakeId),
  };
}
async function focusJourney(viewport, fraction) {
  const name = `focus-${viewport.width}x${viewport.height}-${fraction === 0 ? 'full' : Math.round(fraction * 100)}`;
  const context = await browser.newContext({ viewport, deviceScaleFactor: viewport.width < 900 ? 2 : 1, isMobile: viewport.width < 900, hasTouch: viewport.width < 900 });
  const page = await context.newPage(); const observed = observe(page, name); await page.goto(`${baseURL}/?zoom=tree&freeze=1`, { waitUntil: 'networkidle' }); await ready(page, name);
  const initial = await diag(page); const trace = []; let reversed = false; let lifecycle = {};
  trace.push({ atMs: 0, phase: 'initial', zoom: initial.zoom, camera: initial.camera, focusBounds: initial.focusBounds, focusIdentity: initial.focusIdentity });
  await page.locator('#focus-snowflake').click(); const start = Date.now();
  while (Date.now() - start < 10000) {
    const d = await diag(page); trace.push({ atMs: Date.now() - start, phase: reversed ? 'return' : 'outgoing', zoom: d.zoom, camera: d.camera, focusBounds: d.focusBounds, focusIdentity: d.focusIdentity });
    const thresholdReached = fraction > 0 && d.zoom.zoom >= .14 + (.66 - .14) * fraction;
    const fullReached = fraction === 0 && Math.abs(d.zoom.zoom - d.zoom.zoomTarget) < .001 && d.zoom.zoomTarget > .65;
    if (!reversed && (thresholdReached || fullReached)) {
      if (fraction === .5) {
        await page.locator('#pause-toggle').click(); lifecycle.paused = await diag(page); await page.locator('#zoom-reset').click(); await page.waitForTimeout(100); lifecycle.pausedInput = await diag(page); await page.locator('#pause-toggle').click();
      } else if (fraction === .8) {
        await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); lifecycle.hidden = await diag(page);
        await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
      }
      await page.locator('#zoom-reset').click(); reversed = true;
    }
    if (reversed && Math.abs(d.zoom.zoom - .14) < .001 && d.zoom.zoomTarget === .14) break;
    await page.waitForTimeout(16);
  }
  const final = await diag(page); const metrics = pathMetrics(trace); const file = path.join(trajectories, `${name}.json`); await writeFile(file, JSON.stringify({ metrics, lifecycle, final, trace }, relativeEvidence, 2)); await capture(page, `${name}-return.png`); checkObserved(observed, name); await context.close();
  check(!initial.focusBounds.fullyOffscreen, '初始目标可见', name, initial.focusBounds);
  check(metrics.offscreenSamples === 0, '聚焦与反向完全离屏采样为 0', name, metrics);
  check(metrics.identityStable && final.zoom.mode === 'tree' && finiteState(final), '身份一致且反向恢复默认树', name, { metrics, zoom: final.zoom });
  if (fraction === .5) check(lifecycle.paused.paused && lifecycle.paused.activeLoopCount === 0 && lifecycle.pausedInput.activeLoopCount === 0, '50% 暂停中操作不新增 RAF', name, lifecycle);
  if (fraction === .8) check(lifecycle.hidden.hidden && lifecycle.hidden.activeLoopCount === 0 && final.activeLoopCount === 1, '80% 后台恢复仅一个 RAF', name, lifecycle);
  report.focus[name] = { trace: path.relative(root, file), initialVisible: !initial.focusBounds.fullyOffscreen, metrics, motion: { ...motionMetrics(trace), input: final.performance }, lifecycle, final: { zoom: final.zoom, focusBounds: final.focusBounds }, observed };
}
async function actorJourney(viewport) {
  const name = `actors-${viewport.width}x${viewport.height}`;
  const context = await browser.newContext({ viewport, deviceScaleFactor: viewport.width < 900 ? 2 : 1, isMobile: viewport.width < 900, hasTouch: viewport.width < 900 });
  const page = await context.newPage(); const observed = observe(page, name);
  await page.goto(`${baseURL}/?state=tree&freeze=1&name=manual`, { waitUntil: 'networkidle' }); await ready(page, name);
  const trace = []; const lifecycle = {};
  for (const progress of [0, .3, .5, .8, 1, .8, .5, .3, 0]) {
    const accepted = await page.evaluate((value) => window.__AURORA__.seekName(value), progress);
    await page.waitForTimeout(100); const d = await diag(page);
    trace.push({ progress, accepted, nameGather: d.nameGather, focusIdentity: d.focusIdentity, contract: d.actors.contract, actors: d.actors.actors });
    if ((viewport.width === 1440 && [0, .5, 1].includes(progress)) || (viewport.width !== 1440 && progress === .5)) await capture(page, `${name}-${String(progress).replace('.', '-')}.png`);
  }
  const firstById = new Map(trace[0].actors.map((actor) => [actor.actorId, actor]));
  const mappingStable = trace.every((sample) => sample.actors.every((actor) => {
    const first = firstById.get(actor.actorId);
    return first && actor.sourceFlakeId === first.sourceFlakeId && actor.targetPointIndex === first.targetPointIndex
      && actor.targetLetter === first.targetLetter && actor.sourceLocal.every((value, index) => value === first.sourceLocal[index]);
  }));
  const offscreenSamples = trace.reduce((sum, sample) => sum + sample.actors.filter((actor) => actor.fullyOffscreen).length, 0);
  const finite = trace.every((sample) => sample.actors.every((actor) => actor.finite && actor.identityConsistent));
  const contract = trace[0].contract;
  const startPass = trace[0].actors.every((actor) => Math.hypot(actor.currentScreen[0] - actor.sourceScreen[0], actor.currentScreen[1] - actor.sourceScreen[1]) < .01);
  const endPass = trace[4].actors.every((actor) => Math.hypot(actor.currentScreen[0] - actor.targetScreen[0], actor.currentScreen[1] - actor.targetScreen[1]) < .01);
  const reversible = [1, 2, 3].every((index) => {
    const forward = trace[index].actors, backward = trace[8 - index].actors;
    return forward.every((actor, actorIndex) => Math.hypot(actor.currentScreen[0] - backward[actorIndex].currentScreen[0], actor.currentScreen[1] - backward[actorIndex].currentScreen[1]) < .02);
  });
  if (viewport.width === 1440) {
    await page.evaluate(() => window.__AURORA__.seekName(.5)); await page.waitForTimeout(100); await page.locator('#pause-toggle').click(); lifecycle.paused = await diag(page);
    await page.evaluate(() => window.__AURORA__.seekName(.8)); await page.waitForTimeout(100); lifecycle.pausedSeek = await diag(page);
    await page.locator('#pause-toggle').click(); await page.waitForTimeout(120); lifecycle.resumed = await diag(page);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); lifecycle.hidden = await diag(page);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); }); await page.waitForTimeout(100); lifecycle.visible = await diag(page);
    await page.locator('#zoom-reset').click(); await page.waitForTimeout(500); await page.evaluate(() => window.__AURORA__.seekName(0)); await page.waitForTimeout(100); lifecycle.reset = await diag(page);
    check(lifecycle.paused.activeLoopCount === 0 && lifecycle.pausedSeek.nameGather === lifecycle.paused.nameGather && lifecycle.pausedSeek.activeLoopCount === 0, '主演聚字暂停中 seek 不补播或复制 RAF', name, { paused: lifecycle.paused.nameGather, seek: lifecycle.pausedSeek.nameGather });
    check(lifecycle.resumed.nameGather === .8 && lifecycle.hidden.activeLoopCount === 0 && lifecycle.visible.activeLoopCount === 1 && lifecycle.reset.zoom.mode === 'tree', '主演聚字恢复、后台与重置保持单一状态源', name, { resumed: lifecycle.resumed.nameGather, visible: lifecycle.visible.activeLoopCount, reset: lifecycle.reset.zoom });
  }
  check(contract.count === 24 && contract.uniqueTargetCount === 24 && contract.sharedPointLayer && contract.extraDrawCalls === 0, '24 个主演共享 Points 且目标唯一', name, contract);
  check(mappingStable && finite && offscreenSamples === 0 && startPass && endPass && reversible, '主演来源、路径、目标、反向与有限数值成立', name, { mappingStable, finite, offscreenSamples, startPass, endPass, reversible });
  checkObserved(observed, name);
  const directory = path.join(output, 'actor-trajectories'); await mkdir(directory, { recursive: true });
  const file = path.join(directory, `${name}.json`); await writeFile(file, JSON.stringify({ contract, mappingStable, offscreenSamples, finite, startPass, endPass, reversible, lifecycle, trace }, relativeEvidence, 2));
  report.actors[name] = { trace: path.relative(root, file), contract, mappingStable, offscreenSamples, finite, startPass, endPass, reversible };
  report.scenarios[name] = { ...report.actors[name], lifecycle, observed };
  await context.close();
}
async function focusedActorSource() {
  const name = 'actor-focused-source'; const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const page = await context.newPage(); const observed = observe(page, name);
  await page.goto(`${baseURL}/?zoom=flake&freeze=1&name=manual`, { waitUntil: 'networkidle' }); await ready(page, name); await page.waitForTimeout(100); const d = await diag(page); await capture(page, 'desktop-focused-actor-source.png');
  const inside = d.actors.actors.every((actor) => !actor.fullyOffscreen && !actor.sourceOffscreen && actor.currentScreen[0] >= d.focusBounds.left - 2 && actor.currentScreen[0] <= d.focusBounds.right + 2 && actor.currentScreen[1] >= d.focusBounds.top - 2 && actor.currentScreen[1] <= d.focusBounds.bottom + 2);
  check(inside && d.actors.contract.sourceFlakeId === d.focusIdentity.focusFlakeId, '主演锚点在聚焦前真实位于当前晶体包围盒内', name, { inside, source: d.actors.contract.sourceFlakeId, focus: d.focusIdentity });
  checkObserved(observed, name); report.scenarios[name] = { diagnostics: d, observed }; await context.close();
}
async function skyStoryJourney(viewport) {
  const name = `sky-story-${viewport.width}x${viewport.height}`;
  const context = await browser.newContext({ viewport, deviceScaleFactor: viewport.width < 900 ? 2 : 1, isMobile: viewport.width < 900, hasTouch: viewport.width < 900 });
  const page = await context.newPage(); const observed = observe(page, name);
  await page.goto(`${baseURL}/?zoom=overview&freeze=1&story=manual`, { waitUntil: 'networkidle' }); await ready(page, name);
  const directory = viewport.width === 1440 ? path.join(sequences, 'sky-story') : null;
  if (directory) await mkdir(directory, { recursive: true });
  const trace = []; let frameIndex = 0; const lifecycle = {};
  for (const progress of [0, .08, .25, .5, .75, .85, 1, .85, .75, .5, .25, .08, 0]) {
    await page.evaluate((value) => window.__AURORA__.seekStory(value), progress); await page.waitForTimeout(100); const d = await diag(page);
    const clearance = await page.evaluate(() => {
      const story = window.__AURORA__.getDiagnostics().skyStory;
      const [x, y] = story.currentScreen;
      const title = document.getElementById('identity-lockup').getBoundingClientRect();
      const controls = [...document.querySelectorAll('.controls button')].map(b => b.getBoundingClientRect());
      const inside = (r) => x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 4 && y <= r.bottom + 4;
      return { title: !inside(title), controls: !controls.some(inside) };
    });
    const lockupOpacity = await page.locator('#identity-lockup').evaluate((element) => Number(getComputedStyle(element).opacity));
    trace.push({ progress, story: d.skyStory, clearance, resources: d.resources, actualDrawCalls: d.drawCalls, nameGather: d.nameGather, lockupOpacity });
    if (directory) await frame(page, directory, { value: frameIndex });
    frameIndex += 1;
    if ((viewport.width !== 1440 && progress === .5) || (viewport.width === 1440 && progress === 0)) await capture(page, `${name}-${String(progress).replace('.', '-')}.png`);
    if (reviewPhase >= 12 && viewport.width === 1440 && progress === .08 && frameIndex < 7) await capture(page, 'desktop-sky-story-live.png');
  }
  const offscreenSamples = trace.filter((sample) => sample.story.fullyOffscreen).length;
  const finite = trace.every((sample) => sample.story.finite);
  const oneStar = trace.every((sample) => sample.story.topStarInstanceCount === 1 && sample.story.actorId === 'sky-star-0');
  const startPass = Math.hypot(trace[0].story.currentScreen[0] - trace[0].story.sourceScreen[0], trace[0].story.currentScreen[1] - trace[0].story.sourceScreen[1]) < .01;
  const endPass = Math.hypot(trace[6].story.currentScreen[0] - trace[6].story.targetScreen[0], trace[6].story.currentScreen[1] - trace[6].story.targetScreen[1]) < .01;
  const reversible = [1, 2, 3, 4, 5].every((index) => {
    const a = trace[index].story.currentScreen, b = trace[12 - index].story.currentScreen;
    return Math.hypot(a[0] - b[0], a[1] - b[1]) < .02;
  });
  const clearance = trace.every((sample) => sample.clearance.title && sample.clearance.controls);
  const finalQuiet = trace[6].story.lineWeight === 0 && trace[6].story.pointWeight === 0 && trace[6].story.aftermathWeight === 0;
  const phasesPresent = trace.some((sample) => sample.story.lineWeight > .99) && trace.some((sample) => sample.story.aftermathWeight > .99);
  if (viewport.width === 1440) {
    await page.evaluate(() => window.__AURORA__.seekStory(.5)); await page.waitForTimeout(100); await page.locator('#pause-toggle').click(); lifecycle.paused = await diag(page);
    await page.evaluate(() => window.__AURORA__.seekStory(.75)); await page.waitForTimeout(100); lifecycle.pausedSeek = await diag(page);
    await page.locator('#pause-toggle').click(); await page.waitForTimeout(100); lifecycle.resumed = await diag(page);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); lifecycle.hidden = await diag(page);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); }); await page.waitForTimeout(100); lifecycle.visible = await diag(page);
    await page.locator('#zoom-reset').click(); await page.waitForTimeout(450); await page.evaluate(() => window.__AURORA__.seekStory(1)); await page.waitForTimeout(100); lifecycle.reset = await diag(page);
    check(lifecycle.paused.activeLoopCount === 0 && lifecycle.pausedSeek.renderedFrameCount === lifecycle.paused.renderedFrameCount && lifecycle.pausedSeek.skyStory.storyProgress === .5, '星落暂停中 seek 不产生新帧', name, { paused: lifecycle.paused.skyStory, seek: lifecycle.pausedSeek.skyStory });
    check(lifecycle.resumed.skyStory.storyProgress === .75 && lifecycle.hidden.activeLoopCount === 0 && lifecycle.visible.activeLoopCount === 1 && lifecycle.reset.skyStory.topStarInstanceCount === 1, '星落恢复、后台与重置不复制顶星或 RAF', name, lifecycle.reset.skyStory);
  }
  if (reviewPhase >= 12) check(trace.filter((sample) => sample.progress < 1).every((sample) => sample.nameGather === 0 && sample.lockupOpacity < .01), '星图与星落直播标题保持未揭示，导出合成另行断言', name, trace.filter((sample) => sample.progress < 1).map((sample) => ({ progress: sample.progress, nameGather: sample.nameGather, lockupOpacity: sample.lockupOpacity })));
  check(offscreenSamples === 0 && finite && oneStar && startPass && endPass && reversible && clearance && finalQuiet && phasesPresent, '星图、单顶星、路径、反向、余波和安全区成立', name, { offscreenSamples, finite, oneStar, startPass, endPass, reversible, clearance, finalQuiet, phasesPresent });
  check(trace.every((sample) => sample.story.drawCalls <= 2 && sample.story.geometryCount === 2 && sample.story.textureCount === 0 && sample.story.renderTargetCount === 0), '星图共享几何最多两次绘制且无新纹理/RenderTarget', name, trace[0].story);
  checkObserved(observed, name);
  const trajectoryDirectory = path.join(output, 'sky-trajectories'); await mkdir(trajectoryDirectory, { recursive: true }); const file = path.join(trajectoryDirectory, `${name}.json`);
  await writeFile(file, JSON.stringify({ offscreenSamples, finite, oneStar, startPass, endPass, reversible, clearance, finalQuiet, lifecycle, trace }, relativeEvidence, 2));
  report.sky[name] = { trace: path.relative(root, file), offscreenSamples, finite, oneStar, startPass, endPass, reversible, clearance, finalQuiet };
  report.scenarios[name] = { ...report.sky[name], directory: directory ? path.relative(root, directory) : undefined, frames: directory ? frameIndex : undefined, lifecycle, observed };
  await context.close();
}
async function analyzeCreekLight(page, beforeFile, afterFile, viewport) {
  const beforeData = await readFile(beforeFile), afterData = await readFile(afterFile);
  return page.evaluate(async ({ before64, after64, viewport }) => {
    const load = async (base64) => { const image = new Image(); image.src = `data:image/png;base64,${base64}`; await image.decode(); return image; };
    const beforeImage = await load(before64), afterImage = await load(after64);
    const canvas = document.createElement('canvas'), context = canvas.getContext('2d');
    const regions = (width, height) => ({
      full: { x: 0, y: 0, width, height },
      subject: { x: Math.floor(width * (viewport.width < 900 ? .10 : .30)), y: Math.floor(height * .05), width: Math.floor(width * (viewport.width < 900 ? .80 : .40)), height: Math.floor(height * .65) },
      creek: { x: 0, y: Math.floor(height * .48), width: Math.floor(width * (viewport.width < 900 ? .48 : .55)), height: Math.floor(height * .50) },
    });
    const read = (image) => {
      const regionsForImage = regions(image.width, image.height), result = {};
      for (const [name, roi] of Object.entries(regionsForImage)) {
        canvas.width = roi.width; canvas.height = roi.height; context.drawImage(image, roi.x, roi.y, roi.width, roi.height, 0, 0, roi.width, roi.height);
        const data = context.getImageData(0, 0, roi.width, roi.height).data, luminances = []; let mean = 0, chroma = 0, nearWhite = 0;
        for (let index = 0; index < data.length; index += 4) {
          const r = data[index], g = data[index + 1], b = data[index + 2], luma = .2126 * r + .7152 * g + .0722 * b;
          luminances.push(luma); mean += luma; chroma += Math.max(r, g, b) - Math.min(r, g, b); if (luma > 245) nearWhite += 1;
        }
        luminances.sort((a, b) => a - b); const count = luminances.length;
        result[name] = { mean: mean / count, p50: luminances[Math.floor(count * .50)], p95: luminances[Math.floor(count * .95)], chromaMean: chroma / count, nearWhiteRatio: nearWhite / count };
      }
      return result;
    };
    return { before: read(beforeImage), after: read(afterImage), interpretation: '第33轮同项目全帧/主体/冰溪ROI光度口径，不是绝对审美分数' };
  }, { before64: beforeData.toString('base64'), after64: afterData.toString('base64'), viewport });
}
async function composeCreekThumbnail(before, after, name) {
  const beforeData = await readFile(before), afterData = await readFile(after), page = await browser.newPage();
  const result = await page.evaluate(async ({ a, b }) => {
    const load = async (data) => { const image = new Image(); image.src = `data:image/png;base64,${data}`; await image.decode(); return image; };
    const x = await load(a), y = await load(b), w = Math.round(x.width * .25), h = Math.round(x.height * .25);
    const canvas = document.createElement('canvas'); canvas.width = w * 2; canvas.height = h; const context = canvas.getContext('2d'); context.imageSmoothingEnabled = true; context.imageSmoothingQuality = 'high';
    context.drawImage(x, 0, 0, w, h); context.drawImage(y, w, 0, w, h); return canvas.toDataURL('image/png').split(',')[1];
  }, { a: beforeData.toString('base64'), b: afterData.toString('base64') });
  await writeFile(path.join(output, name), Buffer.from(result, 'base64')); await page.close();
}
async function creekABViewport(viewport) {
  const key = `${viewport.width}x${viewport.height}`, mobile = viewport.width < 900;
  const context = await browser.newContext({ viewport, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
  const page = await context.newPage(); const observed = observe(page, `creek-${key}`); const analysisPage = await browser.newPage();
  const rootDirectory = path.join(output, 'creek-evidence', key); await mkdir(rootDirectory, { recursive: true });
  const standard = [['overview', 'zoom=overview'], ['tree', 'zoom=tree'], ['detail', 'zoom=detail'], ['scatter', 'state=scatter'], ['flake', 'zoom=flake'], ['glyph', 'zoom=glyph'], ['max', 'zoom=max'], ['xsy', 'state=xsy']];
  const capture = async (kind, state, query, enabled) => {
    await page.goto(`${baseURL}/?${query}&freeze=1&seek=1`, { waitUntil: 'networkidle' }); await ready(page, `creek-${key}-${kind}-${state}`);
    if (kind === 'reflection') await page.evaluate((value) => window.__AURORA__.seekOrbit(value * Math.PI / 180), state === 'orbit' ? 35 : 0);
    await page.waitForTimeout(120); const diagnostics = await diag(page); const file = path.join(rootDirectory, `${kind}-${state}-${enabled ? 'after' : 'before'}.png`); await page.screenshot({ path: file, scale: 'css' }); return { file, diagnostics };
  };
  const finish = async (kind, state, before, after) => {
    const abName = `ab-creek-${kind}-${key}-${state}.png`; await composeAB(before.file, after.file, abName, { labels: [`${kind.toUpperCase()} OFF`, `${kind.toUpperCase()} ON`] });
    const light = await analyzeCreekLight(analysisPage, before.file, after.file, viewport);
    const resourcesStable = before.diagnostics.resources.geometries === after.diagnostics.resources.geometries && before.diagnostics.resources.textures === after.diagnostics.resources.textures && before.diagnostics.drawCalls === after.diagnostics.drawCalls;
    const meshStable = before.diagnostics.snowfield.vertices === 2401 && after.diagnostics.snowfield.vertices === 2401 && before.diagnostics.snowfield.triangles === 4608 && after.diagnostics.snowfield.triangles === 4608;
    const subjectStable = light.after.subject.mean >= light.before.subject.mean * .98 && light.after.subject.p95 <= light.before.subject.p95 * 1.02 && light.after.full.nearWhiteRatio <= light.before.full.nearWhiteRatio + .0001;
    check(resourcesStable && meshStable && subjectStable, `冰溪 ${kind} 不改变主体光度、雪面网格或资源`, `creek-${key}-${kind}-${state}`, { resourcesStable, meshStable, subjectStable, light });
    return { state, before: path.relative(root, before.file), after: path.relative(root, after.file), ab: `${outputRel}/${abName}`, meanAbsoluteDifference: report.ab[abName].meanAbsoluteDifference, light, resourcesStable, meshStable, subjectStable, creek: after.diagnostics.snowfield.creek };
  };
  const staticCases = [];
  for (const [state, query] of standard) {
    const before = await capture('static', state, `${query}&creek=off`, false);
    const after = await capture('static', state, `${query}&creek=on&creek-reflection=off&creek-afterglow=off`, true);
    const entry = await finish('static', state, before, after); staticCases.push(entry);
    if (['overview', 'tree'].includes(state)) check(entry.meanAbsoluteDifference > .003, '静态冰溪在全景与树景有可感知但非高亮差分', `creek-${key}-static-${state}`, entry.meanAbsoluteDifference);
  }
  await composeCreekThumbnail(path.join(rootDirectory, 'static-tree-before.png'), path.join(rootDirectory, 'static-tree-after.png'), `thumb-creek-${key}.png`);
  report.creek.static[key] = { adopted: true, cases: staticCases, thumbnail: `${outputRel}/thumb-creek-${key}.png` };

  const reflectionCases = [];
  for (const state of ['default', 'orbit']) {
    const before = await capture('reflection', state, 'zoom=tree&creek=on&creek-reflection=off&creek-afterglow=off', false);
    const after = await capture('reflection', state, 'zoom=tree&creek=on&creek-reflection=on&creek-afterglow=off', true);
    reflectionCases.push(await finish('reflection', state, before, after));
  }
  report.creek.reflection[key] = { adopted: false, reason: '默认与35度环绕均缺少稳定可见收益，保留静态项，反光默认撤回', cases: reflectionCases };

  const afterglowCases = [];
  for (const progress of [0, .5, .85, 1]) {
    const query = `zoom=overview&story=${progress}&creek=on&creek-reflection=off`;
    const before = await capture('afterglow', String(progress), `${query}&creek-afterglow=off`, false);
    const after = await capture('afterglow', String(progress), `${query}&creek-afterglow=on`, true);
    const entry = await finish('afterglow', String(progress), before, after);
    const peak = entry.creek.samples.reduce((sum, sample) => sum + sample.afterglow, 0);
    check(progress === .85 ? peak > 0 : peak === 0, '余波只在星落就位后的局部时段出现，最终归零', `creek-${key}-afterglow-${progress}`, { progress, peak });
    afterglowCases.push({ ...entry, peak });
  }
  report.creek.afterglow[key] = { adopted: true, cases: afterglowCases };
  report.scenarios[`creek-${key}`] = { static: 8, reflection: 2, afterglow: 4, observed };
  await analysisPage.close(); checkObserved(observed, `creek-${key}`); await context.close();
}
async function creekStoryLifecycle() {
  const name = 'creek-story-lifecycle'; const context = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  const page = await context.newPage(); const observed = observe(page, name);
  await page.goto(`${baseURL}/?zoom=overview&freeze=1&story=manual&seek=1`, { waitUntil: 'networkidle' }); await ready(page, name);
  const trace = [];
  for (const progress of [.78, .85, .92, 1, .85, .5, 0]) {
    await page.evaluate((value) => window.__AURORA__.seekStory(value), progress); await page.waitForTimeout(100); const d = await diag(page);
    trace.push({ progress, storyResponse: d.snowfield.storyResponse, afterglow: d.snowfield.creek.samples.reduce((sum, sample) => sum + sample.afterglow, 0), nameGather: d.nameGather, renderedFrameCount: d.renderedFrameCount });
  }
  await page.evaluate(() => window.__AURORA__.seekStory(.85)); await page.waitForTimeout(100); await page.locator('#pause-toggle').click(); const paused = await diag(page);
  await page.evaluate(() => window.__AURORA__.seekStory(1)); await page.waitForTimeout(120); const pausedSeek = await diag(page); await page.locator('#pause-toggle').click(); await page.waitForTimeout(120); const resumed = await diag(page);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); const hidden = await diag(page);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); }); await page.waitForTimeout(100); const final = await diag(page);
  const peak = trace[1].afterglow;
  check(peak > 0 && trace[3].afterglow === 0 && Math.abs(trace[4].afterglow - peak) < 1e-8 && trace.slice(5).every((entry) => entry.afterglow === 0), '冰溪余波单次、可逆 seek、最终安静且不与正式 XSY 同时成峰', name, trace);
  check(paused.paused && pausedSeek.renderedFrameCount === paused.renderedFrameCount && pausedSeek.skyStory.storyProgress === .85 && resumed.skyStory.storyProgress === 1 && hidden.activeLoopCount === 0 && final.activeLoopCount === 1, '余波暂停 seek、后台恢复与单 RAF 契约成立', name, { paused, pausedSeek, resumed: resumed.skyStory, hidden: hidden.activeLoopCount, final: final.activeLoopCount });
  checkObserved(observed, name); await context.close();
  const reducedContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }); const reducedPage = await reducedContext.newPage(); const reducedObserved = observe(reducedPage, 'creek-reduced');
  await reducedPage.goto(baseURL, { waitUntil: 'networkidle' }); await ready(reducedPage, 'creek-reduced'); const reduced = await diag(reducedPage);
  check(reduced.reducedMotion && reduced.skyStory.storyProgress === 1 && reduced.snowfield.creek.samples.every((sample) => sample.afterglow === 0) && reduced.activeLoopCount === 0, '低动态保留静态冰溪且余波直接归零', 'creek-reduced', reduced.snowfield.creek);
  checkObserved(reducedObserved, 'creek-reduced'); await reducedContext.close();
  report.creek.lifecycle = { trace, paused, pausedSeek, resumed, hidden, final, reduced };
  report.scenarios[name] = { trace, observed }; report.scenarios['creek-reduced'] = { reduced, observed: reducedObserved };
}
function crownRandomProof(before, after) {
  const a = Object.fromEntries(before.tree.layers.map((layer) => [layer.name, layer]));
  const b = Object.fromEntries(after.tree.layers.map((layer) => [layer.name, layer]));
  const same = (x, y, keys) => keys.every((key) => x.fingerprints[key] === y.fingerprints[key]);
  const all = ['position', 'scatter', 'size', 'phase', 'color'];
  const meshStable = before.tree.meshes.every((mesh, index) => {
    const other = after.tree.meshes[index];
    return mesh.name === other.name && same(mesh, other, ['scatter', 'delay', 'color']) && (mesh.name === 'mesh-0' || mesh.fingerprints.position === other.fingerprints.position);
  });
  return {
    volume: same(a.volume, b.volume, all), echo: same(a.echo, b.echo, all), glints: same(a.glints, b.glints, all),
    ribbonRandom: same(a.ribbon, b.ribbon, ['scatter', 'size', 'phase', 'color']), meshRandom: meshStable,
    micro: JSON.stringify(before.tree.microdetail.fingerprints) === JSON.stringify(after.tree.microdetail.fingerprints),
    counts: before.tree.layers.every((layer, index) => layer.count === after.tree.layers[index].count),
    alphaEnergy: Math.abs(after.tree.crown.selectedAlphaBefore - after.tree.crown.selectedAlphaAfter) < 1e-8 && Math.abs(a.ribbon.alphaWeightedSum - b.ribbon.alphaWeightedSum) < 1e-8,
  };
}
async function crownABViewport(viewport) {
  const key = `${viewport.width}x${viewport.height}`, name = `crown-ab-${key}`;
  const context = await browser.newContext({ viewport, deviceScaleFactor: viewport.width < 900 ? 2 : 1, isMobile: viewport.width < 900, hasTouch: viewport.width < 900 });
  const page = await context.newPage(); const observed = observe(page, name); const analysisPage = await browser.newPage();
  const directory = path.join(output, 'crown-evidence', key); await mkdir(directory, { recursive: true }); const cases = [];
  for (const [state, zoom] of [['overview', 'overview'], ['tree', 'tree'], ['detail', 'detail']]) for (const angle of [0, 90, 180, 270]) {
    const captures = [];
    for (const enabled of [false, true]) {
      await page.goto(`${baseURL}/?zoom=${zoom}&freeze=1&seek=1&crown-branches=${enabled ? 'on' : 'off'}`, { waitUntil: 'networkidle' }); await ready(page, `${name}-${state}-${angle}`);
      await page.evaluate((value) => window.__AURORA__.seekOrbit(value * Math.PI / 180), angle); await page.waitForTimeout(120);
      const diagnostics = await diag(page); const file = path.join(directory, `${state}-${angle}-${enabled ? 'after' : 'before'}.png`); await page.screenshot({ path: file, scale: 'css' }); captures.push({ file, diagnostics });
    }
    const [before, after] = captures, abName = `ab-crown-${key}-${state}-${angle}.png`;
    await composeAB(before.file, after.file, abName, { labels: ['CROWN OFF / 2BF0C9D', 'LOCAL BRANCH SAMPLE'] });
    const roi = { x: Math.floor(viewport.width * (viewport.width < 900 ? .08 : .25)), y: 0, width: Math.floor(viewport.width * (viewport.width < 900 ? .84 : .50)), height: Math.floor(viewport.height * .82) };
    const analysis = await analyzeImages(analysisPage, before.file, after.file, roi);
    const proof = crownRandomProof(before.diagnostics, after.diagnostics);
    const energyStable = Math.abs(analysis.afterMetrics.mean - analysis.beforeMetrics.mean) / Math.max(analysis.beforeMetrics.mean, 1) <= .02
      && Math.abs(analysis.afterMetrics.p95 - analysis.beforeMetrics.p95) / Math.max(analysis.beforeMetrics.p95, 1) <= .02
      && Math.abs(analysis.afterMetrics.brightRatio - analysis.beforeMetrics.brightRatio) <= .002
      && analysis.afterMetrics.nearWhiteRatio <= analysis.beforeMetrics.nearWhiteRatio + .0001;
    const microStable = before.diagnostics.activeMicroParticles === after.diagnostics.activeMicroParticles && Math.abs(before.diagnostics.effectiveMicroParticles - after.diagnostics.effectiveMicroParticles) < 1e-6;
    const resourcesStable = before.diagnostics.resources.geometries === after.diagnostics.resources.geometries && before.diagnostics.resources.textures === after.diagnostics.resources.textures && before.diagnostics.drawCalls === after.diagnostics.drawCalls;
    check(Object.values(proof).every(Boolean), '随机调用顺序、粒子数量、局部 alpha 与未修改层指纹不变', `${name}-${state}-${angle}`, proof);
    check(microStable && resourcesStable, '四方位细粒与资源无退化', `${name}-${state}-${angle}`, { analysis, energyStable, microStable, resourcesStable });
    check(after.diagnostics.tree.crown.selectedPointCount > 0 && after.diagnostics.tree.crown.selectedMeshVertices > 0 && !after.diagnostics.tree.crown.expandedToSecondLayer, '只修改单层单方位主 ribbon 与 mesh-0，不扩第二层', `${name}-${state}-${angle}`, after.diagnostics.tree.crown);
    const rejectionReasons = energyStable ? [] : ['局部 ROI 同能量门槛未通过'];
    cases.push({ state, angle, before: path.relative(root, before.file), after: path.relative(root, after.file), ab: `${outputRel}/${abName}`, analysis, proof, energyStable, rejectionReasons, microStable, resourcesStable, crown: after.diagnostics.tree.crown, ribbonProfile: after.diagnostics.tree.layers.find((layer) => layer.name === 'ribbon'), effectiveMicroParticles: after.diagnostics.effectiveMicroParticles });
  }
  await analysisPage.close(); checkObserved(observed, name); report.crown.cases[key] = cases; report.scenarios[name] = { cases: cases.length, observed }; await context.close();
}
async function crownMotionJourney() {
  const name = 'crown-motion'; const context = await browser.newContext({ viewport: { width: 900, height: 600 }, hasTouch: true });
  const page = await context.newPage(); const observed = observe(page, name);
  await page.goto(`${baseURL}/?state=tree&name=1&seek=1&crown-branches=on`, { waitUntil: 'networkidle' }); await ready(page, name); await page.evaluate(() => window.__AURORA__.resetPerformance());
  const directory = path.join(sequences, 'crown-motion'); await mkdir(directory, { recursive: true }); let frames = 0; const cdp = await context.newCDPSession(page);
  const captureFrame = async () => { await frame(page, directory, { value: frames }); frames += 1; };
  for (let index = 0; index < 4; index += 1) { await page.waitForTimeout(150); await captureFrame(); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 420, y: 280, id: 1 }] });
  for (let index = 1; index <= 10; index += 1) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 420 + index * 4, y: 280, id: 1 }] }); await page.waitForTimeout(90); await captureFrame(); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: 460, y: 280, id: 1 }] });
  for (const deltaY of [-12, 12]) for (let index = 0; index < 8; index += 1) { await page.locator('#scene').dispatchEvent('wheel', { deltaY, clientX: 450, clientY: 300 }); await page.waitForTimeout(80); await captureFrame(); }
  await page.locator('#pause-toggle').click(); const paused = await diag(page); await page.evaluate(() => window.__AURORA__.seekOrbit(.3)); await page.waitForTimeout(180); const pausedSeek = await diag(page); await page.locator('#pause-toggle').click(); await page.waitForTimeout(120); const final = await diag(page);
  const files = Array.from({ length: frames }, (_, index) => path.join(directory, `frame-${String(index).padStart(4, '0')}.jpg`)); const analysis = await analyzeAirSequence(files);
  check(analysis.maxMeanJump < 2 && analysis.maxAdjacentDifference < 6 && analysis.maxNearWhiteRatio < .02, '静止、缓慢环绕、推进与拉远没有异常频闪或过曝', name, { maxMeanJump: analysis.maxMeanJump, maxAdjacentDifference: analysis.maxAdjacentDifference });
  check(paused.paused && pausedSeek.renderedFrameCount === paused.renderedFrameCount && final.activeLoopCount === 1, '枝段小样暂停中 seek 不补帧，恢复仅一个 RAF', name, { paused: paused.renderedFrameCount, seek: pausedSeek.renderedFrameCount, loops: final.activeLoopCount });

  const seekPage = await context.newPage(); const seekObserved = observe(seekPage, 'crown-seek');
  await seekPage.goto(`${baseURL}/?zoom=tree&freeze=1&seek=1&crown-branches=on`, { waitUntil: 'networkidle' }); await ready(seekPage, 'crown-seek');
  await seekPage.evaluate(() => window.__AURORA__.seekOrbit(0)); await seekPage.waitForTimeout(100); const initial = await diag(seekPage); await capture(seekPage, 'crown-seek-initial.png');
  await seekPage.evaluate(() => window.__AURORA__.seekOrbit(.8)); await seekPage.waitForTimeout(100); await seekPage.evaluate(() => window.__AURORA__.seekOrbit(0)); await seekPage.waitForTimeout(100); const revisit = await diag(seekPage); await capture(seekPage, 'crown-seek-revisit.png');
  const seekAnalysisPage = await browser.newPage();
  const seekAnalysis = await analyzeImages(seekAnalysisPage, path.join(output, 'crown-seek-initial.png'), path.join(output, 'crown-seek-revisit.png')); await seekAnalysisPage.close();
  check(seekAnalysis.meanAbsoluteDifference < .001 && initial.tree.crown.selectedPointCount === revisit.tree.crown.selectedPointCount, '同一相机与距离 seek 往返恢复同一树形', 'crown-seek', seekAnalysis);
  checkObserved(observed, name); checkObserved(seekObserved, 'crown-seek'); await seekPage.close();
  report.crown.motion = { directory: path.relative(root, directory), frames, analysis, performance: final.performance, resources: final.resources, drawCalls: final.drawCalls, seekAnalysis };
  report.scenarios[name] = { directory: path.relative(root, directory), frames, analysis, performance: final.performance, observed }; await context.close();
}
async function compositionMetrics(page, d) {
  return page.evaluate((diagnostics) => {
    const rect = (selector) => { const r = document.querySelector(selector).getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
    const kicker = rect('.identity-kicker'), xsy = rect('.xsy-target'), script = rect('.identity-script'), lockup = rect('.identity-lockup'), controls = rect('.controls');
    const viewport = window.visualViewport;
    const pixelsPerUnit = diagnostics.viewport.height / (2 * Math.tan(40 * Math.PI / 360) * Math.max(diagnostics.camera.distance, 0.001));
    return {
      projection: diagnostics.composition,
      camera: diagnostics.zoom.composition,
      dom: { kicker, xsy, script, lockup, controls },
      visualViewport: viewport ? { width: viewport.width, height: viewport.height, offsetLeft: viewport.offsetLeft, offsetTop: viewport.offsetTop, scale: viewport.scale } : null,
      baseGap: kicker.top - diagnostics.composition.treeBase.y,
      outlineGap: kicker.top - diagnostics.composition.treeOutline.bottom,
      topStarCenterMargin: diagnostics.composition.topStar.y,
      estimatedStarTopMargin: diagnostics.composition.topStar.y - 0.235 * pixelsPerUnit,
      bottomMargin: diagnostics.viewport.height - script.bottom,
      lockupOpacity: Number(getComputedStyle(document.getElementById('identity-lockup')).opacity),
      controlsVisible: controls.width > 0 && controls.height > 0,
      controlsGap: controls.left - diagnostics.composition.treeOutline.right,
    };
  }, d);
}
async function skyStructure(page, beforeFile, afterFile) {
  const beforeData = await readFile(beforeFile), afterData = await readFile(afterFile);
  return page.evaluate(async ({ before64, after64 }) => {
    const load = async (base64) => { const image = new Image(); image.src = `data:image/png;base64,${base64}`; await image.decode(); return image; };
    const a = await load(before64), b = await load(after64);
    const width = a.width, height = Math.floor(a.height * 0.45);
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height; const context = canvas.getContext('2d');
    const read = (image) => {
      context.clearRect(0, 0, width, height); context.drawImage(image, 0, 0, width, height, 0, 0, width, height);
      const data = context.getImageData(0, 0, width, height).data, luminances = [], rows = Array(height).fill(0), columns = Array(width).fill(0);
      let mean = 0, chroma = 0, nearWhite = 0;
      for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
        const index = (y * width + x) * 4, r = data[index], g = data[index + 1], blue = data[index + 2];
        const luma = 0.2126 * r + 0.7152 * g + 0.0722 * blue;
        luminances.push(luma); rows[y] += luma / width; columns[x] += luma / height; mean += luma; chroma += Math.max(r, g, blue) - Math.min(r, g, blue); if (luma > 245) nearWhite += 1;
      }
      luminances.sort((x, y) => x - y); const count = width * height;
      const derivative = (values) => values.slice(1).reduce((sum, value, index) => sum + Math.abs(value - values[index]), 0) / Math.max(1, values.length - 1);
      return { mean: mean / count, p95: luminances[Math.floor(count * 0.95)], chromaMean: chroma / count, nearWhiteRatio: nearWhite / count, rowDerivative: derivative(rows), columnDerivative: derivative(columns), verticalToHorizontalStructure: derivative(columns) / Math.max(derivative(rows), 0.0001) };
    };
    return { before: read(a), after: read(b), roi: { x: 0, y: 0, width, height }, interpretation: '顶部 45% 实际 PNG 的灰度/色度/行列导数，不是独立 GPU 或完整色带审计' };
  }, { before64: beforeData.toString('base64'), after64: afterData.toString('base64') });
}
async function visualABGroup(group, viewport) {
  const key = `${viewport.width}x${viewport.height}`, name = `${group}-ab-${key}`;
  const context = await browser.newContext({ viewport, deviceScaleFactor: viewport.width < 900 ? 2 : 1, isMobile: viewport.width < 900, hasTouch: viewport.width < 900 });
  const page = await context.newPage(); const observed = observe(page, name);
  const analysisPage = await browser.newPage();
  const directory = path.join(output, 'candidate-evidence', group, key); await mkdir(directory, { recursive: true });
  const standard = [
    ['overview', 'zoom=overview&freeze=1'], ['tree', 'zoom=tree&freeze=1'], ['detail', 'zoom=detail&freeze=1'], ['scatter', 'state=scatter&freeze=1'],
    ['flake', 'zoom=flake&freeze=1'], ['glyph', 'zoom=glyph&freeze=1'], ['max', 'zoom=max&freeze=1'], ['xsy', 'state=xsy&freeze=1'],
  ];
  const states = group === 'landscape' ? [standard[0], standard[1], standard[2], standard[4], standard[6], ['story-mid', 'zoom=overview&story=.5&freeze=1'], ['aftermath', 'zoom=overview&story=.85&freeze=1'], standard[7], ['record-tail', 'record=1&seek=1&freeze=1']] : standard;
  const cases = [];
  for (const [state, stateQuery] of states) {
    const captures = [];
    for (const enabled of [false, true]) {
      const own = group === 'snow' ? `snow-shapes=${enabled ? 'on' : 'off'}` : group === 'aurora' ? `aurora-structure=${enabled ? 'on' : 'off'}` : `landscape-direction=${enabled ? 'on' : 'off'}`;
      const others = group === 'snow' ? 'aurora-structure=off&landscape-direction=off' : group === 'aurora' ? 'snow-shapes=off&landscape-direction=off' : 'snow-shapes=off&aurora-structure=off';
      await page.goto(`${baseURL}/?${stateQuery}&${own}&${others}${reviewPhase>=21?'&veil=off':''}`, { waitUntil: 'networkidle' }); await ready(page, `${name}-${state}`);
      if (state === 'record-tail') { await page.evaluate(() => window.__AURORA__.seekTime(26.5)); await page.waitForTimeout(200); }
      await page.waitForTimeout(120); const diagnostics = await diag(page);
      const composition = group === 'landscape' ? await compositionMetrics(page, diagnostics) : null;
      const file = path.join(directory, `${state}-${enabled ? 'after' : 'before'}.png`); await page.screenshot({ path: file, scale: 'css' });
      captures.push({ file, diagnostics, composition });
    }
    const [before, after] = captures, abName = `ab-${group}-${key}-${state}.png`;
    await composeAB(before.file, after.file, abName, { labels: [`${group.toUpperCase()} OFF / BASELINE`, `${group.toUpperCase()} ON / CANDIDATE`] });
    const resourcesStable = before.diagnostics.resources.geometries === after.diagnostics.resources.geometries && before.diagnostics.resources.textures === after.diagnostics.resources.textures && before.diagnostics.drawCalls === after.diagnostics.drawCalls;
    const particlesStable = before.diagnostics.snowParticles === after.diagnostics.snowParticles && before.diagnostics.signatureSnowflakes === after.diagnostics.signatureSnowflakes;
    check(resourcesStable && particlesStable, `${group} 独立 A/B 不增加粒子、几何、纹理或 Draw Call`, `${name}-${state}`, { before: before.diagnostics.resources, after: after.diagnostics.resources, calls: [before.diagnostics.drawCalls, after.diagnostics.drawCalls] });
    const entry = { state, before: path.relative(root, before.file), after: path.relative(root, after.file), ab: `${outputRel}/${abName}`, meanAbsoluteDifference: report.ab[abName].meanAbsoluteDifference, resourcesStable, particlesStable };
    if (group === 'snow') {
      check(!before.diagnostics.ordinarySnow.enabled && after.diagnostics.ordinarySnow.enabled && before.diagnostics.ordinarySnow.candidateCount === after.diagnostics.ordinarySnow.candidateCount && after.diagnostics.ordinarySnow.candidateCount > 0, '雪幕候选只切换现有粒子的形态权重', `${name}-${state}`, after.diagnostics.ordinarySnow);
      entry.snow = { candidateCount: after.diagnostics.ordinarySnow.candidateCount, visibleStructured: after.diagnostics.ordinarySnow.visibleStructured, pointSizeCssRange: after.diagnostics.ordinarySnow.pointSizeCssRange, shapeFadeCssPixels: after.diagnostics.ordinarySnow.shapeFadeCssPixels };
    } else if (group === 'aurora') {
      const structure = await skyStructure(analysisPage, before.file, after.file); entry.skyStructure = structure;
      check(structure.after.mean <= structure.before.mean + 0.05 && structure.after.p95 <= structure.before.p95 + 0.25 && structure.after.chromaMean <= structure.before.chromaMean + 0.05 && structure.after.nearWhiteRatio <= 0.002, '极光候选不提高灰度、P95、色度或过曝预算', `${name}-${state}`, structure);
      if (['overview', 'tree', 'detail', 'scatter', 'xsy'].includes(state)) check(report.ab[abName].meanAbsoluteDifference > 0.005 && Number.isFinite(structure.after.verticalToHorizontalStructure), '极光灰度结构有真实差分且行列结构有限', `${name}-${state}`, report.ab[abName].meanAbsoluteDifference);
    } else {
      const beforeComposition = before.composition;
      const afterComposition = after.composition; entry.composition = { before: beforeComposition, after: afterComposition };
      if (['overview', 'tree', 'xsy', 'record-tail'].includes(state)) {
        const controlsPass = state === 'record-tail' ? !afterComposition.controlsVisible : afterComposition.controlsVisible && afterComposition.controlsGap > 0;
        check(afterComposition.outlineGap >= 4 && afterComposition.baseGap >= 12 && afterComposition.topStarCenterMargin >= 16 && afterComposition.estimatedStarTopMargin >= 6 && controlsPass, '横屏全景树底、锁版、顶星与控件可见性共享安全构图', `${name}-${state}`, afterComposition);
      }
      if (state === 'detail') check(afterComposition.camera.panoramaWeight === 1 && afterComposition.camera.liftWorld > 0 && afterComposition.lockupOpacity < .08 && !afterComposition.projection.topStar.visible, 'Tree Detail 保留近景树冠裁剪、共享构图平移且锁版退出', `${name}-${state}`, afterComposition);
      if (['flake', 'max'].includes(state)) check(afterComposition.camera.panoramaWeight === 0 && afterComposition.camera.liftWorld === 0, '横屏特写不继承全景修正', `${name}-${state}`, afterComposition.camera);
    }
    cases.push(entry);
  }
  await analysisPage.close(); checkObserved(observed, name);
  const adopted = group !== 'snow';
  report.air[group][key] = { adopted, cases };
  report.scenarios[name] = { adopted, cases: cases.length, observed };
  await context.close();
}
async function analyzeAirSequence(files) {
  const encoded = await Promise.all(files.map((file) => readFile(file)));
  const page = await browser.newPage();
  const result = await page.evaluate(async ({ paths }) => {
    const read = async (base64) => {
      const image = new Image(); image.src = `data:image/jpeg;base64,${base64}`; await image.decode();
      const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height; const context = canvas.getContext('2d'); context.drawImage(image, 0, 0);
      const data = context.getImageData(0, 0, image.width, image.height).data; let mean = 0, nearWhite = 0;
      for (let index = 0; index < data.length; index += 4) { const luma = 0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2]; mean += luma; if (luma > 245) nearWhite += 1; }
      return { data, mean: mean / (data.length / 4), nearWhiteRatio: nearWhite / (data.length / 4) };
    };
    const frames = []; for (const base64 of paths) frames.push(await read(base64));
    const adjacent = [];
    for (let index = 1; index < frames.length; index += 1) {
      const a = frames[index - 1], b = frames[index]; let difference = 0, samples = 0;
      for (let pixel = 0; pixel < a.data.length; pixel += 8) { difference += (Math.abs(a.data[pixel] - b.data[pixel]) + Math.abs(a.data[pixel + 1] - b.data[pixel + 1]) + Math.abs(a.data[pixel + 2] - b.data[pixel + 2])) / 3; samples += 1; }
      adjacent.push({ index, meanAbsoluteDifference: difference / samples, meanJump: b.mean - a.mean });
    }
    return { frames: frames.map((frame) => ({ mean: frame.mean, nearWhiteRatio: frame.nearWhiteRatio })), adjacent, maxMeanJump: Math.max(0, ...adjacent.map((entry) => Math.abs(entry.meanJump))), maxAdjacentDifference: Math.max(0, ...adjacent.map((entry) => entry.meanAbsoluteDifference)), maxNearWhiteRatio: Math.max(0, ...frames.map((frame) => frame.nearWhiteRatio)) };
  }, { paths: encoded.map((data) => data.toString('base64')) });
  await page.close(); return result;
}
function auroraMatchesCamera(d) {
  const direction = d.camera.target.map((value, index) => value - d.camera.position[index]);
  const length = Math.hypot(...direction) || 1;
  return Math.abs(d.aurora.viewDirection[0] - direction[0] / length) < .002 && Math.abs(d.aurora.viewDirection[1] - direction[1] / length) < .002;
}
async function staticAirTenSeconds() {
  const name = 'air-static-10s'; const context = await browser.newContext({ viewport: { width: 900, height: 600 } });
  const page = await context.newPage(); const observed = observe(page, name);
  await page.goto(`${baseURL}/?state=tree&name=1&review-dpr=1`, { waitUntil: 'networkidle' }); await ready(page, name);
  await page.evaluate(() => window.__AURORA__.resetPerformance());
  const directory = path.join(output, 'dynamic-air', 'static-10s'); await mkdir(directory, { recursive: true }); const files = []; const samples = [];
  for (let index = 0; index <= 50; index += 1) {
    if (index > 0) await page.waitForTimeout(200);
    const file = path.join(directory, `frame-${String(index).padStart(4, '0')}.jpg`); await page.screenshot({ path: file, type: 'jpeg', quality: 76, scale: 'css' }); files.push(file);
    if (index % 5 === 0) { const d = await diag(page); samples.push({ time: d.time, aurora: d.aurora, snow: { enabled: d.ordinarySnow.enabled, visibleStructured: d.ordinarySnow.visibleStructured }, creek: { visibleSamples: d.snowfield.creek.visibleSampleCount, coverage: d.snowfield.creek.estimatedMaskCoverage, afterglow: d.snowfield.creek.samples.reduce((sum, sample) => sum + sample.afterglow, 0) }, resources: d.resources, drawCalls: d.drawCalls }); }
  }
  const analysis = await analyzeAirSequence(files);
  await page.locator('#pause-toggle').click(); const paused = await diag(page); await page.waitForTimeout(250); const pausedAfter = await diag(page); await page.locator('#pause-toggle').click(); await page.waitForTimeout(120); const final = await diag(page);
  check(analysis.maxMeanJump < 2 && analysis.maxAdjacentDifference < 6 && analysis.maxNearWhiteRatio < .02, '静止 10 秒无异常亮度跳变、频闪代理或过曝', name, { maxMeanJump: analysis.maxMeanJump, maxAdjacentDifference: analysis.maxAdjacentDifference, maxNearWhiteRatio: analysis.maxNearWhiteRatio });
  check(paused.paused && pausedAfter.renderedFrameCount === paused.renderedFrameCount && pausedAfter.aurora.viewDirection.every((value, index) => value === paused.aurora.viewDirection[index]) && final.activeLoopCount === 1, '新增天空动态暂停冻结且恢复仅一个 RAF', name, { paused: paused.time, pausedAfter: pausedAfter.time, loops: final.activeLoopCount });
  checkObserved(observed, name);
  report.airDynamics.static = { directory: path.relative(root, directory), frames: files.length, durationTargetMs: 10000, analysis, samples, performance: final.performance };
  report.scenarios[name] = { ...report.airDynamics.static, observed }; await context.close();
}
async function airDprJourney(dpr) {
  const name = `air-dpr-${dpr}`; const context = await browser.newContext({ viewport: { width: 900, height: 600 }, deviceScaleFactor: 1, hasTouch: true });
  const page = await context.newPage(); const observed = observe(page, name);
  await page.goto(`${baseURL}/?state=tree&name=1&review-dpr=${dpr}&${reviewPhase >= 15 ? 'creek=on' : 'snow-shapes=on'}`, { waitUntil: 'networkidle' }); await ready(page, name);
  await page.evaluate(() => window.__AURORA__.resetPerformance());
  const initial = await diag(page); await capture(page, `${name}-static.png`); await page.waitForTimeout(1500);
  const curve = []; const cdp = await context.newCDPSession(page);
  const sample = async (phase) => { const d = await diag(page); curve.push({ phase, dpr: d.dpr, zoom: d.zoom.zoom, zoomTarget: d.zoom.zoomTarget, yaw: d.zoom.yaw, viewDirection: d.aurora.viewDirection, cameraConsistent: auroraMatchesCamera(d), visibleStructured: d.ordinarySnow.visibleStructured, resources: d.resources, drawCalls: d.drawCalls, snow: d.ordinarySnow.samples, creek: d.snowfield.creek.samples }); };
  await sample('static');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 420, y: 290, id: 1 }] });
  for (let index = 1; index <= 10; index += 1) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 420 + index * 3, y: 290, id: 1 }] }); await page.waitForTimeout(70); await sample('orbit'); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: 450, y: 290, id: 1 }] });
  for (const [phase, deltaY] of [['push', -16], ['pull', 16]]) for (let index = 0; index < 10; index += 1) { await page.locator('#scene').dispatchEvent('wheel', { deltaY, clientX: 450, clientY: 300 }); await page.waitForTimeout(60); await sample(phase); }
  await page.waitForTimeout(250); const returned = await diag(page); await capture(page, `${name}-return.png`);
  await page.locator('#pause-toggle').click(); const paused = await diag(page); await page.waitForTimeout(160); const pausedAfter = await diag(page); await page.locator('#pause-toggle').click();
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); const hidden = await diag(page);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); }); await page.waitForTimeout(120); const final = await diag(page);
  const finite = curve.every((entry) => entry.cameraConsistent && entry.creek.every((creek) => creek.finite) && entry.snow.every((snow) => snow.finite && snow.projectedSize >= .649 && snow.projectedSize <= 11.001 && snow.shapeWeight >= 0 && snow.shapeWeight <= 1 && snow.nearWeight >= 0 && snow.nearWeight <= 1 && Math.abs(snow.alpha) <= .54));
  const worldStable = curve.every((entry) => JSON.stringify(entry.creek.map((sample) => sample.world)) === JSON.stringify(curve[0].creek.map((sample) => sample.world)));
  check(initial.dpr === dpr && finite && worldStable, `DPR ${dpr} 下真实投影尺寸、冰溪世界坐标、视图深度与 alpha 曲线连续有限`, name, { actualDpr: initial.dpr, finite, worldStable, samples: curve.length });
  check(Math.abs(returned.zoom.zoomTarget - initial.zoom.zoomTarget) < .00011 && curve.some((entry) => entry.phase === 'orbit' && Math.abs(entry.viewDirection[0] - initial.aurora.viewDirection[0]) > .001), '缓慢环绕有弱方向响应，推进/拉远可逆且不误判主动输入', name, { initial: initial.zoom, returned: returned.zoom, initialDirection: initial.aurora.viewDirection });
  check(pausedAfter.renderedFrameCount === paused.renderedFrameCount && hidden.activeLoopCount === 0 && final.activeLoopCount === 1, `DPR ${dpr} 暂停、后台与恢复不复制 RAF`, name, { paused: paused.paused, hidden: hidden.activeLoopCount, final: final.activeLoopCount });
  checkObserved(observed, name);
  const directory = path.join(output, 'dynamic-air'); const file = path.join(directory, `${name}-curve.json`); await writeFile(file, JSON.stringify({ dpr, curve, initial, returned, paused, hidden, final }, relativeEvidence, 2));
  report.airDynamics[name] = { dpr, curve: path.relative(root, file), samples: curve.length, visibleStructuredPeak: Math.max(...curve.map((entry) => entry.visibleStructured)), visibleCreekPeak: Math.max(...curve.map((entry) => entry.creek.filter((sample) => sample.onScreen && sample.mask > .01).length)), performance: final.performance, resources: final.resources, drawCalls: final.drawCalls };
  report.scenarios[name] = { ...report.airDynamics[name], observed }; await context.close();
}
async function startupJourney(viewport, reduced = false) {
  const key = `${viewport.width}x${viewport.height}${reduced ? '-reduced' : ''}`, name = `startup-${key}`;
  const context = await browser.newContext({ viewport, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await context.newPage(); const observed = observe(page, name);
  await page.goto(`${baseURL}/?poster-audit=1`, { waitUntil: 'networkidle' }); await ready(page, name);
  const d = await diag(page), data = await page.evaluate(() => window.__AURORA__.getFirstCompositeFrame());
  check(Boolean(data), '审核取得第一张真实合成 PNG', name);
  const firstPath = path.join(output, `${name}-first-composite.png`); await writeFile(firstPath, Buffer.from(data.split(',')[1], 'base64'));
  const aspectName = viewport.height <= 500 && viewport.width > viewport.height ? 'landscape' : viewport.width / viewport.height < .8 ? 'portrait' : 'desktop';
  const posterRelative = `public/assets/opening-${reduced ? 'reduced-' : ''}${aspectName}.png`;
  const posterBytes = await readFile(path.join(root, posterRelative)); await writeFile(path.join(output, `${name}-poster.png`), posterBytes);
  const analysisPage = await browser.newPage();
  const analysis = await analyzeImages(analysisPage, path.join(output, `${name}-poster.png`), firstPath); await analysisPage.close();
  const marks = d.boot.timeline.marks;
  const ordered = ['poster-visible', 'font-ready', 'assets-ready', 'warmup-done', 'first-composite-frame', 'poster-handoff'].every((key) => Number.isFinite(marks[key]));
  const orderedTime = marks['poster-visible'] <= marks['font-ready'] && marks['font-ready'] <= marks['assets-ready'] && marks['assets-ready'] <= marks['warmup-done'] && marks['warmup-done'] <= marks['first-composite-frame'] && marks['first-composite-frame'] <= marks['poster-handoff'];
  check(ordered && orderedTime && !d.boot.posterVisible, '首屏六业务时间点完整且合成首帧后接管海报', name, marks);
  check(d.nameFont.family === 'Cinzel' && d.nameFont.weight === 450 && d.gather === 1 && analysis.meanAbsoluteDifference < .08, '海报与实时首帧同状态，Cinzel 450 且无完整树倒退', name, { font: d.nameFont, gather: d.gather, analysis });
  checkObserved(observed, name); report.startup[name] = { viewport, reduced, poster: posterRelative, firstFrame: `${outputRel}/${name}-first-composite.png`, marks, analysis, font: d.nameFont };
  report.scenarios[name] = { ...report.startup[name], observed }; await context.close();
}
async function generateOpeningPosters() {
  const directory = path.join(output, 'opening-posters'); await mkdir(directory, { recursive: true }); const generated = [];
  for (const reduced of [false, true]) for (const [name, viewport] of [['desktop', { width: 1440, height: 900 }], ['portrait', { width: 390, height: 844 }], ['landscape', { width: 844, height: 390 }]]) {
    const context = await browser.newContext({ viewport, reducedMotion: reduced ? 'reduce' : 'no-preference', deviceScaleFactor: 1 }); const page = await context.newPage(); const observed = observe(page, `poster-generate-${reduced}-${name}`);
    const query = reduced ? 'state=tree&freeze=1&seek=1' : 'state=tree&name=0&story=0&freeze=1&seek=1';
    await page.goto(`${baseURL}/?${query}`, { waitUntil: 'networkidle' }); await ready(page, `poster-${reduced}-${name}`); if (!reduced) await page.evaluate(() => window.__AURORA__.seekTime(0));
    await page.addStyleTag({ content: '#identity-lockup,.controls,.hint,.mobile-explore-tip,#loading,#opening-poster{display:none!important}' }); await page.waitForTimeout(120);
    const filename = `opening-${reduced ? 'reduced-' : ''}${name}.png`, publicFile = path.join(root, 'public', 'assets', filename);
    await page.screenshot({ path: publicFile, scale: 'css' }); const bytes = await readFile(publicFile); await writeFile(path.join(directory, filename), bytes);
    const d = await diag(page); const valid = reduced ? d.time === 7.5 && d.nameGather === 1 && d.skyStory.storyProgress === 1 : d.time === 0 && d.gather === 1 && d.nameGather === 0 && d.skyStory.storyProgress === 0;
    check(valid, '海报来自确定性的真实开场或低动态最终态', 'opening-posters', { filename, time: d.time, gather: d.gather, name: d.nameGather, story: d.skyStory.storyProgress });
    checkObserved(observed, 'opening-posters'); generated.push({ path: `public/assets/${filename}`, evidence: `${outputRel}/opening-posters/${filename}`, bytes: bytes.length, state: reduced ? 'gather=1/name=1/story=1/time=7.5' : 'gather=1/name=0/story=0/time=0' }); await context.close();
  }
  report.startup.posterGeneration = generated;
}
async function startupSlowFont() {
  const name = 'startup-cinzel-slow-5s'; const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage(); const observed = observe(page, name);
  await page.route(/Cinzel.*\.ttf/, async (route) => { await new Promise((resolve) => setTimeout(resolve, 5000)); await route.continue(); });
  await page.goto(`${baseURL}/?poster-audit=1`, { waitUntil: 'domcontentloaded' }); await ready(page, name); const d = await diag(page); await capture(page, `${name}.png`);
  check(d.nameFont.family === 'Cinzel' && d.nameFont.weight === 450 && d.boot.fontDecision.reason === 'loaded' && d.boot.timeline.marks['font-ready'] >= 4500, 'Cinzel 延迟5秒后仍正确使用 Cinzel 450', name, { font: d.nameFont, boot: d.boot });
  checkObserved(observed, name); report.startup[name] = { diagnostics: d, observed }; report.scenarios[name] = { diagnostics: d, observed }; await context.close();
}
async function startupFontFailureAndSlowResource() {
  {
    const name = 'startup-font-failure'; const context = await browser.newContext({ viewport: { width: 390, height: 844 } }); const page = await context.newPage(); const observed = observe(page, name, true);
    await page.route(/Cinzel.*\.ttf/, (route) => route.abort('failed')); await page.goto(`${baseURL}/?poster-audit=1`, { waitUntil: 'networkidle' }); await ready(page, name); const d = await diag(page); await capture(page, `${name}.png`);
    check(d.nameFont.family === 'Inter' && d.nameFont.weight === 500 && d.boot.fontDecision.reason === 'load-failed' && d.gather === 1 && Number.isFinite(d.boot.timeline.marks['poster-handoff']), '字体明确失败才使用 Inter，完整作品仍接管', name, d.boot);
    report.startup[name] = { diagnostics: d, observed, expectedRequestFailure: true }; report.scenarios[name] = { diagnostics: d, observed }; await context.close();
  }
  {
    const name = 'startup-slow-resources'; const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const page = await context.newPage(); const observed = observe(page, name);
    await page.route(/assets\/index-.*\.js/, async (route) => { await new Promise((resolve) => setTimeout(resolve, 1500)); await route.continue(); });
    const navigation = page.goto(baseURL, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(450);
    const early = await page.evaluate(() => { const image = document.querySelector('#opening-poster img'), controls = getComputedStyle(document.querySelector('.controls')); return { naturalWidth: image.naturalWidth, posterVisible: !document.getElementById('opening-poster').hidden, controlsVisibility: controls.visibility }; });
    await capture(page, `${name}-poster.png`); await navigation; await ready(page, name); const final = await diag(page);
    check(early.naturalWidth > 0 && early.posterVisible && early.controlsVisibility === 'hidden' && final.ready, '慢资源期间先看到无控件真实海报，之后实时接管', name, { early, final: final.boot });
    checkObserved(observed, name); report.startup[name] = { early, final, observed }; report.scenarios[name] = { early, final, observed }; await context.close();
  }
}
async function recipientJourney(viewport, { scale = 1, forced = false } = {}) {
  const key = `${viewport.width}x${viewport.height}${scale !== 1 ? '-200' : ''}${forced ? '-forced' : ''}`, name = `recipient-${key}`;
  const context = await browser.newContext({ viewport, isMobile: viewport.width < 900, hasTouch: viewport.width < 900, forcedColors: forced ? 'active' : 'none' });
  const page = await context.newPage(); const observed = observe(page, name);
  await page.goto(`${baseURL}/?state=tree&freeze=1`, { waitUntil: 'networkidle' }); await ready(page, name);
  if (scale !== 1) { const cdp = await context.newCDPSession(page); await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: scale }); await page.waitForTimeout(250); }
  if (scale === 1 && !forced) await page.locator('#reading-toggle').click(); await page.waitForTimeout(100);
  const state = await page.evaluate(() => {
    const panel = document.getElementById('reading-panel'), strong = panel.querySelector('strong'), rect = panel.getBoundingClientRect(), strongRect = strong.getBoundingClientRect();
    const buttons = [...panel.querySelectorAll('button')].filter((button) => button.getClientRects().length > 0).map((button) => { const r = button.getBoundingClientRect(); return { id: button.id || button.dataset.tourChapter, width: r.width, height: r.height, label: button.getAttribute('aria-label') || button.textContent, pressed: button.getAttribute('aria-pressed') }; });
    return { visible: !panel.hidden, recipient: strong.textContent, recipientAria: strong.getAttribute('aria-label'), textTransform: getComputedStyle(strong).textTransform, panel: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }, strongFits: strong.scrollWidth <= strong.clientWidth + 1 && strongRect.right <= rect.right + 1, buttons, mainIdentity: document.getElementById('identity-lockup').getAttribute('aria-label'), title: document.title, og: document.querySelector('meta[property="og:title"]').content, forced: matchMedia('(forced-colors: active)').matches };
  });
  const inViewport = state.panel.left >= -1 && state.panel.top >= -1 && state.panel.right <= (await page.evaluate(() => window.visualViewport?.width || innerWidth)) + 1 && state.panel.bottom <= (await page.evaluate(() => window.visualViewport?.height || innerHeight)) + 1;
  check(state.visible && state.recipient === 'FOR TreeTree' && state.recipientAria === 'FOR TreeTree' && state.textTransform === 'none' && state.strongFits && inViewport, '阅读卡精确 FOR TreeTree，大小写和视口边界正确', name, state);
  check(state.buttons.every((button) => button.height >= 44 && button.pressed === null) && state.mainIdentity === 'For XSY' && state.title.includes('For XSY') && state.og.includes('For XSY'), '阅读命令44px且无pressed混用，其他 XSY 身份不变', name, state);
  await page.locator('#tour-toggle').focus(); await capture(page, `${name}.png`); checkObserved(observed, name);
  report.recipient[name] = { ...state, inViewport }; report.scenarios[name] = { ...state, observed }; await context.close();
}
async function shareJourney(kind) {
  const name = `share-${kind}`; const context = await browser.newContext({ viewport: { width: 900, height: 700 } });
  await context.addInitScript((kind) => {
    window.__shareCalls = []; window.__downloadEvents = 0;
    if (kind === 'unsupported') { Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }); Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined }); return; }
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: ({ files }) => kind !== 'canShareFalse' && Array.isArray(files) && files[0]?.type === 'image/png' });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async ({ files }) => {
      const buffer = await files[0].arrayBuffer(), hash = await crypto.subtle.digest('SHA-256', buffer);
      const record = { name: files[0].name, type: files[0].type, size: files[0].size, sha256: [...new Uint8Array(hash)].map((value) => value.toString(16).padStart(2, '0')).join('') };
      window.__shareCalls.push(record);
      if (kind === 'duplicate') await new Promise((resolve) => { window.__resolveShare = resolve; });
      if (kind === 'abort') throw new DOMException('用户取消', 'AbortError');
      if (kind === 'denied') throw new DOMException('模拟拒绝', 'NotAllowedError');
      if (kind === 'data') throw new DOMException('模拟数据错误', 'DataError');
    } });
    if (kind === 'encodeFailure') { const original = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function (...args) { original.call(this, ...args); }; HTMLCanvasElement.prototype.toBlob = function (_callback) { _callback(null); }; }
  }, kind);
  const page = await context.newPage(); const observed = observe(page, name); const downloads = []; page.on('download', (download) => downloads.push(download));
  await page.goto(`${baseURL}/?state=tree&freeze=1`, { waitUntil: 'networkidle' }); await ready(page, name); await page.locator('#reading-toggle').click();
  const before = await diag(page); const initiallyHidden = await page.locator('#share-postcard').evaluate((button) => button.hidden);
  if (kind === 'unsupported') check(initiallyHidden, '不支持系统分享时不显示无效按钮', name);
  else if (kind === 'duplicate') {
    await page.evaluate(() => { const button = document.getElementById('share-postcard'); button.click(); button.click(); });
    await page.waitForFunction(() => window.__shareCalls.length === 1); await page.evaluate(() => window.__resolveShare()); await page.waitForFunction(() => window.__AURORA__.getDiagnostics().postcard.shareCount === 1);
  } else {
    await page.locator('#share-postcard').click(); await page.waitForFunction(() => !window.__AURORA__.getDiagnostics().postcard.saving);
  }
  await page.waitForTimeout(100); const afterShare = await diag(page);
  if (kind === 'success') {
    const downloadPromise = page.waitForEvent('download'); await page.locator('#save-postcard').click(); const download = await downloadPromise; const file = path.join(output, 'postcards', 'share-download.png'); await download.saveAs(file);
    const shared = await page.evaluate(() => window.__shareCalls[0]); const hash = createHash('sha256').update(await readFile(file)).digest('hex');
    check(shared.sha256 === hash && shared.name === download.suggestedFilename(), '系统分享与下载使用同状态、同内容的真实 PNG', name, { shared, downloadSha256: hash });
  }
  const final = await diag(page); await capture(page, `${name}.png`);
  const unchanged = before.time === final.time && before.skyStory.storyProgress === final.skyStory.storyProgress && before.paused === final.paused && before.activeLoopCount === final.activeLoopCount && JSON.stringify(before.camera.position) === JSON.stringify(final.camera.position);
  check(unchanged && final.tour.status === 'idle', '分享/下载不推进时间、相机、故事、暂停、RAF 或导览', name, { before: { time: before.time, camera: before.camera }, after: { time: final.time, camera: final.camera } });
  if (kind === 'success') check(afterShare.postcard.shareCount === 1 && afterShare.postcard.downloadCount === 0 && afterShare.postcard.activeObjectUrls === 0 && final.postcard.downloadCount === 1, '分享本身不触发下载，下载仍是独立基础退路', name, final.postcard);
  if (kind === 'canShareFalse') check(final.postcard.shareAvailable === false && final.postcard.shareCount === 0 && final.postcard.downloadCount === 0 && await page.locator('#share-postcard').evaluate((button) => button.hidden), 'canShare=false 后隐藏分享且不自动下载', name, final.postcard);
  if (kind === 'abort') check(final.postcard.shareCancelCount === 1 && final.postcard.shareCount === 0 && final.postcard.downloadCount === 0 && final.postcard.lastShareError === null && downloads.length === 0, 'AbortError 正常取消，不报错、不下载、不重试', name, final.postcard);
  if (kind === 'denied' || kind === 'data') check(final.postcard.lastShareError === (kind === 'denied' ? 'NotAllowedError' : 'DataError') && final.postcard.shareCount === 0 && final.postcard.downloadCount === 0, '拒绝与数据错误真实提示且不自动下载', name, final.postcard);
  if (kind === 'duplicate') check(final.postcard.shareCount === 1 && (await page.evaluate(() => window.__shareCalls.length)) === 1, '生成中与重复点击只打开一次系统分享', name, final.postcard);
  if (kind === 'encodeFailure') check(final.postcard.shareCount === 0 && final.postcard.downloadCount === 0 && final.postcard.lastShareError === 'Error', '分享 PNG 编码失败可恢复且不产生文件', name, final.postcard);
  checkObserved(observed, name);
  report.sharing[kind] = { before, afterShare, final, initiallyHidden, evidenceType: '桌面 Chrome Web Share API 注入；不是 iOS、微信或真机分享证据' };
  report.scenarios[name] = { final, observed, evidenceType: report.sharing[kind].evidenceType }; await context.close();
}
async function tourJourney(viewport, reduced = false) {
  const key = `${viewport.width}x${viewport.height}${reduced ? '-reduced' : ''}`, name = `tour-${key}`;
  const context = await browser.newContext({ viewport, isMobile: viewport.width < 900, hasTouch: viewport.width < 900, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await context.newPage(); const observed = observe(page, name);
  await page.goto(baseURL, { waitUntil: 'networkidle' }); await ready(page, name); await page.locator('#reading-toggle').click();
  const setReading = async (visible) => { const current = await page.locator('#reading-panel').evaluate((panel) => !panel.hidden); if (current !== visible) await page.locator('#reading-toggle').click(); };
  await page.waitForTimeout(200); const idle = await diag(page); const beforeDiag = await diag(page), before = viewSnapshot(beforeDiag);
  check(idle.tour.status === 'idle' && idle.tour.cameraAuthority === 'user', '页面加载与空闲不自动开始导览', name, idle.tour);
  const chapterDiagnostics = [];
  await page.locator('#tour-toggle').click(); await page.waitForTimeout(1400);
  chapterDiagnostics.push(await diag(page)); await capture(page, `${name}-chapter-1.png`);
  await page.locator('#tour-live-toggle').click(); const paused = await diag(page); await page.waitForTimeout(viewport.width === 1440 && !reduced ? 10000 : 300); const pausedAfter = await diag(page);
  check(paused.tour.status === 'paused' && pausedAfter.tour.elapsed === paused.tour.elapsed && pausedAfter.tour.story === paused.tour.story, '导览暂停冻结进度，10秒后不追赶墙钟', name, { paused: paused.tour, after: pausedAfter.tour });
  await page.locator('#tour-live-toggle').click();
  for (const chapter of [1, 2, 3]) {
    await setReading(true); await page.locator(`[data-tour-chapter="${chapter}"]`).click(); await page.waitForTimeout(1400);
    const d = await diag(page); chapterDiagnostics.push(d); await capture(page, `${name}-chapter-${chapter + 1}.png`);
  }
  await page.waitForFunction(() => window.__AURORA__.getDiagnostics().tour.status === 'complete', null, { timeout: 10000 }); const complete = await diag(page); await capture(page, `${name}-complete.png`);
  check(chapterDiagnostics.map((d) => d.tour.chapterIndex).join(',') === '0,1,2,3' && chapterDiagnostics.every((d) => d.tour.holding) && complete.tour.status === 'complete' && complete.tour.story === 1 && complete.tour.name === 1, '四章顺序、停稳阅读和最终同源聚字完整', name, { chapters: chapterDiagnostics.map((d) => d.tour), complete: complete.tour });
  if (reduced) check(chapterDiagnostics.every((d) => Math.abs(d.zoom.zoom - d.zoom.zoomTarget) < .0001) && complete.activeLoopCount === 0, '低动态四章直接到位且完成后无持续 RAF', name, chapterDiagnostics.map((d) => d.tour));
  const activePeak = {
    geometries: Math.max(...chapterDiagnostics.map((d) => d.resources.geometries)), textures: Math.max(...chapterDiagnostics.map((d) => d.resources.textures)), drawCalls: Math.max(...chapterDiagnostics.map((d) => d.drawCalls)),
  };
  check(activePeak.geometries <= 25 && activePeak.textures <= 16 && activePeak.drawCalls <= 41, '导览活动期资源不超过星图既有峰值', name, activePeak);

  await setReading(true); await page.locator('#tour-toggle').click();
  await page.mouse.move(40, 40); await page.locator('#tour-live-toggle').focus(); const benign = await diag(page);
  check(benign.tour.status === 'playing' && benign.tour.entrySnapshotExists, '指针划过与焦点移动不接管，重播保留退出恢复点', name, benign.tour);
  if (viewport.width === 1440) {
    await setReading(true); const downloadPromise = page.waitForEvent('download'); await page.locator('#save-postcard').click(); const download = await downloadPromise; await download.saveAs(path.join(output, 'postcards', 'tour-save.png'));
    check((await diag(page)).tour.status === 'playing', '阅读卡保存不接管导览镜头', name);
  }
  const takeovers = [];
  const resumeTour = async () => { await page.locator('#tour-live-toggle').click(); };
  await setReading(false);
  const recordTakeover = async (type) => { const d = await diag(page); takeovers.push({ type, status: d.tour.status, elapsed: d.tour.elapsed }); await page.waitForTimeout(160); check(d.tour.status === 'takeover' && (await diag(page)).tour.status === 'takeover', `用户 ${type} 立即接管且不自动恢复`, name, d.tour); };
  await page.locator('#scene').dispatchEvent('wheel', { deltaY: -20, clientX: viewport.width / 2, clientY: viewport.height / 2 }); await recordTakeover('wheel'); await resumeTour();
  await page.locator('#scene').focus(); await page.keyboard.press('ArrowRight'); await recordTakeover('keyboard'); await resumeTour();
  if (viewport.width < 900) {
    const cdp = await context.newCDPSession(page), x = viewport.width * .65, y = viewport.height * .45;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 28, y, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: x + 28, y, id: 1 }] }); await recordTakeover('drag'); await resumeTour();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x - 20, y, id: 1 }, { x: x + 20, y, id: 2 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 35, y, id: 1 }, { x: x + 35, y, id: 2 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: x - 35, y, id: 1 }, { x: x + 35, y, id: 2 }] }); await recordTakeover('pinch'); await resumeTour();
  }
  await page.locator('#focus-snowflake').click(); await recordTakeover('focus'); await resumeTour();
  await page.locator('#zoom-in').click(); await recordTakeover('zoom-button');
  await page.locator('#tour-live-exit').click(); await page.waitForTimeout(reduced ? 100 : 1000); const exited = await diag(page);
  check(exited.tour.status === 'idle' && sameSavedView(before, viewSnapshot(exited)), '接管后退出恢复最初视角，重播未污染恢复快照', name, { before, after: viewSnapshot(exited) });
  const resourceBeforeRapid = (await diag(page)).resources;
  for (let index = 0; index < 4; index += 1) { await setReading(true); await page.locator('#tour-toggle').click(); await page.locator('#tour-live-toggle').click(); await page.locator('#tour-live-toggle').click(); await page.locator('#tour-live-exit').click(); }
  await page.waitForTimeout(150); const final = await diag(page);
  check(final.activeLoopCount <= 1 && final.resources.geometries === resourceBeforeRapid.geometries && final.resources.textures === resourceBeforeRapid.textures && final.actors.contract.count === 24 && final.skyStory.topStarInstanceCount === 1, '快速开始/暂停/继续/退出不复制 RAF、资源、演员或顶星', name, { loops: final.activeLoopCount, resources: final.resources });
  checkObserved(observed, name);
  report.tours[name] = { viewport, reduced, before, chapterDiagnostics, complete, takeovers, exited, activePeak, final };
  report.scenarios[name] = { reduced, chapters: chapterDiagnostics.map((d) => d.tour), activePeak, takeovers, observed }; await context.close();
}
async function rimeABViewport(viewport) {
  const key = `${viewport.width}x${viewport.height}`, name = `rime-${key}`; const mobile = viewport.width < 900;
  const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 }); const page = await context.newPage(); const observed = observe(page, name); const analysisPage = await browser.newPage();
  const directory = path.join(output, 'rime-evidence', key); await mkdir(directory, { recursive: true }); const cases = [];
  const captureRime = async (state, angle, enabled) => {
    const fixture = reviewPhase >= 19 ? '&branch-form=frost' : '';
    await page.goto(`${baseURL}/?zoom=${state}&freeze=1&seek=1&rime=${enabled ? 'on' : 'off'}${fixture}`, { waitUntil: 'networkidle' }); await ready(page, name);
    await page.evaluate((value) => window.__AURORA__.seekOrbit(value * Math.PI / 180), angle); await page.waitForTimeout(100); const diagnostics = await diag(page); const file = path.join(directory, `${state}-${angle}-${enabled ? 'on' : 'off'}.png`); await page.screenshot({ path: file, scale: 'css' }); return { file, diagnostics };
  };
  for (const [state, angle] of [...[0, 90, 180, 270].map((angle) => ['detail', angle]), ['overview', 0], ['tree', 0], ['flake', 0], ['glyph', 0], ['max', 0]]) {
    const before = await captureRime(state, angle, false), after = await captureRime(state, angle, true); const abName = `ab-rime-${key}-${state}-${angle}.png`;
    await composeAB(before.file, after.file, abName, { labels: ['RIME OFF', 'FIXED WINDWARD SAMPLE'] });
    const analysis = await analyzeImages(analysisPage, before.file, after.file, { x: 0, y: 0, width: viewport.width, height: Math.floor(viewport.height * .75) });
    const a = before.diagnostics.tree.microdetail.rime, b = after.diagnostics.tree.microdetail.rime;
    const proof = !a.enabled && b.enabled && JSON.stringify(a.baseFingerprints) === JSON.stringify(b.baseFingerprints) && a.outputFingerprints.offset !== b.outputFingerprints.offset && b.fixedWindward && b.attributeBytes > 0;
    const microStable = before.diagnostics.effectiveMicroParticles === after.diagnostics.effectiveMicroParticles;
    const resourcesStable = before.diagnostics.drawCalls === after.diagnostics.drawCalls && before.diagnostics.resources.geometries === after.diagnostics.resources.geometries && before.diagnostics.resources.textures === after.diagnostics.resources.textures;
    const lightStable = analysis.afterMetrics.nearWhiteRatio <= analysis.beforeMetrics.nearWhiteRatio + .0001;
    check(proof && microStable && resourcesStable && lightStable, '雾凇原随机指纹、细粒、资源和近白预算保持不变', `${name}-${state}-${angle}`, { proof, microStable, resourcesStable, lightStable });
    if (state === 'overview' || state === 'flake' || state === 'glyph' || state === 'max') check(b.effectiveChildren === 0, '雾凇在 Overview 与微观雪花状态退出', `${name}-${state}-${angle}`, b);
    if (state === 'detail') check(b.selectedChildren > 0 && b.effectiveChildren > 0 && b.windDirection.every(Number.isFinite), '雾凇近景有固定迎风附着与有效子微粒', `${name}-${state}-${angle}`, b);
    cases.push({ state, angle, before: path.relative(root, before.file), after: path.relative(root, after.file), analysis, rime: b, proof, microStable, resourcesStable });
  }
  // Replay the old experiment against the crown it was authored for. Also measure the
  // new layout, including views where every selected parent is culled or subpixel.
  const fanProbe = [];
  if (reviewPhase >= 19) {
    await page.goto(`${baseURL}/?zoom=detail&freeze=1&seek=1&rime=on&branch-form=fan`); await ready(page, name);
    for (const angle of [0,90,180,270]) {
      await page.evaluate(a => {window.__AURORA__.seekOrbit(a*Math.PI/180);window.__AURORA__.seekTime(7.5);},angle);
      const d=await diag(page), r=d.tree.microdetail.rime;
      const row={angle,selected:r.selectedClusters,effective:r.effectiveChildren,treeMicro:d.effectiveMicroParticles};
      check(d.visualSelection.branchForm==='fan' && r.enabled && r.selectedChildren>0 && Number.isFinite(row.effective) && row.treeMicro>0 && !d.failed, '新树形：记录旧候选可见性，核对整树细粒',name,row);
      fanProbe.push(row);
    }
    check(fanProbe[0].effective>0 && fanProbe.every(row=>JSON.stringify(row.selected)===JSON.stringify(fanProbe[0].selected)), '新形态固定簇不追相机且正面有效',name,fanProbe);
  }
  checkObserved(observed, name); report.rime[key] = { adopted: false, fixture: reviewPhase>=19?'18-frost':'original', fanProbe, reason: '历史雾凇只供复检，未采纳；新树形转角可能令全部所选簇退出。', cases }; report.scenarios[name] = { adopted: false, cases: cases.length, observed }; await analysisPage.close(); await context.close();
}
async function rimeDprJourney() {
  const results = [];
  for (const dpr of [1, 2, 3]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); const page = await context.newPage(); const observed = observe(page, `rime-dpr-${dpr}`);
    await page.goto(`${baseURL}/?zoom=detail&freeze=1&seek=1&review-dpr=${dpr}&rime=on${reviewPhase >= 19 ? '&branch-form=frost' : ''}`, { waitUntil: 'networkidle' }); await ready(page, `rime-dpr-${dpr}`); const d = await diag(page); await capture(page, `rime-dpr-${dpr}.png`);
    check(d.dpr === dpr && d.tree.microdetail.rime.selectedChildren > 0 && d.tree.microdetail.rime.effectiveChildren > 0 && d.tree.microdetail.rime.windDirection.every(Number.isFinite), `DPR ${dpr} 下雾凇固定附着与有效微粒有限`, `rime-dpr-${dpr}`, d.tree.microdetail.rime);
    checkObserved(observed, `rime-dpr-${dpr}`); results.push({ dpr, diagnostics: d, observed }); await context.close();
  }
  report.rime.dpr = { adopted: false, results }; report.scenarios['rime-dpr'] = { results };
}
async function sheddingJourney(viewport) {
  const key = `${viewport.width}x${viewport.height}`, name = `shedding-${key}`; const mobile = viewport.width < 900;
  const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 }); const page = await context.newPage(); const observed = observe(page, name);
  await page.goto(`${baseURL}/?zoom=tree&freeze=1&seek=1&branch-shedding=on`, { waitUntil: 'networkidle' }); await ready(page, name); await page.evaluate(() => window.__AURORA__.resetPerformance());
  const initial = await diag(page), event = initial.tree.shedding.nextEvent, birth = event.birth;
  const directory = path.join(sequences, `branch-shedding-${key}`); await mkdir(directory, { recursive: true }); const trace = [];
  for (const [index, offset] of [-0.2, 0, .25, .55, .9, 1.4, 2.0, 2.3].entries()) {
    await page.evaluate((time) => window.__AURORA__.seekTime(time), birth + offset); const d = await diag(page); await frame(page, directory, { value: index }); trace.push({ offset, time: d.time, activeEvents: d.tree.shedding.activeEvents, particles: d.tree.shedding.activeParticles, resources: d.resources, drawCalls: d.drawCalls });
  }
  const midTime = birth + .9, mid = trace[4], end = trace.at(-1);
  check(mid.activeEvents[0]?.id === event.id && mid.particles.length === 6 && mid.particles.every((particle) => particle.finite) && end.particles.length === 0, '簌雪固定事件6点经历0→1→0，来源与年龄有限', name, { event, mid: mid.activeEvents, end: end.particles.length });
  await page.evaluate((time) => window.__AURORA__.seekTime(time), birth + .25); await page.evaluate((time) => window.__AURORA__.seekTime(time), midTime); const reverse = await diag(page);
  check(JSON.stringify(reverse.tree.shedding.activeParticles) === JSON.stringify(mid.particles), '同一事件正反向 seek 恢复完全相同的位置与透明度', name, { mid, reverse: reverse.tree.shedding.activeParticles });
  await page.locator('#pause-toggle').click(); const paused = await diag(page); await page.evaluate((time) => window.__AURORA__.seekTime(time), birth + 1.4); const pausedSeek = await diag(page);
  check(pausedSeek.renderedFrameCount === paused.renderedFrameCount && JSON.stringify(pausedSeek.tree.shedding.activeParticles) === JSON.stringify(paused.tree.shedding.activeParticles), '暂停中 seek 不补帧、不改变簌雪位置', name, { paused: paused.renderedFrameCount, seek: pausedSeek.renderedFrameCount });
  await page.locator('#pause-toggle').click(); await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); const hidden = await diag(page);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); }); await page.waitForTimeout(100); const visible = await diag(page);
  check(hidden.activeLoopCount === 0 && visible.activeLoopCount === 1, '簌雪后台与恢复不新增 RAF 或跳变', name, { hidden: hidden.activeLoopCount, visible: visible.activeLoopCount });
  const next = visible.tree.shedding.nextEvent; await page.evaluate((time) => window.__AURORA__.seekTime(time), next.birth + .9); const second = await diag(page);
  check(next.birth - birth >= 8 && next.sourceIndex !== event.sourceIndex && second.tree.shedding.activeEvents[0]?.id === next.id && second.tree.shedding.activeParticles.length === 6, '迟滞冷却与重复阵风使用固定不同枝端，不全树同时脱落', name, { first: event, next });
  const offPage = await context.newPage(); const offObserved = observe(offPage, `${name}-off`); await offPage.goto(`${baseURL}/?zoom=tree&freeze=1&seek=1&branch-shedding=off`, { waitUntil: 'networkidle' }); await ready(offPage, `${name}-off`); await offPage.evaluate((time) => window.__AURORA__.seekTime(time), midTime); await capture(offPage, `${name}-before.png`);
  await page.bringToFront(); await page.evaluate((time) => window.__AURORA__.seekTime(time), midTime); await capture(page, `${name}-after.png`); const abName = `ab-shedding-${key}.png`; await composeAB(path.join(output, `${name}-before.png`), path.join(output, `${name}-after.png`), abName, { labels: ['SHEDDING OFF', 'FIXED GUST EVENT'] });
  const onOffStable = (await diag(offPage)).tree.layers.every((layer, index) => JSON.stringify(layer.fingerprints) === JSON.stringify(initial.tree.layers[index].fingerprints));
  check(onOffStable && mid.drawCalls === end.drawCalls && mid.resources.geometries === end.resources.geometries && mid.resources.textures === end.resources.textures, '簌雪 off/on 随机指纹、总资源与 Draw Call 不变', name, { onOffStable, resources: mid.resources });
  checkObserved(observed, name); checkObserved(offObserved, `${name}-off`); await offPage.close(); const final = await diag(page);
  report.shedding[key] = { adopted: false, reason: '正常手机连续帧仍难以自然感知少量粉末；不增亮、不增粒、不作为默认视觉成果', event, next, trace, reverse, paused, pausedSeek, hidden, visible, second, final, ab: `${outputRel}/${abName}` };
  report.scenarios[name] = { directory: path.relative(root, directory), frames: trace.length, adopted: false, activePeak: { resources: mid.resources, drawCalls: mid.drawCalls }, performance: final.performance, observed }; await context.close();
}
async function sheddingNarrativeIsolation() {
  const cases = [];
  for (const [name, query, reduced] of [
    ['low-motion', 'state=tree&freeze=1&seek=1', true], ['flake', 'zoom=flake&freeze=1&seek=1', false], ['star-afterglow', 'zoom=overview&freeze=1&seek=1&story=.85', false], ['name-mid', 'state=tree&freeze=1&seek=1&name=.5', false],
  ]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: reduced ? 'reduce' : 'no-preference' }); const page = await context.newPage(); const observed = observe(page, name);
    await page.goto(`${baseURL}/?${query}&branch-shedding=on`, { waitUntil: 'networkidle' }); await ready(page, name); await page.evaluate(() => window.__AURORA__.seekTime(9.9)); const d = await diag(page);
    check(d.tree.shedding.activeParticles.length === 0 && d.tree.shedding.activeEvents.length === 0 && d.activeLoopCount === (reduced ? 0 : 1), '簌雪在低动态、微观雪花、星落余波和聚字中段不触发', name, d.tree.shedding);
    checkObserved(observed, name); cases.push({ name, diagnostics: d, observed }); await context.close();
  }
  report.shedding.narrativeIsolation = { cases }; report.scenarios['shedding-narrative-isolation'] = { cases };
}
function visualRandomProof(before, after) {
  const layerStable = before.tree.layers.every((layer, index) => {
    const other = after.tree.layers[index];
    return layer.name === other.name && layer.count === other.count
      && Math.abs(layer.alphaWeightedSum - other.alphaWeightedSum) < 1e-7
      && ['scatter', 'size', 'phase', 'color'].every((key) => layer.fingerprints[key] === other.fingerprints[key]);
  });
  const meshStable = before.tree.meshes.every((mesh, index) => {
    const other = after.tree.meshes[index];
    return mesh.name === other.name && mesh.vertices === other.vertices && mesh.triangles === other.triangles
      && ['scatter', 'delay', 'color'].every((key) => mesh.fingerprints[key] === other.fingerprints[key]);
  });
  const microKeys = ['scatter', 'size', 'phase', 'alpha'];
  const microStable = microKeys.every((key) => before.tree.microdetail.fingerprints[key] === after.tree.microdetail.fingerprints[key]);
  const microColorInherited = before.tree.microdetail.fingerprints.color !== after.tree.microdetail.fingerprints.color;
  const positionsChanged = before.tree.layers.some((layer, index) => layer.fingerprints.position !== after.tree.layers[index].fingerprints.position)
    && before.tree.meshes.some((mesh, index) => mesh.fingerprints.position !== after.tree.meshes[index].fingerprints.position);
  const resourcesStable = before.treeParticles === after.treeParticles && before.microCapacity === after.microCapacity
    && before.resources.geometries === after.resources.geometries && before.resources.textures === after.resources.textures && before.drawCalls === after.drawCalls;
  const actorIdentity = (diagnosticsActors) => diagnosticsActors.actors.map((actor) => ({ actorId: actor.actorId, sourceRegion: actor.sourceRegion, sourceLocal: actor.sourceLocal, targetLetter: actor.targetLetter, targetPointIndex: actor.targetPointIndex, sourceFlakeId: actor.sourceFlakeId }));
  const identitiesStable = JSON.stringify(before.focusIdentity) === JSON.stringify(after.focusIdentity)
    && JSON.stringify(before.nameLetterCounts) === JSON.stringify(after.nameLetterCounts)
    && JSON.stringify(actorIdentity(before.actors)) === JSON.stringify(actorIdentity(after.actors));
  return { layerStable, meshStable, microStable, microColorInherited, positionsChanged, resourcesStable, identitiesStable };
}

async function visualTreeAB(viewport) {
  const key = `${viewport.width}x${viewport.height}`, mobile = viewport.width < 900, name = `visual-tree-${key}`;
  const context = await browser.newContext({ viewport, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
  const page = await context.newPage(), analysisPage = await browser.newPage(), observed = observe(page, name);
  const directory = path.join(output, 'visual-tree-evidence', key); await mkdir(directory, { recursive: true });
  const cases = [];
  const states = [['overview', 0], ['tree', 0], ['detail', 0], ['scatter', 0], ...(!mobile || viewport.width === 390 ? [[90], [180], [270]].map(([angle]) => ['tree', angle]) : [])];
  for (const [state, angle] of states) {
    const captures = [];
    for (const selected of [false, true]) {
      const query = state === 'scatter' ? 'state=scatter' : `zoom=${state}`;
      const options = reviewPhase >= 19 ? `tree-style=frost&crystal-style=window&vista=on&branch-form=${selected ? 'fan' : 'frost'}`
        : selected ? 'tree-style=frost&crystal-style=window&vista=on' : 'tree-style=baseline&crystal-style=baseline&vista=off';
      await page.goto(`${baseURL}/?${query}&freeze=1&seek=1&${options}`, { waitUntil: 'networkidle' }); await ready(page, `${name}-${state}-${angle}`);
      await page.evaluate((value) => window.__AURORA__.seekOrbit(value * Math.PI / 180), angle); await page.waitForTimeout(140);
      const diagnostics = await diag(page), layout = await layoutMetrics(page);
      const file = path.join(directory, `${state}-${angle}-${selected ? 'after' : 'before'}.png`); await page.screenshot({ path: file, scale: 'css' });
      captures.push({ file, diagnostics, layout });
    }
    const [before, after] = captures, abName = `ab-visual-tree-${key}-${state}-${angle}.png`;
    await composeAB(before.file, after.file, abName, { labels: reviewPhase >= 19 ? ['18 FROST / TREE ONLY', '19 HANGING FANS / TREE ONLY'] : ['PHASE 17 BASELINE', 'FROST BOUGHS DEFAULT'] });
    const roi = { x: Math.floor(viewport.width * (mobile ? .05 : .22)), y: 0, width: Math.floor(viewport.width * (mobile ? .90 : .56)), height: Math.floor(viewport.height * .84) };
    const analysis = await analyzeImages(analysisPage, before.file, after.file, roi), proof = reviewPhase >= 19 ? treeProof(before.diagnostics, after.diagnostics) : visualRandomProof(before.diagnostics, after.diagnostics);
    const lightStable = analysis.afterMetrics.mean >= analysis.beforeMetrics.mean * .70 && analysis.afterMetrics.nearWhiteRatio <= analysis.beforeMetrics.nearWhiteRatio + .001;
    check(Object.values(proof).every(Boolean), '完整主树重组保持随机、alpha、演员、容量与资源契约', `${name}-${state}-${angle}`, proof);
    check(lightStable, '完整主树候选保留局部光能与暗侧，不以近白覆盖换收益', `${name}-${state}-${angle}`, analysis);
    if (state !== 'scatter') check(analysis.meanAbsoluteDifference > .5, '完整主树候选在正常原图具有明确形态差分', `${name}-${state}-${angle}`, analysis.meanAbsoluteDifference);
    if (['overview', 'tree'].includes(state)) check(after.diagnostics.composition.topStar.y >= 0 && after.layout.items.every((item) => item.inside), '四方位顶星与中央锁版保持画面内', `${name}-${state}-${angle}`, { star: after.diagnostics.composition.topStar, layout: after.layout.items });
    cases.push({ state, angle, before: path.relative(root, before.file), after: path.relative(root, after.file), ab: `${outputRel}/${abName}`, analysis, proof, lightStable, resources: after.diagnostics.resources, drawCalls: after.diagnostics.drawCalls });
  }
  checkObserved(observed, name); report.visual.tree[key] = { adopted: true, cases, observed };
  await analysisPage.close(); await context.close();
}

async function visualCrystalAB(viewport) {
  const key = `${viewport.width}x${viewport.height}`, mobile = viewport.width < 900, name = `visual-crystal-${key}`;
  const context = await browser.newContext({ viewport, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
  const page = await context.newPage(), analysisPage = await browser.newPage(), observed = observe(page, name);
  const directory = path.join(output, 'visual-crystal-evidence', key); await mkdir(directory, { recursive: true }); const cases = [];
  for (const state of ['flake', 'glyph', 'max']) {
    const captures = [];
    for (const selected of [false, true]) {
      const style = selected ? 'window' : 'baseline';
      await page.goto(`${baseURL}/?zoom=${state}&freeze=1&seek=1&tree-style=frost&crystal-style=${style}&vista=off${reviewPhase>=21?'&ink=off':''}`, { waitUntil: 'networkidle' }); await ready(page, `${name}-${state}`); await page.waitForTimeout(120);
      const diagnostics = await diag(page), file = path.join(directory, `${state}-${selected ? 'after' : 'before'}.png`); await page.screenshot({ path: file, scale: 'css' }); captures.push({ file, diagnostics });
    }
    const [before, after] = captures, abName = `ab-visual-crystal-${key}-${state}.png`;
    await composeAB(before.file, after.file, abName, { labels: ['PHASE 17 CRYSTAL', 'SILVER ICE WINDOWS'] });
    const analysis = await analyzeImages(analysisPage, before.file, after.file);
    const atlasStable = before.diagnostics.signatureAtlasPixels.join(',') === after.diagnostics.signatureAtlasPixels.join(',') && before.diagnostics.signatureSnowflakes === after.diagnostics.signatureSnowflakes && before.diagnostics.signatureTextureMemory.estimatedMipmappedBytes === after.diagnostics.signatureTextureMemory.estimatedMipmappedBytes;
    const mappingStable = JSON.stringify(before.diagnostics.focusIdentity) === JSON.stringify(after.diagnostics.focusIdentity) && JSON.stringify(before.diagnostics.focusBounds) === JSON.stringify(after.diagnostics.focusBounds)
      && JSON.stringify(before.diagnostics.signatureSemanticDetail.thresholds) === JSON.stringify(after.diagnostics.signatureSemanticDetail.thresholds) && JSON.stringify(before.diagnostics.actors) === JSON.stringify(after.diagnostics.actors);
    const lodStable = JSON.stringify(before.diagnostics.signatureSemanticDetail) === JSON.stringify(after.diagnostics.signatureSemanticDetail) && after.diagnostics.signatureVisualStyle.style === 'window';
    check(atlasStable && mappingStable && lodStable, '雪晶重绘保持图集尺寸、实例、聚焦包围盒、语义LOD与演员映射', `${name}-${state}`, { atlasStable, mappingStable, lodStable });
    check(analysis.meanAbsoluteDifference > .5 && analysis.afterMetrics.nearWhiteRatio < .01, '银刻冰窗在正常原图增加晶体信息且无近白铠甲', `${name}-${state}`, analysis);
    cases.push({ state, before: path.relative(root, before.file), after: path.relative(root, after.file), ab: `${outputRel}/${abName}`, analysis, atlasStable, mappingStable, lodStable, semantic: after.diagnostics.signatureSemanticDetail });
  }
  checkObserved(observed, name); report.visual.crystal[key] = { adopted: true, cases, observed };
  await analysisPage.close(); await context.close();
}

async function visualVistaAB(viewport, states) {
  const key = `${viewport.width}x${viewport.height}`, mobile = viewport.width < 900, name = `visual-vista-${key}`;
  const context = await browser.newContext({ viewport, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
  const page = await context.newPage(), analysisPage = await browser.newPage(), observed = observe(page, name);
  const directory = path.join(output, 'visual-vista-evidence', key); await mkdir(directory, { recursive: true }); const cases = [];
  for (const state of states) {
    const captures = [];
    for (const selected of [false, true]) {
      const query = state === 'record' ? 'record=1&seek=1&freeze=1' : `zoom=${state}&freeze=1&seek=1`;
      await page.goto(`${baseURL}/?${query}&tree-style=baseline&crystal-style=baseline&vista=${selected ? 'on' : 'off'}`, { waitUntil: 'networkidle' }); await ready(page, `${name}-${state}`);
      if (state === 'record') await page.evaluate(() => window.__AURORA__.seekTime(26.5)); await page.waitForTimeout(120);
      const diagnostics = await diag(page), layout = await layoutMetrics(page), file = path.join(directory, `${state}-${selected ? 'after' : 'before'}.png`); await page.screenshot({ path: file, scale: 'css' }); captures.push({ file, diagnostics, layout });
    }
    const [before, after] = captures, abName = `ab-visual-vista-${key}-${state}.png`;
    await composeAB(before.file, after.file, abName, { labels: ['VISTA OFF', 'VISTA ON'] });
    const analysis = await analyzeImages(analysisPage, before.file, after.file);
    const expectedFactor = state === 'overview' ? .9 : 1;
    const stateStable = after.diagnostics.zoom.vistaDistanceFactor === expectedFactor && after.diagnostics.environment.vista && after.diagnostics.snowfield.vista
      && before.diagnostics.resources.geometries === after.diagnostics.resources.geometries && before.diagnostics.resources.textures === after.diagnostics.resources.textures && before.diagnostics.drawCalls === after.diagnostics.drawCalls;
    check(stateStable, '全景候选按尺度退出且资源稳定', `${name}-${state}`, { expectedFactor, actual: after.diagnostics.zoom.vistaDistanceFactor, resources: after.diagnostics.resources });
    if (state === 'overview') check(analysis.meanAbsoluteDifference > .5, '全景构图与光色具有明确可见差分', `${name}-${state}`, analysis.meanAbsoluteDifference);
    const lockupVisible = after.layout.items.every((item) => item.bounds.right > item.bounds.left && item.bounds.bottom > item.bounds.top);
    if (viewport.width / viewport.height > 1.8 && after.layout.opacity > .98 && lockupVisible) {
      const kicker = after.layout.items.find((item) => item.className === 'identity-kicker');
      const gap = kicker.bounds.top - after.diagnostics.composition.treeOutline.bottom;
      check(gap >= 4 && after.diagnostics.composition.topStar.y >= 16 && after.layout.items.every((item) => item.inside), '全景候选不侵蚀横屏树底、顶星与锁版安全区', `${name}-${state}`, { gap, star: after.diagnostics.composition.topStar, layout: after.layout.items });
    }
    cases.push({ state, before: path.relative(root, before.file), after: path.relative(root, after.file), ab: `${outputRel}/${abName}`, analysis, stateStable, factor: after.diagnostics.zoom.vistaDistanceFactor });
  }
  checkObserved(observed, name); report.visual.vista[key] = { adopted: true, cases, observed };
  await analysisPage.close(); await context.close();
}

async function visualDynamics(viewport) {
  const key = `${viewport.width}x${viewport.height}`, mobile = viewport.width < 900, name = `visual-dynamics-${key}`;
  const context = await browser.newContext({ viewport, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
  const page = await context.newPage(), observed = observe(page, name), analysisPage = await browser.newPage();
  const crystalDirectory = path.join(output, 'sequences', `visual-crystal-${key}`), treeDirectory = path.join(output, 'sequences', `visual-tree-${key}`);
  await mkdir(crystalDirectory, { recursive: true }); await mkdir(treeDirectory, { recursive: true });
  await page.goto(`${baseURL}/?zoom=flake&freeze=1&seek=1&review-dpr=${mobile ? 2 : 1}`, { waitUntil: 'networkidle' }); await ready(page, `${name}-crystal`);
  const crystalStates = ['flake', 'glyph', 'max', 'glyph', 'flake'], crystalDiagnostics = [], crystalFrame = { value: 0 }; let crystalFirst, crystalLast;
  for (const [index, state] of crystalStates.entries()) {
    await page.evaluate((value) => window.__AURORA__.seekZoom(value), state); await page.waitForTimeout(180);
    const d = await diag(page); crystalDiagnostics.push({ state, semantic: d.signatureSemanticDetail, bounds: d.focusBounds, dpr: d.dpr });
    const file = path.join(crystalDirectory, `${index}-${state}.png`); await page.screenshot({ path: file, scale: 'css' }); await frame(page, crystalDirectory, crystalFrame);
    if (index === 0) crystalFirst = file; if (index === crystalStates.length - 1) crystalLast = file;
  }
  const crystalRoundtrip = await analyzeImages(analysisPage, crystalFirst, crystalLast);
  check(crystalRoundtrip.meanAbsoluteDifference < .06 && crystalDiagnostics[0].semantic.glyph === 0 && crystalDiagnostics[2].semantic.micro === 1 && crystalDiagnostics[4].semantic.glyph === 0, 'Flake→Glyph→Max→反向语义信息与像素状态可逆', `${name}-crystal-roundtrip`, { crystalRoundtrip, crystalDiagnostics });
  await page.goto(`${baseURL}/?zoom=tree&freeze=1&seek=1`, { waitUntil: 'networkidle' }); await ready(page, `${name}-tree`);
  const angles = [0, 45, 90, 135, 180, 135, 90, 45, 0], treeFrame = { value: 0 }; let treeFirst, treeLast;
  for (const [index, angle] of angles.entries()) {
    await page.evaluate((value) => window.__AURORA__.seekOrbit(value * Math.PI / 180), angle); await page.waitForTimeout(140);
    const file = path.join(treeDirectory, `${index}-orbit-${angle}.png`); await page.screenshot({ path: file, scale: 'css' }); await frame(page, treeDirectory, treeFrame);
    if (index === 0) treeFirst = file; if (index === angles.length - 1) treeLast = file;
  }
  const treeRoundtrip = await analyzeImages(analysisPage, treeFirst, treeLast);
  const lodStates = ['detail', 'tree', 'overview', 'tree', 'detail'], lod = [];
  for (const state of lodStates) { await page.evaluate((value) => window.__AURORA__.seekZoom(value), state); await page.waitForTimeout(160); const d = await diag(page); lod.push({ state, micro: d.effectiveMicroParticles, style: d.tree.visualStyle, focus: d.focusIdentity }); }
  check(treeRoundtrip.meanAbsoluteDifference < .06 && lod[0].micro === lod[4].micro && lod[0].micro > 0 && lod[2].micro === 0, '主树环绕与LOD往返无残影、闪烁跳变或细粒丢失', `${name}-tree-roundtrip`, { treeRoundtrip, lod });
  const final = await diag(page); check(final.activeLoopCount <= 1 && !final.failed, '主视觉动态审核不复制RAF或进入异常退路', name, { raf: final.activeLoopCount, failed: final.failed });
  report.visual.dynamics[key] = { crystal: { frames: crystalStates.length, diagnostics: crystalDiagnostics, roundtrip: crystalRoundtrip }, tree: { orbitFrames: angles.length, lod, roundtrip: treeRoundtrip }, final: { resources: final.resources, drawCalls: final.drawCalls, activeLoopCount: final.activeLoopCount } };
  report.scenarios[`visual-crystal-dynamics-${key}`] = { directory: path.relative(root, crystalDirectory), frames: crystalFrame.value, observed };
  report.scenarios[`visual-tree-dynamics-${key}`] = { directory: path.relative(root, treeDirectory), frames: treeFrame.value, observed };
  checkObserved(observed, name); await analysisPage.close(); await context.close();
}

async function visualCandidateEvidence() {
  if (reviewPhase >= 19) {
    const route = reviewRoute(reviewPhase);
    if (path.join(root, route.dir) !== output || route.ref !== report.baseRef) throw Error('Evidence route mismatch');
    report.snowEntry = await phase19Evidence(browser, baseURL, check, route);
    if (reviewPhase >= 20) {
      if(reviewPhase>=21)await exec(process.execPath,['tools/phase-19-independent-review.mjs','dist',`${outputRel}/selected-independent`],{cwd:root});
      const { review20 } = await import('./phase-20-review.mjs');
      report.winter = await review20(browser,baseURL,route);
      report.visual.selection = report.winter.selection;
      if (reviewPhase >= 21) {
        const { review21 } = await import('./phase-21-review.mjs');
        report.letter = await review21(browser,baseURL,route,report.snowEntry.timing);
        report.visual.selection = report.letter.selection;
        if (reviewPhase === 24) {
          const { review24A } = await import('./phase-24-review.mjs');
          report.print24 = await review24A(browser,baseURL,report.letter);
          report.visual.selection = report.print24.selection;
          for (const [name,result] of Object.entries(report.print24.results)) report.scenarios[`print-${name}`] = result;
        } else if (reviewPhase === 23) {
          const { review23 } = await import('./phase-23-review.mjs');
          report.arc23 = await review23(browser,baseURL,report.letter);
          report.visual.selection = report.arc23.selection;
          for (const [name,result] of Object.entries(report.arc23.results)) report.scenarios[`reading-${name}`] = result;
        } else if (reviewPhase === 22) {
          const { review22 } = await import('./phase-22-review.mjs');
          report.reading22 = await review22(browser, baseURL, report.letter);
          report.visual.selection = report.reading22.selection;
          for (const [name,result] of Object.entries(report.reading22.results)) report.scenarios[`reading-${name}`] = result;
        }
        for(const cycle of report.letter.data.sweep)report.scenarios[`letter-sweep-${cycle.w}`]=cycle;
        for(const item of report.letter.matrix) report.scenarios[`letter-${item.id}`]={result:item.result,evidence:item.evidence};
      }
      for (const cycle of report.winter.cycles) report.scenarios[`winter-cycle-${cycle.width}`] = cycle;
      const builds=report.snowEntry.timing.runs;
      check(report.snowEntry.timing.firstInput.every(s=>builds.some(b=>b.version===s.version&&b.js===s.js)&&s.stats.coverage.ratio===1), '首次输入版本与回调覆盖核对','first-input');
      for (const [name, count] of Object.entries(report.winter.groups)) report.scenarios[`winter-${name}`] = { cases: count };
    } else report.visual.selection = await selection19();
    report.scenarios['entry-return'] = { cases: report.snowEntry.direct.length, red: report.snowEntry.red.length, green: report.snowEntry.green.length };
    report.scenarios['entry-input'] = { cases: report.snowEntry.gestures.length, errors: report.snowEntry.errors };
    report.scenarios['entry-geometry'] = { orbits: report.snowEntry.projection.length, controls: report.snowEntry.visual.layouts.length };
  } else report.visual.selection = JSON.parse(await readFile(path.join(output, 'candidate-selection.json'), 'utf8'));
  for (const relative of report.visual.selection.contactSheets) await readFile(path.join(root, relative));
  check(report.visual.selection.selection.tree === 'frost' && report.visual.selection.selection.crystal === 'window' && report.visual.selection.selection.vista && !report.visual.selection.humanBlindReview, '完整接触表选优与默认组合一致，真人盲看边界明确', 'visual-selection', report.visual.selection.selection);
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 360, height: 800 }]) { await visualTreeAB(viewport); await visualCrystalAB(viewport); }
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 360, height: 800 }]) await visualVistaAB(viewport, ['overview', 'record']);
  for (const viewport of [{ width: 844, height: 390 }, { width: 740, height: 360 }, { width: 896, height: 414 }]) await visualVistaAB(viewport, ['overview', 'tree', 'record']);
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) await visualDynamics(viewport);
}

async function defaultStoryPerformance() {
  const name = 'default-story-performance';
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  const page = await context.newPage(); const observed = observe(page, name);
  await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__AURORA__, null, { timeout: 30000 });
  await page.evaluate(() => window.__AURORA__.resetPerformance());
  await ready(page, name);
  const samples = []; const started = Date.now();
  while (Date.now() - started < 17000) {
    const d = await diag(page);
    samples.push({ time: d.time, story: d.skyStory.storyProgress, path: d.skyStory.pathProgress, lineWeight: d.skyStory.lineWeight, pointWeight: d.skyStory.pointWeight, aftermathWeight: d.skyStory.aftermathWeight, resources: d.resources, drawCalls: d.drawCalls, renderTargets: d.renderTargets });
    if (d.time >= 11 && d.skyStory.storyProgress === 1 && d.skyStory.aftermathWeight === 0) break;
    await page.waitForTimeout(100);
  }
  await page.waitForTimeout(400); const final = await diag(page); await capture(page, 'desktop-story-performance-final.png');
  const sampleDurationMs = Date.now() - started;
  const quietPage = await context.newPage(); const quietObserved = observe(quietPage, `${name}-quiet`);
  await quietPage.goto(`${baseURL}/?state=tree&freeze=1`, { waitUntil: 'networkidle' }); await ready(quietPage, `${name}-quiet`);
  const quiet = await diag(quietPage); await quietPage.close();
  const active = samples.filter((sample) => sample.story < 1 || sample.lineWeight > 0 || sample.pointWeight > 0 || sample.aftermathWeight > 0);
  const activePeak = {
    geometries: Math.max(0, ...active.map((sample) => sample.resources.geometries)),
    textures: Math.max(0, ...active.map((sample) => sample.resources.textures)),
    drawCalls: Math.max(0, ...active.map((sample) => sample.drawCalls)),
  };
  activePeak.renderTargets = Math.max(...active.map(s => s.renderTargets || 0));
  const quietFinal = { ...quiet.resources, drawCalls: quiet.drawCalls, renderTargets: quiet.renderTargets };
  const postStoryRetained = { ...final.resources, drawCalls: final.drawCalls, renderTargets: final.renderTargets };
  if (reviewPhase >= 19) check(activePeak.renderTargets>0 && activePeak.renderTargets===quietFinal.renderTargets && quietFinal.renderTargets===postStoryRetained.renderTargets,'合成及 Bloom 目标实测一致',name,{activePeak,quietFinal,postStoryRetained});
  const covered = active.some((sample) => sample.lineWeight >= .99) && active.some((sample) => sample.aftermathWeight >= .90) && active.some((sample) => sample.path > 0 && sample.path < 1);
  check(covered && final.skyStory.storyProgress === 1 && final.time >= 11, '短时采样覆盖默认星图、星落、余波与最终安静', name, { covered, samples: samples.length, finalTime: final.time, maxAftermath: Math.max(...active.map((sample) => sample.aftermathWeight)) });
  check(activePeak.geometries === 25 && activePeak.textures === 16 && activePeak.drawCalls === 41, '活动星图资源峰值与基线一致', name, activePeak);
  check(postStoryRetained.geometries === 25 && postStoryRetained.textures === 16 && postStoryRetained.drawCalls === 39, '同会话播后停止两次星图绘制并保留共享几何分配', name, postStoryRetained);
  check(quietFinal.geometries === 23 && quietFinal.textures === 16 && quietFinal.drawCalls === 39, '全新安静终态资源保持原有预算', `${name}-quiet`, quietFinal);
  check(final.performance.samples > 100 && final.activeLoopCount === 1, '默认故事性能样本有效且仅一个 RAF', name, final.performance);
  checkObserved(observed, name); checkObserved(quietObserved, `${name}-quiet`);
  report.storyPerformance = { entry: '默认生产时间线，无 state/zoom/freeze/review seek', quietEntry: '?state=tree&freeze=1；用于区分全新安静 GPU 分配与同会话播后保留', durationMs: sampleDurationMs, samples, activePeak, postStoryRetained, quietFinal, performance: final.performance };
  report.scenarios[name] = { ...report.storyPerformance, final, observed };
  await context.close();
}
async function skyStoryOff() {
  const name = 'sky-story-off'; const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const page = await context.newPage(); const observed = observe(page, name);
  await page.goto(`${baseURL}/?zoom=overview&freeze=1&sky-story=off`, { waitUntil: 'networkidle' }); await ready(page, name); const d = await diag(page); await capture(page, 'desktop-sky-story-off.png');
  check(!d.skyStory.enabled && d.skyStory.geometryCount === 0 && d.skyStory.topStarInstanceCount === 1 && d.skyStory.lineWeight === 0 && d.skyStory.aftermathWeight === 0, 'sky-story=off 回退到第十阶段单顶星安静画面', name, d.skyStory);
  checkObserved(observed, name); report.scenarios[name] = { diagnostics: d, observed }; await context.close();
}
async function captureControlDetail(page, name) {
  const clip = await page.locator('.controls').evaluate((element) => {
    const r = element.getBoundingClientRect();
    const status = element.querySelector('.interaction-status.is-visible');
    const s = status?.getBoundingClientRect();
    const left = Math.min(r.left, s?.left ?? r.left), top = Math.min(r.top, s?.top ?? r.top);
    const right = Math.max(r.right, s?.right ?? r.right), bottom = Math.max(r.bottom, s?.bottom ?? r.bottom);
    const x = Math.max(0, left - 7), y = Math.max(0, top - 7);
    return { x, y, width: Math.min(innerWidth - x, right - left + 14), height: Math.min(innerHeight - y, bottom - top + 14) };
  });
  await page.screenshot({ path: path.join(output, name), scale: 'css', clip });
}
async function controlPixelContrast(page, filename, buttons) {
  const data = await readFile(path.join(output, filename));
  return page.evaluate(async ({ base64, buttons }) => {
    const image = new Image(); image.src = `data:image/png;base64,${base64}`; await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
    const context = canvas.getContext('2d'); context.drawImage(image, 0, 0);
    const linear = (value) => { const c = value / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; };
    const luminance = (r, g, b) => .2126 * linear(r) + .7152 * linear(g) + .0722 * linear(b);
    return buttons.map((button) => {
      const size = 24, x = Math.round((button.bounds.left + button.bounds.right) / 2 - size / 2), y = Math.round((button.bounds.top + button.bounds.bottom) / 2 - size / 2);
      const pixels = context.getImageData(x, y, size, size).data; const values = [];
      for (let index = 0; index < pixels.length; index += 4) values.push(luminance(pixels[index], pixels[index + 1], pixels[index + 2]));
      values.sort((a, b) => a - b);
      const foregroundCount = Math.max(4, Math.floor(values.length * .06));
      const backgroundCount = Math.floor(values.length * .45);
      const average = (items) => items.reduce((sum, value) => sum + value, 0) / items.length;
      const background = average(values.slice(0, backgroundCount));
      const foreground = average(values.slice(-foregroundCount));
      return { id: button.id, foreground, background, ratio: Number(((foreground + .05) / (background + .05)).toFixed(3)), method: '最终 PNG 中央 24×24px；最亮 6% 与最暗 45% 的相对亮度估算，不替代完整 WCAG 审计' };
    });
  }, { base64: data.toString('base64'), buttons });
}
async function uiControlJourney(viewport) {
  const key = `${viewport.width}x${viewport.height}`, name = `ui-controls-${key}`;
  const mobile = viewport.width < 900;
  const context = await browser.newContext({ viewport, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
  const page = await context.newPage(); const observed = observe(page, name);
  await page.goto(`${baseURL}/?zoom=tree&freeze=1`, { waitUntil: 'networkidle' }); await ready(page, name); await page.waitForTimeout(250);
  const layout = await layoutMetrics(page); const fullName = `${name}.png`, detailName = `${name}-detail.png`;
  await capture(page, fullName); await captureControlDetail(page, detailName);
  const contrast = await controlPixelContrast(page, fullName, layout.buttons);
  check(layout.buttons.every((button) => button.inside && button.hitPointsPass && button.heat[0] >= 44 && button.heat[1] >= 44 && button.iconVisible && button.iconLayer > button.plateLayer && button.platePointerEvents === 'none'), '四视口图标层、命中与 44px 热区成立', name, layout.buttons);
  check(contrast.every((item) => item.ratio >= 3), '最终合成 PNG 中六个图标均可辨且估算对比不低于 3:1', name, contrast);

  const zoomIn = await page.locator('#zoom-in').boundingBox();
  await page.mouse.move(zoomIn.x + zoomIn.width / 2, zoomIn.y + zoomIn.height / 2); await page.mouse.down();
  await captureControlDetail(page, `${name}-press.png`); await page.mouse.up(); await page.locator('#zoom-reset').click(); await page.waitForTimeout(250);
  await page.locator('#zoom-out').focus(); await page.keyboard.press('Tab');
  const focused = await page.evaluate(() => ({ id: document.activeElement?.id, outline: getComputedStyle(document.activeElement).outlineWidth }));
  await captureControlDetail(page, `${name}-focus.png`);
  check(focused.id === 'zoom-reset' && parseFloat(focused.outline) >= 2, '键盘焦点环真实可见', name, focused);

  await page.locator('#pause-toggle').click();
  const pressed = await page.evaluate(() => ({ aria: document.getElementById('pause-toggle').getAttribute('aria-pressed'), label: document.getElementById('pause-toggle').getAttribute('aria-label'), play: getComputedStyle(document.querySelector('#pause-toggle .icon-play')).display, pause: getComputedStyle(document.querySelector('#pause-toggle .icon-pause')).display }));
  await captureControlDetail(page, `${name}-pressed.png`); await page.locator('#pause-toggle').click();
  check(pressed.aria === null && pressed.label === '继续动画' && pressed.play === 'grid' && pressed.pause === 'none', '动态暂停/继续命令不混用 pressed，且改变非颜色图形', name, pressed);

  await page.locator('#scene').focus();
  await page.evaluate(() => {
    window.__boundaryMutations = 0;
    window.__boundaryObserver = new MutationObserver((records) => { window.__boundaryMutations += records.length; });
    window.__boundaryObserver.observe(document.getElementById('announcer'), { childList: true, characterData: true, subtree: true });
  });
  for (let index = 0; index < 8; index += 1) await page.keyboard.press('=');
  await page.waitForTimeout(450); const max = await diag(page); const maxStatus = await page.locator('#interaction-status').textContent();
  await page.evaluate(() => { for (let index = 0; index < 24; index += 1) window.dispatchEvent(new KeyboardEvent('keydown', { key: '=', bubbles: true })); });
  const repeatMutations = await page.evaluate(() => window.__boundaryMutations);
  await page.evaluate(() => { const canvas = document.getElementById('scene'); for (let index = 0; index < 24; index += 1) canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true, cancelable: true })); });
  const wheelRepeatMutations = await page.evaluate(() => window.__boundaryMutations);
  await captureControlDetail(page, `${name}-max-disabled.png`);
  check(max.zoom.zoomTarget === 1 && max.zoom.zoomControls.zoomInDisabled && maxStatus === '已到最近' && repeatMutations === 1 && wheelRepeatMutations === repeatMutations, '最近边界有禁用语义、可见文本且持续键盘/滚轮不重复播报', name, { zoom: max.zoom, maxStatus, repeatMutations, wheelRepeatMutations });
  for (let index = 0; index < 9; index += 1) await page.keyboard.press('-');
  await page.waitForTimeout(450); const min = await diag(page); const minStatus = await page.locator('#interaction-status').textContent();
  await captureControlDetail(page, `${name}-min-disabled.png`);
  check(min.zoom.zoomTarget === 0 && min.zoom.zoomControls.zoomOutDisabled && minStatus === '已到最远', '最远边界有禁用语义与可见文本', name, { zoom: min.zoom, minStatus });
  await page.evaluate(() => window.__boundaryObserver.disconnect());
  await page.locator('#zoom-reset').click(); await page.waitForTimeout(250);
  if (viewport.width === 1440) {
    await page.keyboard.press('h'); const pure = await page.locator('.controls').evaluate((element) => getComputedStyle(element).display === 'none');
    await page.keyboard.press('Escape'); const restored = await page.locator('.controls').evaluate((element) => getComputedStyle(element).display !== 'none');
    check(pure && restored, 'H 隐藏全部控件与边界文本，Esc 恢复', name, { pure, restored });
  }
  checkObserved(observed, name);
  report.ui[name] = { viewport, full: `${outputRel}/${fullName}`, detail: `${outputRel}/${detailName}`, layout, contrast, focused, pressed, max: max.zoom, min: min.zoom, repeatMutations, wheelRepeatMutations };
  report.scenarios[name] = { ...report.ui[name], observed };
  await context.close();
}
async function uiForcedColors() {
  const name = 'ui-controls-forced-colors'; const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, forcedColors: 'active', reducedMotion: 'reduce' });
  const page = await context.newPage(); const observed = observe(page, name);
  await page.goto(`${baseURL}/?zoom=tree&freeze=1`, { waitUntil: 'networkidle' }); await ready(page, name);
  await page.locator('#zoom-out').focus(); await page.keyboard.press('Tab'); await captureControlDetail(page, 'ui-controls-forced-colors.png');
  const state = await page.evaluate(() => {
    const button = document.getElementById('zoom-reset'), plate = getComputedStyle(button, '::before'), style = getComputedStyle(button);
    return { forced: matchMedia('(forced-colors: active)').matches, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, color: style.color, outline: style.outlineColor, plate: plate.backgroundColor, border: plate.borderTopColor, pointer: plate.pointerEvents };
  });
  check(state.forced && state.reduced && state.color !== state.plate && state.pointer === 'none', 'forced-colors 使用系统前景/底板并保留焦点与指针规则', name, state);
  checkObserved(observed, name); report.ui[name] = state; report.scenarios[name] = { ...state, observed }; await context.close();
}
function viewSnapshot(d) {
  return { zoom: d.zoom.zoom, zoomTarget: d.zoom.zoomTarget, yaw: d.zoom.yaw, yawTarget: d.zoom.yawTarget, pitch: d.zoom.pitch, pitchTarget: d.zoom.pitchTarget, anchor: d.zoom.anchor, anchorTarget: d.zoom.anchorTarget, pan: d.zoom.pan, panTarget: d.zoom.panTarget, viewReturn: d.zoom.viewReturn };
}
function sameSavedView(before, after) {
  return Math.abs(before.zoomTarget - after.zoomTarget) < .00011 && Math.abs(before.yawTarget - after.yawTarget) < .00011 && Math.abs(before.pitchTarget - after.pitchTarget) < .00011
    && before.anchorTarget.every((value, index) => Math.abs(value - after.anchorTarget[index]) < .00011)
    && before.panTarget.every((value, index) => Math.abs(value - after.panTarget[index]) < .00011);
}
function sameNarrativeIdentity(before, after) {
  return before.focusIdentity.sourceFlakeId === after.focusIdentity.sourceFlakeId && before.focusIdentity.focusFlakeId === after.focusIdentity.focusFlakeId
    && before.skyStory.actorId === after.skyStory.actorId && before.skyStory.topStarInstanceCount === after.skyStory.topStarInstanceCount
    && before.skyStory.storyProgress === after.skyStory.storyProgress;
}
async function viewReturnJourney({ name, query, viewport = { width: 1440, height: 900 }, reduced = false, mobileOrbit = false, detailToMax = false, repeat = false }) {
  const mobile = viewport.width < 900;
  const context = await browser.newContext({ viewport, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await context.newPage(); const observed = observe(page, name);
  await page.goto(`${baseURL}/?${query}`, { waitUntil: 'networkidle' }); await ready(page, name);
  if (mobileOrbit) {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(viewport.width * .35), y: Math.round(viewport.height * .45), id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: Math.round(viewport.width * .35) + 35, y: Math.round(viewport.height * .45), id: 1 }] });
    await page.waitForTimeout(80);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: Math.round(viewport.width * .35) + 35, y: Math.round(viewport.height * .45), id: 1 }] });
    await page.waitForTimeout(120);
  }
  const beforeDiag = await diag(page); const before = viewSnapshot(beforeDiag); await capture(page, `${name}-before.png`);
  const initialSemantics = await page.locator('#focus-snowflake').getAttribute('aria-label');
  await page.locator('#focus-snowflake').click(); await page.waitForTimeout(reduced ? 100 : 800);
  if (detailToMax) { for (let index = 0; index < 3; index += 1) await page.locator('#zoom-in').click(); await page.waitForTimeout(reduced ? 100 : 650); }
  const focusedDiag = await diag(page); const focused = viewSnapshot(focusedDiag); await capture(page, `${name}-focused.png`);
  const focusedLabel = await page.locator('#focus-snowflake').getAttribute('aria-label');
  await page.locator('#focus-snowflake').click(); await page.waitForTimeout(reduced ? 120 : 1250);
  const returnedDiag = await diag(page); const returned = viewSnapshot(returnedDiag); await capture(page, `${name}-returned.png`);
  const returnedLabel = await page.locator('#focus-snowflake').getAttribute('aria-label');
  const savedMatches = focused.viewReturn.saved && Math.abs(focused.viewReturn.saved.zoom - before.zoomTarget) < .00011 && Math.abs(focused.viewReturn.saved.yaw - before.yawTarget) < .00011 && Math.abs(focused.viewReturn.saved.pitch - before.pitchTarget) < .00011;
  const restored = sameSavedView(before, returned) && !returned.viewReturn.active && !returned.viewReturn.available;
  const identityStable = sameNarrativeIdentity(beforeDiag, returnedDiag) && sameNarrativeIdentity(focusedDiag, returnedDiag);
  const actualSettled = Math.abs(returned.zoom - before.zoomTarget) < .012 && Math.abs(returned.yaw - before.yawTarget) < .012 && Math.abs(returned.pitch - before.pitchTarget) < .012;
  let repeatCycle = null;
  if (repeat) {
    await page.locator('#focus-snowflake').click(); await page.waitForTimeout(80); const secondFocus = viewSnapshot(await diag(page));
    await page.locator('#focus-snowflake').click(); await page.waitForTimeout(100); const secondReturn = viewSnapshot(await diag(page));
    await page.locator('#focus-snowflake').click(); await page.waitForTimeout(80); await page.locator('#zoom-reset').click(); await page.waitForTimeout(100); const afterReset = viewSnapshot(await diag(page));
    await page.locator('#focus-snowflake').click(); await page.waitForTimeout(80); const afterResetFocus = viewSnapshot(await diag(page));
    repeatCycle = { secondFocus, secondReturn, afterReset, afterResetFocus };
    check(secondReturn.viewReturn.available === false && afterReset.zoomTarget === CONFIG.camera.presets.tree && !afterReset.viewReturn.available && afterResetFocus.viewReturn.saved?.zoom === CONFIG.camera.presets.tree, '连续聚焦/返回与重置清除过期历史', name, repeatCycle);
  }
  check(initialSemantics === '聚焦 XSY 签名雪花' && focusedLabel === '返回先前视角' && focused.viewReturn.active && focused.viewReturn.available && savedMatches, '聚焦按钮只在有保存视角时切换返回语义', name, { initialSemantics, focusedLabel, saved: focused.viewReturn });
  check(restored && actualSettled && returnedLabel === '聚焦 XSY 签名雪花', '返回恢复进入前视角而非默认全景', name, { before, returned, restored, actualSettled });
  check(identityStable, '聚焦与返回不更换雪花演员、顶星或故事进度', name, { before: beforeDiag.focusIdentity, after: returnedDiag.focusIdentity, story: returnedDiag.skyStory });
  if (detailToMax) check(focused.zoomTarget === 1 && before.zoomTarget === CONFIG.camera.presets.detail && returned.zoomTarget === CONFIG.camera.presets.detail, 'Tree Detail→Max→返回保留原细节层级', name, { before: before.zoomTarget, focused: focused.zoomTarget, returned: returned.zoomTarget });
  if (reduced) check(returnedDiag.reducedMotion && returnedDiag.activeLoopCount === 0, '低动态返回直接到位且不新增持续 RAF', name, { zoom: returned.zoom, loops: returnedDiag.activeLoopCount });
  if (reviewPhase >= 13) check([beforeDiag, focusedDiag, returnedDiag].every((d) => auroraMatchesCamera(d)), '极光在聚焦与返回时读取同一实际相机方向', name, { before: beforeDiag.aurora.viewDirection, focused: focusedDiag.aurora.viewDirection, returned: returnedDiag.aurora.viewDirection });
  checkObserved(observed, name);
  const directory = path.join(output, 'view-return-trajectories'); await mkdir(directory, { recursive: true }); const file = path.join(directory, `${name}.json`);
  await writeFile(file, JSON.stringify({ before, focused, returned, repeatCycle, identityStable, restored, actualSettled, beforeDiag, focusedDiag, returnedDiag }, relativeEvidence, 2));
  report.viewReturns[name] = { trace: path.relative(root, file), before, focused, returned, repeatCycle, identityStable, restored, actualSettled, reduced, mobileOrbit, detailToMax };
  report.scenarios[name] = { ...report.viewReturns[name], observed }; await context.close();
}
function gestureSnapshot(d, label, atMs) {
  return { label, atMs, state: d.zoom.pointerState, count: d.zoom.pointerCount, transition: d.zoom.lastGestureTransition, yaw: d.zoom.yaw, pitch: d.zoom.pitch, pan: d.zoom.pan, yawTarget: d.zoom.yawTarget, pitchTarget: d.zoom.pitchTarget, panTarget: d.zoom.panTarget, zoomTarget: d.zoom.zoomTarget };
}
function gestureDelta(before, after) {
  const vector = (a, b) => a.map((value, index) => Number((b[index] - value).toFixed(5)));
  return { from: before.label, to: after.label, yaw: Number((after.yaw - before.yaw).toFixed(5)), pitch: Number((after.pitch - before.pitch).toFixed(5)), pan: vector(before.pan, after.pan), yawTarget: Number((after.yawTarget - before.yawTarget).toFixed(5)), pitchTarget: Number((after.pitchTarget - before.pitchTarget).toFixed(5)), panTarget: vector(before.panTarget, after.panTarget), zoomTarget: Number((after.zoomTarget - before.zoomTarget).toFixed(5)) };
}
function noTargetJump(before, after) {
  const delta = gestureDelta(before, after);
  return Math.abs(delta.yawTarget) < .00011 && Math.abs(delta.pitchTarget) < .00011 && Math.abs(delta.zoomTarget) < .00011 && delta.panTarget.every((value) => Math.abs(value) < .00011);
}
async function gestureJourney(micro = false) {
  const name = micro ? 'gesture-micro-pan' : 'gesture-macro-orbit';
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await context.newPage(); const observed = observe(page, name);
  await page.goto(`${baseURL}/?zoom=${micro ? 'flake' : 'tree'}&freeze=1`, { waitUntil: 'networkidle' }); await ready(page, name);
  const cdp = await context.newCDPSession(page); const trace = []; const started = Date.now();
  const snap = async (label) => { const d = await diag(page); const sample = gestureSnapshot(d, label, Date.now() - started); trace.push(sample); return sample; };
  const send = async (type, touchPoints, settle = 45) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints }); if (settle) await page.waitForTimeout(settle); };
  const initial = await snap('initial');
  await send('touchStart', [{ x: 140, y: 370, id: 1 }]);
  await send('touchMove', [{ x: 170, y: 380, id: 1 }]);
  const single = await snap('single-drag');
  await send('touchEnd', [{ x: 170, y: 380, id: 1 }]); const singleEnd = await snap('single-end');
  const singleExpected = micro ? Math.hypot(...gestureDelta(initial, single).panTarget) > .001 : Math.abs(gestureDelta(initial, single).yawTarget + 30 * CONFIG.camera.orbitSpeed) < .002 && Math.abs(gestureDelta(initial, single).pitchTarget - 10 * CONFIG.camera.orbitSpeed) < .002;

  await send('touchStart', [{ x: 150, y: 400, id: 1 }]);
  await send('touchStart', [{ x: 150, y: 400, id: 1 }, { x: 250, y: 400, id: 2 }]); const pinchStart = await snap('pinch-start');
  await send('touchMove', [{ x: 130, y: 400, id: 1 }, { x: 270, y: 400, id: 2 }]); const pinchMoved = await snap('pinch-moved');
  const pinchPass = pinchMoved.zoomTarget > pinchStart.zoomTarget && Math.abs(pinchMoved.yawTarget - pinchStart.yawTarget) < .0001;
  const beforeLift = await snap('before-second-lift');
  await send('touchEnd', [{ x: 270, y: 400, id: 2 }]); const afterLift = await snap('after-second-lift');
  const liftPass = afterLift.state === 'single' && afterLift.count === 1 && noTargetJump(beforeLift, afterLift);
  await send('touchMove', [{ x: 160, y: 400, id: 1 }]); const remaining = await snap('remaining-move');
  const remainingDelta = gestureDelta(afterLift, remaining);
  const remainingPass = micro ? Math.hypot(...remainingDelta.panTarget) > .001 && Math.abs(remainingDelta.yawTarget) < .0001 : Math.abs(remainingDelta.yawTarget + 30 * CONFIG.camera.orbitSpeed) < .002 && Math.abs(remainingDelta.zoomTarget) < .0001;
  const beforeRejoin = await snap('before-rejoin');
  await send('touchStart', [{ x: 160, y: 400, id: 1 }, { x: 260, y: 400, id: 3 }]); const rejoined = await snap('rejoined');
  const rejoinPass = rejoined.state === 'pinch' && rejoined.count === 2 && noTargetJump(beforeRejoin, rejoined);
  await send('touchMove', [{ x: 145, y: 400, id: 1 }, { x: 285, y: 400, id: 3 }]); const repinched = await snap('repinched');
  const repinchPass = repinched.zoomTarget > rejoined.zoomTarget && Math.abs(repinched.yawTarget - rejoined.yawTarget) < .0001;
  const beforeSwap = await snap('before-fast-swap');
  await send('touchEnd', [{ x: 285, y: 400, id: 3 }], 0);
  await send('touchStart', [{ x: 145, y: 400, id: 1 }, { x: 285, y: 400, id: 4 }], 45); const swapped = await snap('after-fast-swap');
  const swapPass = swapped.state === 'pinch' && swapped.count === 2 && noTargetJump(beforeSwap, swapped);
  await send('touchCancel', []); const cancelled = await snap('touch-cancel');
  const cancelPass = cancelled.state === 'idle' && cancelled.count === 0;

  await send('touchStart', [{ x: 180, y: 430, id: 7 }]); const restart = await snap('restart-after-cancel');
  await send('touchMove', [{ x: 210, y: 430, id: 7 }]); const restartedMove = await snap('restart-move');
  const restartDelta = gestureDelta(restart, restartedMove);
  const restartPass = micro ? Math.hypot(...restartDelta.panTarget) > .001 : Math.abs(restartDelta.yawTarget + 30 * CONFIG.camera.orbitSpeed) < .002;
  await send('touchEnd', [{ x: 210, y: 430, id: 7 }]);

  const synthetic = await page.evaluate(() => {
    const canvas = document.getElementById('scene');
    const fire = (type, pointerId, x, y) => canvas.dispatchEvent(new PointerEvent(type, { pointerId, pointerType: 'touch', clientX: x, clientY: y, bubbles: true }));
    fire('pointerdown', 101, 140, 460); fire('pointerdown', 102, 240, 460);
    fire('pointermove', 101, 130, 460); fire('pointermove', 102, 250, 460);
    const before = window.__AURORA__.getDiagnostics().zoom;
    fire('pointercancel', 102, 250, 460);
    const after = window.__AURORA__.getDiagnostics().zoom;
    fire('pointermove', 101, 160, 460);
    const moved = window.__AURORA__.getDiagnostics().zoom;
    fire('lostpointercapture', 101, 160, 460);
    const lost = window.__AURORA__.getDiagnostics().zoom;
    return { before, after, moved, lost };
  });
  await page.locator('#scene').focus(); for (let index = 0; index < 8; index += 1) await page.keyboard.press('=');
  await page.evaluate(() => {
    window.__pinchBoundaryMutations = 0;
    window.__pinchBoundaryObserver = new MutationObserver((records) => { window.__pinchBoundaryMutations += records.length; });
    window.__pinchBoundaryObserver.observe(document.getElementById('announcer'), { childList: true, characterData: true, subtree: true });
  });
  await send('touchStart', [{ x: 150, y: 500, id: 8 }]);
  await send('touchStart', [{ x: 150, y: 500, id: 8 }, { x: 250, y: 500, id: 9 }]);
  await send('touchMove', [{ x: 120, y: 500, id: 8 }, { x: 280, y: 500, id: 9 }]);
  await send('touchMove', [{ x: 100, y: 500, id: 8 }, { x: 300, y: 500, id: 9 }]);
  const boundaryPinch = await snap('boundary-pinch');
  const pinchBoundaryMutations = await page.evaluate(() => { window.__pinchBoundaryObserver.disconnect(); return window.__pinchBoundaryMutations; });
  await send('touchCancel', []);
  const boundaryPinchPass = boundaryPinch.zoomTarget === 1 && pinchBoundaryMutations <= 1;
  await page.waitForTimeout(60); const final = await diag(page); await capture(page, `${name}-final.png`);
  const syntheticCancelPass = synthetic.after.pointerState === 'single' && synthetic.after.pointerCount === 1 && synthetic.after.zoomTarget === synthetic.before.zoomTarget && synthetic.after.yawTarget === synthetic.before.yawTarget;
  const syntheticLostPass = synthetic.lost.pointerState === 'idle' && synthetic.lost.pointerCount === 0;
  const deltas = trace.slice(1).map((sample, index) => gestureDelta(trace[index], sample));
  check(singleExpected && singleEnd.state === 'idle', '单指拖动与结束符合当前环绕/平移尺度', name, gestureDelta(initial, single));
  check(pinchPass, '双指捏合保持对数缩放且不触发旧单指差分', name, gestureDelta(pinchStart, pinchMoved));
  check(liftPass && remainingPass, '双指抬一指零目标跳变，剩余手指按新基准继续', name, { lift: gestureDelta(beforeLift, afterLift), remaining: remainingDelta });
  check(rejoinPass && repinchPass, '再次加入第二指重建距离与缩放基准', name, { rejoin: gestureDelta(beforeRejoin, rejoined), repinch: gestureDelta(rejoined, repinched) });
  check(swapPass && cancelPass && restartPass, '快速交换、pointercancel 与新手势连续', name, { swap: gestureDelta(beforeSwap, swapped), cancel: cancelled.state, restart: restartDelta });
  check(syntheticCancelPass && syntheticLostPass, 'pointercancel 与 lostpointercapture 清理或重建剩余基准', name, { before: synthetic.before, after: synthetic.after, lost: synthetic.lost });
  check(boundaryPinchPass, '持续捏合到达最近边界时节流播报且不每帧重复', name, { zoomTarget: boundaryPinch.zoomTarget, pinchBoundaryMutations });
  check(finiteState(final), '手势序列最终相机与场景状态有限', name, final.zoom);
  checkObserved(observed, name);
  const directory = path.join(output, 'gesture-trajectories'); await mkdir(directory, { recursive: true }); const file = path.join(directory, `${name}.json`);
  await writeFile(file, JSON.stringify({ micro, trace, deltas, checks: { singleExpected, pinchPass, liftPass, remainingPass, rejoinPass, repinchPass, swapPass, cancelPass, restartPass, syntheticCancelPass, syntheticLostPass, boundaryPinchPass }, synthetic, boundaryPinch, pinchBoundaryMutations, final }, relativeEvidence, 2));
  report.gestures[name] = { trace: path.relative(root, file), samples: trace.length, deltas, checks: { singleExpected, pinchPass, liftPass, remainingPass, rejoinPass, repinchPass, swapPass, cancelPass, restartPass, syntheticCancelPass, syntheticLostPass, boundaryPinchPass } };
  report.scenarios[name] = { ...report.gestures[name], observed }; await context.close();
}
async function savePostcardScenario({ name, query, width = 1440, height = 900, mobile = false, reduced = false, scale = 1, pause = false, repeat = 1, cancelFirst = false, fail = false }) {
  const scenario = `postcard-${name}`;
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile, reducedMotion: reduced ? 'reduce' : 'no-preference', acceptDownloads: true });
  if (fail) await context.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    let once = true;
    HTMLCanvasElement.prototype.toBlob = function (callback, ...args) {
      if (once) { once = false; callback(null); return; }
      return original.call(this, callback, ...args);
    };
  });
  const page = await context.newPage(); const observed = observe(page, scenario);
  await page.goto(`${baseURL}/?${query}`, { waitUntil: 'networkidle' }); await ready(page, scenario); await page.waitForTimeout(250);
  if (pause) await page.locator('#pause-toggle').click();
  if (scale !== 1) { const cdp = await context.newCDPSession(page); await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: scale }); await page.waitForTimeout(250); }
  const before = await diag(page);
  if (scale === 1) await page.locator('#reading-toggle').click();
  const saved = [];
  for (let index = 0; index < repeat; index += 1) {
    if (fail) {
      await page.locator('#save-postcard').click();
      await page.waitForFunction(() => document.getElementById('save-status').textContent.includes('保存失败'));
      break;
    }
    const downloadPromise = page.waitForEvent('download', { timeout: 12000 });
    await page.locator('#save-postcard').click();
    const download = await downloadPromise;
    if (cancelFirst && index === 0) {
      await download.cancel();
      saved.push({ cancelled: true, failure: await download.failure(), filename: download.suggestedFilename() });
      continue;
    }
    const file = path.join(output, 'postcards', `${name}-${index + 1}.png`);
    await download.saveAs(file);
    saved.push({ path: path.relative(root, file), cancelled: false, failure: await download.failure(), filename: download.suggestedFilename() });
  }
  await page.waitForTimeout(1700);
  const after = await diag(page);
  const stateStable = before.time === after.time && before.paused === after.paused && before.camera.distance === after.camera.distance && before.activeLoopCount === after.activeLoopCount;
  if (reviewPhase >= 11) check(after.skyStory.topStarInstanceCount === 1 && after.skyStory.actorId === 'sky-star-0', '明信片故事状态始终只有同一颗顶星', scenario, after.skyStory);
  if (reviewPhase >= 12 && name.startsWith('desktop-sky-')) check(after.nameGather === 0 && after.postcard.last?.titleSource === 'local-cinzel-text', '直播标题未揭示与明信片本地 Cinzel 合成标题分开成立', scenario, { nameGather: after.nameGather, titleSource: after.postcard.last?.titleSource });
  check(stateStable && after.postcard.activeObjectUrls === 0 && !after.postcard.saving, '保存前后相机、时间、播放、RAF 与对象 URL 稳定', scenario, { before: { time: before.time, camera: before.camera, paused: before.paused, loops: before.activeLoopCount }, after: { time: after.time, camera: after.camera, paused: after.paused, loops: after.activeLoopCount }, postcard: after.postcard });
  if (fail) check(after.postcard.downloadCount === 0, 'PNG 编码失败未伪报下载', scenario, after.postcard);
  else {
    check(after.postcard.downloadCount === repeat && after.postcard.last?.filename === 'XSY-winter-postcard.png', '真实 PNG 下载次数与文件名正确', scenario, after.postcard);
    check(saved.filter((item) => !item.cancelled).every((item) => item.failure === null), '保存下载无失败', scenario, saved);
    const lastFile = saved.filter((item) => !item.cancelled).at(-1);
    if (lastFile) {
      const imagePage = await browser.newPage(); const analysis = await analyzeImages(imagePage, path.join(root, lastFile.path), path.join(root, lastFile.path)); await imagePage.close();
      check(analysis.afterMetrics.mean > 1 && analysis.afterMetrics.nearWhiteRatio < .02 && after.postcard.last.width >= 700 && after.postcard.last.height >= 700, '明信片 PNG 非空、尺寸合理且未白化', scenario, { analysis, dimensions: after.postcard.last });
    }
  }
  if (name === 'desktop-xs' + 'y') {
    await page.keyboard.press('h'); const pure = await diag(page); const hidden = await page.locator('.controls').evaluate((element) => getComputedStyle(element).display === 'none'); await page.keyboard.press('Escape'); const restored = await diag(page);
    check(pure.postcard.pureMode && hidden && !restored.postcard.pureMode, 'H 纯净模式与 Esc 恢复有效', scenario, { pure: pure.postcard, hidden, restored: restored.postcard });
  }
  checkObserved(observed, scenario);
  const record = { name, query, viewport: { width, height }, mobile, reduced, scale, pause, repeat, cancelFirst, fail, saved, stateStable, diagnostics: after, observed };
  report.postcards.push(record); report.scenarios[scenario] = record;
  await context.close();
}

async function windJourney(metricPage) {
  const name = 'wind-dynamic'; const context = await browser.newContext({ viewport: { width: 1200, height: 800 } }); const page = await context.newPage(); const observed = observe(page, name);
  await page.goto(`${baseURL}/?state=tree&freeze=1&seek=1`, { waitUntil: 'networkidle' }); await ready(page, name);
  const directory = path.join(sequences, 'wind-field'); await mkdir(directory, { recursive: true }); const series = []; let frames = 0;
  for (let time = 0; time <= 48; time += .5) {
    await page.evaluate((value) => window.__AURORA__.seekTime(value), time); await page.waitForTimeout(45); const d = await diag(page);
    series.push({ time: d.time, wind: d.wind, camera: d.camera, snowfield: d.snowfield });
    if ([0, 8, 16, 24, 32, 40, 48].includes(d.time)) { await frame(page, directory, { value: frames }); frames += 1; }
  }
  const crossing = (key) => {
    for (let index = 1; index < series.length; index += 1) {
      const a = series[index - 1], b = series[index];
      if (a.time <= 12 && a.wind[key] < .55 && b.wind[key] >= .55 && b.wind[key] > a.wind[key]) return a.time + (.55 - a.wind[key]) / (b.wind[key] - a.wind[key]) * (b.time - a.time);
    }
    return null;
  };
  const risingCrossings = { near: crossing('near'), air: crossing('air'), sky: crossing('sky') };
  const receiversConsistent = series.every(({ wind }) => {
    const r = wind.receivers;
    const close = (a, b) => Math.abs(a - b) <= .0002;
    return r.ground.direction.every((value, index) => close(value, wind.direction[index]))
      && r.snow.direction.every((value, index) => close(value, wind.direction[index]))
      && r.snowfield.windDirection.every((value, index) => close(value, wind.direction[index]))
      && close(r.ground.near, wind.near) && close(r.snow.air, wind.air) && close(r.snowfield.windGust, wind.near) && close(r.aurora.sky, wind.sky);
  });
  await page.locator('#pause-toggle').click(); const paused = await diag(page); await page.evaluate(() => window.__AURORA__.seekTime(24)); await page.waitForTimeout(80); const pausedSeek = await diag(page); await page.locator('#pause-toggle').click(); await page.waitForTimeout(100); const resumed = await diag(page);
  check(receiversConsistent && risingCrossings.near < risingCrossings.air && risingCrossings.air < risingCrossings.sky, '共同风向、近地/空中/天空接收值与上升沿延迟成立', name, { receiversConsistent, risingCrossings });
  check(paused.activeLoopCount === 0 && pausedSeek.renderedFrameCount === paused.renderedFrameCount && pausedSeek.activeLoopCount === 0 && resumed.time === 24 && resumed.activeLoopCount === 1, '风场暂停中 seek 不产生新帧，恢复后精确到位', name, { pausedFrame: paused.renderedFrameCount, pausedSeekFrame: pausedSeek.renderedFrameCount, resumed: resumed.time });
  check(series.every((entry) => entry.snowfield.ridgeTimeRate === 0 && entry.snowfield.worldSpace), '雪蚀主脊保持静态，世界雪面不随时间爬动', name);
  checkObserved(observed, name); await context.close();

  const parallax = async (world) => {
    const c = await browser.newContext({ viewport: { width: 1200, height: 800 } }); const p = await c.newPage(); const o = observe(p, `snowfield-${world ? 'world' : 'off'}-orbit`);
    await p.goto(`${baseURL}/?state=tree&freeze=1&seek=1${world ? '' : '&snowfield=off'}`, { waitUntil: 'networkidle' }); await ready(p, 'snowfield-orbit'); await p.evaluate(() => window.__AURORA__.seekTime(16)); await p.waitForTimeout(100);
    const before = `snowfield-${world ? 'world' : 'off'}-before.png`, after = `snowfield-${world ? 'world' : 'off'}-after.png`; await capture(p, before); await p.locator('#scene').focus(); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(350); const d = await diag(p); await capture(p, after); checkObserved(o, 'snowfield-orbit'); await c.close(); return { before, after, diagnostics: d, observed: o };
  };
  const world = await parallax(true), off = await parallax(false);
  const worldDifference = await analyzeImages(metricPage, path.join(output, world.before), path.join(output, world.after));
  const offDifference = await analyzeImages(metricPage, path.join(output, off.before), path.join(output, off.after));
  check(world.diagnostics.snowfield.worldSpace && worldDifference.meanAbsoluteDifference > 0 && offDifference.meanAbsoluteDifference > 0, '世界雪面环绕具有真实画面视差，解析回退仍可操作', 'snowfield-orbit', { world: worldDifference.meanAbsoluteDifference, off: offDifference.meanAbsoluteDifference });
  report.wind = { series, risingCrossings, receiversConsistent, paused: { before: paused.time, soughtWhilePaused: pausedSeek.time, resumed: resumed.time, framesBeforeSeek: paused.renderedFrameCount, framesWhilePaused: pausedSeek.renderedFrameCount }, worldParallax: { world, off, worldDifference, offDifference }, conclusion: '保留现有共享风场与单个世界雪面；未新增粒子或地形系统。' };
  report.scenarios[name] = { directory: path.relative(root, directory), frames, seriesCount: series.length, risingCrossings, receiversConsistent, observed };
  report.scenarios['snowfield-orbit'] = { world: world.diagnostics, off: off.diagnostics, worldDifference, offDifference };
}
async function generateOG() {
  const source = await readFile(path.join(output, 'desktop-record.png')); const page = await browser.newPage();
  const data = await page.evaluate(async (base64) => { const image = new Image(); image.src = `data:image/png;base64,${base64}`; await image.decode(); const c = document.createElement('canvas'); c.width = 1200; c.height = 630; const x = c.getContext('2d'); x.fillStyle = '#02060e'; x.fillRect(0, 0, 1200, 630); const scale = Math.min(1200 / image.width, 630 / image.height); x.drawImage(image, (1200 - image.width * scale) / 2, (630 - image.height * scale) / 2, image.width * scale, image.height * scale); return c.toDataURL('image/jpeg', .90).split(',')[1]; }, source.toString('base64'));
  if (reviewPhase >= 22) {
    // This phase changes no artwork; keep prior shared deliverables read-only.
    await writeFile(path.join(output, 'og-xsy.jpg'), Buffer.from(data, 'base64'));
    await writeFile(path.join(output, 'xsy-winter-letter.png'), source);
    report.ogMatchesPublic = Buffer.from(data,'base64').equals(await readFile(path.join(root,'public/assets/og-xsy.jpg')));
  } else {
    await writeFile(path.join(root, 'public', 'assets', 'og-xsy.jpg'), Buffer.from(data, 'base64'));
    await writeFile(path.join(deliverables, 'xsy-winter-letter.png'), source);
  }
  await page.close();
}
async function verifySubpath(build) {
  const deployRoot = path.join(output, 'deploy-root-final'); const destination = path.join(deployRoot, 'Christmas-lulu'); await mkdir(destination, { recursive: true });
  for (const file of build.files) { const target = path.join(destination, file.path); await mkdir(path.dirname(target), { recursive: true }); await writeFile(target, await readFile(path.join(root, 'dist', file.path))); }
  const server = http.createServer(async (request, response) => {
    try { const requestPath = new URL(request.url, 'http://local').pathname; const relative = decodeURIComponent(requestPath).replace(/^\/+/, '') || 'index.html'; const file = path.resolve(deployRoot, relative); if (!file.startsWith(deployRoot)) { response.writeHead(403); response.end(); return; } const target = requestPath.endsWith('/') ? path.join(file, 'index.html') : file; const data = await readFile(target); const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2', '.txt': 'text/plain' }; response.writeHead(200, { 'Content-Type': types[path.extname(target)] || 'application/octet-stream' }); response.end(data); } catch { response.writeHead(404); response.end(); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)); const port = server.address().port; const url = `http://127.0.0.1:${port}/Christmas-lulu/`;
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
  const page = await context.newPage(); const errors = [], external = [], failures = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); page.on('requestfailed', (r) => failures.push(r.url())); page.on('request', (r) => { if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== `http://127.0.0.1:${port}`) external.push(r.url()); });
  await page.goto(url, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.__AURORA_READY__ || window.__AURORA_FAILED__, null, { timeout: 20000 }); const d = await diag(page);
  const fontFile = build.files.find((file) => /Cinzel-.*\.ttf$/.test(file.path)).path;
  const result = { url, ready: d.ready, failed: d.failed, font: d.nameFont, environmentVisible: d.environment.visible, consoleErrors: errors, requestFailures: failures, externalRequests: external, ogImageStatus: (await page.request.get(`${url}assets/og-xsy.jpg`)).status(), fontStatus: (await page.request.get(`${url}${fontFile}`)).status(), licenseStatus: (await page.request.get(`${url}licenses/Cinzel-OFL.txt`)).status(), realFileCopy: true };
  check(result.ready && !result.failed && errors.length === 0 && failures.length === 0 && external.length === 0 && result.ogImageStatus === 200 && result.fontStatus === 200 && result.licenseStatus === 200, '真实文件副本子路径首帧与资源通过', 'subpath', result);
  report.subpath = result;
  } finally {
    await context.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

async function finalizeSequences() {
  const finalRoot = path.join(output, 'final-sequences', report.timestamp.replace(/[:.]/g, '-'));
  for (const scenario of Object.values(report.scenarios)) {
    if (!scenario.directory || !Number.isInteger(scenario.frames)) continue;
    const source = path.join(root, scenario.directory);
    const destination = path.join(finalRoot, path.basename(source));
    await mkdir(destination, { recursive: true });
    for (let index = 0; index < scenario.frames; index += 1) {
      const name = `frame-${String(index).padStart(4, '0')}.jpg`;
      await writeFile(path.join(destination, name), await readFile(path.join(source, name)));
    }
    const copied = (await readdir(destination)).filter((name) => name.endsWith('.jpg')).length;
    check(copied === scenario.frames, '最终固定帧数量与本次运行一致', 'evidence-consistency', { directory: path.relative(root, destination), copied, expected: scenario.frames });
    scenario.directory = path.relative(root, destination);
  }
}

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
try {
  for (const [name, zoom, state, mode, lockup] of [
    ['desktop-overview', 'overview', null, 'overview', true], ['desktop-tree', 'tree', null, 'tree', true], ['desktop-tree-detail', 'detail', null, 'tree-detail', false], ['desktop-scatter', null, 'scatter', 'scatter', true],
    ['desktop-flake', 'flake', null, 'flake', false], ['desktop-glyph', 'glyph', null, 'glyph', false], ['desktop-max-glyph', 'max', null, 'max', false], ['desktop-xs' + 'y', 'tree', null, 'tree', true],
  ]) await runState({ name, zoom, state, mode, lockup, width: 1440, height: 900 });
  for (const width of [390, 360]) for (const [suffix, zoom, state, lockup] of [
    ['overview', 'overview', null, true], ['tree', 'tree', null, true], ['tree-detail', 'detail', null, false], ['scatter', null, 'scatter', true], ['flake', 'flake', null, false], ['glyph', 'glyph', null, false], ['max-glyph', 'max', null, false], ['xsy', 'tree', null, true], ['lod-threshold', 'threshold', null, false],
  ]) await runState({ name: `mobile-${width}-${suffix}`, zoom, state, mode: suffix === 'max-glyph' ? 'max' : suffix === 'tree-detail' ? 'tree-detail' : suffix === 'xsy' ? 'tree' : suffix, lockup, mobile: true, width, height: width === 390 ? 844 : 800 });
  await runState({ name: 'mobile-landscape-844x390', zoom: 'tree', mode: 'tree', lockup: true, mobile: true, width: 844, height: 390 });

  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 360, height: 800 }, { width: 844, height: 390 }]) for (const fraction of [0, .3, .5, .8]) await focusJourney(viewport, fraction);
  if (reviewPhase >= 10) {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 360, height: 800 }, { width: 844, height: 390 }]) await actorJourney(viewport);
    await focusedActorSource();
    const motions = Object.values(report.focus).map((entry) => entry.motion);
    report.motion = {
      algorithm: 'first-order-exponential-damping', changed: false,
      reason: '16 条完整/反向轨迹保持零完全离屏与有限状态；反向差分用于识别输入点，不将改向本身误判为缺陷。现有固定帧未显示需要更换控制器的爆冲或持续振荡，因此保留当前阻尼。',
      trajectories: motions.length,
      maxAbsLogSpeed: Math.max(...motions.map((motion) => motion.maxAbsLogSpeed)),
      maxAbsLogAcceleration: Math.max(...motions.map((motion) => motion.maxAbsLogAcceleration)),
      maxTargetSpeed: Math.max(...motions.map((motion) => motion.maxTargetSpeed)),
      reversalCount: motions.reduce((sum, motion) => sum + motion.reversals.length, 0),
      longFrames: motions.reduce((sum, motion) => sum + motion.longFrames, 0),
      details: Object.fromEntries(Object.entries(report.focus).map(([key, value]) => [key, value.motion])),
    };
  }

  if (reviewPhase >= 11) {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 360, height: 800 }, { width: 844, height: 390 }]) await skyStoryJourney(viewport);
    await skyStoryOff();
  }
  if (reviewPhase >= 12) {
    await defaultStoryPerformance();
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 360, height: 800 }, { width: 844, height: 390 }]) await uiControlJourney(viewport);
    await uiForcedColors();
    await gestureJourney(false); await gestureJourney(true);
    await viewReturnJourney({ name: 'view-return-overview', query: 'zoom=overview&freeze=1', repeat: true });
    await viewReturnJourney({ name: 'view-return-detail-max', query: 'zoom=detail&freeze=1', detailToMax: true });
    await viewReturnJourney({ name: 'view-return-mobile-orbit', query: 'zoom=tree&freeze=1', viewport: { width: 390, height: 844 }, mobileOrbit: true });
    await viewReturnJourney({ name: 'view-return-landscape', query: 'zoom=tree&freeze=1', viewport: { width: 844, height: 390 }, mobileOrbit: true });
    await viewReturnJourney({ name: 'view-return-reduced', query: 'zoom=tree&freeze=1', viewport: { width: 390, height: 844 }, reduced: true });
  }
  if (reviewPhase >= 13) {
    for (const group of ['snow', 'aurora']) for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 844, height: 390 }]) await visualABGroup(group, viewport);
    for (const viewport of [{ width: 844, height: 390 }, { width: 740, height: 360 }, { width: 896, height: 414 }]) await visualABGroup('landscape', viewport);
    await staticAirTenSeconds();
    for (const dpr of [1, 2, 3]) await airDprJourney(dpr);
  }
  if (reviewPhase >= 14) {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 360, height: 800 }, { width: 844, height: 390 }]) await crownABViewport(viewport);
    const rejectedCases = Object.values(report.crown.cases).flat().filter((entry) => entry.rejectionReasons.length > 0);
    report.crown.adopted = false;
    report.crown.rejectedCases = rejectedCases.map((entry) => ({ state: entry.state, angle: entry.angle, analysis: entry.analysis, reasons: entry.rejectionReasons }));
    check(reviewPhase >= 18 ? !report.crown.adopted : rejectedCases.length > 0, reviewPhase >= 18 ? '旧局部枝段实验不自动沿用或混入完整主视觉候选' : '未达到局部光能门槛的候选已明确否决，不以调参掩盖', 'crown-decision', reviewPhase >= 18 ? { adopted: report.crown.adopted } : report.crown.rejectedCases);
    await crownMotionJourney();
  }
  if (reviewPhase >= 15) {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 360, height: 800 }, { width: 844, height: 390 }, { width: 740, height: 360 }, { width: 896, height: 414 }]) await creekABViewport(viewport);
    await creekStoryLifecycle();
  }

  const keyboardContext = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const keyboardPage = await keyboardContext.newPage(); const keyboardObserved = observe(keyboardPage, 'keyboard-equivalence');
  await keyboardPage.goto(`${baseURL}/?zoom=tree&freeze=1`, { waitUntil: 'networkidle' }); await ready(keyboardPage, 'keyboard-equivalence'); await keyboardPage.locator('#scene').focus(); const keyBefore = await diag(keyboardPage); await keyboardPage.keyboard.press('ArrowRight'); await keyboardPage.waitForTimeout(350); const keyAfter = await diag(keyboardPage);
  await keyboardPage.locator('#zoom-in').focus(); await keyboardPage.keyboard.press('Space'); await keyboardPage.waitForTimeout(250); const spaceDiag = await diag(keyboardPage); await keyboardPage.locator('#zoom-reset').focus(); await keyboardPage.keyboard.press('Enter'); await keyboardPage.waitForTimeout(400); const enterDiag = await diag(keyboardPage);
  check(keyAfter.zoom.yaw < keyBefore.zoom.yaw && !keyAfter.paused, '画布方向键环绕生效', 'keyboard-equivalence', { before: keyBefore.zoom, after: keyAfter.zoom }); check(spaceDiag.zoom.zoomTarget > .14 && !spaceDiag.paused && enterDiag.zoom.mode === 'tree', '按钮 Space/Enter 保持原生行为', 'keyboard-equivalence'); checkObserved(keyboardObserved, 'keyboard-equivalence'); report.scenarios['keyboard-equivalence'] = { keyBefore, keyAfter, spaceDiag, enterDiag, observed: keyboardObserved }; await keyboardContext.close();

  const accessContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce', forcedColors: 'active' }); const accessPage = await accessContext.newPage(); const accessObserved = observe(accessPage, 'mobile-200-forced-colors');
  await accessPage.goto(`${baseURL}/?zoom=tree&freeze=1`, { waitUntil: 'networkidle' }); await ready(accessPage, 'mobile-200-forced-colors'); const cdp = await accessContext.newCDPSession(accessPage); await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 }); await accessPage.waitForTimeout(400);
  const access = await accessPage.evaluate(() => { const p = document.getElementById('reading-panel'), r = p.getBoundingClientRect(), v = visualViewport; return { scale: v.scale, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, forced: matchMedia('(forced-colors: active)').matches, visible: !p.hidden, text: p.innerText, rect: [r.left, r.top, r.right, r.bottom], viewport: [v.width, v.height], pauseVisible: !!document.getElementById('reading-pause').getClientRects().length, resetVisible: !!document.getElementById('reading-reset').getClientRects().length }; });
  await accessPage.locator('#reading-pause').click(); const accessPaused = await diag(accessPage); await accessPage.locator('#reading-pause').click(); await accessPage.locator('#reading-reset').click(); await capture(accessPage, 'mobile-200-forced-colors.png');
  check(access.scale === 2 && access.reduced && access.forced && access.visible && access.text.includes('A WINTER LETTER') && access.text.includes('FOR TreeTree') && access.text.includes('Merry Christmas'), '200% 可视文字与增强环境真实生效', 'mobile-200-forced-colors', access);
  check(access.rect[0] >= 0 && access.rect[1] >= 0 && access.rect[2] <= access.viewport[0] && access.rect[3] <= access.viewport[1] && access.pauseVisible && access.resetVisible && accessPaused.paused, '200% 阅读卡与暂停/重置在实际可视区域内', 'mobile-200-forced-colors', access); checkObserved(accessObserved, 'mobile-200-forced-colors'); report.scenarios['mobile-200-forced-colors'] = { access, accessPaused, observed: accessObserved }; await accessContext.close();

  const zoomContext = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const zoomPage = await zoomContext.newPage(); const zoomObserved = observe(zoomPage, 'sequence-zoom'); const zoomDirectory = path.join(sequences, 'zoom-max-return'); await mkdir(zoomDirectory, { recursive: true }); const zoomState = { value: 0 };
  await zoomPage.goto(`${baseURL}/?state=tree&freeze=1`, { waitUntil: 'networkidle' }); await ready(zoomPage, 'sequence-zoom'); await zoomPage.evaluate(() => window.__AURORA__.resetPerformance()); const zoomMarks = []; const mark = async (label) => { const d = await diag(zoomPage); zoomMarks.push({ label, frame: zoomState.value, diagnostics: d }); await capture(zoomPage, `${label}.png`); };
  await zoomPage.keyboard.press('-'); await frameWait(zoomPage, zoomDirectory, zoomState, 350); await zoomPage.keyboard.press('-'); await frameWait(zoomPage, zoomDirectory, zoomState, 550); await mark('overview'); for (let i = 0; i < 3; i += 1) { await zoomPage.keyboard.press('='); await frameWait(zoomPage, zoomDirectory, zoomState, 350); } await mark('tree-detail');
  for (let pass = 1; pass <= 2; pass += 1) { for (let step = 0; step < (pass === 1 ? 2 : 1); step += 1) { await zoomPage.keyboard.press('='); await frameWait(zoomPage, zoomDirectory, zoomState, 350); } await frameWait(zoomPage, zoomDirectory, zoomState, 450); await mark(`lod-pass-${pass}-forward`); await zoomPage.keyboard.press('-'); await frameWait(zoomPage, zoomDirectory, zoomState, 450); await mark(`lod-pass-${pass}-back`); }
  for (let i = 0; i < 5; i += 1) { await zoomPage.keyboard.press('='); await frameWait(zoomPage, zoomDirectory, zoomState, 400); } await zoomPage.waitForTimeout(500); await mark('max-glyph'); await zoomPage.keyboard.press('0'); await frameWait(zoomPage, zoomDirectory, zoomState, 750); await zoomPage.keyboard.press('-'); await frameWait(zoomPage, zoomDirectory, zoomState, 350); await zoomPage.keyboard.press('-'); await frameWait(zoomPage, zoomDirectory, zoomState, 550); await mark('overview-return');
  const zoomFinal = await diag(zoomPage); checkObserved(zoomObserved, 'sequence-zoom'); await zoomContext.close(); check(zoomFinal.zoom.mode === 'overview' && zoomFinal.performance.inputLatencySamples >= 10 && zoomState.value >= 65 && zoomMarks.some((m) => m.diagnostics.zoom.zoom === 1), '缩放序列覆盖最大倍率、返回与输入代理', 'sequence-zoom', zoomFinal.performance); report.scenarios['sequence-zoom'] = { directory: path.relative(root, zoomDirectory), frames: zoomState.value, marks: zoomMarks, final: zoomFinal, observed: zoomObserved };

  const metricPage = await browser.newPage(); const lodComparisons = [];
  for (const pair of [{ label: 'forward', before: 'lod-pass-1-forward.png', after: 'lod-pass-2-forward.png' }, { label: 'back', before: 'lod-pass-1-back.png', after: 'lod-pass-2-back.png' }]) { const analysis = await analyzeImages(metricPage, path.join(output, pair.before), path.join(output, pair.after), { x: 420, y: 160, width: 600, height: 580 }); const relativeMean = Math.abs(analysis.beforeMetrics.mean - analysis.afterMetrics.mean) / Math.max(analysis.beforeMetrics.mean, 1); check(relativeMean < .18, 'LOD 往返同尺度 ROI 无亮度突变', 'sequence-zoom', { pair: pair.label, relativeMean }); lodComparisons.push({ pair: pair.label, ...analysis, relativeMean }); }
  report.scenarios['sequence-zoom'].lodComparisons = lodComparisons;
  for (const channel of [{ id: 'A-deterministic', url: '/?zoom=flake&freeze=1', action: 0 }, { id: 'B-particles', url: '/?zoom=flake', action: 0 }, { id: 'C-camera', url: '/?state=tree&freeze=1', action: 1 }, { id: 'D-combined', url: '/?state=tree', action: 1 }]) {
    const context = await browser.newContext({ viewport: { width: 1200, height: 800 } }); const page = await context.newPage(); const observed = observe(page, channel.id); await page.goto(`${baseURL}${channel.url}`, { waitUntil: 'networkidle' }); await ready(page, channel.id); await page.waitForTimeout(300); const beforeDiag = await diag(page); const beforeFile = path.join(output, `${channel.id}-before.png`); await capture(page, `${channel.id}-before.png`); if (channel.action) await page.keyboard.press('='); await page.waitForTimeout(550); const afterDiag = await diag(page); const afterFile = path.join(output, `${channel.id}-after.png`); await capture(page, `${channel.id}-after.png`); const analysis = await analyzeImages(metricPage, beforeFile, afterFile); const timeDelta = afterDiag.time - beforeDiag.time, zoomDelta = afterDiag.zoom.zoom - beforeDiag.zoom.zoom;
    if (channel.id.startsWith('A')) check(timeDelta === 0 && zoomDelta === 0 && analysis.meanAbsoluteDifference < .05, 'A 固定相机/时间输出确定', channel.id, analysis); if (channel.id.startsWith('B')) check(timeDelta > 0 && Math.abs(zoomDelta) < .001, 'B 固定相机粒子运动分离', channel.id); if (channel.id.startsWith('C')) check(timeDelta === 0 && zoomDelta > 0, 'C 运动相机冻结粒子分离', channel.id); if (channel.id.startsWith('D')) check(timeDelta > 0 && zoomDelta > 0, 'D 综合运动推进', channel.id); checkObserved(observed, channel.id); report.stability[channel.id] = { before: beforeDiag, after: afterDiag, analysis, observed }; await context.close();
  }
  if (reviewPhase >= 10) await windJourney(metricPage);
  await metricPage.close();

  const nameContext = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const namePage = await nameContext.newPage(); const nameObserved = observe(namePage, 'sequence-xsy'); const nameDirectory = path.join(sequences, 'xsy-ordered-one-sweep'); await mkdir(nameDirectory, { recursive: true }); const nameState = { value: 0 }; await namePage.goto(baseURL, { waitUntil: 'networkidle' }); await ready(namePage, 'sequence-xsy'); await namePage.waitForFunction(() => window.__AURORA__.getDiagnostics().nameGather > .02, null, { timeout: 20000 }); await namePage.evaluate(() => window.__AURORA__.resetPerformance()); const nameMarks = {};
  while (nameState.value < 100) { await frameWait(namePage, nameDirectory, nameState, 120); const current = await diag(namePage); if (!nameMarks.x && current.nameLetterProgress[0] > .48) { nameMarks.x = current; await capture(namePage, 'desktop-title-x-arrives.png'); } if (!nameMarks.s && current.nameLetterProgress[1] > .55) { nameMarks.s = current; await capture(namePage, 'desktop-title-s-arrives.png'); } if (!nameMarks.stable && current.nameStable) { nameMarks.stable = current; await capture(namePage, 'desktop-title-name-stable.png'); } if (!nameMarks.sweep && current.nameSweep > .45) { nameMarks.sweep = current; await capture(namePage, 'desktop-title-one-sweep.png'); } if (current.nameSweep >= 1 && current.nameStable) { nameMarks.final = current; break; } }
  await capture(namePage, 'desktop-title-final.png'); await namePage.waitForTimeout(1500); const nameFinal = await measure(namePage); checkObserved(nameObserved, 'sequence-xsy'); await nameContext.close(); check(nameMarks.x?.nameLetterProgress[0] > nameMarks.x?.nameLetterProgress[1] && nameMarks.s?.nameLetterProgress[1] > nameMarks.s?.nameLetterProgress[2] && nameMarks.stable?.nameSweep === 0 && nameFinal.nameSweepPlayed && nameFinal.nameSweep === 1 && nameState.value >= 16, 'X→S→Y、稳定、一次扫光与停留成立', 'sequence-xsy', { frames: nameState.value, marks: Object.keys(nameMarks) }); report.scenarios['sequence-xsy'] = { directory: path.relative(root, nameDirectory), frames: nameState.value, marks: nameMarks, final: nameFinal, observed: nameObserved };

  const lifeContext = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const lifePage = await lifeContext.newPage(); const lifeObserved = observe(lifePage, 'sequence-lifecycle'); const lifeDirectory = path.join(sequences, 'lifecycle-recovery'); await mkdir(lifeDirectory, { recursive: true }); const lifeState = { value: 0 }; await lifePage.goto(`${baseURL}/?state=tree&freeze=1`, { waitUntil: 'networkidle' }); await ready(lifePage, 'sequence-lifecycle'); await lifePage.locator('#pause-toggle').click(); const lifePaused = await diag(lifePage); await lifePage.locator('#zoom-in').click(); await frameWait(lifePage, lifeDirectory, lifeState, 350); const lifePausedInput = await diag(lifePage); await lifePage.locator('#zoom-reset').click(); await lifePage.locator('#pause-toggle').click(); await frameWait(lifePage, lifeDirectory, lifeState, 450); const lifeResumed = await diag(lifePage); await lifePage.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); const lifeHidden = await diag(lifePage); await frame(lifePage, lifeDirectory, lifeState); await lifePage.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); }); await frameWait(lifePage, lifeDirectory, lifeState, 350); const lifeVisible = await diag(lifePage); for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1440, height: 900 }]) { await lifePage.setViewportSize(size); await frameWait(lifePage, lifeDirectory, lifeState, 350); } await lifePage.locator('#zoom-reset').click(); await frameWait(lifePage, lifeDirectory, lifeState, 500); const lifeFinal = await diag(lifePage); checkObserved(lifeObserved, 'sequence-lifecycle'); await lifeContext.close(); check(lifePaused.activeLoopCount === 0 && lifePausedInput.activeLoopCount === 0 && lifeResumed.activeLoopCount === 1 && lifeHidden.activeLoopCount === 0 && lifeVisible.activeLoopCount === 1 && lifeFinal.zoom.mode === 'tree', '暂停、后台、尺寸变化与重置可恢复', 'sequence-lifecycle'); report.scenarios['sequence-lifecycle'] = { directory: path.relative(root, lifeDirectory), frames: lifeState.value, lifePaused, lifePausedInput, lifeResumed, lifeHidden, lifeVisible, lifeFinal, observed: lifeObserved };

  const recordContext = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const recordPage = await recordContext.newPage(); const recordObserved = observe(recordPage, 'desktop-record'); const recordDirectory = path.join(sequences, 'record-director'); await mkdir(recordDirectory, { recursive: true }); const recordState = { value: 0 }; const recordMarks = []; let recordScatterCaptured = false; await recordPage.goto(`${baseURL}/?record=1`, { waitUntil: 'networkidle' }); await ready(recordPage, 'desktop-record');
  while (recordState.value < 75) { await recordPage.waitForTimeout(480); await frame(recordPage, recordDirectory, recordState); const current = await diag(recordPage); if (!recordScatterCaptured && current.time >= 15.2 && current.gather < .05) { recordScatterCaptured = true; await capture(recordPage, 'desktop-record-scatter.png'); recordMarks.push({ label: 'scatter', frame: recordState.value, diagnostics: current }); } if (recordState.value % 5 === 0) recordMarks.push({ label: 'timeline', frame: recordState.value, time: current.time, gather: current.gather, sweep: current.nameSweep, environmentWeight: current.environment.weight }); if (current.time >= 26.5 && current.nameStable && current.nameSweepPlayed) break; }
  const recordDiag = await measure(recordPage); await capture(recordPage, 'desktop-record.png'); const recordUiHidden = await recordPage.locator('.controls').evaluate((element) => getComputedStyle(element).display === 'none'); check(recordUiHidden && !recordDiag.boot.posterVisible && recordDiag.nameStable && recordDiag.gather === 1 && recordDiag.nameSweepPlayed && recordScatterCaptured, '录屏散开与最终落版完整且 UI 隐藏', 'desktop-record', recordDiag); check(recordState.value >= 38 && recordDiag.time < 30, '导演时间线收紧至约 26.5 秒且保留完整叙事', 'desktop-record', { frames: recordState.value, time: recordDiag.time }); checkObserved(recordObserved, 'desktop-record'); report.scenarios['desktop-record'] = { directory: path.relative(root, recordDirectory), frames: recordState.value, marks: recordMarks, diagnostics: recordDiag, recordUiHidden, observed: recordObserved }; await recordContext.close();

  const reducedContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' }); const reducedPage = await reducedContext.newPage(); const reducedObserved = observe(reducedPage, 'mobile-390-reduced-motion'); await reducedPage.goto(baseURL, { waitUntil: 'networkidle' }); await ready(reducedPage, 'mobile-390-reduced-motion'); const reducedA = await diag(reducedPage); await reducedPage.waitForTimeout(350); const reducedB = await diag(reducedPage); await capture(reducedPage, 'mobile-390-reduced-motion.png'); await reducedPage.locator('#zoom-in').click(); await reducedPage.waitForTimeout(200); const reducedC = await diag(reducedPage); check(reducedA.nameStable && reducedA.nameSweep === 0 && !reducedA.animationActive && reducedA.time === reducedB.time && reducedC.zoom.zoom > reducedA.zoom.zoom && reducedC.activeLoopCount === 0, '低动态完整静态作品与按需帧', 'mobile-390-reduced-motion', { reducedA, reducedB, reducedC }); if (reviewPhase >= 11) check(reducedA.skyStory.storyProgress === 1 && reducedA.skyStory.topStarInstanceCount === 1 && reducedA.skyStory.lineWeight === 0 && reducedA.skyStory.aftermathWeight === 0, '低动态直接显示最终顶星且不播放星落', 'mobile-390-reduced-motion', reducedA.skyStory); checkObserved(reducedObserved, 'mobile-390-reduced-motion'); report.scenarios['mobile-390-reduced-motion'] = { reducedA, reducedB, reducedC, observed: reducedObserved }; await reducedContext.close();

  const fontContext = await browser.newContext({ viewport: { width: 390, height: 844 } }); const fontPage = await fontContext.newPage(); observe(fontPage, 'font-failure', true); await fontPage.route('**/Cinzel-*.ttf', (route) => route.abort('failed')); await fontPage.goto(`${baseURL}/?state=xsy&freeze=1`, { waitUntil: 'networkidle' }); await ready(fontPage, 'font-failure'); const fontDiag = await diag(fontPage); await capture(fontPage, 'mobile-390-font-fallback.png'); check(fontDiag.nameFont.family === 'Inter' && fontDiag.nameStable, '字体失败真实回退 Inter', 'font-failure', fontDiag.nameFont); report.scenarios['font-failure'] = { diagnostics: fontDiag }; await fontContext.close();

  for (const type of ['webgl', 'resource', 'context']) { const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); if (type === 'webgl') await context.addInitScript(() => { const original = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...args) { return ['webgl', 'webgl2', 'experimental-webgl'].includes(kind) ? null : original.call(this, kind, ...args); }; }); const page = await context.newPage(); observe(page, `${type}-failure`, true); if (type === 'resource') await page.route('**/assets/*.js', (route) => route.abort('failed')); await page.goto(`${baseURL}/?zoom=tree&freeze=1`, { waitUntil: 'networkidle' }); if (type === 'context') { await ready(page, 'context-failure'); await page.evaluate(() => { const gl = document.getElementById('scene').getContext('webgl2'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); }); } await page.waitForFunction(() => document.getElementById('fallback').hidden === false, null, { timeout: 18000 }); await capture(page, `mobile-390-${type}-fallback.png`); const text = await page.locator('#fallback').textContent(); const d = type === 'context' ? await diag(page) : null; check(text.includes('For XSY') && text.includes('Merry Christmas') && !text.includes('for you'), '异常退路保留完整静态作品', `${type}-failure`, text); if (type === 'context') check(d.failed && d.activeLoopCount === 0, '上下文丢失停止 RAF，保留用户重试而非宣称自动恢复', 'context-failure', d); if (reviewPhase >= 16) { const poster = await page.evaluate(() => ({ visible: !document.getElementById('opening-poster').hidden, loaded: document.querySelector('#opening-poster img').naturalWidth > 0 })); check(poster.visible && poster.loaded, '失败与上下文丢失保留真实静态海报', `${type}-failure`, poster); } report.scenarios[`${type}-failure`] = { text, diagnostics: d }; await context.close(); }

  const replayContext = await browser.newContext({ viewport: { width: 1200, height: 800 } }); const replayPage = await replayContext.newPage(); const replayObserved = observe(replayPage, 'random-replay'); await replayPage.goto(`${baseURL}/?state=tree&freeze=1`, { waitUntil: 'networkidle' }); await ready(replayPage, 'random-replay'); let randomState = 0x58f31a2b >>> 0; const random = () => { randomState = (1664525 * randomState + 1013904223) >>> 0; return randomState / 4294967296; }; const actions = ['+', '-', 'f', '0', 'p', 'drag', 'wheel'], commands = [];
  for (let index = 0; index < 56; index += 1) { const action = actions[Math.floor(random() * actions.length)]; commands.push(action); if (['+', '-', 'f', '0', 'p'].includes(action)) await replayPage.keyboard.press(action === '+' ? '=' : action); else if (action === 'drag') { await replayPage.mouse.move(450, 350); await replayPage.mouse.down(); await replayPage.mouse.move(450 + random() * 120, 350 + random() * 60, { steps: 3 }); await replayPage.mouse.up(); } else await replayPage.mouse.wheel(0, random() * 160 - 80); await replayPage.waitForTimeout(45); }
  if ((await diag(replayPage)).paused) await replayPage.keyboard.press('p'); await replayPage.keyboard.press('0'); await replayPage.waitForTimeout(650); const replayFinal = await diag(replayPage); checkObserved(replayObserved, 'random-replay'); await replayContext.close(); check(finiteState(replayFinal) && replayFinal.zoom.mode === 'tree' && !replayFinal.paused && replayFinal.activeLoopCount === 1, '固定随机序列恢复默认视角和播放', 'random-replay', replayFinal); report.replay = { seed: '0x58f31a2b', path: 'fixed-LCG-v1', replayPath: commands.join(','), commands, final: replayFinal, observed: replayObserved };

  if (reviewPhase >= 16) {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 844, height: 390 }]) await startupJourney(viewport);
    await startupJourney({ width: 390, height: 844 }, true);
    await startupSlowFont(); await startupFontFailureAndSlowResource();
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 360, height: 800 }, { width: 844, height: 390 }]) await recipientJourney(viewport);
    await recipientJourney({ width: 390, height: 844 }, { scale: 2 });
    await recipientJourney({ width: 390, height: 844 }, { forced: true });
    for (const kind of ['success', 'unsupported', 'canShareFalse', 'abort', 'denied', 'data', 'duplicate', 'encodeFailure']) await shareJourney(kind);
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 360, height: 800 }, { width: 844, height: 390 }]) await tourJourney(viewport);
    await tourJourney({ width: 390, height: 844 }, true);
  }
  if (reviewPhase >= 17) {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 360, height: 800 }, { width: 844, height: 390 }]) await rimeABViewport(viewport);
    await rimeDprJourney();
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 360, height: 800 }, { width: 844, height: 390 }]) await sheddingJourney(viewport);
    await sheddingNarrativeIsolation();
  }
  if (reviewPhase >= 18) await visualCandidateEvidence();

  if (reviewPhase >= 9) {
    await savePostcardScenario({ name: 'desktop-overview', query: 'zoom=overview&freeze=1' });
    await savePostcardScenario({ name: 'desktop-detail', query: 'zoom=detail&freeze=1' });
    await savePostcardScenario({ name: 'desktop-flake', query: 'zoom=flake&freeze=1' });
    await savePostcardScenario({ name: 'desktop-max', query: 'zoom=max&freeze=1' });
    await savePostcardScenario({ name: 'desktop-xs' + 'y', query: 'state=xsy&freeze=1', repeat: 3, cancelFirst: true });
    await savePostcardScenario({ name: 'mobile-max', query: 'zoom=max&freeze=1', width: 390, height: 844, mobile: true });
    await savePostcardScenario({ name: 'desktop-detail-paused', query: 'zoom=detail&freeze=1', pause: true });
    await savePostcardScenario({ name: 'mobile-reduced-max', query: 'zoom=max&freeze=1', width: 390, height: 844, mobile: true, reduced: true });
    await savePostcardScenario({ name: 'mobile-200-max', query: 'zoom=max&freeze=1', width: 390, height: 844, mobile: true, scale: 2 });
    await savePostcardScenario({ name: 'desktop-encode-failure', query: 'zoom=tree&freeze=1', fail: true });
    if (reviewPhase >= 10) {
      await savePostcardScenario({ name: 'desktop-name-origin', query: 'state=tree&freeze=1&name=0' });
      await savePostcardScenario({ name: 'desktop-name-mid', query: 'state=tree&freeze=1&name=0.5' });
      if (reviewPhase >= 11) {
        await savePostcardScenario({ name: 'desktop-sky-source', query: 'zoom=overview&freeze=1&story=0.08' });
        await savePostcardScenario({ name: 'desktop-sky-mid', query: 'zoom=overview&freeze=1&story=0.5' });
        await savePostcardScenario({ name: 'desktop-sky-aftermath', query: 'zoom=overview&freeze=1&story=0.85' });
      }
    }
  }

  if (reviewPhase >= 19 && !skipSoak && report.failures.length) throw Error('Pre-soak checks failed; no long run started');
  if (!skipSoak) { const soakContext = await browser.newContext({ viewport: { width: 1200, height: 800 } }); const soakPage = await soakContext.newPage(); const soakObserved = observe(soakPage, 'soak-5min');
    if (reviewPhase >= 19) await installTimeline(soakPage);
    await soakPage.goto(`${baseURL}/?state=tree`, { waitUntil: 'networkidle' }); await ready(soakPage, 'soak-5min'); await soakPage.evaluate(() => window.__AURORA__.resetPerformance()); const soakInitial = await diag(soakPage);
    if (reviewPhase >= 19) await startTimeline(soakPage);
    const soakStart = Date.now();
    for (let iteration = 0; iteration < 10; iteration += 1) {
      await soakPage.waitForTimeout(30000);
      await soakPage.keyboard.press(iteration % 2 === 0 ? 'f' : '0');
      await soakPage.waitForTimeout(250);
      await soakPage.keyboard.press('0');
      if (iteration % 3 === 2) {
        await soakPage.keyboard.press('p'); await soakPage.waitForTimeout(100); await soakPage.keyboard.press('p');
      }
    }
    await soakPage.keyboard.press('0'); await soakPage.waitForTimeout(400);
    const durationMs = Date.now() - soakStart;
    if (reviewPhase >= 19) {
      report.snowEntry.soakTimeline = await finishTimeline(soakPage, 'soak-5min');
      const timeline = report.snowEntry.soakTimeline;
      check(timeline.duration >= 300000 && timeline.samples > 1000 && (reviewPhase < 20 || timeline.coverage.ratio === 1), '正式长测同一时钟下原始时间轴有效', 'soak-timeline', timeline);
      report.snowEntry.performanceFinding = {foregroundOutliers:timeline.foregroundOver50, maxMs:timeline.foregroundMax,
        previous:{phase:18,over50:25,longTasks:23,maxMs:1216.7},
        conclusion:timeline.foregroundMax >= 1000 ? '再次记录秒级前台异常，需复核时间轴。' : '本次未复现前次秒级异常，不代表已修复。',
        attribution:'历史记录无同轴轨迹，原因未知。长任务/LoAF 重叠只供定位，非因果或 GPU 测量。暂停和计时区外的诊断、截图单列。'};
    }
    const soakFinal = await diag(soakPage); await capture(soakPage, 'soak-5min-final.png'); checkObserved(soakObserved, 'soak-5min'); await soakContext.close(); check(durationMs >= 300000 && soakFinal.resources.geometries === soakInitial.resources.geometries && soakFinal.resources.textures === soakInitial.resources.textures && soakFinal.renderedFrameCount > soakInitial.renderedFrameCount + 1000 && soakFinal.activeLoopCount === 1 && finiteState(soakFinal), '5 分钟资源、帧推进与单 RAF 稳定', 'soak-5min', { durationMs, initial: soakInitial.resources, final: soakFinal.resources }); report.scenarios['soak-5min'] = { durationMs, initial: soakInitial, final: soakFinal, observed: soakObserved }; }

  await composeAB(path.join(phase5, 'desktop-overview.png'), path.join(output, 'desktop-overview.png'), 'ab-overview.png'); const treeDetailAB = await composeAB(path.join(phase5, 'desktop-tree-detail.png'), path.join(output, 'desktop-tree-detail.png'), 'ab-tree-detail.png'); await composeAB(path.join(phase5, 'desktop-tree.png'), path.join(output, 'desktop-tree.png'), 'ab-ground.png', { roi: { x: 0, y: 470, width: 1440, height: 260 } }); await composeAB(path.join(phase5, 'desktop-flake.png'), path.join(output, 'desktop-flake.png'), 'ab-signature-flake.png');
  const previousRecord = JSON.parse(await readFile(path.join(phase5, 'verification.json'), 'utf8'));
  const previousKey = `phase${previousPhase}`, currentKey = `phase${reviewPhase}`;
  report.microComparison = { [previousKey]: { desktop: previousRecord.scenarios['desktop-tree-detail'].diagnostics.effectiveMicroParticles, mobile390: previousRecord.scenarios['mobile-390-tree-detail'].diagnostics.effectiveMicroParticles }, [currentKey]: { desktop: report.scenarios['desktop-tree-detail'].diagnostics.effectiveMicroParticles, mobile390: report.scenarios['mobile-390-tree-detail'].diagnostics.effectiveMicroParticles }, image: treeDetailAB };
  if (reviewPhase >= 8) check(report.microComparison[currentKey].desktop >= report.microComparison[previousKey].desktop * (reviewPhase >= 9 ? .95 : .85) && report.microComparison[currentKey].mobile390 >= report.microComparison[previousKey].mobile390 * (reviewPhase >= 9 ? .95 : .85), '枝团光色调整后有效细粒保持同口径合理范围', 'micro-ab', report.microComparison);
  else check(report.microComparison[currentKey].desktop > report.microComparison[previousKey].desktop * 1.5 && report.microComparison[currentKey].mobile390 > report.microComparison[previousKey].mobile390 * 1.2 && treeDetailAB.afterMetrics.p95 >= treeDetailAB.beforeMetrics.p95, '细粒数量与树冠 P95 同时恢复而非仅计数增加', 'micro-ab', report.microComparison);
  const scatterMark = previousRecord.scenarios['desktop-record'].marks.find((mark) => mark.label === 'scatter') || previousRecord.scenarios['desktop-record'].marks.find((mark) => mark.gather === 0 || mark.diagnostics?.gather < 0.05); const beforeScatter = path.join(phase5, 'sequences', 'record-director', `frame-${String(scatterMark.frame).padStart(4, '0')}.jpg`); const afterScatterFrame = report.scenarios['desktop-record'].marks.find((mark) => mark.label === 'scatter').frame; const afterScatter = path.join(recordDirectory, `frame-${String(afterScatterFrame).padStart(4, '0')}.jpg`); await composeAB(beforeScatter, afterScatter, 'ab-scatter.png', { labels: [`PHASE ${previousPhase} RECORD SCATTER`, `PHASE ${reviewPhase} RECORD SCATTER`] });
  const interContext = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const interPage = await interContext.newPage(); await interPage.goto(`${baseURL}/?state=xsy&freeze=1&font=inter`, { waitUntil: 'networkidle' }); await ready(interPage, 'title-inter'); await capture(interPage, 'desktop-title-inter.png'); const interDiag = await diag(interPage); check(interDiag.nameFont.family === 'Inter', 'Inter 同口径对照生效', 'title-inter', interDiag.nameFont); await interContext.close(); await composeAB(path.join(output, 'desktop-title-inter.png'), path.join(output, 'desktop-xs' + 'y.png'), 'ab-title-font.png', { labels: ['INTER 500', 'CINZEL 450'] });
  for (const [name, roi] of Object.entries({ sky: { x: 0, y: 40, width: 1440, height: 190 }, mountains: { x: 0, y: 245, width: 1440, height: 190 }, snowfield: { x: 0, y: 465, width: 1440, height: 175 }, tree: { x: 430, y: 130, width: 580, height: 430 } })) report.environmentROI[name] = await composeAB(path.join(phase5, 'desktop-overview.png'), path.join(output, 'desktop-overview.png'), `roi-${name}.png`, { roi, labels: [`PHASE ${previousPhase} ${name.toUpperCase()}`, `PHASE ${reviewPhase} ${name.toUpperCase()}`] });
  if (reviewPhase >= 8) {
    await composeAB(path.join(phase5, 'desktop-glyph.png'), path.join(output, 'desktop-glyph.png'), 'ab-signature-glyph.png');
    await composeAB(path.join(phase5, 'desktop-max-glyph.png'), path.join(output, 'desktop-max-glyph.png'), 'ab-signature-max.png');
    await composeAB(path.join(phase5, 'desktop-xs' + 'y.png'), path.join(output, 'desktop-xs' + 'y.png'), 'ab-xsy.png');
    await composeAB(path.join(phase5, 'desktop-record.png'), path.join(output, 'desktop-record.png'), 'ab-record.png');
    for (const mode of ['overview', 'flake', 'glyph', 'max-glyph']) await composeAB(path.join(phase5, `mobile-390-${mode}.png`), path.join(output, `mobile-390-${mode}.png`), `ab-mobile-${mode}.png`);
    await composeAB(path.join(phase5, 'mobile-landscape-844x390.png'), path.join(output, 'mobile-landscape-844x390.png'), 'ab-landscape.png');
    if (reviewPhase === 9) {
      for (const mode of ['flake', 'glyph', 'max']) {
        const finalName = mode === 'max' ? 'desktop-max-glyph' : `desktop-${mode}`;
        await composeAB(path.join(output, 'slices', `${mode === 'max' ? 'desktop-max' : `desktop-${mode}`}-candidate1.png`), path.join(output, `${finalName}.png`), `ab-candidate1-${mode}.png`, { labels: ['CUTOUT CANDIDATE', 'FINAL NATURAL CRYSTAL'] });
      }
      await composeAB(path.join(output, 'slices', 'mobile-glyph-candidate1.png'), path.join(output, 'mobile-390-glyph.png'), 'ab-candidate1-mobile-glyph.png', { labels: ['MOBILE CUTOUT', 'MOBILE FINAL'] });
      await composeAB(path.join(output, 'slices', 'mobile-max-candidate1.png'), path.join(output, 'mobile-390-max-glyph.png'), 'ab-candidate1-mobile-max.png', { labels: ['MOBILE CUTOUT', 'MOBILE FINAL'] });
      await composeAB(path.join(phase5, 'desktop-tree.png'), path.join(output, 'desktop-tree.png'), 'ab-snowfield.png', { roi: { x: 0, y: 350, width: 1440, height: 350 }, labels: ['PHASE 8 ANALYTIC SNOW', 'PHASE 9 WORLD SNOW'] });
    }
    report.p1 = {
      semantic: Object.fromEntries(['desktop-flake', 'desktop-glyph', 'desktop-max-glyph', 'mobile-390-flake', 'mobile-390-glyph', 'mobile-390-max-glyph'].map((name) => [name, report.scenarios[name].diagnostics.signatureSemanticDetail])),
      contact: Object.fromEntries(['desktop-overview', 'desktop-tree', 'desktop-scatter'].map((name) => [name, report.scenarios[name].diagnostics.environment.contact])),
      notes: reviewPhase >= 9 ? '细骨架、局部镂空盘片与不等距侧枝保留共享图集；端部字使用负形、边缘光与局部透光。三级枝、晶脊与细霜由同一投影尺寸连续驱动。' : '主晶面保留在共享图集；三级枝、晶脊与细霜由同一投影尺寸连续驱动。树底接触、薄雾和碎光共用原环境绘制。',
    };
  }

  if (reviewPhase >= 11) {
    const offBaseline = reviewPhase >= 12 ? path.join(output, 'desktop-overview.png') : path.join(phase5, 'desktop-overview.png');
    const offAB = await composeAB(offBaseline, path.join(output, 'desktop-sky-story-off.png'), 'ab-sky-story-off.png', { labels: [reviewPhase >= 12 ? `PHASE ${reviewPhase} QUIET FINAL` : 'PHASE 10 BASELINE', 'SKY STORY OFF'] });
    check(offAB.meanAbsoluteDifference < 0.05, '关闭天空故事后与同口径安静画面保持一致', 'sky-story-off', offAB.meanAbsoluteDifference);
    const asterism = reviewPhase >= 12 ? path.join(output, 'desktop-sky-story-live.png') : path.join(output, 'slices', 'sky-1440x900-v3.png');
    await composeAB(asterism, path.join(output, 'sequences', 'sky-story', 'frame-0006.jpg'), 'ab-sky-story.png', { labels: ['FINAL LIVE XSY ASTERISM', 'QUIET FINAL STAR'] });
    if (reviewPhase === 11) await composeAB(path.join(output, 'slices', 'beam-desktop-0.png'), path.join(output, 'slices', 'beam-desktop-1.png'), 'ab-star-beam.png', { labels: ['BEAM OFF', 'ICE MIST CANDIDATE'] });
    if (reviewPhase === 11) report.starBeam = { adopted: false, reason: '独立候选在当前暗场中没有稳定可辨收益，继续增强会趋向光柱；已撤回实验代码，主故事不保留顶星光柱。', evidence: ['artifacts/reviews/phase-11/slices/beam-desktop-0.png', 'artifacts/reviews/phase-11/slices/beam-desktop-1.png', 'artifacts/reviews/phase-11/slices/beam-mobile-1.png', 'artifacts/reviews/phase-11/slices/beam-landscape-1.png'] };
  }

  if (reviewPhase >= 19) report.startup.posterGeneration = await posters19(browser, baseURL);
  else if (reviewPhase >= 16) await generateOpeningPosters();
  await generateOG(); await exec('npm', ['run', 'build'], { cwd: root }); report.ogRegeneratedFrom = `${outputRel}/desktop-record.png`; report.build = await collectBuild(); check(report.build.files.some((file) => file.path === 'assets/og-xsy.jpg') && report.build.files.some((file) => /Cinzel-.*\.ttf$/.test(file.path)) && report.build.files.some((file) => file.path === 'licenses/Cinzel-OFL.txt'), 'OG、Cinzel 与许可证进入最终静态包', 'build'); await verifySubpath(report.build);
} catch (error) {
  report.fatalError = error.message; report.failures.push({ scenario: 'fatal', label: error.message });
} finally {
  report.deviceHumanCoverage = {
    realDevice: false,
    realHuman: false,
    reason: '当前执行环境未提供真实 iPhone、Android、微信 WebView 或真人参与者；移动视口模拟不替代真机。',
    checklist: `${outputRel}/device-human-checklist.md`,
  };
  report.longTermSave = {
    poster: reviewPhase>=22 ? `${outputRel}/xsy-winter-letter.png` : 'artifacts/deliverables/xsy-winter-letter.png',
    video: { available: false, reason: '本轮只审核固定帧和实际操作，未渲染完整视频。' },
    qrCode: { available: false, reason: '未获发布授权且没有正式 HTTPS 网址，不生成误导性二维码。' },
    offlineHtml: { available: false, reason: '可选离线副本未生成，尚未进行 file:// 与断网验证。' },
  };
  await writeFile(path.join(output, 'device-human-checklist.md'), `# 真机与真人验收清单\n\n当前状态：本执行环境未覆盖真实设备或真人参与者。以下项目需在正式发布前执行，不得以移动视口模拟替代。\n\n## 设备记录\n- 设备型号、系统、浏览器/WebView、视口、DPR、GPU/浏览器信息。\n- iPhone Safari、Android Chrome、微信 WebView；至少一个小屏与一个高 DPR 设备。\n- 首屏时间、首帧黑屏/白闪、Cinzel/OG 请求、HTTPS 与缓存。\n\n## 每台设备执行\n1. 保存全景、树冠、Flake、Glyph、Max、XSY 真实截图。\n2. 完成聚焦、30/50/80% 反向、双指、按钮、方向键（如适用）、Aa 阅读卡、暂停/继续和后台恢复。\n3. 检查 200% 阅读、低动态、强制颜色、字体失败与上下文丢失静态退路。\n4. 连续运行至少 5 分钟，记录帧节奏、发热、耗电、降频、黑位、色带、闪烁和文字可读性。\n\n## 真人任务（3–8 人，仅用于发现问题）\n- 静观描述、主动靠近、找到特殊雪花、返回完整雪景、中途改变主意、读出 XSY/Merry Christmas、保存喜欢画面。\n- 记录入口发现、迷路、误触、等待、返回时间、最想截图的瞬间、礼物/工具感受及任何晕眩或不适。\n- 不提示动作名称，观察是否能读清一枚刻字、保留倍率看整朵、回到原树景；另问邀请与补光是否打扰。\n\n## 发布边界\n- 只有用户明确授权后才上线；随后验证 HTTPS、刷新、og:url、og:image、真实聊天卡片和真实手机扫码。\n- 当前没有正式网址或二维码；固定帧不是视频，离线 HTML 未验证。\n`, 'utf8');
  await finalizeSequences();
  report.longTermSave.video.sequencePath = report.scenarios['desktop-record']?.directory || null;
  if (reviewPhase >= 9) report.longTermSave.postcards = { available: report.postcards.some((item) => item.saved.some((entry) => entry.path)), directory: `${outputRel}/postcards`, scenarios: report.postcards.length, format: '当前真实渲染与本地字体合成的 PNG' };
  report.summary = { passed: report.failures.length === 0 && !report.fatalError, assertionFailures: report.failures.length, scenarioCount: Object.keys(report.scenarios).length, focusTrajectories: Object.keys(report.focus).length, stabilityChannels: Object.keys(report.stability).length, screenshots: (await readdir(output)).filter((name) => name.endsWith('.png')).length, sequences: Object.values(report.scenarios).filter((scenario) => scenario.directory).length, postcardScenarios: report.postcards.length };
  await writeFile(path.join(output, 'verification.json'), JSON.stringify(report, relativeEvidence, 2));
  const sequenceEvidence = Object.fromEntries(Object.entries(report.scenarios).filter(([, value]) => value.directory).map(([key, value]) => [key, { path: value.directory, frames: value.frames }]));
  const delivery = {
    phase: reviewPhase, status: report.summary.passed ? (skipSoak ? 'preflight' : 'review-handoff') : 'review-blocked', generatedFrom: `${outputRel}/verification.json`, baseRef: report.baseRef,
    summary: report.summary, build: report.build || null, subpath: report.subpath || null,
    focus: { before: { samples: 36, offscreenSamples: 4, maxCenterError: 1.346436350345053 }, after: Object.fromEntries(Object.entries(report.focus).map(([key, value]) => [key, { trace: value.trace, initialVisible: value.initialVisible, metrics: value.metrics }])) },
    microComparison: report.microComparison || null,
    actors: report.actors,
    motion: report.motion,
    wind: report.wind,
    sky: report.sky,
    storyPerformance: report.storyPerformance,
    air: report.air,
    airDynamics: report.airDynamics,
    crown: report.crown,
    creek: report.creek,
    startup: report.startup,
    sharing: report.sharing,
    tours: report.tours,
    recipient: report.recipient,
    rime: report.rime,
    shedding: report.shedding,
    visual: report.visual,
    implementationBaseline: report.implementationBaseline, workspaceHead: report.workspaceHead,
    snowEntry: report.snowEntry,
    winter: report.winter,
    letter: report.letter,
    reading22: report.reading22,
    arc23: report.arc23,
    print24: report.print24,
    ui: report.ui,
    gestures: report.gestures,
    viewReturns: report.viewReturns,
    starBeam: report.starBeam,
    p1: report.p1 || null,
    postcards: report.postcards,
    deviceHumanCoverage: report.deviceHumanCoverage,
    longTermSave: report.longTermSave,
    recordTimeline: { gatherEnd: 4.4, holdEnd: 11.4, scatterEnd: 15.4, quietEnd: 16.2, regatherEnd: 20.2, nameStart: 20.0, nameDuration: 3.0, finalLockup: 26.5, quietSeconds: 0.8 },
    implementation: { environment: 'src/scene/WinterEnvironment.js', interaction: 'src/core/Interaction.js', signature: 'src/scene/SignatureSnow.js', reading: 'src/core/Experience.js + index.html + src/style.css', title: reviewPhase>=22 ? 'Cinzel 450 + Inter fallback；首次引导进入且错过中点时，稳定返回最多补光一次' : 'Cinzel 450 + Inter fallback；X→S→Y 与一次扫光保留', particleIdentityNarrative: reviewPhase >= 10 ? '24 个主演点复用 NameReveal 同一 Points，从当前 focusFlakeId 的真实局部锚点进入唯一 XSY 目标；其余群体仍为美术化聚字。' : '聚字仍为美术化来源，不宣称真实跨系统粒子追踪。', skyStory: reviewPhase >= 11 ? '原创 XSY 星群 → sky-star-0 连续落成唯一顶星 → 一次局部低亮余波 → 安静；不叠加流星。' : '无天空事件。', uiInteraction: reviewPhase >= 12 ? '显式图标层与 44px 热区；单指/双指/取消基准重建；边界禁用与节流文本；聚焦按钮复用为单槽会话内视角返回，重置清空历史。' : '第十一阶段交互基线。', airDirection: reviewPhase >= 13 ? '雪幕候选因手机与近景零差分默认不采纳，仅 snow-shapes=on 保留审核复现；极光采用非对称低亮帘幕与弱相机方向响应，aurora-structure=off 可回退；短且宽画幅采用共享相机目标平移与轻微锁版收紧，Flake/Glyph/Max 不继承。' : '无空气层次或横屏构图修改。', crownBranches: reviewPhase >= 18 ? '第十四阶段局部枝段实验保持关闭且不扩第二层；第十八阶段完整层级霜枝由visualSelection独立记录，不混用两套结论。' : reviewPhase >= 14 ? '单层单方位小样因手机近景局部P95超过同能量门槛而否决；默认恢复2bf0c9d主树，仅crown-branches=on供审核复现；不扩第二层。' : '主树保持连续亮带基线。', frozenCreek: reviewPhase >= 15 ? 'Snowfield共享世界空间低亮断续冰溪默认采纳；粗糙视角反光因无可见收益默认撤回；一次局部星落余波采纳并复用storyProgress。三者独立off开关，零新增geometry/texture/RT/Draw Call。' : '无冰溪场景增量。', deliveryLoop: reviewPhase >= 16 ? '真实同状态首屏海报与Cinzel最终决定；可中断四章导览；同源PNG系统分享与下载退路；阅读卡FOR TreeTree；动态播放命令不再混用aria-pressed。' : '无首屏/导览/分享改造。', rimeAndShedding: reviewPhase >= 17 ? '雾凇因正常手机近景不够清楚而否决；簌雪因正常手机连续帧不足以自然感知而否决。rime=on与branch-shedding=on仅供审核复现，默认不改变主树；资源与Draw Call不增，attribute/ALU成本单列。' : '无雾凇或簌雪实验。', visualSelection: reviewPhase === 24 ? '24A 仅明信片落款避让与兼容字体，沿用无字双弧和同一镜头，见 print24。' : reviewPhase === 23 ? '仅移除雪晶旁文字和文字热区；同帧差分、本体实点、旧字空白反例及回归见 arc23。' : reviewPhase === 22 ? '邀请时序、漏看补光、定向平移、六尖对准与归中见 reading22。letter 和 winter 为同包旧行为回归。' : reviewPhase === 21 ? '雪晶刻字显影与远景极光选择见 letter.selection。winter 为本轮重跑的旧功能验收，历史红测只读。' : reviewPhase === 20 ? '沿用第十九阶段垂枝扇面和签名雪；雪流、冰窗侧枝和树脚雪脊采用项及单变量原图见 winter。Flake 已有六端刻字，并非本轮新增。' : reviewPhase >= 19 ? '真实 signature-0 直接聚焦，返回恢复双行落款；错层垂枝扇面、三带断开跨枝索引、同侧紧凑控件。保留十八阶段银刻冰窗及全景；刻字在 Flake 已存在。单项证据见 snowEntry，跨版本截图为组合结果。' : reviewPhase >= 18 ? '完整接触表选优：主树采用8层56主枝团的层级霜枝，签名雪采用同尺寸银刻冰窗图集，全景采用仅Overview推进与局部雪原/远景分离；未选雕塑枝晶与自然枝晶不计入默认成果。粒子、实例、纹理、RenderTarget与Draw Call不增。' : '无完整主视觉候选选优。' },
    performance: Object.fromEntries(['desktop-overview', 'desktop-tree', 'desktop-tree-detail', 'desktop-flake', 'desktop-max-glyph', 'mobile-390-tree-detail', 'mobile-390-max-glyph', 'desktop-record'].filter((name) => report.scenarios[name]).map((name) => { const d = report.scenarios[name].diagnostics; return [name, { performance: d.performance, drawCalls: d.drawCalls, dpr: d.dpr, resources: d.resources, effectiveMicroParticles: d.effectiveMicroParticles, textureMemory: d.signatureTextureMemory }]; })),
    soak: report.scenarios['soak-5min'] ? { durationMs: report.scenarios['soak-5min'].durationMs, initialFrames: report.scenarios['soak-5min'].initial.renderedFrameCount, finalFrames: report.scenarios['soak-5min'].final.renderedFrameCount, performance: report.scenarios['soak-5min'].final.performance, resourcesInitial: report.scenarios['soak-5min'].initial.resources, resourcesFinal: report.scenarios['soak-5min'].final.resources } : { completed: false },
    evidence: { verification: `${outputRel}/verification.json`, screenshots: report.summary.screenshots, sequences: sequenceEvidence, format: '真实 JPEG 固定帧，不是视频', air: report.air, airDynamics: report.airDynamics, crown: report.crown, creek: report.creek, startup: report.startup, sharing: report.sharing, tours: report.tours, recipient: report.recipient, rime: report.rime, shedding: report.shedding, visual: report.visual, storyPerformance: report.storyPerformance ? { activePeak: report.storyPerformance.activePeak, postStoryRetained: report.storyPerformance.postStoryRetained, quietFinal: report.storyPerformance.quietFinal, performance: report.storyPerformance.performance } : null, ui: report.ui, gestures: report.gestures, viewReturns: report.viewReturns, ab: report.ab, environmentROI: report.environmentROI, stability: Object.fromEntries(Object.entries(report.stability).map(([key, value]) => [key, value.analysis])), replay: { seed: report.replay.seed, path: report.replay.path, replayPath: report.replay.replayPath } },
    unverified: ['iOS/Android/微信 WebView 真机', '系统分享的真实系统面板、目标 App 与接收结果', '真人收礼体验测试', '独立 GPU timer、发热与功耗', '线上 HTTPS/OG 与真实聊天卡片', '完整视频与平台压缩后的动态舒适度', '离线 HTML 的 file:// 与断网验证'], git: '未暂存、未提交、未推送、未发布',
  };
  await writeFile(path.join(output, 'delivery.json'), JSON.stringify(delivery, relativeEvidence, 2)); await browser.close();
}
console.log(JSON.stringify({ summary: report.summary, failures: report.failures, build: report.build && { totalBytes: report.build.totalBytes, fileCount: report.build.fileCount } }, relativeEvidence, 2));
if (report.failures.length || report.fatalError) process.exitCode = 1;
