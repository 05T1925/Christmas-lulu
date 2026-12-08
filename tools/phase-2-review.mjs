import { chromium } from 'playwright';
import { mkdir, writeFile, readdir, readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'artifacts', 'reviews', 'phase-2');
const sequenceDirectory = path.join(output, 'sequences');
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173';
const origin = new URL(baseURL).origin;
await mkdir(sequenceDirectory, { recursive: true });

const report = {
  phase: 2,
  timestamp: new Date().toISOString(),
  baseURL,
  methodology: '本机 Chrome / Apple M3 Pro。移动结果为桌面浏览器的视口、触屏与 DPR 模拟，不是真机。原始帧耗时保留 >250ms 样本。',
  scenarios: {},
  failures: [],
  expectedFailures: {},
};

function check(condition, label, scenario, details) {
  if (!condition) report.failures.push({ scenario, label, details });
}

function observe(page, scenario, expected = false) {
  const observed = { errors: [], external: [], failures: [] };
  page.on('pageerror', (error) => observed.errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') observed.errors.push(message.text()); });
  page.on('request', (request) => {
    const url = request.url();
    if (/^https?:/.test(url) && new URL(url).origin !== origin) observed.external.push(url);
  });
  page.on('requestfailed', (request) => observed.failures.push({ url: request.url(), error: request.failure()?.errorText }));
  if (expected) report.expectedFailures[scenario] = observed;
  return observed;
}

function checkObserved(observed, scenario) {
  check(observed.errors.length === 0, '正常场景控制台错误为 0', scenario, observed.errors);
  check(observed.external.length === 0, '运行时外部请求为 0', scenario, observed.external);
  check(observed.failures.length === 0, '主资源失败为 0', scenario, observed.failures);
}

async function ready(page, scenario) {
  await page.waitForFunction(() => window.__AURORA_READY__ || window.__AURORA_FAILED__, null, { timeout: 30000 });
  const failed = await page.evaluate(() => Boolean(window.__AURORA_FAILED__));
  check(!failed, '首帧成功且未进入异常降级', scenario);
  if (failed) throw new Error(`${scenario}: ${await page.locator('#fallback-message').textContent()}`);
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 6000 });
  await page.evaluate(() => document.fonts.ready);
}

async function diagnostics(page) {
  return page.evaluate(() => window.__AURORA__.getDiagnostics());
}

async function measure(page, milliseconds = 1700) {
  await page.evaluate(() => window.__AURORA__.resetPerformance());
  await page.waitForTimeout(milliseconds);
  return diagnostics(page);
}

async function lockupMetrics(page) {
  return page.evaluate(() => {
    const lockup = document.getElementById('identity-lockup');
    const selector = '.identity-kicker, .xsy-target, .identity-script, .identity-signature';
    const elements = [...lockup.querySelectorAll(selector)];
    const items = elements.map((element) => {
      const rect = element.getBoundingClientRect();
      return {
        className: element.className,
        left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
        inside: rect.left >= -0.5 && rect.right <= innerWidth + 0.5 && rect.top >= -0.5 && rect.bottom <= innerHeight + 0.5,
      };
    });
    const controls = [...document.querySelectorAll('.controls button')].map((button) => {
      const rect = button.getBoundingClientRect();
      return { id: button.id, width: rect.width, height: rect.height, inside: rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight };
    });
    return {
      opacity: Number(getComputedStyle(lockup).opacity),
      accessibleName: document.querySelector('#identity-lockup .sr-only')?.textContent,
      items,
      controls,
      viewport: [innerWidth, innerHeight],
      metaViewport: document.querySelector('meta[name="viewport"]').content,
    };
  });
}

async function capture(page, filename) {
  await page.screenshot({ path: path.join(output, filename), scale: 'css' });
}

async function captureSequenceFrame(page, directory, state) {
  const filename = `frame-${String(state.frame).padStart(4, '0')}.jpg`;
  await page.screenshot({ path: path.join(directory, filename), type: 'jpeg', quality: 82, scale: 'css' });
  state.frame += 1;
}

