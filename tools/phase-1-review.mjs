import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'artifacts', 'reviews', 'phase-1');
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173';
const quick = process.argv.includes('--quick');
await mkdir(output, { recursive: true });

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});

const report = {
  timestamp: new Date().toISOString(),
  baseURL,
  methodology: '本机 Chromium 自动化；移动结果为桌面浏览器的触屏/视口/DPR 模拟，不是真机测试。FPS 为页面 1 秒窗口的可观察值。',
  scenarios: {},
  normalErrors: [],
  externalRequests: [],
  requestFailures: [],
};

function observe(page, origin) {
  const data = { errors: [], external: [], failures: [] };
  page.on('pageerror', (error) => data.errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') data.errors.push(message.text());
  });
  page.on('request', (request) => {
    const url = request.url();
    if (/^https?:/.test(url) && new URL(url).origin !== origin) data.external.push(url);
  });
  page.on('requestfailed', (request) => data.failures.push({ url: request.url(), error: request.failure()?.errorText }));
  return data;
}

async function diagnostics(page) {
  return page.evaluate(() => window.__AURORA__?.getDiagnostics());
}

async function assertReady(page) {
  await page.waitForFunction(() => window.__AURORA_READY__ || window.__AURORA_FAILED__, { timeout: 25000 });
  const failed = await page.evaluate(() => Boolean(window.__AURORA_FAILED__));
  if (failed) throw new Error(await page.locator('#fallback-message').textContent());
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 5000 });
  await page.evaluate(() => document.fonts.ready);
}

async function measure(page, milliseconds = 5000) {
  await page.evaluate(() => window.__AURORA__.resetPerformance());
  await page.waitForTimeout(milliseconds);
  return diagnostics(page);
}

async function greetingMetrics(page) {
  return page.evaluate(() => {
    const element = document.querySelector('.greeting span');
    const rect = element.getBoundingClientRect();
    return {
      text: element.textContent,
      left: Number(rect.left.toFixed(2)),
      right: Number(rect.right.toFixed(2)),
      top: Number(rect.top.toFixed(2)),
      bottom: Number(rect.bottom.toFixed(2)),
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      fullyInside: rect.left >= 0 && rect.right <= window.innerWidth && rect.top >= 0 && rect.bottom <= window.innerHeight,
      font: getComputedStyle(element).fontFamily,
    };
  });
}

async function runMainScenario(name, options) {
  const context = await browser.newContext({
    viewport: options.viewport,
    deviceScaleFactor: options.deviceScaleFactor,
    isMobile: options.mobile,
    hasTouch: options.mobile,
  });
  const page = await context.newPage();
  const observed = observe(page, new URL(baseURL).origin);
  await page.goto(baseURL, { waitUntil: 'networkidle' });
  await assertReady(page);
  await page.waitForFunction(() => window.__AURORA__.getDiagnostics().gather > 0.995, { timeout: 25000 });
  const tree = await measure(page);
  const treeGreeting = await greetingMetrics(page);
  await page.screenshot({ path: path.join(output, `${name}-tree.png`), scale: 'css' });

  if (options.mobile) await page.touchscreen.tap(44, 120);
  else await page.mouse.click(44, 120);
  await page.waitForFunction(() => window.__AURORA__.getDiagnostics().gather < 0.005, { timeout: 20000 });
  const scatter = await measure(page, 4000);
  const scatterGreeting = await greetingMetrics(page);
  await page.screenshot({ path: path.join(output, `${name}-scatter.png`), scale: 'css' });

  let pinch = null;
  if (options.mobile) {
    const beforePinch = await diagnostics(page);
    const session = await context.newCDPSession(page);
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: 135, y: 400, id: 1 }, { x: 255, y: 400, id: 2 }],
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: 90, y: 400, id: 1 }, { x: 300, y: 400, id: 2 }],
    });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(450);
    const afterPinch = await diagnostics(page);
    pinch = {
      simulatedTouch: true,
      before: beforePinch.camera,
      after: afterPinch.camera,
      distanceChanged: Math.abs(afterPinch.camera.distance - beforePinch.camera.distance) > 0.05,
      didNotToggle: afterPinch.gather === 0,
    };
  }

  report.scenarios[name] = {
    simulation: options.mobile ? '移动视口与触屏模拟，非真机' : '桌面浏览器',
    tree,
    scatter,
    greeting: { tree: treeGreeting, scatter: scatterGreeting },
    interaction: options.mobile ? '真实 touchscreen.tap 触发聚树→散开' : '真实 mouse.click 触发聚树→散开',
    pinch,
    consoleErrors: observed.errors,
    externalRequests: observed.external,
    requestFailures: observed.failures,
  };
  report.normalErrors.push(...observed.errors.map((message) => ({ scenario: name, message })));
  report.externalRequests.push(...observed.external.map((url) => ({ scenario: name, url })));
  report.requestFailures.push(...observed.failures.map((failure) => ({ scenario: name, ...failure })));
  await context.close();
}

