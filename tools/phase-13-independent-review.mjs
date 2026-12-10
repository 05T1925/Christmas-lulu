import { chromium } from 'playwright';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'artifacts', 'reviews', 'phase-13-independent');
const formal = path.join(root, 'artifacts', 'reviews', 'phase-13');
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173';
await mkdir(output, { recursive: true });
const report = {
  phase: '13-independent', timestamp: new Date().toISOString(),
  methodology: '独立生产构建后的 Chrome 针对性复检；移动为视口与 DPR 模拟，不是真机。未重复五分钟长测。',
  checks: [], failures: [], switches: {}, landscapes: {}, evidence: {}, observed: { errors: [], external: [], requestFailures: [] },
};
function check(condition, label, details = null) {
  const row = { label, passed: Boolean(condition), details }; report.checks.push(row); if (!condition) report.failures.push(row);
}
function observe(page) {
  page.on('pageerror', (error) => report.observed.errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') report.observed.errors.push(message.text()); });
  page.on('request', (request) => { const url = request.url(); if (/^https?:/.test(url) && new URL(url).origin !== new URL(baseURL).origin) report.observed.external.push(url); });
  page.on('requestfailed', (request) => report.observed.requestFailures.push({ url: request.url(), error: request.failure()?.errorText }));
}
async function ready(page) {
  await page.waitForFunction(() => window.__AURORA_READY__ || window.__AURORA_FAILED__, null, { timeout: 30000 });
  if (await page.evaluate(() => Boolean(window.__AURORA_FAILED__))) throw new Error('页面进入异常降级');
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 6000 });
  await page.evaluate(() => document.fonts.ready);
}
const diag = (page) => page.evaluate(() => window.__AURORA__.getDiagnostics());
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--enable-unsafe-swiftshader'] });
async function pageFor(query, viewport = { width: 1440, height: 900 }, options = {}) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: options.dpr || 1, isMobile: viewport.width < 900, hasTouch: viewport.width < 900 });
  const page = await context.newPage(); observe(page); await page.goto(`${baseURL}/?${query}`, { waitUntil: 'networkidle' }); await ready(page); return { context, page };
}
async function composition(page) {
  return page.evaluate(() => {
    const d = window.__AURORA__.getDiagnostics(); const kicker = document.querySelector('.identity-kicker').getBoundingClientRect();
    const controls = [...document.querySelectorAll('.controls button')].map((el) => el.getBoundingClientRect());
    return { projection: d.composition, camera: d.zoom.composition, dpr: d.dpr, resources: d.resources, drawCalls: d.drawCalls,
      kicker: { top: kicker.top, bottom: kicker.bottom }, outlineGap: kicker.top - d.composition.treeOutline.bottom,
      topStarMargin: d.composition.topStar.y, controlsInside: controls.every((r) => r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight) };
  });
}
try {
  const defaults = await pageFor('zoom=tree&freeze=1'); const defaultDiag = await diag(defaults.page);
  const defaultShot = await defaults.page.screenshot({ path: path.join(output, 'default-tree.png') });
  check(!defaultDiag.ordinarySnow.enabled && defaultDiag.aurora.structureEnabled && defaultDiag.zoom.composition.landscapeStrength === 0, '默认作品：雪幕撤回、极光采纳、桌面横屏权重为零', { snow: defaultDiag.ordinarySnow.enabled, aurora: defaultDiag.aurora.structureEnabled, composition: defaultDiag.zoom.composition });
  check(defaultDiag.resources.geometries === 23 && defaultDiag.resources.textures === 16 && defaultDiag.drawCalls === 39, '默认安静资源保持 23 / 16 / 39', { resources: defaultDiag.resources, drawCalls: defaultDiag.drawCalls });
  await defaults.context.close();
  const snowOff = await pageFor('zoom=tree&freeze=1&snow-shapes=off'); const offShot = await snowOff.page.screenshot();
  check(defaultShot.equals(offShot), '默认雪幕与显式关闭的定格像素一致'); await snowOff.context.close();
  const snowOn = await pageFor('zoom=tree&freeze=1&snow-shapes=on'); const snowOnDiag = await diag(snowOn.page); const snowOnShot = await snowOn.page.screenshot({ path: path.join(output, 'snow-candidate-on.png') });
  check(snowOnDiag.ordinarySnow.enabled && snowOnDiag.ordinarySnow.candidateCount > 0 && !defaultShot.equals(snowOnShot), '审核显式开启时雪幕候选可复现且非默认', { enabled: snowOnDiag.ordinarySnow.enabled, candidates: snowOnDiag.ordinarySnow.candidateCount });
  await snowOn.context.close();
  const auroraOff = await pageFor('zoom=tree&freeze=1&aurora-structure=off'); const auroraOffDiag = await diag(auroraOff.page); const auroraOffShot = await auroraOff.page.screenshot({ path: path.join(output, 'aurora-off.png') });
  check(!auroraOffDiag.aurora.structureEnabled && auroraOffDiag.aurora.intensity === defaultDiag.aurora.intensity, '极光回退开关保持原强度预算', auroraOffDiag.aurora); await auroraOff.context.close();
  check(!defaultShot.equals(auroraOffShot), '默认极光与回退画面存在实际结构差分');

  for (const viewport of [{ width: 844, height: 390 }, { width: 740, height: 360 }, { width: 896, height: 414 }]) {
    const name = `${viewport.width}x${viewport.height}`;
    const on = await pageFor('zoom=tree&freeze=1', viewport); const data = await composition(on.page);
    check(data.outlineGap > 0 && data.topStarMargin > 0 && data.controlsInside && data.camera.landscapeStrength > 0 && data.camera.liftWorld > 0, `${name}: 树底与 kicker 分离、顶星与控件安全`, data);
    await on.page.screenshot({ path: path.join(output, `landscape-${name}-on.png`) }); await on.context.close();
    const off = await pageFor('zoom=tree&freeze=1&landscape-direction=off', viewport); const before = await composition(off.page);
    check(before.camera.liftWorld === 0 && before.outlineGap < data.outlineGap, `${name}: 回退恢复第十二阶段构图`, { before: before.outlineGap, after: data.outlineGap }); await off.context.close();
    const flake = await pageFor('zoom=flake&freeze=1', viewport); const micro = await composition(flake.page);
    check(micro.camera.liftWorld === 0 && micro.camera.panoramaWeight === 0, `${name}: Flake 不继承全景修正`, micro.camera); await flake.context.close();
    report.landscapes[name] = { on: data, off: before, flake: micro.camera };
  }
  const desktop = await pageFor('zoom=tree&freeze=1', { width: 1440, height: 900 }); const desktopData = await composition(desktop.page);
  check(desktopData.camera.landscapeStrength === 0 && desktopData.camera.liftWorld === 0, '桌面不继承横屏平移', desktopData.camera); await desktop.context.close();
  const dpr = await pageFor('zoom=tree&freeze=1&review-dpr=3', { width: 390, height: 844 }, { dpr: 1 }); const dprData = await composition(dpr.page);
  check(dprData.dpr === 3 && dprData.resources.geometries === 23 && dprData.drawCalls === 39, '审核 review-dpr=3 为实际渲染 DPR 且资源不变', dprData); await dpr.context.close();

  const verification = JSON.parse(await readFile(path.join(formal, 'verification.json'), 'utf8'));
  const delivery = JSON.parse(await readFile(path.join(formal, 'delivery.json'), 'utf8'));
  check(JSON.stringify(verification.summary) === JSON.stringify(delivery.summary), '正式 verification 与 delivery 摘要同源一致', verification.summary);
  for (const file of (await readdir(path.join(formal, 'gesture-trajectories'))).filter((f) => f.endsWith('.json'))) {
    const data = JSON.parse(await readFile(path.join(formal, 'gesture-trajectories', file), 'utf8')); check(Object.values(data.checks).every(Boolean), `原始手势 ${file} 全部通过`, data.checks);
  }
  for (const file of (await readdir(path.join(formal, 'view-return-trajectories'))).filter((f) => f.endsWith('.json'))) {
    const data = JSON.parse(await readFile(path.join(formal, 'view-return-trajectories', file), 'utf8')); check(data.identityStable && data.restored && data.actualSettled, `原始返回 ${file} 契约一致`);
  }
  for (const key of ['air-dpr-1', 'air-dpr-2', 'air-dpr-3']) {
    const data = verification.airDynamics[key]; check(data.dpr === Number(key.at(-1)) && data.resources.geometries === 23 && data.drawCalls === 39, `${key}: 实际 DPR 与资源口径一致`, data);
  }
  const staticAnalysis = verification.airDynamics.static.analysis;
  check(staticAnalysis.frames.length === 51 && Math.max(...staticAnalysis.adjacent.map((x) => Math.abs(x.meanJump))) < 0.05, '静止 51 帧的最大均值相邻跳变小于 0.05 / 255');
  const sequences = {};
  for (const [name, value] of Object.entries(delivery.evidence.sequences || {})) {
    const files = (await readdir(path.join(root, value.path))).filter((f) => /^frame-\d+\.jpg$/.test(f)).sort();
    sequences[name] = { reported: value.frames, disk: files.length, contiguous: files.every((f, i) => f === `frame-${String(i).padStart(4, '0')}.jpg`) };
  }
  check(Object.keys(sequences).length === 7 && Object.values(sequences).every((s) => s.reported === s.disk && s.contiguous), '七组固定帧数量与连续编号一致', sequences);
  report.evidence = { summary: verification.summary, sequences };
  check(report.observed.errors.length === 0, '控制台错误为 0', report.observed.errors);
  check(report.observed.external.length === 0, '意外外部请求为 0', report.observed.external);
  check(report.observed.requestFailures.length === 0, '主资源失败为 0', report.observed.requestFailures);
} finally { await browser.close(); }
report.summary = { passed: report.failures.length === 0, assertionFailures: report.failures.length, checks: report.checks.length, landscapeViewports: Object.keys(report.landscapes).length };
await writeFile(path.join(output, 'verification.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report.summary, null, 2));
if (report.failures.length) { console.error(JSON.stringify(report.failures, null, 2)); process.exitCode = 1; }
