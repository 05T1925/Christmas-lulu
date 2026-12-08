import { chromium } from 'playwright';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const review = path.join(root, 'artifacts', 'reviews', 'phase-6');
const output = path.join(root, 'artifacts', 'reviews', 'phase-6-independent');
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173';
await mkdir(output, { recursive: true });
const report = { phase: 6, kind: 'independent-review', focusFiles: [], sequenceFiles: {}, scenarios: {}, failures: [] };
const check = (condition, label, details) => { if (!condition) report.failures.push({ label, details }); };

const verification = JSON.parse(await readFile(path.join(review, 'verification.json'), 'utf8'));
const delivery = JSON.parse(await readFile(path.join(review, 'delivery.json'), 'utf8'));
check(JSON.stringify(verification.summary) === JSON.stringify(delivery.summary), 'verification 与 delivery 摘要同源一致', { verification: verification.summary, delivery: delivery.summary });
check(delivery.subpath?.ready && delivery.subpath?.realFileCopy && delivery.subpath?.ogImageStatus === 200 && delivery.subpath?.fontStatus === 200 && delivery.subpath?.licenseStatus === 200, '真实文件子路径与字体/许可/OG 证据有效', delivery.subpath);

for (const name of (await readdir(path.join(review, 'focus-trajectories'))).filter((name) => name.endsWith('.json')).sort()) {
  const data = JSON.parse(await readFile(path.join(review, 'focus-trajectories', name), 'utf8'));
  const trace = data.trace || [];
  const actualOffscreen = trace.filter((entry) => entry.focusBounds?.fullyOffscreen).length;
  const actualIdentityFailures = trace.filter((entry) => entry.focusIdentity?.consistent !== true).length;
  const initial = trace[0]?.focusBounds;
  const initialVisible = Boolean(initial && initial.right >= 0 && initial.left <= initial.viewportWidth && initial.bottom >= 0 && initial.top <= initial.viewportHeight);
  check(trace.length > 0 && actualOffscreen === 0, `${name} 原始轨迹无完全离屏`, { samples: trace.length, actualOffscreen });
  check(actualIdentityFailures === 0, `${name} 原始轨迹身份一致`, { actualIdentityFailures });
  check(initialVisible, `${name} 初始目标可见`, initial);
  report.focusFiles.push({ name, samples: trace.length, actualOffscreen, actualIdentityFailures, initialVisible, reported: data.metrics });
}
check(report.focusFiles.length === 16, '覆盖 16 条聚焦/反向轨迹', report.focusFiles.length);

