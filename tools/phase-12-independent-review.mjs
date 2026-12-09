import { chromium } from 'playwright';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'artifacts', 'reviews', 'phase-12-independent');
const formal = path.join(root, 'artifacts', 'reviews', 'phase-12');
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173';
await mkdir(output, { recursive: true });
const report = {
  phase: '12-independent', timestamp: new Date().toISOString(),
  methodology: '独立生产构建后的 Chrome 针对性复检；CDP 触摸与移动视口均为桌面浏览器模拟，不是真机。未重复五分钟长测。',
  checks: [], failures: [], controls: {}, gestures: {}, evidence: {}, observed: { errors: [], external: [], requestFailures: [] },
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
const close = (a, b, epsilon = .00011) => Math.abs(a - b) <= epsilon;
function sameTarget(a, b) {
  return close(a.zoomTarget, b.zoomTarget) && close(a.yawTarget, b.yawTarget) && close(a.pitchTarget, b.pitchTarget)
    && a.anchorTarget.every((v, i) => close(v, b.anchorTarget[i])) && a.panTarget.every((v, i) => close(v, b.panTarget[i]));
}
function noGestureJump(a, b) {
  return close(a.zoomTarget, b.zoomTarget) && close(a.yawTarget, b.yawTarget) && close(a.pitchTarget, b.pitchTarget)
    && a.panTarget.every((v, i) => close(v, b.panTarget[i]));
}
function sameNarrative(a, b) {
  return a.focusIdentity.sourceFlakeId === b.focusIdentity.sourceFlakeId && a.focusIdentity.focusFlakeId === b.focusIdentity.focusFlakeId
    && a.skyStory.actorId === b.skyStory.actorId && a.skyStory.storyProgress === b.skyStory.storyProgress
    && a.skyStory.topStarInstanceCount === b.skyStory.topStarInstanceCount && a.actors.contract.count === b.actors.contract.count;
}
async function controlsAudit(page) {
  return page.locator('.controls button').evaluateAll((buttons) => buttons.map((button) => {
    const rect = button.getBoundingClientRect(); const icon = button.querySelector('.control-icon:not([style*="display: none"])');
    const icons = [...button.querySelectorAll('.control-icon')].filter((node) => getComputedStyle(node).display !== 'none');
    const plate = getComputedStyle(button, '::before');
    return { id: button.id, width: rect.width, height: rect.height, inside: rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight,
      visibleIcons: icons.length, iconLayer: icons[0] ? Number(getComputedStyle(icons[0]).zIndex) : null,
      plateLayer: Number(plate.zIndex), platePointerEvents: plate.pointerEvents, disabled: button.disabled,
      label: button.getAttribute('aria-label'), iconWidth: icon?.getBoundingClientRect().width || 0 };
  }));
}

const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--enable-unsafe-swiftshader'] });
try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const name = `${viewport.width}x${viewport.height}`;
    const context = await browser.newContext({ viewport, deviceScaleFactor: viewport.width < 900 ? 2 : 1, isMobile: viewport.width < 900, hasTouch: viewport.width < 900 });
    const page = await context.newPage(); observe(page);
    await page.goto(`${baseURL}/?state=tree&freeze=1`, { waitUntil: 'networkidle' }); await ready(page);
    const before = await diag(page); const controls = await controlsAudit(page);
    check(controls.length === 6 && controls.every((b) => b.width >= 44 && b.height >= 44 && b.inside && b.visibleIcons === 1 && b.iconLayer > b.plateLayer && b.platePointerEvents === 'none'), `${name}: 六个控件、44px 热区与图标层叠正常`, controls);
    await page.screenshot({ path: path.join(output, `controls-${name}.png`) });
    await page.locator('#focus-snowflake').click(); await page.waitForTimeout(800); const focused = await diag(page);
    const focusedLabel = await page.locator('#focus-snowflake').getAttribute('aria-label');
    check(focused.zoom.viewReturn.available && focusedLabel === '返回先前视角', `${name}: 聚焦后提供返回先前视角`, focused.zoom.viewReturn);
    await page.screenshot({ path: path.join(output, `return-${name}-focused.png`) });
    await page.locator('#focus-snowflake').click(); await page.waitForTimeout(1250); const returned = await diag(page);
    check(sameTarget(before.zoom, returned.zoom) && !returned.zoom.viewReturn.available && sameNarrative(before, returned) && sameNarrative(focused, returned), `${name}: 返回原目标且雪花、演员、顶星与故事不变`, { before: before.zoom, returned: returned.zoom });
    await page.locator('#scene').focus(); for (let i = 0; i < 9; i += 1) await page.keyboard.press('=');
    const boundary = await diag(page); const status = await page.locator('#interaction-status').textContent();
    check(boundary.zoom.zoomTarget === 1 && boundary.zoom.zoomControls.zoomInDisabled && status === '已到最近', `${name}: 最近边界、禁用态与可见提示一致`, { zoom: boundary.zoom.zoomTarget, controls: boundary.zoom.zoomControls, status });
    await page.screenshot({ path: path.join(output, `boundary-${name}.png`) });
    report.controls[name] = { controls, returned: returned.zoom, boundary: boundary.zoom.zoomControls };
    await context.close();
  }

  for (const micro of [false, true]) {
    const name = micro ? 'micro-pan' : 'macro-orbit';
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await context.newPage(); observe(page);
    await page.goto(`${baseURL}/?zoom=${micro ? 'flake' : 'tree'}&freeze=1`, { waitUntil: 'networkidle' }); await ready(page);
    const cdp = await context.newCDPSession(page);
    const send = async (type, touchPoints) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints }); await page.waitForTimeout(45); };
    await send('touchStart', [{ x: 150, y: 400, id: 1 }]);
    await send('touchStart', [{ x: 150, y: 400, id: 1 }, { x: 250, y: 400, id: 2 }]);
    await send('touchMove', [{ x: 130, y: 400, id: 1 }, { x: 270, y: 400, id: 2 }]);
    const beforeLift = (await diag(page)).zoom;
    await send('touchEnd', [{ x: 270, y: 400, id: 2 }]); const afterLift = (await diag(page)).zoom;
    check(afterLift.pointerState === 'single' && afterLift.pointerCount === 1 && noGestureJump(beforeLift, afterLift), `${name}: 双指抬指零目标跳变并重建单指基准`, { before: beforeLift, after: afterLift });
    await send('touchMove', [{ x: 160, y: 400, id: 1 }]); const moved = (await diag(page)).zoom;
    const expected = micro ? Math.hypot(...moved.panTarget.map((v, i) => v - afterLift.panTarget[i])) > .001 : Math.abs(moved.yawTarget - afterLift.yawTarget) > .1;
    check(expected && close(moved.zoomTarget, afterLift.zoomTarget), `${name}: 剩余手指按新基准继续平移或环绕`, { before: afterLift, moved });
    await send('touchStart', [{ x: 160, y: 400, id: 1 }, { x: 260, y: 400, id: 3 }]); const rejoined = (await diag(page)).zoom;
    check(rejoined.pointerState === 'pinch' && rejoined.pointerCount === 2 && noGestureJump(moved, rejoined), `${name}: 再双指重建捏合基准而无旧差分`, rejoined);
    await send('touchCancel', []); const cancelled = (await diag(page)).zoom;
    check(cancelled.pointerState === 'idle' && cancelled.pointerCount === 0, `${name}: 取消后指针状态清空`, cancelled);
    report.gestures[name] = { beforeLift, afterLift, moved, rejoined, cancelled };
    await context.close();
  }

  const forcedContext = await browser.newContext({ viewport: { width: 390, height: 844 }, forcedColors: 'active' });
  const forcedPage = await forcedContext.newPage(); observe(forcedPage);
  await forcedPage.goto(`${baseURL}/?state=tree&freeze=1`, { waitUntil: 'networkidle' }); await ready(forcedPage);
  const forced = await controlsAudit(forcedPage);
  check(forced.every((b) => b.visibleIcons === 1 && b.width >= 44 && b.height >= 44), '强制颜色：图标与热区保持', forced);
  await forcedPage.screenshot({ path: path.join(output, 'forced-colors.png') }); await forcedContext.close();

  const verification = JSON.parse(await readFile(path.join(formal, 'verification.json'), 'utf8'));
  const delivery = JSON.parse(await readFile(path.join(formal, 'delivery.json'), 'utf8'));
  check(JSON.stringify(verification.summary) === JSON.stringify(delivery.summary), '正式 verification 与 delivery 摘要同源一致', verification.summary);
  const gestureFiles = (await readdir(path.join(formal, 'gesture-trajectories'))).filter((f) => f.endsWith('.json'));
  for (const file of gestureFiles) {
    const data = JSON.parse(await readFile(path.join(formal, 'gesture-trajectories', file), 'utf8'));
    check(Object.values(data.checks).every(Boolean), `原始手势证据 ${file} 全部通过`, data.checks);
  }
  const returnFiles = (await readdir(path.join(formal, 'view-return-trajectories'))).filter((f) => f.endsWith('.json'));
  for (const file of returnFiles) {
    const data = JSON.parse(await readFile(path.join(formal, 'view-return-trajectories', file), 'utf8'));
    check(data.identityStable && data.restored && data.actualSettled, `原始返回证据 ${file} 身份、目标与实际稳定位置一致`, { identityStable: data.identityStable, restored: data.restored, actualSettled: data.actualSettled });
  }
  const sequences = {};
  for (const [name, value] of Object.entries(delivery.evidence.sequences || {})) {
    const files = (await readdir(path.join(root, value.path))).filter((f) => /^frame-\d+\.jpg$/.test(f)).sort();
    const contiguous = files.every((f, i) => f === `frame-${String(i).padStart(4, '0')}.jpg`);
    sequences[name] = { reported: value.frames, disk: files.length, contiguous };
  }
  check(Object.values(sequences).every((s) => s.reported === s.disk && s.contiguous), '六组固定帧数量与连续编号一致', sequences);
  report.evidence = { summary: verification.summary, gestureFiles: gestureFiles.length, returnFiles: returnFiles.length, sequences };
  check(report.observed.errors.length === 0, '控制台错误为 0', report.observed.errors);
  check(report.observed.external.length === 0, '意外外部请求为 0', report.observed.external);
  check(report.observed.requestFailures.length === 0, '主资源失败为 0', report.observed.requestFailures);
} finally { await browser.close(); }
report.summary = { passed: report.failures.length === 0, assertionFailures: report.failures.length, checks: report.checks.length, controlViewports: Object.keys(report.controls).length, gestureChannels: Object.keys(report.gestures).length };
await writeFile(path.join(output, 'verification.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report.summary, null, 2));
if (report.failures.length) { console.error(JSON.stringify(report.failures, null, 2)); process.exitCode = 1; }
