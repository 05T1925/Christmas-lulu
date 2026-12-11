import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'artifacts', 'reviews', 'phase-16-independent');
const formal = path.join(root, 'artifacts', 'reviews', 'phase-16');
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173';
await mkdir(output, { recursive: true });
const report = {
  phase: '16-independent', timestamp: new Date().toISOString(),
  methodology: '独立生产构建后的 Chrome 针对性复检；分享为 API 注入，不是真实系统面板或真机。未重复五分钟长测。',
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
async function pageFor(query = '', options = {}) {
  const context = await browser.newContext({ viewport: options.viewport || { width: 1440, height: 900 }, deviceScaleFactor: options.dpr || 1, isMobile: Boolean(options.mobile), hasTouch: Boolean(options.mobile), reducedMotion: options.reducedMotion || 'no-preference' });
  const page = await context.newPage(); if (options.observe !== false) observe(page);
  await page.goto(`${baseURL}/${query ? `?${query}` : ''}`, { waitUntil: options.waitUntil || 'networkidle' }); await ready(page);
  return { context, page };
}
try {
  const normal = await pageFor();
  const normalDiag = await diag(normal.page);
  const boot = await normal.page.evaluate(() => ({ posterHidden: document.querySelector('#opening-poster').hidden, boot: window.__AURORA_BOOT__, opening: window.__AURORA__.getDiagnostics().boot.openingState }));
  check(boot.posterHidden && boot.opening.gather === 1 && boot.opening.name === 0 && boot.opening.story === 0, '正常首屏由同状态完整作品接管', boot);
  check(normalDiag.nameFont.family === 'Cinzel' && normalDiag.nameFont.weight === 450, '正常字体为 Cinzel 450', normalDiag.nameFont);
  await normal.context.close();

  const slow = await pageFor('', { observe: false, waitUntil: 'domcontentloaded' });
  await slow.page.route('**/*Cinzel*', async (route) => { await new Promise((resolve) => setTimeout(resolve, 5000)); await route.continue(); });
  await slow.page.reload({ waitUntil: 'domcontentloaded' }); await ready(slow.page);
  const slowDiag = await diag(slow.page);
  check(slowDiag.nameFont.family === 'Cinzel' && slowDiag.nameFont.weight === 450, 'Cinzel 延迟 5 秒后仍正确选择 Cinzel 450', slowDiag.nameFont);
  await slow.context.close();

  const failedFont = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const failedPage = await failedFont.newPage();
  await failedPage.route('**/*Cinzel*', (route) => route.abort());
  await failedPage.goto(`${baseURL}/`, { waitUntil: 'domcontentloaded' }); await ready(failedPage);
  const failedDiag = await diag(failedPage);
  check(failedDiag.nameFont.family === 'Inter' && failedDiag.nameFont.weight === 500, 'Cinzel 真实失败时才回退 Inter 500', failedDiag.nameFont);
  await failedFont.close();

  const reading = await pageFor('state=tree&freeze=1', { viewport: { width: 390, height: 844 }, mobile: true, dpr: 2 });
  await reading.page.locator('#reading-toggle').click();
  const recipient = await reading.page.locator('#reading-panel > strong').evaluate((el) => ({ text: el.textContent.trim(), aria: el.getAttribute('aria-label'), transform: getComputedStyle(el).textTransform }));
  check(recipient.text === 'FOR TreeTree' && recipient.aria === 'FOR TreeTree' && recipient.transform === 'none', '阅读卡昵称严格为 FOR TreeTree 且不强制大写', recipient);
  await reading.page.screenshot({ path: path.join(output, 'reading-for-treetree.png') });
  await reading.context.close();

  const share = await pageFor('state=tree&freeze=1');
  await share.page.addInitScript(() => {
    window.__sharedFile = null; window.__shareCalls = 0;
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: ({ files }) => Array.isArray(files) && files.length === 1 && files[0].type === 'image/png' });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async ({ files }) => { window.__shareCalls += 1; window.__sharedFile = files[0]; } });
  });
  await share.page.reload({ waitUntil: 'networkidle' }); await ready(share.page);
  await share.page.locator('#reading-toggle').click();
  check(await share.page.locator('#share-postcard').isVisible(), '支持文件分享时显示分享按钮');
  await share.page.locator('#share-postcard').click();
  await share.page.waitForFunction(() => window.__shareCalls === 1 && window.__sharedFile);
  const sharedHash = await share.page.evaluate(async () => {
    const bytes = await window.__sharedFile.arrayBuffer();
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((value) => value.toString(16).padStart(2, '0')).join('');
  });
  const shareStatus = await share.page.locator('#save-status').textContent();
  check(shareStatus.includes('已交给系统') && !shareStatus.includes('已发送'), '分享文案不冒称已发送', shareStatus);
  const downloadPromise = share.page.waitForEvent('download');
  await share.page.locator('#save-postcard').click();
  const download = await downloadPromise; const downloadPath = await download.path();
  const downloadHash = createHash('sha256').update(await readFile(downloadPath)).digest('hex');
  check(sharedHash === downloadHash, '同一状态下分享与下载 PNG 的 SHA-256 完全一致', { sharedHash, downloadHash });
  const shareDiag = await diag(share.page);
  check(shareDiag.postcard.shareCount === 1 && shareDiag.postcard.downloadCount === 1 && shareDiag.postcard.cacheReuseCount >= 1, '分享与下载复用同一缓存 Blob', shareDiag.postcard);
  await share.page.screenshot({ path: path.join(output, 'share-download-same-blob.png') });
  await share.context.close();

  const tour = await pageFor('', { viewport: { width: 390, height: 844 }, mobile: true, dpr: 2 });
  await tour.page.locator('#reading-toggle').click(); await tour.page.locator('#tour-toggle').click();
  let state = (await diag(tour.page)).tour;
  check(state.status === 'playing' && state.cameraAuthority === 'director' && state.chapterIndex === 0, '导览由用户主动开始且导演暂时持有镜头', state);
  check(await tour.page.locator('#reading-panel').isHidden() && await tour.page.locator('#tour-live').isVisible(), '导览收起阅读卡并显示轻量活动控件');
  await tour.page.locator('#tour-live-toggle').click();
  const paused = (await diag(tour.page)).tour; await tour.page.waitForTimeout(180);
  const pausedLater = (await diag(tour.page)).tour;
  check(paused.status === 'paused' && paused.elapsed === pausedLater.elapsed, '导览暂停冻结进度', { paused, pausedLater });
  await tour.page.locator('#focus-snowflake').click();
  const takeover = (await diag(tour.page)).tour; await tour.page.waitForTimeout(250);
  const takeoverLater = (await diag(tour.page)).tour;
  check(takeover.status === 'takeover' && takeoverLater.status === 'takeover' && takeoverLater.cameraAuthority === 'user', '聚焦立即接管且不会自动恢复', { takeover, takeoverLater });
  await tour.page.locator('#tour-live-exit').click();
  state = (await diag(tour.page)).tour;
  check(state.status === 'idle' && !state.entrySnapshotExists, '退出导览恢复用户状态并释放入口快照', state);
  await tour.page.screenshot({ path: path.join(output, 'tour-after-exit.png') });
  await tour.context.close();

  const reduced = await pageFor('', { viewport: { width: 390, height: 844 }, mobile: true, reducedMotion: 'reduce' });
  await reduced.page.locator('#reading-toggle').click(); await reduced.page.locator('#tour-toggle').click();
  await reduced.page.locator('#reading-toggle').click(); await reduced.page.locator('[data-tour-chapter="2"]').click();
  state = (await diag(reduced.page)).tour;
  check(state.reducedMotion && state.chapterIndex === 2 && state.status === 'playing', '低动态导览保留可选章节', state);
  await reduced.context.close();

  const verification = JSON.parse(await readFile(path.join(formal, 'verification.json'), 'utf8'));
  const delivery = JSON.parse(await readFile(path.join(formal, 'delivery.json'), 'utf8'));
  check(JSON.stringify(verification.summary) === JSON.stringify(delivery.summary), '正式 verification 与 delivery 摘要同源一致', verification.summary);
  check(Object.values(verification.startup).filter((value) => value?.analysis).every((value) => value.analysis.meanAbsoluteDifference === 0), '正式四种首屏海报与真实首帧差分均为 0');
  const sequences = {};
  for (const [name, value] of Object.entries(delivery.evidence.sequences || {})) {
    const files = (await readdir(path.join(root, value.path))).filter((file) => /^frame-\d+\.jpg$/.test(file)).sort();
    sequences[name] = { reported: value.frames, disk: files.length, contiguous: files.every((file, index) => file === `frame-${String(index).padStart(4, '0')}.jpg`) };
  }
  check(Object.keys(sequences).length === 8 && Object.values(sequences).every((sequence) => sequence.reported === sequence.disk && sequence.contiguous), '八组固定帧数量与连续编号一致', sequences);
  report.evidence = { summary: verification.summary, sequences };
  check(report.observed.errors.length === 0, '正常路径控制台错误为 0', report.observed.errors);
  check(report.observed.external.length === 0, '意外外部请求为 0', report.observed.external);
  check(report.observed.requestFailures.length === 0, '正常路径主资源失败为 0', report.observed.requestFailures);
} finally { await browser.close(); }
report.summary = { passed: report.failures.length === 0, assertionFailures: report.failures.length, checks: report.checks.length };
await writeFile(path.join(output, 'verification.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report.summary, null, 2));
if (report.failures.length) { console.error(JSON.stringify(report.failures, null, 2)); process.exitCode = 1; }