try {
  await runMainScenario('desktop', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, mobile: false });
  if (!quick) {
    await runMainScenario('mobile', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, mobile: true });

    const recordContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const recordPage = await recordContext.newPage();
    const recordObserved = observe(recordPage, new URL(baseURL).origin);
    await recordPage.goto(`${baseURL}/?record=1`, { waitUntil: 'networkidle' });
    await assertReady(recordPage);
    await recordPage.waitForFunction(() => window.__AURORA__.getDiagnostics().time >= 7.2, { timeout: 20000 });
    const beforeClick = await diagnostics(recordPage);
    await recordPage.mouse.click(60, 100);
    await recordPage.waitForTimeout(350);
    const afterClick = await diagnostics(recordPage);
    const recordUiHidden = await recordPage.evaluate(() => {
      const hint = getComputedStyle(document.querySelector('.hint')).display === 'none';
      const loading = getComputedStyle(document.getElementById('loading')).display === 'none';
      return hint && loading && document.body.classList.contains('is-record');
    });
    await recordPage.screenshot({ path: path.join(output, 'record-frame.png'), scale: 'css' });
    await recordPage.waitForFunction(() => window.__AURORA__.getDiagnostics().gather < 0.005, null, { timeout: 25000 });
    const recordScatter = await diagnostics(recordPage);
    await recordPage.waitForFunction(() => window.__AURORA__.getDiagnostics().gather > 0.995, null, { timeout: 25000 });
    const recordRegather = await diagnostics(recordPage);
    report.scenarios.record = {
      diagnostics: afterClick,
      representativeTime: beforeClick.time,
      recordUiHidden,
      clickIgnored: beforeClick.gather === 1 && afterClick.gather === 1,
      cycleObserved: {
        treeAt: beforeClick.time,
        scatterAt: recordScatter.time,
        regatherAt: recordRegather.time,
        pass: recordScatter.state === 'scatter' && recordRegather.state === 'tree',
      },
      consoleErrors: recordObserved.errors,
      externalRequests: recordObserved.external,
      requestFailures: recordObserved.failures,
    };
    report.normalErrors.push(...recordObserved.errors.map((message) => ({ scenario: 'record', message })));
    report.externalRequests.push(...recordObserved.external.map((url) => ({ scenario: 'record', url })));
    await recordContext.close();

    const controlsContext = await browser.newContext({ viewport: { width: 1100, height: 760 } });
    const controlsPage = await controlsContext.newPage();
    const controlsObserved = observe(controlsPage, new URL(baseURL).origin);
    await controlsPage.goto(`${baseURL}/?state=tree`, { waitUntil: 'networkidle' });
    await assertReady(controlsPage);
    const beforeDrag = await diagnostics(controlsPage);
    await controlsPage.mouse.move(480, 360);
    await controlsPage.mouse.down();
    await controlsPage.mouse.move(710, 405, { steps: 14 });
    await controlsPage.mouse.up();
    await controlsPage.waitForTimeout(500);
    const afterDrag = await diagnostics(controlsPage);
    await controlsPage.mouse.wheel(0, -360);
    await controlsPage.waitForTimeout(500);
    const afterWheel = await diagnostics(controlsPage);
    const dragged = Math.abs(afterDrag.camera.position[0] - beforeDrag.camera.position[0]) > 0.1;
    const zoomed = Math.abs(afterWheel.camera.distance - afterDrag.camera.distance) > 0.05;
    report.scenarios.controls = {
      beforeDrag: beforeDrag.camera,
      afterDrag: afterDrag.camera,
      afterWheel: afterWheel.camera,
      dragged,
      zoomed,
      dragDidNotToggle: afterDrag.gather === 1,
      pass: dragged && zoomed && afterDrag.gather === 1,
      consoleErrors: controlsObserved.errors,
    };
    report.normalErrors.push(...controlsObserved.errors.map((message) => ({ scenario: 'controls', message })));
    await controlsContext.close();

    const reducedContext = await browser.newContext({
      viewport: { width: 390, height: 844 }, deviceScaleFactor: 2,
      isMobile: true, hasTouch: true, reducedMotion: 'reduce',
    });
    const reducedPage = await reducedContext.newPage();
    await reducedPage.goto(baseURL, { waitUntil: 'networkidle' });
    await assertReady(reducedPage);
    const reducedA = await diagnostics(reducedPage);
    await reducedPage.waitForTimeout(500);
    const reducedB = await diagnostics(reducedPage);
    await reducedPage.screenshot({ path: path.join(output, 'reduced-motion.png'), scale: 'css' });
    report.scenarios.reducedMotion = {
      before: reducedA,
      after: reducedB,
      frozen: reducedA.time === reducedB.time && reducedA.gather === 1 && reducedB.gather === 1,
    };
    await reducedContext.close();

    const lifecycleContext = await browser.newContext({ viewport: { width: 900, height: 700 } });
    const lifecyclePage = await lifecycleContext.newPage();
    await lifecyclePage.goto(baseURL, { waitUntil: 'networkidle' });
    await assertReady(lifecyclePage);
    await lifecyclePage.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const paused = await diagnostics(lifecyclePage);
    await lifecyclePage.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await lifecyclePage.waitForTimeout(200);
    const resumed = await diagnostics(lifecyclePage);
    report.scenarios.visibility = { simulated: true, paused, resumed, pass: !paused.animationActive && resumed.animationActive };
    await lifecycleContext.close();

    const noWebglContext = await browser.newContext({ viewport: { width: 900, height: 700 } });
    await noWebglContext.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null;
        return original.call(this, type, ...args);
      };
    });
    const noWebglPage = await noWebglContext.newPage();
    await noWebglPage.goto(baseURL, { waitUntil: 'networkidle' });
    await noWebglPage.waitForFunction(() => window.__AURORA_FAILED__, { timeout: 10000 });
    const noWebglVisible = await noWebglPage.locator('#fallback').isVisible();
    await noWebglPage.screenshot({ path: path.join(output, 'fallback-webgl.png'), scale: 'css' });
    report.scenarios.noWebgl = { simulated: true, fallbackVisible: noWebglVisible, message: await noWebglPage.locator('#fallback-message').textContent() };
    await noWebglContext.close();

    const resourceContext = await browser.newContext({ viewport: { width: 900, height: 700 } });
    const resourcePage = await resourceContext.newPage();
    await resourcePage.route('**/assets/*.js', (route) => route.abort('failed'));
    await resourcePage.goto(baseURL, { waitUntil: 'networkidle' });
    await resourcePage.waitForFunction(() => document.getElementById('fallback').hidden === false, { timeout: 18000 });
    await resourcePage.screenshot({ path: path.join(output, 'fallback-resource.png'), scale: 'css' });
    report.scenarios.resourceFailure = {
      simulated: true,
      fallbackVisible: await resourcePage.locator('#fallback').isVisible(),
      message: await resourcePage.locator('#fallback-message').textContent(),
    };
    await resourceContext.close();
  }
} catch (error) {
  report.fatalError = error.stack || error.message;
  process.exitCode = 1;
} finally {
  await writeFile(path.join(output, quick ? 'quick-report.json' : 'verification.json'), JSON.stringify(report, null, 2));
  await browser.close();
}

console.log(JSON.stringify({ quick, fatalError: report.fatalError, scenarios: Object.keys(report.scenarios), normalErrors: report.normalErrors.length, externalRequests: report.externalRequests.length }, null, 2));
