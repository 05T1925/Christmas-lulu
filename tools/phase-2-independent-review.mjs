import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'artifacts', 'reviews', 'phase-2-independent');
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173';
await mkdir(output, { recursive: true });
const report = { phase: 2, type: 'independent-review', scenarios: {}, failures: [] };
const check = (condition, label, details) => { if (!condition) report.failures.push({ label, details }); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });

function observe(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  return errors;
}
async function openPage(options, query = '?state=tree&freeze=1') {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = observe(page);
  await page.goto(`${baseURL}/${query}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__AURORA_READY__ || window.__AURORA_FAILED__, null, { timeout: 30000 });
  return { context, page, errors };
}
const diag = (page) => page.evaluate(() => window.__AURORA__.getDiagnostics());
function assertFinite(d) {
  return Number.isFinite(d.zoom.zoom) && d.zoom.zoom >= 0 && d.zoom.zoom <= 1
    && Number.isFinite(d.camera.distance) && d.camera.distance > 0
    && d.camera.position.every(Number.isFinite)
    && Number.isFinite(d.gather) && d.gather >= 0 && d.gather <= 1;
}

try {
  {
    const { context, page, errors } = await openPage({ viewport: { width: 1440, height: 900 } });
    for (let index = 0; index < 8; index += 1) { await page.locator('#zoom-in').click(); await page.waitForTimeout(100); }
    await page.waitForTimeout(600);
    const glyph = await diag(page);
    check(glyph.zoom.mode === 'glyph' && glyph.signatureLodCounts[3] > 0, '连续放大应到达可读微观层', glyph.zoom);
    await page.screenshot({ path: path.join(output, 'desktop-max-glyph.png'), scale: 'css' });
    for (let index = 0; index < 9; index += 1) { await page.locator('#zoom-out').click(); await page.waitForTimeout(80); }
    await page.waitForTimeout(600);
    const overview = await diag(page);
    check(overview.zoom.mode === 'overview', '连续缩小应回到全景', overview.zoom);
    await page.locator('#focus-snowflake').click(); await page.waitForTimeout(900);
    const focused = await diag(page);
    check(focused.zoom.mode === 'flake' && focused.signatureLodCounts[3] > 0, 'F 按钮应真正聚焦签名雪', focused.zoom);
    await page.locator('#zoom-reset').click(); await page.waitForTimeout(700);
    const reset = await diag(page);
    check(reset.zoom.mode === 'tree', '聚焦后应可重置回完整树', reset.zoom);
    await page.locator('#zoom-in').click(); await page.locator('#pause-toggle').click();
    const pausedA = await diag(page); await page.waitForTimeout(400); const pausedB = await diag(page);
    check(pausedA.paused && !pausedA.animationActive && pausedA.time === pausedB.time && pausedA.camera.distance === pausedB.camera.distance, '转场中暂停应冻结时间和镜头', { pausedA: pausedA.camera, pausedB: pausedB.camera });
    await page.locator('#pause-toggle').click(); await page.locator('#zoom-reset').click(); await page.waitForTimeout(650);
    const resumed = await diag(page);
    check(!resumed.paused && resumed.animationActive && resumed.zoom.mode === 'tree', '暂停后继续和重置应有效', resumed.zoom);
    check(errors.length === 0, '桌面跨尺度操作无控制台错误', errors);
    report.scenarios.desktopTraversal = { glyph, overview, focused, reset, pausedA, pausedB, resumed, errors };
    await context.close();
  }

  {
    const { context, page, errors } = await openPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, '?zoom=detail&freeze=1');
    const detail = await diag(page);
    check(detail.activeMicroParticles > 0, '手机树冠近景必须实际激活子微粒', detail.activeMicroParticles);
    await page.screenshot({ path: path.join(output, 'mobile-390-tree-detail.png'), scale: 'css' });
    await page.goto(`${baseURL}/?zoom=threshold&freeze=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__AURORA_READY__, null, { timeout: 30000 });
    const threshold = await diag(page);
    check(threshold.signatureLodCounts[2] + threshold.signatureLodCounts[3] > 0, '手机 LOD 阈值必须保留真实晶体细节', threshold.signatureLodCounts);
    await page.screenshot({ path: path.join(output, 'mobile-390-lod-threshold.png'), scale: 'css' });
    await page.goto(`${baseURL}/?zoom=detail&freeze=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__AURORA_READY__, null, { timeout: 30000 });
    await page.setViewportSize({ width: 360, height: 800 }); await page.waitForTimeout(400);
    const narrow = await diag(page);
    await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(400);
    const landscape = await diag(page);
    for (const [label, d] of [['narrow', narrow], ['landscape', landscape]]) {
      const textInside = await page.locator('#identity-lockup').evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight;
      });
      check(textInside, `手机尺寸变化后锁版完整：${label}`, d.viewport);
    }
    check(errors.length === 0, '手机细分与旋转无控制台错误', errors);
    report.scenarios.mobileDetailAndResize = { detail, threshold, narrow, landscape, errors };
    await context.close();
  }

  {
    const { context, page, errors } = await openPage({ viewport: { width: 1440, height: 900 } });
    let seed = 0x58f31a2b;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const actions = [];
    for (let index = 0; index < 56; index += 1) {
      const action = Math.floor(random() * 7);
      actions.push(action);
      if (action === 0) await page.locator('#zoom-in').click();
      if (action === 1) await page.locator('#zoom-out').click();
      if (action === 2) await page.locator('#focus-snowflake').click();
      if (action === 3) await page.locator('#zoom-reset').click();
      if (action === 4) await page.locator('#pause-toggle').click();
      if (action === 5) await page.mouse.wheel(0, (random() - 0.5) * 900);
      if (action === 6) { await page.mouse.move(500 + random() * 300, 250 + random() * 250); await page.mouse.down(); await page.mouse.move(450 + random() * 400, 220 + random() * 300, { steps: 3 }); await page.mouse.up(); }
      await page.waitForTimeout(45);
      const current = await diag(page);
      check(assertFinite(current) && !current.failed, `随机操作 ${index} 后状态保持有限且可渲染`, { action, zoom: current.zoom, camera: current.camera });
    }
    let final = await diag(page);
    if (final.paused) { await page.locator('#pause-toggle').click(); final = await diag(page); }
    await page.locator('#zoom-reset').click(); await page.waitForTimeout(800);
    final = await diag(page);
    check(final.zoom.mode === 'tree' && !final.paused && final.animationActive, '随机混合操作后可恢复默认视角和播放', final.zoom);
    check(errors.length === 0, '随机混合操作无控制台错误', errors);
    report.scenarios.deterministicMixedInput = { seed: '0x58f31a2b', actions, final, errors };
    await context.close();
  }
} catch (error) {
  report.fatalError = error.stack || error.message;
  report.failures.push({ label: '独立审核脚本异常', details: report.fatalError });
} finally {
  report.summary = { passed: report.failures.length === 0 && !report.fatalError, assertionFailures: report.failures.length, scenarioCount: Object.keys(report.scenarios).length };
  await writeFile(path.join(output, 'verification.json'), JSON.stringify(report, null, 2));
  await browser.close();
}
console.log(JSON.stringify({ summary: report.summary, failures: report.failures }, null, 2));
if (report.failures.length || report.fatalError) process.exitCode = 1;