async function sequenceWait(page, directory, state, milliseconds) {
  const steps = Math.max(1, Math.ceil(milliseconds / 120));
  for (let index = 0; index < steps; index += 1) {
    await page.waitForTimeout(120);
    await captureSequenceFrame(page, directory, state);
  }
}

async function runState({ name, query, viewport, mobile = false, mode, lockup = true, dpr = 1 }) {
  const context = await browser.newContext({
    viewport, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: mobile,
  });
  const page = await context.newPage();
  const observed = observe(page, name);
  await page.goto(`${baseURL}/?${query}`, { waitUntil: 'networkidle' });
  await ready(page, name);
  await page.waitForTimeout(500);
  const diag = await measure(page);
  const text = await lockupMetrics(page);
  await capture(page, `${name}.png`);

  check(diag.state === 'tree', '固定状态为完整聚树', name, diag.state);
  check(diag.nameStable && diag.nameGather === 1, 'XSY 聚字稳定完成', name, diag.nameGather);
  check(diag.nameParticles >= 5000, '高密度 XSY 采样点数量足够', name, diag.nameParticles);
  check(diag.performance.samples > 20, '原始帧耗时样本已采集', name, diag.performance.samples);
  check(diag.performance.frameMsP50 > 0 && diag.performance.frameMsP95 > 0, 'P50/P95 帧耗时可读', name, diag.performance);
  check(diag.drawCalls > 0, '实际 WebGL Draw Call 已记录', name);
  if (mode) check(diag.zoom.mode === (mode === 'threshold' ? 'flake' : mode), `尺度为 ${mode}`, name, diag.zoom);
  if (mode === 'tree-detail') check(diag.activeMicroParticles > 0, '近景子微粒实际激活', name, diag.activeMicroParticles);
  if (mode === 'threshold') check(diag.signatureLodCounts[2] + diag.signatureLodCounts[3] > 0, 'LOD 阈值处保留可见晶体细节', name, diag.signatureLodCounts);
  if (mode === 'flake' || mode === 'glyph') {
    check(diag.signatureLodCounts[3] > 0, '签名雪进入高清字形层', name, diag.signatureLodCounts);
    check(diag.zoom.lockupDetail === 1 && text.opacity < 0.01, '特写时艺术锁版退出画面', name, text.opacity);
  }
  if (mode === 'glyph') check(diag.zoom.detailPost === 1, '微观层降低 Bloom 与颗粒', name, diag.zoom);
  if (lockup) {
    check(text.accessibleName === 'For XSY', '真实 DOM 包含 For XSY', name, text.accessibleName);
    check(text.opacity > 0.98, '最终锁版完整可见', name, text.opacity);
    check(text.items.every((item) => item.inside), '锁版无文字裁切或越界', name, text.items);
    check(!/user-scalable\s*=\s*no|maximum-scale\s*=\s*1/.test(text.metaViewport), '未禁用浏览器页面缩放', name, text.metaViewport);
  }
  check(text.controls.every((button) => button.inside && button.width >= 30 && button.height >= 30), '控制按钮在安全区内且可触达', name, text.controls);
  checkObserved(observed, name);
  report.scenarios[name] = { diagnostics: diag, text, observed };
  await context.close();
  return diag;
}

async function collectBuild() {
  const files = [];
  async function walk(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) await walk(absolute);
      else {
        const data = await readFile(absolute);
        files.push({ path: path.relative(path.join(root, 'dist'), absolute), bytes: data.length, gzipBytes: gzipSync(data).length });
      }
    }
  }
  await walk(path.join(root, 'dist'));
  return {
    totalBytes: files.reduce((sum, file) => sum + file.bytes, 0),
    totalGzipBytes: files.reduce((sum, file) => sum + file.gzipBytes, 0),
    fileCount: files.length,
    files: files.sort((a, b) => a.path.localeCompare(b.path)),
  };
}

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });

