import { chromium } from 'playwright';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'artifacts', 'reviews', 'phase-3');
const sequences = path.join(output, 'sequences');
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173';
const origin = new URL(baseURL).origin;
const phase2 = path.join(root, 'artifacts', 'reviews', 'phase-2');
await mkdir(sequences, { recursive: true });

const report = {
  phase: 3,
  timestamp: new Date().toISOString(),
  baseURL,
  methodology: 'Chrome / Apple M3 Pro；rAF 为整帧调度代理，不是独立 GPU 耗时。移动均为桌面浏览器模拟。连续证据为真实 JPEG 固定帧，不是视频。',
  scenarios: {}, failures: [], expectedFailures: {}, ab: {}, replay: {},
};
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
function finiteState(diag) {
  const values = [...diag.camera.position, diag.camera.distance, diag.zoom.zoom, diag.zoom.zoomTarget, diag.zoom.focusWeight, diag.nameGather];
  if (diag.focusBounds) values.push(diag.focusBounds.left, diag.focusBounds.top, diag.focusBounds.width, diag.focusBounds.height, diag.focusBounds.centerX, diag.focusBounds.centerY);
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
const diag = (page) => page.evaluate(() => window.__AURORA__.getDiagnostics());
async function measure(page, milliseconds = 1050) {
  await page.evaluate(() => window.__AURORA__.resetPerformance());
  await page.waitForTimeout(milliseconds);
  return diag(page);
}
async function capture(page, name) {
  await page.screenshot({ path: path.join(output, name), scale: 'css' });
}
async function frame(page, directory, state) {
  const name = `frame-${String(state.value).padStart(4, '0')}.jpg`;
  await page.screenshot({ path: path.join(directory, name), type: 'jpeg', quality: 82, scale: 'css' });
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
      return { className: element.className, inside: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1, rect: [r.left, r.top, r.width, r.height] };
    });
    const buttons = [...document.querySelectorAll('.controls button')].map((button) => {
      const r = button.getBoundingClientRect();
      const inset = 0;
      const heat = { left: r.left - inset, right: r.right + inset, top: r.top - inset, bottom: r.bottom + inset };
      const points = [[heat.left + 1, r.top + r.height / 2], [heat.right - 1, r.top + r.height / 2], [r.left + r.width / 2, heat.top + 1], [r.left + r.width / 2, heat.bottom - 1]];
      return {
        id: button.id, visual: [r.width, r.height], heat: [heat.right - heat.left, heat.bottom - heat.top], heatBounds: heat,
        inside: heat.left >= 0 && heat.right <= innerWidth && heat.top >= 0 && heat.bottom <= innerHeight,
        hitPointsPass: points.every(([x, y]) => document.elementFromPoint(x, y) === button),
      };
    });
    for (let index = 0; index < buttons.length - 1; index += 1) buttons[index].overlapNext = buttons[index].heatBounds.bottom > buttons[index + 1].heatBounds.top;
    return {
      opacity: Number(getComputedStyle(lockup).opacity), items, buttons,
      accessibleName: lockup.querySelector('.sr-only')?.textContent,
      viewport: [innerWidth, innerHeight],
      metaViewport: document.querySelector('meta[name="viewport"]').content,
    };
  });
}
function checkFraming(diagValue, scenario, mode, mobile) {
  const b = diagValue.focusBounds;
  check(Boolean(b), '聚焦包围盒存在', scenario);
  if (!b) return;
  const widthFraction = b.width / b.viewportWidth;
  const heightFraction = b.height / b.viewportHeight;
  const fraction = mobile ? widthFraction : heightFraction;
  const ranges = mobile ? { flake: [0.70, 0.82], glyph: [0.82, 0.90], max: [0.86, 0.94] } : { flake: [0.38, 0.52], glyph: [0.55, 0.70], max: [0.62, 0.74] };
  if (ranges[mode]) check(fraction >= ranges[mode][0] && fraction <= ranges[mode][1], `${mode} 实际投影占比在目标范围`, scenario, { fraction, widthFraction, heightFraction });
  check(Math.abs(b.centerX - b.viewportWidth / 2) < 2 && Math.abs(b.centerY - b.viewportHeight / 2) < 2, '聚焦主体回到稳定视觉中心', scenario, b);
  check(b.left >= -1 && b.top >= -1 && b.right <= b.viewportWidth + 1 && b.bottom <= b.viewportHeight + 1, '完整晶体未裁切', scenario, b);
}
async function runState({ name, zoom, mobile = false, width, height, mode, lockup = true }) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
  const page = await context.newPage();
  const observed = observe(page, name);
  await page.goto(`${baseURL}/?zoom=${zoom}&freeze=1`, { waitUntil: 'networkidle' });
  await ready(page, name);
  await page.waitForTimeout(350);
  const diagnostics = await measure(page);
  const layout = await layoutMetrics(page);
  await capture(page, `${name}.png`);
  check(finiteState(diagnostics), '相机/缩放/焦点/进度均为有限数值', name, diagnostics);
  const nameMinimum = diagnostics.qualityTier === 'mobile' ? 7000 : 9000;
  check(diagnostics.nameStable && diagnostics.nameParticles >= nameMinimum, '高分辨率 XSY 聚字稳定且符合设备档位', name, diagnostics.nameParticles);
  check(diagnostics.performance.samples > 15 && diagnostics.performance.frameMsP50 > 0, '原始帧分布有效', name, diagnostics.performance);
  check(diagnostics.drawCalls > 0 && diagnostics.resources.textures > 0, '存在真实绘制与纹理资源', name, diagnostics);
  if (mode === 'tree-detail') {
    check(diagnostics.activeMicroParticles > 0 && diagnostics.effectiveMicroParticles > 0, '近景容量与有效子微粒均激活', name, { active: diagnostics.activeMicroParticles, effective: diagnostics.effectiveMicroParticles });
    check(diagnostics.effectiveMicroParticles <= diagnostics.activeMicroParticles + 0.01, '有效细粒不超过容量计数', name);
  }
  if (mode === 'threshold') check(diagnostics.signatureLodCounts[2] + diagnostics.signatureLodCounts[3] > 0 && layout.opacity < 0.01, '手机 LOD 阈值保留晶体细节并退出锁版', name, diagnostics.signatureLodCounts);
  if (['flake', 'glyph', 'max'].includes(mode)) {
    check(diagnostics.signatureLodCounts[3] > 0, '签名雪实际进入高清字形层', name, diagnostics.signatureLodCounts);
    checkFraming(diagnostics, name, mode, mobile);
    check(layout.opacity < 0.01, '特写锁版完全退出', name, layout.opacity);
  }
  if (mode === 'max') check(diagnostics.zoom.zoom === 1 && diagnostics.zoom.zoomTarget === 1, '到达真实最大倍率', name, diagnostics.zoom);
  if (lockup) {
    check(layout.accessibleName === 'For XSY' && layout.opacity > 0.98, 'For XSY 与锁版可见', name, layout);
    check(layout.items.every((item) => item.inside), '锁版文字无裁切', name, layout.items);
    check(!/user-scalable\s*=\s*no|maximum-scale\s*=\s*1/.test(layout.metaViewport), '未禁用页面缩放', name);
  }
  check(layout.buttons.every((button) => button.inside && button.hitPointsPass && !button.overlapNext), '42–45px 透明热区有效且相邻不重叠', name, layout.buttons);
  checkObserved(observed, name);
  report.scenarios[name] = { diagnostics, layout, observed };
  await context.close();
}
async function imageData(page, file, roi) {
  const data = await readFile(file);
  return page.evaluate(async ({ base64, roi }) => {
    const image = new Image(); image.src = `data:image/png;base64,${base64}`; await image.decode();
    const area = roi || { x: 0, y: 0, width: image.width, height: image.height };
    const canvas = document.createElement('canvas'); canvas.width = area.width; canvas.height = area.height;
    const context = canvas.getContext('2d'); context.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, area.width, area.height);
    return { data: [...context.getImageData(0, 0, area.width, area.height).data], width: area.width, height: area.height };
  }, { base64: data.toString('base64'), roi });
}
function imageMetrics(data) {
  const values = [];
  for (let index = 0; index < data.data.length; index += 4) values.push(0.2126 * data.data[index] + 0.7152 * data.data[index + 1] + 0.0722 * data.data[index + 2]);
  values.sort((a, b) => a - b);
  return {
    mean: values.reduce((sum, value) => sum + value, 0) / values.length,
    p95: values[Math.floor(values.length * 0.95)],
    brightRatio: values.filter((value) => value > 110).length / values.length,
    nearWhiteRatio: values.filter((value) => value > 245).length / values.length,
  };
}
async function composeAB(before, after, name, roi = null) {
  const page = await browser.newPage();
  const beforeData = await readFile(before);
  const afterData = await readFile(after);
  const result = await page.evaluate(async ({ before64, after64, roi }) => {
    const load = async (base64) => { const image = new Image(); image.src = `data:image/png;base64,${base64}`; await image.decode(); return image; };
    const a = await load(before64), b = await load(after64);
    const source = roi || { x: 0, y: 0, width: a.width, height: a.height };
    const panelWidth = 720, panelHeight = Math.round(source.height * panelWidth / source.width);
    const canvas = document.createElement('canvas'); canvas.width = 1440; canvas.height = panelHeight + 34;
    const context = canvas.getContext('2d'); context.fillStyle = '#02060e'; context.fillRect(0, 0, canvas.width, canvas.height);
    context.font = '12px Inter, sans-serif'; context.fillStyle = '#a8bcc5'; context.fillText('PHASE 2', 18, 22); context.fillText('PHASE 3', 738, 22);
    context.drawImage(a, source.x, source.y, source.width, source.height, 0, 34, panelWidth, panelHeight);
    context.drawImage(b, source.x, source.y, source.width, source.height, panelWidth, 34, panelWidth, panelHeight);
    return canvas.toDataURL('image/png').split(',')[1];
  }, { before64: beforeData.toString('base64'), after64: afterData.toString('base64'), roi });
  await writeFile(path.join(output, name), Buffer.from(result, 'base64'));
  const beforeMetrics = imageMetrics(await imageData(page, before, roi));
  const afterMetrics = imageMetrics(await imageData(page, after, roi));
  check(afterMetrics.mean > 1 && afterMetrics.nearWhiteRatio < 0.02, 'A/B 后图非空且未白化', name, afterMetrics);
  await page.close();
  report.ab[name] = { before: path.relative(root, before), after: path.relative(root, after), roi, beforeMetrics, afterMetrics };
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
  return { totalBytes: files.reduce((sum, file) => sum + file.bytes, 0), totalGzipBytes: files.reduce((sum, file) => sum + file.gzipBytes, 0), fileCount: files.length, files };
}

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
try {
  const desktopStates = [
    ['desktop-overview', 'overview', 'overview', true], ['desktop-tree', 'tree', 'tree', true],
    ['desktop-tree-detail', 'detail', 'tree-detail', false], ['desktop-flake', 'flake', 'flake', false],
    ['desktop-glyph', 'glyph', 'glyph', false], ['desktop-max-glyph', 'max', 'max', false],
    ['desktop-xsy', 'tree', 'tree', true],
  ];
  for (const [name, zoom, mode, lockup] of desktopStates) await runState({ name, zoom, mode, lockup, width: 1440, height: 900 });

  for (const width of [390, 360]) {
    const height = width === 390 ? 844 : 800;
    const states = [
      ['overview', 'overview', true], ['tree', 'tree', true], ['tree-detail', 'detail', false], ['lod-threshold', 'threshold', false],
      ['flake', 'flake', false], ['glyph', 'glyph', false], ['max-glyph', 'max', false], ['xsy', 'tree', true],
    ];
    for (const [suffix, zoom, lockup] of states) {
      const mode = suffix === 'lod-threshold' ? 'threshold' : suffix === 'xsy' ? 'tree' : suffix === 'max-glyph' ? 'max' : suffix === 'tree-detail' ? 'tree-detail' : suffix;
      await runState({ name: `mobile-${width}-${suffix}`, zoom, mode, lockup, mobile: true, width, height });
    }
  }

  const shortContext = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const shortPage = await shortContext.newPage(); const shortObserved = observe(shortPage, 'mobile-landscape');
  await shortPage.goto(`${baseURL}/?zoom=tree&freeze=1`, { waitUntil: 'networkidle' }); await ready(shortPage, 'mobile-landscape');
  const shortDiag = await measure(shortPage); const shortLayout = await layoutMetrics(shortPage); await capture(shortPage, 'mobile-landscape-844x390.png');
  check(finiteState(shortDiag) && shortLayout.buttons.every((button) => button.inside && !button.overlapNext), '横屏控制热区与状态完整', 'mobile-landscape', shortLayout.buttons);
  checkObserved(shortObserved, 'mobile-landscape'); report.scenarios['mobile-landscape'] = { diagnostics: shortDiag, layout: shortLayout, observed: shortObserved }; await shortContext.close();

  const buttonContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const buttonPage = await buttonContext.newPage(); const buttonObserved = observe(buttonPage, 'keyboard-native-buttons');
  await buttonPage.goto(`${baseURL}/?state=tree&freeze=1`, { waitUntil: 'networkidle' }); await ready(buttonPage, 'keyboard-native-buttons');
  await buttonPage.locator('#zoom-in').focus(); await buttonPage.keyboard.press('Space'); await buttonPage.waitForTimeout(300);
  const spaceDiag = await diag(buttonPage);
  await buttonPage.locator('#zoom-reset').focus(); await buttonPage.keyboard.press('Enter'); await buttonPage.waitForTimeout(450); const enterDiag = await diag(buttonPage);
  check(spaceDiag.zoom.zoomTarget > 0.14 && !spaceDiag.paused, '按钮空格激活自身而非全局暂停', 'keyboard-native-buttons', spaceDiag);
  check(enterDiag.zoom.mode === 'tree' && !enterDiag.paused, '按钮 Enter 保持原生重置行为', 'keyboard-native-buttons', enterDiag);
  checkObserved(buttonObserved, 'keyboard-native-buttons'); report.scenarios['keyboard-native-buttons'] = { spaceDiag, enterDiag, observed: buttonObserved }; await buttonContext.close();

  const zoomContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const zoomPage = await zoomContext.newPage(); const zoomObserved = observe(zoomPage, 'sequence-zoom');
  const zoomDirectory = path.join(sequences, 'zoom-max-return'); await mkdir(zoomDirectory, { recursive: true }); const zoomState = { value: 0 };
  await zoomPage.goto(`${baseURL}/?state=tree&freeze=1`, { waitUntil: 'networkidle' }); await ready(zoomPage, 'sequence-zoom'); await zoomPage.evaluate(() => window.__AURORA__.resetPerformance());
  const zoomMarks = [];
  const mark = async (label) => { const d = await diag(zoomPage); zoomMarks.push({ label, frame: zoomState.value, diagnostics: d }); await capture(zoomPage, `${label}.png`); };
  await zoomPage.keyboard.press('-'); await frameWait(zoomPage, zoomDirectory, zoomState, 350); await zoomPage.keyboard.press('-'); await frameWait(zoomPage, zoomDirectory, zoomState, 550); await mark('overview');
  for (let i = 0; i < 3; i += 1) { await zoomPage.keyboard.press('='); await frameWait(zoomPage, zoomDirectory, zoomState, 350); } await mark('tree-detail');
  for (let pass = 1; pass <= 2; pass += 1) {
    const forwardSteps = pass === 1 ? 2 : 1;
    for (let step = 0; step < forwardSteps; step += 1) { await zoomPage.keyboard.press('='); await frameWait(zoomPage, zoomDirectory, zoomState, 350); }
    await frameWait(zoomPage, zoomDirectory, zoomState, 450); await mark(`lod-pass-${pass}-forward`);
    await zoomPage.keyboard.press('-'); await frameWait(zoomPage, zoomDirectory, zoomState, 450); await mark(`lod-pass-${pass}-back`);
  }
  for (let i = 0; i < 5; i += 1) { await zoomPage.keyboard.press('='); await frameWait(zoomPage, zoomDirectory, zoomState, 400); } await zoomPage.waitForTimeout(500); await mark('max-glyph');
  await zoomPage.keyboard.press('0'); await frameWait(zoomPage, zoomDirectory, zoomState, 750); await zoomPage.keyboard.press('-'); await frameWait(zoomPage, zoomDirectory, zoomState, 350); await zoomPage.keyboard.press('-'); await frameWait(zoomPage, zoomDirectory, zoomState, 550); await mark('overview-return');
  const zoomFinal = await diag(zoomPage); checkObserved(zoomObserved, 'sequence-zoom'); await zoomContext.close();
  check(zoomMarks.some((mark) => mark.diagnostics.zoom.mode === 'tree-detail') && zoomMarks.some((mark) => mark.diagnostics.zoom.zoom === 1) && zoomFinal.zoom.mode === 'overview', '连续帧覆盖树冠、最大倍率与返回全景', 'sequence-zoom', zoomMarks);
  const inputProxyPass = zoomFinal.performance.inputLatencySamples >= 10 && zoomFinal.performance.inputToRenderP95Ms > 0;
  check(inputProxyPass, '输入到有效渲染代理已记录', 'sequence-zoom', zoomFinal.performance);
  check(zoomState.value >= 65, '缩放序列帧数完整', 'sequence-zoom', zoomState.value);
  report.scenarios['sequence-zoom'] = { directory: path.relative(root, zoomDirectory), frames: zoomState.value, marks: zoomMarks, final: zoomFinal, observed: zoomObserved };

  const roi = { x: 420, y: 160, width: 600, height: 580 };
  const metricPage = await browser.newPage();
  const lodComparisons = [];
  const roundtripPairs = [
    { label: 'forward-same-scale', before: 'lod-pass-1-forward.png', after: 'lod-pass-2-forward.png' },
    { label: 'back-same-scale', before: 'lod-pass-1-back.png', after: 'lod-pass-2-back.png' },
  ];
  for (const pair of roundtripPairs) {
    const before = imageMetrics(await imageData(metricPage, path.join(output, pair.before), roi));
    const after = imageMetrics(await imageData(metricPage, path.join(output, pair.after), roi));
    const relativeMean = Math.abs(before.mean - after.mean) / Math.max(before.mean, 1);
    check(relativeMean < 0.18, 'LOD 两次往返后同尺度 ROI 亮度无突变', 'sequence-zoom', { pair: pair.label, before, after, relativeMean });
    lodComparisons.push({ pair: pair.label, before, after, relativeMean });
  }
  report.scenarios['sequence-zoom'].lodComparisons = lodComparisons; await metricPage.close();

  const nameContext = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const namePage = await nameContext.newPage(); const nameObserved = observe(namePage, 'sequence-xsy');
  const nameDirectory = path.join(sequences, 'xsy-reveal'); await mkdir(nameDirectory, { recursive: true }); const nameState = { value: 0 };
  await namePage.goto(baseURL, { waitUntil: 'networkidle' }); await ready(namePage, 'sequence-xsy'); await namePage.waitForFunction(() => window.__AURORA__.getDiagnostics().nameGather > 0.02, null, { timeout: 20000 }); await namePage.evaluate(() => window.__AURORA__.resetPerformance());
  let mid = false, stableFrames = 0, revealDiag = null;
  while (stableFrames < 10 && nameState.value < 100) {
    await frameWait(namePage, nameDirectory, nameState, 120); const current = await diag(namePage);
    if (!mid && current.nameGather >= 0.45) { await capture(namePage, 'desktop-xsy-reveal-mid.png'); revealDiag = current; mid = true; }
    stableFrames = current.nameStable ? stableFrames + 1 : 0;
  }
  await capture(namePage, 'desktop-xsy-reveal-complete.png'); const nameFinal = await measure(namePage); checkObserved(nameObserved, 'sequence-xsy'); await nameContext.close();
  check(mid && nameFinal.nameStable && nameFinal.nameGather === 1 && nameState.value >= 20, 'XSY 聚字开始、中段、完成与停留完整', 'sequence-xsy', { mid, frames: nameState.value, final: nameFinal });
  report.scenarios['sequence-xsy'] = { directory: path.relative(root, nameDirectory), frames: nameState.value, revealDiag, final: nameFinal, observed: nameObserved };

  const lifecycleContext = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const lifecyclePage = await lifecycleContext.newPage(); const lifecycleObserved = observe(lifecyclePage, 'sequence-lifecycle');
  const lifecycleDirectory = path.join(sequences, 'lifecycle-recovery'); await mkdir(lifecycleDirectory, { recursive: true }); const lifeState = { value: 0 };
  await lifecyclePage.goto(`${baseURL}/?state=tree&freeze=1`, { waitUntil: 'networkidle' }); await ready(lifecyclePage, 'sequence-lifecycle');
  await lifecyclePage.locator('#pause-toggle').click(); const lifePaused = await diag(lifecyclePage); await lifecyclePage.locator('#zoom-in').click(); await frameWait(lifecyclePage, lifecycleDirectory, lifeState, 350); const lifePausedInput = await diag(lifecyclePage);
  await lifecyclePage.locator('#zoom-reset').click(); await lifecyclePage.locator('#pause-toggle').click(); await frameWait(lifecyclePage, lifecycleDirectory, lifeState, 450); const lifeResumed = await diag(lifecyclePage);
  await lifecyclePage.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); const lifeHidden = await diag(lifecyclePage); await frame(lifecyclePage, lifecycleDirectory, lifeState);
  await lifecyclePage.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); }); await frameWait(lifecyclePage, lifecycleDirectory, lifeState, 350); const lifeVisible = await diag(lifecyclePage);
  await lifecyclePage.setViewportSize({ width: 390, height: 844 }); await frameWait(lifecyclePage, lifecycleDirectory, lifeState, 350); await lifecyclePage.setViewportSize({ width: 844, height: 390 }); await frameWait(lifecyclePage, lifecycleDirectory, lifeState, 350); await lifecyclePage.setViewportSize({ width: 1440, height: 900 }); await frameWait(lifecyclePage, lifecycleDirectory, lifeState, 350);
  await lifecyclePage.locator('#zoom-reset').click(); await frameWait(lifecyclePage, lifecycleDirectory, lifeState, 500); const lifeFinal = await diag(lifecyclePage); checkObserved(lifecycleObserved, 'sequence-lifecycle'); await lifecycleContext.close();
  check(lifePaused.paused && lifePaused.activeLoopCount === 0 && lifePausedInput.activeLoopCount === 0, '暂停中输入不启动额外 RAF', 'sequence-lifecycle');
  check(lifeResumed.activeLoopCount === 1 && lifeHidden.activeLoopCount === 0 && lifeVisible.activeLoopCount === 1, '恢复/后台/前台始终最多一个 RAF', 'sequence-lifecycle');
  check(finiteState(lifeFinal) && lifeFinal.zoom.mode === 'tree', '尺寸变化后重置恢复完整作品', 'sequence-lifecycle', lifeFinal);
  report.scenarios['sequence-lifecycle'] = { directory: path.relative(root, lifecycleDirectory), frames: lifeState.value, lifePaused, lifePausedInput, lifeResumed, lifeHidden, lifeVisible, lifeFinal, observed: lifecycleObserved };

  const recordContext = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const recordPage = await recordContext.newPage(); const recordObserved = observe(recordPage, 'desktop-record');
  await recordPage.goto(`${baseURL}/?record=1`, { waitUntil: 'networkidle' }); await ready(recordPage, 'desktop-record'); await recordPage.waitForFunction(() => window.__AURORA__.getDiagnostics().time >= 32.2 && window.__AURORA__.getDiagnostics().nameStable, null, { timeout: 50000 });
  const recordDiag = await measure(recordPage); await capture(recordPage, 'desktop-record.png'); const recordUiHidden = await recordPage.locator('.controls').evaluate((element) => getComputedStyle(element).display === 'none');
  check(recordUiHidden && recordDiag.nameStable && recordDiag.gather === 1, '录屏尾帧完整且 UI 隐藏', 'desktop-record'); checkObserved(recordObserved, 'desktop-record'); report.scenarios['desktop-record'] = { diagnostics: recordDiag, recordUiHidden, observed: recordObserved }; await recordContext.close();

  const reducedContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' }); const reducedPage = await reducedContext.newPage(); const reducedObserved = observe(reducedPage, 'mobile-390-reduced-motion');
  await reducedPage.goto(baseURL, { waitUntil: 'networkidle' }); await ready(reducedPage, 'mobile-390-reduced-motion'); const reducedA = await diag(reducedPage); await reducedPage.waitForTimeout(400); const reducedB = await diag(reducedPage); await capture(reducedPage, 'mobile-390-reduced-motion.png');
  await reducedPage.locator('#zoom-in').click(); await reducedPage.waitForTimeout(250); const reducedC = await diag(reducedPage);
  check(reducedA.nameStable && !reducedA.animationActive && reducedA.time === reducedB.time && reducedC.zoom.zoom > reducedA.zoom.zoom && reducedC.activeLoopCount === 0, '低动态完整静态作品且输入只触发按需帧', 'mobile-390-reduced-motion', { reducedA, reducedB, reducedC }); checkObserved(reducedObserved, 'mobile-390-reduced-motion'); report.scenarios['mobile-390-reduced-motion'] = { reducedA, reducedB, reducedC, observed: reducedObserved }; await reducedContext.close();

  for (const type of ['webgl', 'resource']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    if (type === 'webgl') await context.addInitScript(() => { const original = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...args) { return ['webgl', 'webgl2', 'experimental-webgl'].includes(kind) ? null : original.call(this, kind, ...args); }; });
    const page = await context.newPage(); observe(page, `${type}-failure`, true);
    if (type === 'resource') await page.route('**/assets/*.js', (route) => route.abort('failed'));
    await page.goto(baseURL, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.getElementById('fallback').hidden === false, null, { timeout: 18000 });
    await capture(page, `mobile-390-${type}-fallback.png`);
    const visible = await page.locator('#fallback').isVisible(); const text = await page.locator('.fallback-lockup').textContent();
    check(visible && text.includes('For XSY') && text.includes('Merry Christmas') && !text.includes('for you'), '失败降级保留完整锁版且无辅助落款', `${type}-failure`, text);
    report.scenarios[`${type}-failure`] = { visible, text }; await context.close();
  }

  const replayContext = await browser.newContext({ viewport: { width: 1200, height: 800 } }); const replayPage = await replayContext.newPage(); const replayObserved = observe(replayPage, 'random-replay');
  await replayPage.goto(`${baseURL}/?state=tree&freeze=1`, { waitUntil: 'networkidle' }); await ready(replayPage, 'random-replay');
  let randomState = 0x58f31a2b >>> 0; const random = () => { randomState = (1664525 * randomState + 1013904223) >>> 0; return randomState / 4294967296; };
  const actions = ['+', '-', 'f', '0', 'p', 'drag', 'wheel']; const commands = [];
  for (let index = 0; index < 56; index += 1) {
    const action = actions[Math.floor(random() * actions.length)]; commands.push(action);
    if (['+', '-', 'f', '0', 'p'].includes(action)) await replayPage.keyboard.press(action === '+' ? '=' : action);
    else if (action === 'drag') { await replayPage.mouse.move(450, 350); await replayPage.mouse.down(); await replayPage.mouse.move(450 + random() * 120, 350 + random() * 60, { steps: 3 }); await replayPage.mouse.up(); }
    else await replayPage.mouse.wheel(0, random() * 160 - 80);
    await replayPage.waitForTimeout(45);
  }
  const pausedAtEnd = (await diag(replayPage)).paused; if (pausedAtEnd) await replayPage.keyboard.press('p'); await replayPage.keyboard.press('0'); await replayPage.waitForTimeout(650); const replayFinal = await diag(replayPage); checkObserved(replayObserved, 'random-replay'); await replayContext.close();
  check(finiteState(replayFinal) && replayFinal.zoom.mode === 'tree' && !replayFinal.paused && replayFinal.activeLoopCount === 1, '固定随机序列后恢复默认视角和播放', 'random-replay', replayFinal);
  report.replay = { seed: '0x58f31a2b', path: 'fixed-LCG-v1', replayPath: commands.join(','), commands, final: replayFinal, observed: replayObserved };

  const soakContext = await browser.newContext({ viewport: { width: 1200, height: 800 } }); const soakPage = await soakContext.newPage(); const soakObserved = observe(soakPage, 'soak-5min');
  await soakPage.goto(`${baseURL}/?state=tree`, { waitUntil: 'networkidle' }); await ready(soakPage, 'soak-5min'); await soakPage.evaluate(() => window.__AURORA__.resetPerformance());
  const soakStart = Date.now(); const soakInitial = await diag(soakPage);
  for (let iteration = 0; iteration < 10; iteration += 1) {
    await soakPage.waitForTimeout(30000);
    await soakPage.keyboard.press(iteration % 2 === 0 ? 'f' : '0'); await soakPage.waitForTimeout(250); await soakPage.keyboard.press('0');
    if (iteration % 3 === 2) { await soakPage.keyboard.press('p'); await soakPage.waitForTimeout(100); await soakPage.keyboard.press('p'); }
  }
  await soakPage.keyboard.press('0'); await soakPage.waitForTimeout(400); const soakFinal = await diag(soakPage); await capture(soakPage, 'soak-5min-final.png'); checkObserved(soakObserved, 'soak-5min'); await soakContext.close();
  const durationMs = Date.now() - soakStart;
  check(durationMs >= 300000, '持续运行达到至少 5 分钟', 'soak-5min', durationMs);
  check(soakFinal.resources.geometries === soakInitial.resources.geometries && soakFinal.resources.textures === soakInitial.resources.textures, '长时聚焦/退出后 GPU 资源数量稳定', 'soak-5min', { initial: soakInitial.resources, final: soakFinal.resources });
  check(soakFinal.renderedFrameCount > soakInitial.renderedFrameCount + 1000 && soakFinal.activeLoopCount === 1 && finiteState(soakFinal), '长时运行后帧推进且仅一个 RAF', 'soak-5min', { initialFrames: soakInitial.renderedFrameCount, finalFrames: soakFinal.renderedFrameCount });
  report.scenarios['soak-5min'] = { durationMs, initial: soakInitial, final: soakFinal, observed: soakObserved };

  await composeAB(path.join(phase2, 'desktop-flake.png'), path.join(output, 'desktop-flake.png'), 'ab-flake.png');
  await composeAB(path.join(phase2, 'desktop-glyph.png'), path.join(output, 'desktop-glyph.png'), 'ab-glyph.png');
  await composeAB(path.join(phase2, 'desktop-tree-detail.png'), path.join(output, 'desktop-tree-detail.png'), 'ab-tree-detail.png');
  await composeAB(path.join(phase2, 'desktop-tree.png'), path.join(output, 'desktop-tree.png'), 'ab-ground.png', { x: 0, y: 470, width: 1440, height: 260 });
  report.build = await collectBuild();
  check(report.build.files.some((file) => file.path === 'assets/og-xsy.jpg'), '真实 OG 成品图保留在静态包', 'build');
} catch (error) {
  report.fatalError = error.stack || error.message;
  report.failures.push({ scenario: 'fatal', label: error.message });
} finally {
  report.summary = {
    passed: report.failures.length === 0 && !report.fatalError,
    assertionFailures: report.failures.length,
    scenarioCount: Object.keys(report.scenarios).length,
    screenshots: (await readdir(output)).filter((name) => name.endsWith('.png')).length,
    sequences: (await readdir(sequences, { withFileTypes: true })).filter((entry) => entry.isDirectory()).length,
  };
  await writeFile(path.join(output, 'verification.json'), JSON.stringify(report, null, 2));
  await browser.close();
}
console.log(JSON.stringify({ summary: report.summary, failures: report.failures, build: report.build && { totalBytes: report.build.totalBytes, fileCount: report.build.fileCount } }, null, 2));
if (report.failures.length || report.fatalError) process.exitCode = 1;
