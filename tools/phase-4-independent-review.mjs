import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'artifacts', 'reviews', 'phase-4-independent');
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173';
await mkdir(output, { recursive: true });
const report = { phase: 4, kind: 'independent-review', baseURL, scenarios: {}, failures: [], notes: [] };
const check = (condition, label, details) => { if (!condition) report.failures.push({ label, details }); };
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const diag = (page) => page.evaluate(() => window.__AURORA__.getDiagnostics());
async function ready(page) {
  await page.waitForFunction(() => window.__AURORA_READY__ || window.__AURORA_FAILED__, null, { timeout: 30000 });
  if (await page.evaluate(() => Boolean(window.__AURORA_FAILED__))) throw new Error('unexpected fallback');
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 6000 });
}
async function sample(page, samples, condition, timeoutMs = 4000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const d = await diag(page);
    samples.push({ atMs: Date.now() - start, ...d });
    if (condition(d)) return d;
    await page.waitForTimeout(16);
  }
  throw new Error('sample condition timeout');
}
function pathMetrics(samples) {
  let maxZoomStep = 0, maxCameraStep = 0, maxAnchorError = 0, offscreen = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const current = samples[index];
    if (index) {
      const previous = samples[index - 1];
      maxZoomStep = Math.max(maxZoomStep, Math.abs(current.zoom.zoom - previous.zoom.zoom));
      maxCameraStep = Math.max(maxCameraStep, Math.hypot(...current.camera.position.map((value, axis) => value - previous.camera.position[axis])));
    }
    const b = current.focusBounds;
    if (b) {
      maxAnchorError = Math.max(maxAnchorError, Math.hypot(b.centerX - b.viewportWidth / 2, b.centerY - b.viewportHeight / 2) / Math.hypot(b.viewportWidth / 2, b.viewportHeight / 2));
      if (b.right < 0 || b.left > b.viewportWidth || b.bottom < 0 || b.top > b.viewportHeight) offscreen += 1;
    }
  }
  return { samples: samples.length, maxZoomStep, maxCameraStep, maxAnchorError, offscreenSamples: offscreen };
}

