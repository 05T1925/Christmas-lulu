import { chromium } from 'playwright';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'artifacts', 'reviews', 'phase-15-independent');
const formal = path.join(root, 'artifacts', 'reviews', 'phase-15');
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173';
await mkdir(output, { recursive: true });
const report = {
  phase: '15-independent', timestamp: new Date().toISOString(),
  methodology: '独立生产构建后的 Chrome 针对性复检；移动为视口与触摸模拟，不是真机。未重复五分钟长测。',
  checks: [], failures: [], states: {}, evidence: {}, observed: { errors: [], external: [], requestFailures: [] },
};
function check(condition, label, details = null) {
  const row = { label, passed: Boolean(condition), details };
  report.checks.push(row); if (!condition) report.failures.push(row);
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
  const context = await browser.newContext({ viewport, deviceScaleFactor: options.dpr || 1, isMobile: viewport.width < 500, hasTouch: viewport.width < 500, reducedMotion: options.reducedMotion || 'no-preference' });
  const page = await context.newPage(); observe(page);
  await page.goto(`${baseURL}/?${query}`, { waitUntil: 'networkidle' }); await ready(page);
  return { context, page };
}
const afterglowSum = (creek) => creek.samples.reduce((sum, sample) => sum + sample.afterglow, 0);
try {
  const desktop = await pageFor('zoom=tree&freeze=1');
  const defaultDiag = await diag(desktop.page);
  const defaultShot = await desktop.page.screenshot({ path: path.join(output, 'desktop-default-tree.png') });
  check(defaultDiag.snowfield.creek.enabled && !defaultDiag.snowfield.creek.reflectionEnabled && defaultDiag.snowfield.creek.afterglowEnabled, '默认冰溪：静态与余波开启、视角反光撤回', defaultDiag.snowfield.creek);
  check(defaultDiag.snowfield.creek.samples.every((sample) => sample.finite && sample.mask >= 0), '冰溪世界坐标与遮罩采样有限且非负');
  check(defaultDiag.resources.geometries === 23 && defaultDiag.resources.textures === 16 && defaultDiag.drawCalls === 39, '全新安静资源保持 23 / 16 / 39', { resources: defaultDiag.resources, drawCalls: defaultDiag.drawCalls });
  report.states.default = defaultDiag.snowfield.creek;
  await desktop.context.close();

  const off = await pageFor('zoom=tree&freeze=1&creek=off');
  const offDiag = await diag(off.page); const offShot = await off.page.screenshot({ path: path.join(output, 'desktop-creek-off.png') });
  check(!offDiag.snowfield.creek.enabled && offDiag.snowfield.creek.samples.every((sample) => sample.mask === 0), 'creek=off 完整关闭静态冰溪');
  check(!defaultShot.equals(offShot), '默认静态冰溪与回退存在实际像素差分');
  await off.context.close();

  const reflection = await pageFor('zoom=tree&freeze=1&creek-reflection=on&creek-afterglow=off');
  const reflectionDiag = await diag(reflection.page);
  check(reflectionDiag.snowfield.creek.reflectionEnabled && reflectionDiag.snowfield.creek.samples.some((sample) => sample.viewResponse > 0), '视角反光仅限显式审核开关复现');
  await reflection.context.close();

  for (const progress of [0, 0.5, 0.85, 1]) {
    const state = await pageFor(`zoom=overview&freeze=1&story=${progress}&creek-reflection=off`);
    const data = await diag(state.page); const sum = afterglowSum(data.snowfield.creek);
    check(progress === 0.85 ? sum > 0 : sum === 0, `story=${progress} 冰溪余波生命周期正确`, { sum });
    if (progress === 0.85) await state.page.screenshot({ path: path.join(output, 'desktop-afterglow.png') });
    report.states[`afterglow-${progress}`] = sum;
    await state.context.close();
  }

  const mobile = await pageFor('zoom=tree&freeze=1&creek-afterglow=off', { width: 390, height: 844 }, { dpr: 2 });
  const mobileDiag = await diag(mobile.page);
  await mobile.page.screenshot({ path: path.join(output, 'mobile-default-tree.png') });
  check(mobileDiag.snowfield.creek.visibleSampleCount > 0 && mobileDiag.snowfield.creek.samples.every((sample) => sample.finite), '手机模拟中冰溪仍有有限世界投影样本', mobileDiag.snowfield.creek.samples);
  await mobile.context.close();

  const flake = await pageFor('zoom=flake&freeze=1', { width: 390, height: 844 }, { dpr: 2 });
  const flakeDiag = await diag(flake.page);
  check(flakeDiag.snowfield.creek.samples.every((sample) => sample.mask === 0 && sample.afterglow === 0), 'Flake 中冰溪与余波连续退场');
  await flake.context.close();

  const reduced = await pageFor('zoom=overview&creek-reflection=off', { width: 390, height: 844 }, { dpr: 2, reducedMotion: 'reduce' });
  const reducedDiag = await diag(reduced.page);
  check(reducedDiag.reducedMotion && reducedDiag.skyStory.storyProgress === 1 && afterglowSum(reducedDiag.snowfield.creek) === 0, '低动态最终态不保留冰溪余波');
  await reduced.context.close();

  const reading = await pageFor('zoom=tree&freeze=1');
  await reading.page.locator('#reading-toggle').click();
  const recipient = await reading.page.locator('#reading-panel > strong').textContent();
  report.states.readingRecipientBaseline = recipient.trim();
  check(recipient.trim() === 'For XSY', '记录昵称修改前阅读卡基线为 For XSY', recipient.trim());
  await reading.page.screenshot({ path: path.join(output, 'reading-recipient-baseline.png') });
  await reading.context.close();

  const verification = JSON.parse(await readFile(path.join(formal, 'verification.json'), 'utf8'));
  const delivery = JSON.parse(await readFile(path.join(formal, 'delivery.json'), 'utf8'));
  check(JSON.stringify(verification.summary) === JSON.stringify(delivery.summary), '正式 verification 与 delivery 摘要同源一致', verification.summary);
  check(verification.creek.reflection['390x844'].adopted === false, '正式报告明确视角反光未采纳');
  const sequences = {};
  for (const [name, value] of Object.entries(delivery.evidence.sequences || {})) {
    const files = (await readdir(path.join(root, value.path))).filter((file) => /^frame-\d+\.jpg$/.test(file)).sort();
    sequences[name] = { reported: value.frames, disk: files.length, contiguous: files.every((file, index) => file === `frame-${String(index).padStart(4, '0')}.jpg`) };
  }
  check(Object.keys(sequences).length === 8 && Object.values(sequences).every((sequence) => sequence.reported === sequence.disk && sequence.contiguous), '八组固定帧数量与连续编号一致', sequences);
  report.evidence = { summary: verification.summary, sequences };
  check(report.observed.errors.length === 0, '控制台错误为 0', report.observed.errors);
  check(report.observed.external.length === 0, '意外外部请求为 0', report.observed.external);
  check(report.observed.requestFailures.length === 0, '主资源失败为 0', report.observed.requestFailures);
} finally { await browser.close(); }
report.summary = { passed: report.failures.length === 0, assertionFailures: report.failures.length, checks: report.checks.length };
await writeFile(path.join(output, 'verification.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report.summary, null, 2));
if (report.failures.length) { console.error(JSON.stringify(report.failures, null, 2)); process.exitCode = 1; }
