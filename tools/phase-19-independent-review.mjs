import { chromium } from 'playwright';
import { preview } from 'vite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { PNG } from 'playwright-core/lib/utilsBundle';

// Run from the project after a production build. Optional arguments: build directory, output directory.
const root = fileURLToPath(new URL('../', import.meta.url));
const out = path.resolve(root, process.argv[3] || 'artifacts/reviews/phase-19-independent');
await mkdir(out, { recursive: true });
const server = await preview({ root, build: { outDir: process.argv[2] || 'dist' }, preview: { host: '127.0.0.1', port: 4181, open: false } });
const url = `http://127.0.0.1:${server.httpServer.address().port}/`;
const report = { rows: [], failures: [], findings: [], notes: 'Chrome simulated viewports. The discovery edge probe is separate from the preset tests.' };
const diag = p => p.evaluate(() => window.__AURORA__.getDiagnostics());
async function paint(p) {
  await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
}
async function settle(p, z) {
  await p.waitForFunction(v => window.__AURORA__.getDiagnostics().zoom.zoom === v, z, { polling: 90, timeout: 4500 });
  await paint(p);
}
function mae(a, b) {
  const l = PNG.sync.read(a), r = PNG.sync.read(b);
  if (l.width !== r.width || l.height !== r.height) throw Error('viewport changed');
  let sum = 0;
  for (let i = 0; i < l.data.length; i += 4) for (let c = 0; c < 3; c++) sum += Math.abs(l.data[i+c] - r.data[i+c]);
  return sum / (3 * l.width * l.height);
}
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  for (const [w, h, reduced] of [[390,844,false],[360,800,false],[320,568,true],[390,844,true],[844,390,false],[1440,900,false]]) {
    const label = `${w}x${h}${reduced ? '-reduced' : ''}`, touch = w < 1000;
    const p = await browser.newPage({ viewport: {width:w, height:h}, deviceScaleFactor: touch ? 2 : 1, isMobile:touch, hasTouch:touch, reducedMotion:reduced ? 'reduce' : 'no-preference' });
    p.on('pageerror', e => report.failures.push(e.message));
    p.on('console', m => { if (m.type() === 'error') report.failures.push(m.text().slice(0,160)); });
    p.on('request', r => { if (/^https?:/.test(r.url()) && !r.url().startsWith(url)) report.failures.push('external request'); });
    await p.goto(url + '?zoom=tree&seek=1&freeze=1');
    await p.waitForFunction(() => window.__AURORA_READY__ || window.__AURORA_FAILED__);
    await p.locator('#loading').waitFor({ state:'hidden', timeout:5000 });
    const shot = name => p.screenshot({ path:path.join(out, `${label}-${name}.png`), scale:'css', animations:'disabled' });
    const tap = (x,y) => touch ? p.touchscreen.tap(x,y) : p.mouse.click(x,y);
    const opacity = () => p.locator('#identity-lockup').evaluate(el => Number(getComputedStyle(el).opacity));
    const initial = await diag(p), b = initial.focusBounds;
    const row = { label, dpr:initial.dpr, diameter:b.diameter, radius:b.hitRadius, selection:initial.visualSelection, opacity:[await opacity()], resources:[initial.resources.geometries,initial.resources.textures,initial.drawCalls,initial.renderTargets] };
    report.rows.push(row);
    const before = await shot('tree');
    await tap(b.centerX,b.centerY);
    await settle(p,.66);
    const near = await diag(p);
    row.opacity.push(await opacity());
    await shot('flake');
    await tap(near.focusBounds.centerX,near.focusBounds.centerY);
    await paint(p);
    row.nearGather = (await diag(p)).gather;
    if (touch) await p.locator('#focus-snowflake').tap(); else await p.keyboard.press('f');
    await settle(p,.14);
    await p.waitForTimeout(450);
    row.opacity.push(await opacity());
    row.returnMae = mae(before, await shot('return'));
    row.actors = near.actors.actors.length;
    const check = (valid, key) => { if (!valid) report.failures.push([label,key]); };
    check(row.opacity.join() === '1,0,1' && row.nearGather === 1 && row.actors === 24 && b.id === near.focusBounds.id, 'return or identity');
    check(b.discoverable && b.hitRadius >= 22 && Math.abs(b.diameter - 26) < .01, 'tree target');
    check(initial.tree.meshes.every(m => m.triangles === 1250 && m.topology.removedCrossings === 55 && !m.topology.connectedCrossings), 'fan mesh');
    check(initial.renderTargets === 13 && !initial.failed, 'resource or fallback');
    await p.locator('#reading-toggle').click();
    row.reading = await p.evaluate(() => {
      const el = document.querySelector('#reading-panel strong');
      const covered = [...document.querySelectorAll('.controls button')].filter(btn => {
        const b=btn.getBoundingClientRect(); return !btn.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
      }).map(btn=>btn.id);
      return [el.innerText, getComputedStyle(el).textTransform, covered];
    });
    check(row.reading[0] === 'FOR TreeTree' && row.reading[1] === 'none','recipient');
    if (row.reading[2].length) report.findings.push([label,'covered control centers',row.reading[2]]);
    await p.locator('#reading-toggle').click();
    for (const [name,z] of [['overview',0],['detail',.38],['glyph',.92],['max',1]]) {
      await p.evaluate(name=>window.__AURORA__.seekZoom(name),name); await settle(p,z);
      const state=await diag(p);
      if (name === 'detail') row.micro = state.effectiveMicroParticles;
      if (name === 'max') check(state.signatureSemanticDetail.micro === 1,'max LOD');
      await shot(name);
    }
    if (w === 390 || w === 1440) {
      await p.evaluate(()=>window.__AURORA__.seekZoom('detail')); await settle(p,.38);
      // A DOM wheel isolates the camera step from browser/device wheel acceleration.
      await p.locator('#scene').evaluate(c=>c.dispatchEvent(new WheelEvent('wheel',{deltaY:-20, clientX:innerWidth/2,clientY:innerHeight/2,bubbles:true,cancelable:true})));
      const target=(await diag(p)).zoom.zoomTarget;
      if (target <= .38 || target >= .43) throw Error('unexpected wheel target '+target);
      await settle(p,target);
      const edge = await diag(p), c = edge.focusBounds;
      if (c.discoverable) {
        await tap(c.centerX,c.centerY); await paint(p);
        const after = await diag(p);
        row.edge = { zoom:edge.zoom.zoom, cue:c.cue, diameter:c.diameter, target:after.zoom.zoomTarget, id:c.id };
        if (after.zoom.zoomTarget !== .66) report.findings.push([label,'visible target not clickable',row.edge]);
      }
    }
    await p.close();
  }
} catch(e) { report.failures.push(e.message.slice(0,190)); throw e; }
finally {
  await browser?.close(); await server.close();
  await writeFile(path.join(out,'audit.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify([report.failures,report.findings,report.rows.map(r=>[r.label,r.opacity,r.returnMae,r.micro,r.resources])]));
  if (report.failures.length) process.exitCode=1;
}
