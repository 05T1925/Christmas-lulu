import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'artifacts', 'reviews', 'phase-10-independent');
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173';
await mkdir(output, { recursive: true });

const report = {
  phase: '10-independent',
  timestamp: new Date().toISOString(),
  methodology: '独立生产构建后的 Chrome 浏览器针对性复检；移动为视口与触摸模拟，不是真机。',
  checks: [],
  failures: [],
  viewports: {},
  focusedSource: null,
  lifecycle: null,
  observed: { errors: [], external: [], requestFailures: [] },
};

function check(condition, label, details = null) {
  const row = { label, passed: Boolean(condition), details };
  report.checks.push(row);
  if (!condition) report.failures.push(row);
}
function distance(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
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

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--enable-unsafe-swiftshader'],
});

try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const name = `${viewport.width}x${viewport.height}`;
    const context = await browser.newContext({
      viewport,
      deviceScaleFactor: viewport.width < 900 ? 2 : 1,
      isMobile: viewport.width < 900,
      hasTouch: viewport.width < 900,
    });
    const page = await context.newPage();
    observe(page);
    await page.goto(`${baseURL}/?state=tree&freeze=1&name=manual`, { waitUntil: 'networkidle' });
    await ready(page);
    const trace = [];
    for (const progress of [0, 0.3, 0.5, 0.8, 1, 0.8, 0.5, 0.3, 0]) {
      const accepted = await page.evaluate((value) => window.__AURORA__.seekName(value), progress);
      await page.waitForTimeout(80);
      const d = await diag(page);
      trace.push({ progress, accepted, actors: d.actors.actors, contract: d.actors.contract, drawCalls: d.drawCalls });
    }
    const firstById = new Map(trace[0].actors.map((actor) => [actor.actorId, actor]));
    const mappingStable = trace.every((sample) => sample.actors.every((actor) => {
      const first = firstById.get(actor.actorId);
      return first && actor.sourceFlakeId === first.sourceFlakeId && actor.targetPointIndex === first.targetPointIndex
        && actor.targetLetter === first.targetLetter && actor.sourceLocal.every((value, index) => value === first.sourceLocal[index]);
    }));
    const offscreen = trace.flatMap((sample) => sample.actors).filter((actor) => actor.fullyOffscreen).length;
    const badIdentity = trace.flatMap((sample) => sample.actors).filter((actor) => !actor.identityConsistent || !actor.finite).length;
    const startResidual = Math.max(...trace[0].actors.map((actor) => distance(actor.currentScreen, actor.sourceScreen)));
    const endResidual = Math.max(...trace[4].actors.map((actor) => distance(actor.currentScreen, actor.targetScreen)));
    const returnResidual = Math.max(...trace[8].actors.map((actor) => distance(actor.currentScreen, actor.sourceScreen)));
    const reverseResidual = Math.max(...[1, 2, 3].flatMap((index) => trace[index].actors.map((actor, actorIndex) => distance(actor.currentScreen, trace[8 - index].actors[actorIndex].currentScreen))));
    check(trace.every((sample) => sample.accepted), `${name}: 所有 seekName 被接受`);
    check(trace[0].contract.count === 24 && trace[0].contract.uniqueTargetCount === 24, `${name}: 24 个演员与唯一目标`, trace[0].contract);
    check(trace[0].contract.sharedPointLayer && trace[0].contract.extraDrawCalls === 0, `${name}: 共享 Points 且无额外绘制声明`);
    check(mappingStable && offscreen === 0 && badIdentity === 0, `${name}: 来源、目标、身份与可见性稳定`, { mappingStable, offscreen, badIdentity });
    check(startResidual < 0.01 && endResidual < 0.01 && returnResidual < 0.01, `${name}: 起点、终点与返回一致`, { startResidual, endResidual, returnResidual });
    check(reverseResidual < 0.02, `${name}: 正反向同进度位置一致`, { reverseResidual });
    await page.screenshot({ path: path.join(output, `actors-${name}-mid.png`) });
    if (viewport.width === 1440) {
      await page.locator('#pause-toggle').click();
      const paused = await diag(page);
      await page.evaluate(() => window.__AURORA__.seekName(0.65));
      await page.waitForTimeout(80);
      const pausedSeek = await diag(page);
      check(paused.activeLoopCount === 0 && pausedSeek.activeLoopCount === 0 && pausedSeek.renderedFrameCount === paused.renderedFrameCount && pausedSeek.nameGather === paused.nameGather,
        '桌面：暂停中 seek 不生成新帧或改变时间线', { pausedFrames: paused.renderedFrameCount, seekFrames: pausedSeek.renderedFrameCount, pausedGather: paused.nameGather, seekGather: pausedSeek.nameGather });
      report.lifecycle = { pausedFrames: paused.renderedFrameCount, pausedSeekFrames: pausedSeek.renderedFrameCount, activeLoopCount: pausedSeek.activeLoopCount };
    }
    report.viewports[name] = {
      samples: trace.length,
      actorRows: trace.reduce((sum, sample) => sum + sample.actors.length, 0),
      mappingStable,
      offscreen,
      badIdentity,
      startResidual,
      endResidual,
      returnResidual,
      reverseResidual,
      drawCalls: trace[0].drawCalls,
      contract: trace[0].contract,
    };
    await context.close();
  }

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  observe(page);
  await page.goto(`${baseURL}/?zoom=flake&freeze=1&name=manual`, { waitUntil: 'networkidle' });
  await ready(page);
  const focused = await diag(page);
  const bounds = focused.focusBounds;
  const inside = focused.actors.actors.every((actor) => !actor.fullyOffscreen && !actor.sourceOffscreen
    && actor.currentScreen[0] >= bounds.left - 2 && actor.currentScreen[0] <= bounds.right + 2
    && actor.currentScreen[1] >= bounds.top - 2 && actor.currentScreen[1] <= bounds.bottom + 2);
  check(inside && focused.actors.contract.sourceFlakeId === focused.focusIdentity.focusFlakeId,
    '聚焦前：演员来源位于当前晶体包围盒且身份一致', { inside, source: focused.actors.contract.sourceFlakeId, focus: focused.focusIdentity });
  report.focusedSource = { inside, source: focused.actors.contract.sourceFlakeId, focus: focused.focusIdentity, bounds };
  await page.screenshot({ path: path.join(output, 'desktop-focused-actor-source.png') });
  await context.close();

  check(report.observed.errors.length === 0, '控制台错误为 0', report.observed.errors);
  check(report.observed.external.length === 0, '意外外部请求为 0', report.observed.external);
  check(report.observed.requestFailures.length === 0, '主资源失败为 0', report.observed.requestFailures);
} finally {
  await browser.close();
}

report.summary = {
  passed: report.failures.length === 0,
  assertionFailures: report.failures.length,
  viewportCount: Object.keys(report.viewports).length,
  checks: report.checks.length,
};
await writeFile(path.join(output, 'verification.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report.summary, null, 2));
if (report.failures.length) {
  console.error(JSON.stringify(report.failures, null, 2));
  process.exitCode = 1;
}