try {
  const desktop = [
    ['desktop-overview', 'zoom=overview&freeze=1', 'overview'],
    ['desktop-tree', 'zoom=tree&freeze=1', 'tree'],
    ['desktop-tree-detail', 'zoom=detail&freeze=1', 'tree-detail', false],
    ['desktop-lod-threshold', 'zoom=threshold&freeze=1', 'threshold', false],
    ['desktop-flake', 'zoom=flake&freeze=1', 'flake', false],
    ['desktop-glyph', 'zoom=glyph&freeze=1', 'glyph', false],
    ['desktop-xsy', 'state=xsy&freeze=1', 'tree'],
  ];
  for (const [name, query, mode, showLockup = true] of desktop) {
    await runState({ name, query, mode, lockup: showLockup, viewport: { width: 1440, height: 900 } });
  }

  const controlContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const controlPage = await controlContext.newPage();
  const controlObserved = observe(controlPage, 'desktop-controls');
  await controlPage.goto(`${baseURL}/?state=tree&freeze=1`, { waitUntil: 'networkidle' });
  await ready(controlPage, 'desktop-controls');
  const beforeControl = await diagnostics(controlPage);
  await controlPage.locator('#zoom-in').click();
  await controlPage.waitForTimeout(450);
  const afterPlus = await diagnostics(controlPage);
  await controlPage.locator('#zoom-out').click();
  await controlPage.waitForTimeout(350);
  await controlPage.locator('#zoom-reset').click();
  await controlPage.waitForTimeout(650);
  const afterReset = await diagnostics(controlPage);
  await controlPage.locator('#pause-toggle').click();
  const pausedA = await diagnostics(controlPage);
  await controlPage.waitForTimeout(350);
  const pausedB = await diagnostics(controlPage);
  await controlPage.locator('#pause-toggle').click();
  await controlPage.waitForTimeout(200);
  const resumed = await diagnostics(controlPage);
  check(afterPlus.zoom.zoomTarget > beforeControl.zoom.zoomTarget, '+ 按钮进入同一缩放状态', 'desktop-controls');
  check(afterReset.zoom.mode === 'tree', '重置按钮返回完整树', 'desktop-controls', afterReset.zoom);
  check(pausedA.paused && !pausedA.animationActive && pausedA.time === pausedB.time, '统一暂停停止时间与渲染', 'desktop-controls', { pausedA, pausedB });
  check(!resumed.paused && resumed.animationActive, '继续按钮恢复渲染', 'desktop-controls');
  checkObserved(controlObserved, 'desktop-controls');
  report.scenarios['desktop-controls'] = { beforeControl, afterPlus, afterReset, pausedA, pausedB, resumed, observed: controlObserved };
  await controlContext.close();

  for (const width of [390, 360]) {
    const height = width === 390 ? 844 : 800;
    const states = [
      [`mobile-${width}-overview`, 'zoom=overview&freeze=1', 'overview'],
      [`mobile-${width}-tree`, 'zoom=tree&freeze=1', 'tree'],
      [`mobile-${width}-flake`, 'zoom=flake&freeze=1', 'flake', false],
      [`mobile-${width}-glyph`, 'zoom=glyph&freeze=1', 'glyph', false],
      [`mobile-${width}-xsy`, 'state=xsy&freeze=1', 'tree'],
    ];
    for (const [name, query, mode, showLockup = true] of states) {
      await runState({ name, query, mode, lockup: showLockup, viewport: { width, height }, mobile: true, dpr: 2 });
    }
  }

  const pinchContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const pinchPage = await pinchContext.newPage();
  const pinchObserved = observe(pinchPage, 'mobile-pinch');
  await pinchPage.goto(`${baseURL}/?state=tree&freeze=1`, { waitUntil: 'networkidle' });
  await ready(pinchPage, 'mobile-pinch');
  const beforePinch = await diagnostics(pinchPage);
  const cdp = await pinchContext.newCDPSession(pinchPage);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 140, y: 390, id: 1 }, { x: 250, y: 390, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 90, y: 390, id: 1 }, { x: 300, y: 390, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await pinchPage.waitForTimeout(550);
  const afterPinch = await diagnostics(pinchPage);
  await pinchPage.locator('#zoom-reset').click();
  await pinchPage.waitForTimeout(650);
  const pinchReset = await diagnostics(pinchPage);
  check(afterPinch.zoom.zoomTarget > beforePinch.zoom.zoomTarget, '双指捏合进入同一缩放状态', 'mobile-pinch', afterPinch.zoom);
  check(afterPinch.gather === 1, '双指捏合不误触聚散', 'mobile-pinch');
  check(pinchReset.zoom.mode === 'tree', '手机重置返回完整树', 'mobile-pinch', pinchReset.zoom);
  checkObserved(pinchObserved, 'mobile-pinch');
  report.scenarios['mobile-pinch'] = { beforePinch, afterPinch, pinchReset, observed: pinchObserved };
  await pinchContext.close();

  const reducedContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const reducedPage = await reducedContext.newPage();
  const reducedObserved = observe(reducedPage, 'mobile-390-reduced-motion');
  await reducedPage.goto(baseURL, { waitUntil: 'networkidle' });
  await ready(reducedPage, 'mobile-390-reduced-motion');
  const reducedA = await diagnostics(reducedPage);
  await reducedPage.waitForTimeout(500);
  const reducedB = await diagnostics(reducedPage);
  await capture(reducedPage, 'mobile-390-reduced-motion.png');
  check(reducedA.reducedMotion && reducedA.state === 'tree' && reducedA.nameStable, '低动态直接呈现完整树与 XSY', 'mobile-390-reduced-motion', reducedA);
  check(!reducedA.animationActive && !reducedB.animationActive && reducedA.time === reducedB.time, '低动态按需渲染且时间冻结', 'mobile-390-reduced-motion', { reducedA, reducedB });
  checkObserved(reducedObserved, 'mobile-390-reduced-motion');
  report.scenarios['mobile-390-reduced-motion'] = { reducedA, reducedB, observed: reducedObserved };
  await reducedContext.close();

  const zoomContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const zoomPage = await zoomContext.newPage();
  const zoomObserved = observe(zoomPage, 'sequence-zoom');
  const zoomFramesDirectory = path.join(sequenceDirectory, 'zoom-exploration');
  await mkdir(zoomFramesDirectory, { recursive: true });
  const zoomFrameState = { frame: 0 };
  await zoomPage.goto(`${baseURL}/?state=tree&freeze=1`, { waitUntil: 'networkidle' });
  await ready(zoomPage, 'sequence-zoom');
  const zoomSequence = [];
  const recordZoom = async (label) => zoomSequence.push({ label, diagnostics: await diagnostics(zoomPage) });
  await zoomPage.keyboard.press('-'); await sequenceWait(zoomPage, zoomFramesDirectory, zoomFrameState, 350);
  await zoomPage.keyboard.press('-'); await sequenceWait(zoomPage, zoomFramesDirectory, zoomFrameState, 600); await recordZoom('overview');
  for (let index = 0; index < 3; index += 1) { await zoomPage.keyboard.press('='); await sequenceWait(zoomPage, zoomFramesDirectory, zoomFrameState, 380); }
  await recordZoom('tree-detail');
  for (let index = 0; index < 2; index += 1) { await zoomPage.keyboard.press('='); await sequenceWait(zoomPage, zoomFramesDirectory, zoomFrameState, 400); }
  await recordZoom('threshold-forward');
  await zoomPage.keyboard.press('-'); await sequenceWait(zoomPage, zoomFramesDirectory, zoomFrameState, 450); await recordZoom('threshold-back');
  await zoomPage.keyboard.press('='); await sequenceWait(zoomPage, zoomFramesDirectory, zoomFrameState, 450); await recordZoom('threshold-return');
  for (let index = 0; index < 3; index += 1) { await zoomPage.keyboard.press('='); await sequenceWait(zoomPage, zoomFramesDirectory, zoomFrameState, 420); }
  await sequenceWait(zoomPage, zoomFramesDirectory, zoomFrameState, 650); await recordZoom('glyph');
  await zoomPage.keyboard.press('0'); await sequenceWait(zoomPage, zoomFramesDirectory, zoomFrameState, 850); await recordZoom('reset');
  checkObserved(zoomObserved, 'sequence-zoom');
  await zoomContext.close();
  const zoomFrameFiles = (await readdir(zoomFramesDirectory)).filter((name) => name.endsWith('.jpg'));
  const zoomFrames = zoomFrameFiles.length;
  const zoomFramesContiguous = Array.from({ length: zoomFrameState.frame }, (_, index) => `frame-${String(index).padStart(4, '0')}.jpg`).every((name) => zoomFrameFiles.includes(name));
  const modes = zoomSequence.map((entry) => entry.diagnostics.zoom.mode);
  check(modes.includes('overview') && modes.includes('tree-detail') && modes.includes('glyph'), '帧序列覆盖全景、树冠和微观字形', 'sequence-zoom', modes);
  check(zoomSequence.at(-1).diagnostics.zoom.mode === 'tree', '帧序列末尾重置回完整场景', 'sequence-zoom');
  check(zoomFrameState.frame >= 45 && zoomFrames >= zoomFrameState.frame && zoomFramesContiguous, '缩放固定帧序列完整写入', 'sequence-zoom', { generated: zoomFrameState.frame, onDisk: zoomFrames, contiguous: zoomFramesContiguous });
  report.scenarios['sequence-zoom'] = { path: path.relative(root, zoomFramesDirectory), frames: zoomFrames, zoomSequence, observed: zoomObserved };

  const nameContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const namePage = await nameContext.newPage();
  const nameObserved = observe(namePage, 'sequence-xsy');
  const nameFramesDirectory = path.join(sequenceDirectory, 'xsy-reveal');
  await mkdir(nameFramesDirectory, { recursive: true });
  const nameFrameState = { frame: 0 };
  await namePage.goto(baseURL, { waitUntil: 'networkidle' });
  await ready(namePage, 'sequence-xsy');
  await namePage.waitForFunction(() => window.__AURORA__.getDiagnostics().nameGather > 0.02, null, { timeout: 20000 });
  await namePage.evaluate(() => window.__AURORA__.resetPerformance());
  let midCaptured = false;
  let revealPerformance = null;
  let stableFrames = 0;
  while (stableFrames < 9 && nameFrameState.frame < 100) {
    await sequenceWait(namePage, nameFramesDirectory, nameFrameState, 120);
    const current = await diagnostics(namePage);
    if (!midCaptured && current.nameGather >= 0.45) {
      await capture(namePage, 'desktop-xsy-reveal-mid.png');
      revealPerformance = current;
      midCaptured = true;
    }
    stableFrames = current.nameStable ? stableFrames + 1 : 0;
  }
  await capture(namePage, 'desktop-xsy-reveal-complete.png');
  const defaultPerformance = await measure(namePage);
  const finalName = await diagnostics(namePage);
  checkObserved(nameObserved, 'sequence-xsy');
  await nameContext.close();
  const nameFrameFiles = (await readdir(nameFramesDirectory)).filter((name) => name.endsWith('.jpg'));
  const nameFrames = nameFrameFiles.length;
  const nameFramesContiguous = Array.from({ length: nameFrameState.frame }, (_, index) => `frame-${String(index).padStart(4, '0')}.jpg`).every((name) => nameFrameFiles.includes(name));
  check(midCaptured && finalName.nameStable && finalName.nameGather === 1, '帧序列包含 XSY 从粒子到稳定名字', 'sequence-xsy', finalName.nameGather);
  check(nameFrameState.frame >= 20 && nameFrames >= nameFrameState.frame && nameFramesContiguous, 'XSY 聚字固定帧序列完整写入', 'sequence-xsy', { generated: nameFrameState.frame, onDisk: nameFrames, contiguous: nameFramesContiguous });
  report.scenarios['sequence-xsy'] = { path: path.relative(root, nameFramesDirectory), frames: nameFrames, revealPerformance, defaultPerformance, finalName, observed: nameObserved };
  report.scenarios['default-live'] = { diagnostics: defaultPerformance };
  report.scenarios['name-reveal'] = { diagnostics: revealPerformance };

  const recordContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const recordPage = await recordContext.newPage();
  const recordObserved = observe(recordPage, 'desktop-record');
  await recordPage.goto(`${baseURL}/?record=1`, { waitUntil: 'networkidle' });
  await ready(recordPage, 'desktop-record');
  await recordPage.waitForFunction(() => window.__AURORA__.getDiagnostics().time >= 32.2 && window.__AURORA__.getDiagnostics().nameStable, null, { timeout: 50000 });
  const recordBeforeClick = await diagnostics(recordPage);
  await recordPage.mouse.click(70, 100);
  await recordPage.waitForTimeout(300);
  const recordDiag = await measure(recordPage);
  await capture(recordPage, 'desktop-record.png');
  const recordUiHidden = await recordPage.locator('.controls').evaluate((element) => getComputedStyle(element).display === 'none');
  check(recordUiHidden, '录屏隐藏全部交互 UI', 'desktop-record');
  check(recordBeforeClick.gather === 1 && recordDiag.gather === 1 && recordDiag.nameStable, '录屏尾帧停留完整作品且忽略点击', 'desktop-record');
  checkObserved(recordObserved, 'desktop-record');
  report.scenarios['desktop-record'] = { diagnostics: recordDiag, recordUiHidden, observed: recordObserved };
  await recordContext.close();

  const noWebglContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await noWebglContext.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (['webgl', 'webgl2', 'experimental-webgl'].includes(type)) return null;
      return original.call(this, type, ...args);
    };
  });
  const noWebglPage = await noWebglContext.newPage();
  observe(noWebglPage, 'webgl-unavailable', true);
  await noWebglPage.goto(baseURL, { waitUntil: 'networkidle' });
  await noWebglPage.waitForFunction(() => window.__AURORA_FAILED__, null, { timeout: 10000 });
  await capture(noWebglPage, 'mobile-390-webgl-fallback.png');
  const webglFallback = await noWebglPage.locator('#fallback').isVisible();
  const webglName = await noWebglPage.locator('.fallback-lockup strong').textContent();
  check(webglFallback && webglName === 'For XSY', 'WebGL 失败保留静态作品与 For XSY', 'webgl-unavailable', { webglFallback, webglName });
  report.scenarios['webgl-unavailable'] = { webglFallback, webglName };
  await noWebglContext.close();

  const resourceContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const resourcePage = await resourceContext.newPage();
  observe(resourcePage, 'resource-failure', true);
  await resourcePage.route('**/assets/*.js', (route) => route.abort('failed'));
  await resourcePage.goto(baseURL, { waitUntil: 'networkidle' });
  await resourcePage.waitForFunction(() => document.getElementById('fallback').hidden === false, null, { timeout: 18000 });
  await capture(resourcePage, 'mobile-390-resource-fallback.png');
  const resourceFallback = await resourcePage.locator('#fallback').isVisible();
  const resourceName = await resourcePage.locator('.fallback-lockup strong').textContent();
  check(resourceFallback && resourceName === 'For XSY', '主脚本失败保留静态作品与 For XSY', 'resource-failure', { resourceFallback, resourceName });
  report.scenarios['resource-failure'] = { resourceFallback, resourceName };
  await resourceContext.close();

  report.build = await collectBuild();
  check(report.build.files.some((file) => file.path === 'assets/og-xsy.jpg'), 'OG 真实成品图已进入静态构建', 'build', report.build.files.map((file) => file.path));
} catch (error) {
  report.fatalError = error.stack || error.message;
  report.failures.push({ scenario: 'fatal', label: error.message });
} finally {
  report.summary = {
    passed: report.failures.length === 0 && !report.fatalError,
    assertionFailures: report.failures.length,
    scenarioCount: Object.keys(report.scenarios).length,
    screenshots: (await readdir(output)).filter((name) => name.endsWith('.png') && !name.startsWith('quick-')).length,
    sequences: (await readdir(sequenceDirectory, { withFileTypes: true })).filter((entry) => entry.isDirectory()).length,
  };
  await writeFile(path.join(output, 'verification.json'), JSON.stringify(report, null, 2));
  await browser.close();
}

console.log(JSON.stringify({ summary: report.summary, failures: report.failures, build: report.build && { totalBytes: report.build.totalBytes, fileCount: report.build.fileCount } }, null, 2));
if (report.failures.length || report.fatalError) process.exitCode = 1;