for (const [name, entry] of Object.entries(delivery.evidence.sequences)) {
  const directory = path.join(root, entry.path);
  const files = (await readdir(directory)).filter((file) => /^frame-\d+\.jpg$/.test(file)).sort();
  const contiguous = files.every((file, index) => file === `frame-${String(index).padStart(4, '0')}.jpg`);
  check(files.length === entry.frames && contiguous, `${name} 最终序列帧数与编号一致`, { reported: entry.frames, actual: files.length, contiguous });
  report.sequenceFiles[name] = { path: entry.path, reported: entry.frames, actual: files.length, contiguous };
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const diag = (page) => page.evaluate(() => window.__AURORA__.getDiagnostics());
async function ready(page) {
  await page.waitForFunction(() => window.__AURORA_READY__ || window.__AURORA_FAILED__, null, { timeout: 30000 });
  if (await page.evaluate(() => Boolean(window.__AURORA_FAILED__))) throw new Error('unexpected fallback');
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 6000 });
}
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${baseURL}/?zoom=tree&freeze=1`, { waitUntil: 'networkidle' });
  await ready(page);
  await page.locator('#reading-toggle').click();
  const panel = page.locator('#reading-panel');
  check(await panel.isVisible(), 'Aa 可打开真实阅读卡');
  const text = (await panel.textContent()).replace(/\s+/g, ' ').trim();
  check(text.includes('A WINTER LETTER') && text.includes('For XSY') && text.includes('Merry Christmas'), '阅读卡包含完整作品文字', text);
  await page.locator('#reading-pause').click();
  const paused = await diag(page);
  check(paused.paused && paused.activeLoopCount === 0, '阅读卡暂停真实停止动画', { paused: paused.paused, loops: paused.activeLoopCount });
  await page.locator('#reading-pause').click();
  const resumed = await diag(page);
  check(!resumed.paused && resumed.activeLoopCount === 1, '阅读卡继续恢复单一动画循环', { paused: resumed.paused, loops: resumed.activeLoopCount });
  await page.locator('#zoom-in').click();
  await page.locator('#reading-reset').click();
  await page.waitForTimeout(700);
  const reset = await diag(page);
  check(reset.zoom.zoomTarget === 0.14 && reset.zoom.mode === 'tree', '阅读卡重置回到默认树', reset.zoom);
  await page.screenshot({ path: path.join(output, 'desktop-reading-verified.png'), scale: 'css' });
  await page.locator('#reading-toggle').click();
  await page.locator('#scene').focus();
  const beforeOrbit = await diag(page);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(250);
  const afterOrbit = await diag(page);
  check(Math.abs(afterOrbit.zoom.yaw - beforeOrbit.zoom.yaw) > 0.001, '方向键真实改变全景环绕', { before: beforeOrbit.zoom.yaw, after: afterOrbit.zoom.yaw });
  await page.keyboard.press('f');
  await page.waitForTimeout(700);
  const beforePan = await diag(page);
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(250);
  const afterPan = await diag(page);
  check(Math.hypot(...afterPan.camera.position.map((value, index) => value - beforePan.camera.position[index])) > 0.001, '方向键真实改变近景相机位置', { before: beforePan.camera.position, after: afterPan.camera.position });
  check(errors.length === 0, '阅读卡与键盘测试无异常', errors);
  report.scenarios.readingAndKeyboard = { text, paused: paused.paused, resumed: !resumed.paused, reset: reset.zoom, orbit: [beforeOrbit.zoom.yaw, afterOrbit.zoom.yaw], panMoved: true, errors };
  await context.close();

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce', forcedColors: 'active' });
  const mobilePage = await mobile.newPage();
  await mobilePage.goto(`${baseURL}/?zoom=tree&freeze=1`, { waitUntil: 'networkidle' });
  await ready(mobilePage);
  const cdp = await mobile.newCDPSession(mobilePage);
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
  await mobilePage.waitForTimeout(250);
  const enhanced = await mobilePage.evaluate(() => {
    const panel = document.getElementById('reading-panel');
    const rect = panel.getBoundingClientRect();
    const viewport = visualViewport;
    const visible = !panel.hidden && getComputedStyle(panel).display !== 'none';
    const bounds = { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
    const view = { left: viewport.offsetLeft, top: viewport.offsetTop, right: viewport.offsetLeft + viewport.width, bottom: viewport.offsetTop + viewport.height };
    const buttons = [...panel.querySelectorAll('button')].map((button) => ({ id: button.id, visible: Boolean(button.getClientRects().length), text: button.textContent }));
    return { scale: viewport.scale, visible, bounds, view, inside: bounds.left >= view.left && bounds.top >= view.top && bounds.right <= view.right && bounds.bottom <= view.bottom, buttons, text: panel.textContent.replace(/\s+/g, ' ').trim() };
  });
  check(enhanced.scale === 2 && enhanced.visible && enhanced.inside, '200% 强制颜色阅读卡实际位于可视区域', enhanced);
  check(enhanced.buttons.every((button) => button.visible), '200% 阅读卡按钮可见', enhanced.buttons);
  await mobilePage.locator('#reading-pause').click();
  await mobilePage.locator('#reading-reset').click();
  await mobilePage.screenshot({ path: path.join(output, 'mobile-200-forced-verified.png'), scale: 'css' });
  report.scenarios.enhancedReading = enhanced;
  await mobile.close();

  const groups = [
    ['record', 'record-director', [...Array.from({ length: 16 }, (_, i) => i * 3), 47].filter((v, i, a) => a.indexOf(v) === i && v < report.sequenceFiles['desktop-record'].actual)],
    ['xsy', 'xsy-ordered-one-sweep', Array.from({ length: report.sequenceFiles['sequence-xsy'].actual }, (_, i) => i)],
    ['zoom', 'zoom-max-return', [...Array.from({ length: 16 }, (_, i) => i * 5), 76].filter((v, i, a) => a.indexOf(v) === i && v < report.sequenceFiles['sequence-zoom'].actual)],
  ];
  const sections = groups.map(([id, key, indexes]) => {
    const directory = path.join(root, report.sequenceFiles[{ record: 'desktop-record', xsy: 'sequence-xsy', zoom: 'sequence-zoom' }[id]].path);
    const relative = path.relative(output, directory).split(path.sep).join('/');
    return `<section><h2>${id}</h2><div class="grid" id="${id}">${indexes.map((index) => `<figure><img src="${relative}/frame-${String(index).padStart(4, '0')}.jpg"><figcaption>frame ${String(index).padStart(4, '0')}</figcaption></figure>`).join('')}</div></section>`;
  }).join('');
  const html = `<!doctype html><meta charset="utf-8"><style>body{background:#071019;color:#dce8ed;font:14px sans-serif;margin:24px}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}figure{margin:0}img{width:100%;display:block}figcaption{padding:5px;color:#9eb5c0}h2{font-weight:400;letter-spacing:2px}</style>${sections}`;
  await writeFile(path.join(output, 'contact-sheet.html'), html);
  const contact = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 1 });
  await contact.goto(`file://${path.join(output, 'contact-sheet.html')}`);
  await contact.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth > 0));
  for (const [id] of groups) await contact.locator(`#${id}`).screenshot({ path: path.join(output, `${id}-contact.png`) });
  await contact.close();
} finally {
  await browser.close();
  await writeFile(path.join(output, 'verification.json'), JSON.stringify(report, null, 2));
}
console.log(JSON.stringify({ failures: report.failures, focusFiles: report.focusFiles.length, sequences: report.sequenceFiles, output }, null, 2));
if (report.failures.length) process.exitCode = 1;
