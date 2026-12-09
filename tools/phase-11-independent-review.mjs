import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'artifacts', 'reviews', 'phase-11-independent');
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173';
await mkdir(output, { recursive: true });

const report = {
  phase: '11-independent',
  timestamp: new Date().toISOString(),
  methodology: '独立生产构建后的 Chrome 针对性复检；移动为视口与触摸模拟，不是真机。活动星图与安静长测分开记录。',
  checks: [], failures: [], viewports: {}, fallbacks: {},
  observed: { errors: [], external: [], requestFailures: [] },
};
function check(condition, label, details = null) {
  const row = { label, passed: Boolean(condition), details };
  report.checks.push(row);
  if (!condition) report.failures.push(row);
}
function observe(page) {
  page.on('pageerror', (error) => report.observed.errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') report.observed.errors.push(message.text()); });
  page.on('request', (request) => {
    const url = request.url();
    if (/^https?:/.test(url) && new URL(url).origin !== new URL(baseURL).origin) report.observed.external.push(url);
  });
  page.on('requestfailed', (request) => report.observed.requestFailures.push({ url: request.url(), error: request.failure()?.errorText }));
}
async function ready(page) {
  await page.waitForFunction(() => window.__AURORA_READY__ || window.__AURORA_FAILED__, null, { timeout: 30000 });
  if (await page.evaluate(() => Boolean(window.__AURORA_FAILED__))) throw new Error('页面进入异常降级');
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 6000 });
  await page.evaluate(() => document.fonts.ready);
}
const diag = (page) => page.evaluate(() => window.__AURORA__.getDiagnostics());
const lockupOpacity = (page) => page.locator('#identity-lockup').evaluate((element) => Number(getComputedStyle(element).opacity));
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--enable-unsafe-swiftshader'] });
try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const name = `${viewport.width}x${viewport.height}`;
    const context = await browser.newContext({ viewport, deviceScaleFactor: viewport.width < 900 ? 2 : 1, isMobile: viewport.width < 900, hasTouch: viewport.width < 900 });
    const page = await context.newPage(); observe(page);
    await page.goto(`${baseURL}/?zoom=overview&freeze=1&story=manual`, { waitUntil: 'networkidle' }); await ready(page);
    const trace = [];
    for (const progress of [0, .08, .5, .85, 1, .5, .08, 0]) {
      const accepted = await page.evaluate((value) => window.__AURORA__.seekStory(value), progress);
      await page.waitForTimeout(100);
      const d = await diag(page); const opacity = await lockupOpacity(page);
      trace.push({ progress, accepted, story: d.skyStory, snowfield: d.snowfield, nameGather: d.nameGather, lockupOpacity: opacity, resources: d.resources, drawCalls: d.drawCalls, actors: d.actors.contract });
      if (progress === .08) await page.screenshot({ path: path.join(output, `sky-${name}-constellation.png`) });
      if (progress === .5 && name === '390x844') await page.screenshot({ path: path.join(output, `sky-${name}-mid.png`) });
    }
    const start = trace[0], constellation = trace[1], mid = trace[2], aftermath = trace[3], final = trace[4], reverseMid = trace[5];
    check(trace.every((sample) => sample.accepted), `${name}: 所有 seekStory 被接受`);
    check(constellation.story.lineWeight > .99 && constellation.story.pointWeight > .6 && constellation.story.drawCalls === 2, `${name}: 星图活动期共享两次绘制`, constellation.story);
    check(constellation.nameGather === 0 && constellation.lockupOpacity < .01, `${name}: 星图期间原生正式标题未提前揭示`, { nameGather: constellation.nameGather, lockupOpacity: constellation.lockupOpacity });
    check(constellation.resources.geometries === 25 && constellation.drawCalls === 41, `${name}: 活动期峰值为 25 geometries / 41 总 Draw Calls`, { resources: constellation.resources, drawCalls: constellation.drawCalls });
    check(trace.every((sample) => sample.story.topStarInstanceCount === 1 && sample.story.finite && !sample.story.fullyOffscreen), `${name}: 单顶星、有限值与全程可见`);
    check(mid.nameGather === 0 && aftermath.snowfield.storyResponse === 1 && final.nameGather === 1, `${name}: 星落、余波与正式名字顺序正确`);
    check(final.story.lineWeight === 0 && final.story.pointWeight === 0 && final.story.aftermathWeight === 0, `${name}: 最终天空故事安静`);
    check(distance(mid.story.currentScreen, reverseMid.story.currentScreen) < .02, `${name}: 正反向同进度主演位置一致`);
    check(start.actors.count === 24 && start.actors.uniqueTargetCount === 24, `${name}: actorCount 配置约束后的 24 个演员与唯一目标保持`, start.actors);
    report.viewports[name] = {
      samples: trace.length,
      activePeak: { geometries: constellation.resources.geometries, textures: constellation.resources.textures, drawCalls: constellation.drawCalls },
      finalQuiet: final.story,
      titleAtConstellation: { nameGather: constellation.nameGather, lockupOpacity: constellation.lockupOpacity },
      reverseMidResidual: distance(mid.story.currentScreen, reverseMid.story.currentScreen),
      actorContract: start.actors,
    };
    await context.close();
  }

  const offContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const offPage = await offContext.newPage(); observe(offPage);
  await offPage.goto(`${baseURL}/?zoom=overview&freeze=1&sky-story=off`, { waitUntil: 'networkidle' }); await ready(offPage);
  const off = await diagPage(offPage);
  check(!off.skyStory.enabled && off.skyStory.geometryCount === 0 && off.skyStory.topStarInstanceCount === 1 && off.skyStory.aftermathWeight === 0, 'sky-story=off: 无星图几何、单顶星且余波为零', off.skyStory);
  report.fallbacks.off = off.skyStory; await offContext.close();

  const reducedContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const reducedPage = await reducedContext.newPage(); observe(reducedPage);
  await reducedPage.goto(baseURL, { waitUntil: 'networkidle' }); await ready(reducedPage);
  const reduced = await diagPage(reducedPage);
  check(reduced.skyStory.storyProgress === 1 && reduced.skyStory.topStarInstanceCount === 1 && reduced.skyStory.lineWeight === 0 && reduced.skyStory.aftermathWeight === 0 && reduced.nameGather === 1, '低动态：直接显示最终单顶星、完整名字与安静天空', reduced.skyStory);
  report.fallbacks.reducedMotion = { skyStory: reduced.skyStory, nameGather: reduced.nameGather }; await reducedContext.close();

  check(report.observed.errors.length === 0, '控制台错误为 0', report.observed.errors);
  check(report.observed.external.length === 0, '意外外部请求为 0', report.observed.external);
  check(report.observed.requestFailures.length === 0, '主资源失败为 0', report.observed.requestFailures);
} finally {
  await browser.close();
}

async function diagPage(page) { return diag(page); }
report.summary = { passed: report.failures.length === 0, assertionFailures: report.failures.length, viewportCount: Object.keys(report.viewports).length, checks: report.checks.length };
await writeFile(path.join(output, 'verification.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report.summary, null, 2));
if (report.failures.length) { console.error(JSON.stringify(report.failures, null, 2)); process.exitCode = 1; }
