import { chromium } from 'playwright';
import { preview } from 'vite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

// Run after `npm run build`. An isolated Vite output may be supplied instead of dist.
const root = fileURLToPath(new URL('../', import.meta.url));
const out = path.join(root, 'artifacts/reviews/phase-18-independent');
await mkdir(out, { recursive: true });
const result = { runs: [], views: {}, errors: [], notes: 'Production Chrome, simulated mobile. Short ABBA including keyboard focus/reset. Not a soak test or GPU timer.' };
const server = await preview({ root, build: { outDir: process.argv[2] || 'dist' }, preview: { host: '127.0.0.1', port: 4186, strictPort: false, open: false } });
const url = `http://127.0.0.1:${server.httpServer.address().port}/`;
const hash = buffer => createHash('sha256').update(buffer).digest('hex');
const diag = p => p.evaluate(() => window.__AURORA__.getDiagnostics());
const baseline = '&tree-style=baseline&crystal-style=baseline&vista=off';
let browser;
async function open(query, width, height, mobile = false) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
  page.on('pageerror', e => result.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') result.errors.push(m.text()); });
  page.on('request', req => { if (/^https?:/.test(req.url()) && !req.url().startsWith(url)) result.errors.push('external request'); });
  await page.goto(url + '?' + query);
  await page.waitForFunction(() => window.__AURORA_READY__ || window.__AURORA_FAILED__);
  assert.equal(await page.evaluate(() => !!window.__AURORA_FAILED__), false);
  await page.locator('#loading').waitFor({ state: 'hidden' });
  return page;
}
async function capture(page, name) {
  // Wait for fixed-frame CSS and canvas handoff, outside the timed run.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))));
  const png = await page.screenshot({ path: path.join(out, name + '.png'), scale: 'css', animations: 'disabled' });
  const d = await diag(page);
  return { hash: hash(png), selection: d.visualSelection, dpr: d.dpr, factor: d.zoom.vistaDistanceFactor, draw: d.drawCalls, resources: d.resources, zoom: d.zoom.zoom, semantic: d.signatureSemanticDetail, diameter: d.focusBounds.diameter, micro: d.effectiveMicroParticles, actorCount: d.actors.actors.length, tree: d.treeParticles };
}
async function profile(variant) {
  const page = await open('state=tree' + (variant === 'switches-off' ? baseline : ''), 1200, 800);
  const initial = await diag(page);
  assert.equal(await page.evaluate(() => window.__AURORA__.seekZoom('max')), false);
  await page.evaluate(() => {
    window.__AURORA__.resetPerformance();
    const trial = window.__trial = { start: performance.now(), events: [], gaps: [], observers: [], supported: [] };
    let last;
    const sample = t => {
      if (last !== undefined && t - last > 50) trial.gaps.push({ start: last, end: t, ms: t - last });
      last = t;
      trial.frame = requestAnimationFrame(sample);
    };
    trial.frame = requestAnimationFrame(sample);
    for (const type of ['long-animation-frame', 'longtask']) {
      if (!PerformanceObserver.supportedEntryTypes.includes(type)) continue;
      trial.supported.push(type);
      const record = entries => { for (const e of entries) trial.events.push({ type, start: e.startTime, duration: e.duration, renderStart: e.renderStart, scripts: e.scripts?.map(s => ({ fn: s.sourceFunctionName, duration: s.duration, layout: s.forcedStyleAndLayoutDuration })) }); };
      const observer = new PerformanceObserver(list => record(list.getEntries()));
      observer.observe({ type });
      trial.observers.push(() => { record(observer.takeRecords()); observer.disconnect(); });
    }
    window.addEventListener('keydown', e => trial.events.push({ type: e.key, start: performance.now() }));
    document.addEventListener('visibilitychange', () => trial.events.push({ type: document.visibilityState, start: performance.now() }));
  });
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(640);
    await page.keyboard.press('f');
    await page.waitForTimeout(i % 2 ? 850 : 250);
    await page.keyboard.press('0');
  }
  await page.waitForTimeout(900);
  const trace = await page.evaluate(() => {
    const { observers, frame, start, ...sample } = window.__trial;
    cancelAnimationFrame(frame);
    observers.forEach(stop => stop());
    return { ...sample, start, duration: performance.now() - start };
  });
  const end = await diag(page);
  assert.equal(end.activeLoopCount, 1);
  assert.equal(end.failed, false);
  assert.deepEqual(end.resources, initial.resources);
  result.runs.push({ variant, trace, performance: end.performance, drawCalls: end.drawCalls, resources: end.resources });
  await page.close();
}
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  for (const [w, h] of [[390, 844], [360, 800], [844, 390], [1440, 900]]) {
    const p = await open('zoom=tree&freeze=1&seek=1', w, h, w < 900);
    const views = result.views[`${w}x${h}`] = {};
    for (const [i, state] of ['overview', 'tree', 'detail', 'flake', 'glyph', 'max', 'glyph', 'flake', 'tree'].entries()) {
      assert.ok(await p.evaluate(s => window.__AURORA__.seekZoom(s), state));
      const key = `${i}-${state}`;
      const shot = views[key] = await capture(p, w + '-' + key);
      assert.deepEqual(shot.selection, { treeStyle: 'frost', crystalStyle: 'window', vista: true });
      assert.equal(shot.actorCount, 24);
      assert.equal(shot.factor, i === 0 ? .9 : 1);
      if (state === 'detail' && w < 400) assert.ok(shot.micro > 580 && shot.micro < 850);
      if (state === 'max') assert.equal(shot.semantic.micro, 1);
      if (state === 'flake') assert.equal(shot.semantic.glyph, 0);
    }
    for (const [a, b] of [['1-tree', '8-tree'], ['3-flake', '7-flake'], ['4-glyph', '6-glyph']]) {
      assert.deepEqual(views[a].semantic, views[b].semantic);
      assert.equal(views[a].diameter, views[b].diameter);
    }
    await p.locator('#reading-toggle').click();
    const recipient = await p.locator('#reading-panel > strong').evaluate(el => [el.textContent.trim(), el.getAttribute('aria-label'), getComputedStyle(el).textTransform]);
    assert.deepEqual(recipient, ['FOR TreeTree', 'FOR TreeTree', 'none']);
    await p.close();
  }
  for (const variant of ['default', 'switches-off', 'switches-off', 'default']) await profile(variant);
  assert.deepEqual(result.errors, []);
  result.passed = true;
} catch (e) {
  result.passed = false;
  result.errors.push(e.message);
  throw e;
} finally {
  await browser?.close();
  await server.close();
  await writeFile(path.join(out, 'audit.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ passed: result.passed, errors: result.errors, views: Object.keys(result.views), runs: result.runs.map(r => [r.variant, r.performance.frameMsP95, r.performance.longFramesOver50Ms, r.performance.longestFrameMs, r.performance.longTaskCount, r.trace.events.filter(e => e.type === 'long-animation-frame').length]) }));
}