try {
  const focusContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const focusPage = await focusContext.newPage();
  const focusErrors = [];
  focusPage.on('pageerror', (error) => focusErrors.push(error.message));
  await focusPage.goto(`${baseURL}/?zoom=tree&freeze=1`, { waitUntil: 'networkidle' });
  await ready(focusPage);
  await focusPage.locator('#focus-snowflake').click();
  const focusSamples = [];
  const focusFinal = await sample(focusPage, focusSamples, (d) => Math.abs(d.zoom.zoom - d.zoom.zoomTarget) < 0.001 && d.zoom.zoomTarget > 0.65, 6000);
  await focusPage.screenshot({ path: path.join(output, 'focus-final.png'), scale: 'css' });
  const focusBounds = focusFinal.focusBounds;
  check(Math.abs(focusBounds.centerX - 720) < 2 && Math.abs(focusBounds.centerY - 450) < 2, '完整聚焦后目标回到视觉中心', focusBounds);
  check(focusErrors.length === 0, '完整聚焦无控制台异常', focusErrors);
  report.scenarios.focusJourney = { metrics: pathMetrics(focusSamples), final: { zoom: focusFinal.zoom, focusBounds }, errors: focusErrors, trace: focusSamples.map((d) => ({ atMs: d.atMs, zoom: d.zoom.zoom, target: d.zoom.zoomTarget, camera: d.camera.position, focusBounds: d.focusBounds })) };
  await focusContext.close();

  for (const fraction of [0.30, 0.50, 0.80]) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${baseURL}/?zoom=tree&freeze=1`, { waitUntil: 'networkidle' });
    await ready(page);
    const initial = await diag(page);
    const startZoom = initial.zoom.zoom;
    const focusZoom = 0.66;
    const threshold = startZoom + (focusZoom - startZoom) * fraction;
    await page.locator('#focus-snowflake').click();
    const outgoing = [];
    await sample(page, outgoing, (d) => d.zoom.zoom >= threshold, 4000);
    const before = await diag(page);
    await page.locator('#zoom-reset').click();
    const returning = [];
    const final = await sample(page, returning, (d) => Math.abs(d.zoom.zoom - startZoom) < 0.002 && d.zoom.zoomTarget === startZoom, 6000);
    await page.screenshot({ path: path.join(output, `retarget-${Math.round(fraction * 100)}.png`), scale: 'css' });
    check(final.zoom.mode === 'tree' && final.zoom.zoomTarget === startZoom, `${fraction} 处反向后回到 tree`, final.zoom);
    check(errors.length === 0, `${fraction} 处反向无异常`, errors);
    report.scenarios[`retarget-${fraction}`] = { before, final, outgoingMetrics: pathMetrics(outgoing), returningMetrics: pathMetrics(returning), errors, note: '采样步长包含 Node/浏览器调度，不设无依据的速度阈值；保留原始轨迹供动态审核。' };
    await context.close();
  }

  const lossContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const lossPage = await lossContext.newPage();
  await lossPage.goto(`${baseURL}/?zoom=tree&freeze=1`, { waitUntil: 'networkidle' });
  await ready(lossPage);
  const lossSupported = await lossPage.evaluate(() => {
    const canvas = document.getElementById('scene');
    const gl = canvas.getContext('webgl2');
    const extension = gl?.getExtension('WEBGL_lose_context');
    if (!extension) return false;
    extension.loseContext();
    return true;
  });
  check(lossSupported, '本机支持上下文丢失测试');
  if (lossSupported) {
    await lossPage.waitForFunction(() => window.__AURORA_FAILED__, null, { timeout: 5000 });
    const loss = await diag(lossPage);
    const fallbackVisible = await lossPage.locator('#fallback').isVisible();
    const fallbackText = await lossPage.locator('#fallback').textContent();
    check(fallbackVisible && fallbackText.includes('For XSY') && fallbackText.includes('Merry Christmas'), '上下文丢失保留完整静态作品与名字', { fallbackVisible, fallbackText });
    check(loss.failed && loss.activeLoopCount === 0, '上下文丢失后停止活动渲染循环', loss);
    await lossPage.screenshot({ path: path.join(output, 'mobile-context-lost.png'), scale: 'css' });
    report.scenarios.contextLost = { supported: lossSupported, failed: loss.failed, activeLoopCount: loss.activeLoopCount, fallbackVisible, note: '当前策略是静态退路与用户重试，不宣称自动恢复。' };
  }
  await lossContext.close();

  const accessContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce', forcedColors: 'active' });
  const accessPage = await accessContext.newPage();
  await accessPage.goto(`${baseURL}/?zoom=tree&freeze=1`, { waitUntil: 'networkidle' });
  await ready(accessPage);
  const cdp = await accessContext.newCDPSession(accessPage);
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
  const access = await accessPage.evaluate(() => ({
    scale: visualViewport.scale,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    forced: matchMedia('(forced-colors: active)').matches,
    text: document.getElementById('identity-lockup').textContent.replace(/\s+/g, ' ').trim(),
    controls: [...document.querySelectorAll('.controls button')].map((button) => ({ id: button.id, visible: Boolean(button.getClientRects().length), label: button.getAttribute('aria-label') })),
  }));
  check(access.scale === 2 && access.reduced && access.forced, '200% 页面缩放、低动态与强制颜色测试环境真实生效', access);
  check(access.text.includes('For XSY') && access.text.includes('Merry Christmas') && access.controls.every((button) => button.visible && button.label), '增强环境保留真实名字、祝福和语义控件', access);
  await accessPage.screenshot({ path: path.join(output, 'mobile-200-forced-colors.png'), scale: 'css' });
  report.scenarios.accessibilityEnvironment = access;
  await accessContext.close();

  const contact = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 1 });
  await contact.goto(`file://${path.join(output, 'contact-sheet.html')}`);
  await contact.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth > 0));
  for (const id of ['zoom', 'xsy', 'life', 'record']) await contact.locator(`#${id}`).screenshot({ path: path.join(output, `${id}-contact.png`) });
  await contact.close();
} finally {
  await writeFile(path.join(output, 'verification.json'), JSON.stringify(report, null, 2));
  await browser.close();
}
console.log(JSON.stringify({ failures: report.failures, scenarios: Object.keys(report.scenarios), output }, null, 2));
if (report.failures.length) process.exitCode = 1;
