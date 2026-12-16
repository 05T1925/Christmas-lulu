import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {dirname, extname, join, relative, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {PNG} from 'playwright-core/lib/utilsBundle';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const build = join(root, 'artifacts/reviews/phase-22/deploy-root-final/Christmas-lulu');
const out = join(root, 'artifacts/reviews/phase-22-independent');
mkdirSync(out, {recursive: true});
const sha = b => createHash('sha256').update(b).digest('hex');
const mime = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.txt':'text/plain'};
const server = createServer((req, res) => {
  let path = join(build, decodeURIComponent(req.url.split('?')[0]));
  if (path.endsWith('/')) path += 'index.html';
  if (!path.startsWith(build) || !existsSync(path) || !statSync(path).isFile()) { res.writeHead(404); return res.end(); }
  res.setHeader('Content-Type', mime[extname(path)] || 'application/octet-stream');
  createReadStream(path).pipe(res);
}).listen(4868, '127.0.0.1');

const browser = await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
const report = {phase:22, scope:'独立复检：版本身份、真实入口、六尖点读、晶芯重播、返回、明信片与固定帧回放。不重跑五分钟长测；不宣称真机或真人结论。', rows:[], failures:[], findings:[], notes:[]};
const paint = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const diag = p => p.evaluate(() => window.__AURORA__.getDiagnostics());

const delivery = JSON.parse(readFileSync(join(root,'artifacts/reviews/phase-22/delivery.json'),'utf8'));
const verification = JSON.parse(readFileSync(join(root,'artifacts/reviews/phase-22/verification.json'),'utf8'));
const reconciliation = JSON.parse(readFileSync(join(root,'artifacts/reviews/phase-22/reading/reconciliation.json'),'utf8'));
// Recorded by the later de-text handoff for the phase-22 build root. Used here
// only to independently verify phase 22; it does not mean de-text is applied.
const expectedBuild = {
  "index.html": "13214538ea124205390419889705e93ef5cb452e7d267500cebfbd2ea8c98708",
  "licenses/Cinzel-OFL.txt": "f2b3029aba64c378bf0963b62945eee15e564fe4330b934c8f2eb058282b5e83",
  "licenses/Inter-OFL.txt": "3b0a5fca3d17942cde889069889dedbbbd075e9b599968c82a95f4d944e9b345",
  "licenses/Pinyon-Script-OFL.txt": "29f8e1ec512ca39afb6adc6e9d84e831b2e9a968ca5120c6d4f4b6e7b0141c71",
  "licenses/Three.js-MIT.txt": "8b378ebe60e2fe500158cb0ac71cb5e8b7d92953c2abcc63a0eb90499653b5bc",
  "assets/Cinzel-Dzu6Mfm8.ttf": "f4d83d34d1f6c741193e4acf4b3dff9531e5a67b6aa65228d00a7db72a4e0f34",
  "assets/index-DF3uvaut.js": "e767f24004e78470acd79868fe0e1f0df6c97bacd4108d1de6a3fb0684f67d52",
  "assets/index-fHjOBlwv.css": "e8c9cf2ba82e41c0b3b95181abc50238ef91162361cbdd5e4c08bb8c205b2b19",
  "assets/inter-latin-500-normal-BL9OpVg8.woff": "9b42c108da48b5ed55a3072e815ffee2d271562e6c0dd6998910e8f9c09e0a3d",
  "assets/inter-latin-500-normal-Cerq10X2.woff2": "f3779f1efccc4bdcdf9c0a02ab95bf6bd092ed09c48c08cedc725889edd1d19f",
  "assets/og-xsy.jpg": "b59955ae6d3d58e5250cd09d6894af91ae299bbf2df6cd9e86085b235d7ee52a",
  "assets/opening-desktop.png": "de0c9615a12a491c7f62e86adad929bfe6a5d46c25c271face93ed98947d1d2b",
  "assets/opening-landscape.png": "f3ba470eb01629f557ca9c6c2dd4785a495958beca606ad72b12d31d1ab4974b",
  "assets/opening-portrait.png": "1621d602096063ec0ddcc28b02153c2a2e75eff3096a1a3ae42c7e1a1202b49c",
  "assets/opening-reduced-desktop.png": "d7ddbd57687868c88da9095ec00acd7b894efb0cdac617cdc7bab20e04aae26d",
  "assets/opening-reduced-landscape.png": "84030ccfe276f7b5084e040be0a7fd73fa874ba2de10dcb28dfab675112db980",
  "assets/opening-reduced-portrait.png": "f3b2b50012df25e135e6811f71b496e5db953fc662ded9c9c5526de98bef92c2",
  "assets/pinyon-script-latin-400-normal-3W0BoeAr.woff": "691d0ee84337b51a6eb54d93b1b6b78aba889ac90aac606c7153358294088d56",
  "assets/pinyon-script-latin-400-normal-HCoaxbyT.woff2": "3e1f69a201572cad4aabea7ccf720f093a7dbc005380b2a1b89e0b94476d3e42"
};
for (const [path, expected] of Object.entries(expectedBuild)) {
  const bytes = readFileSync(join(build, path));
  assert.equal(sha(bytes), expected, 'build mismatch: ' + path);
}
for (const f of delivery.build.files) assert.equal(statSync(join(build,f.path)).size, f.bytes, 'build size mismatch: '+f.path);
assert.equal(sha(readFileSync(join(root,'artifacts/reviews/phase-22/delivery.json'))), reconciliation.identity.deliverySha256);
assert.equal(sha(readFileSync(join(root,'artifacts/reviews/phase-22/verification.json'))), reconciliation.identity.verificationSha256);
assert.equal(Object.keys(verification.scenarios).length, 176);
assert.equal((verification.failures||[]).length, 0);
assert.equal(delivery.status, 'review-handoff');
assert.equal(delivery.summary.assertionFailures, 0);

async function journey(w, h) {
  const p = await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'no-preference'});
  p.setDefaultTimeout(22000);
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', e => { if (e.type() === 'error') errors.push(e.text().slice(0,300)); });
  const row = {w,h,errors};
  report.rows.push(row);
  try {
    const js = p.waitForResponse(r => r.url().endsWith('index-DF3uvaut.js'));
    await p.goto('http://127.0.0.1:4868/');
    assert.equal(sha(await (await js).body()), reconciliation.identity.jsSha256);
    await p.waitForFunction(() => window.__AURORA_READY__);
    await p.locator('#loading').waitFor({state:'hidden'});
    await p.waitForFunction(() => window.__AURORA__.getDiagnostics().invitation.side === 'right');
    const start = await diag(p);
    assert.equal(JSON.parse(readFileSync(join(root,'artifacts/reviews/phase-22/reading/report.json'),'utf8')).selection.selection.invite, 'formed+label');
    assert.equal(await p.locator('#invite-text').textContent(), '轻点拆信');
    assert.equal(start.focusBounds.hitRadius, 22);
    assert.equal(start.focusBounds.discoverable, true);
    assert.equal(start.zoom.zoom, .14);
    row.invitation = {side:start.invitation.side, selection:'formed+label', text:'轻点拆信', hitRadius:start.focusBounds.hitRadius};
    const home = await p.screenshot({path:join(out, `${w}-home.png`), scale:'css'});
    row.homeSha = sha(home);

    await p.touchscreen.tap(start.focusBounds.centerX, start.focusBounds.centerY);
    await p.waitForFunction(() => { const d=window.__AURORA__.getDiagnostics(); return d.zoom.zoom===.66 && d.zoom.settled && d.letter.age>1.7; });
    const entered = await diag(p);
    assert.equal(entered.letter.arm, -1);
    row.enter = {zoom:entered.zoom.zoom, arm:entered.letter.arm, loops:entered.activeLoopCount};

    row.taps = [];
    for (let i=0;i<6;i++) {
      const b=(await diag(p)).focusBounds, r=b.diameter/.82*338/1024, angle=i*Math.PI/3-b.roll;
      await p.touchscreen.tap(b.centerX+Math.sin(angle)*r, b.centerY-Math.cos(angle)*r);
      await paint(p);
      const q=await diag(p);
      assert.equal(q.letter.arm, i);
      row.taps.push(i);
    }
    const beforeReplay=(await diag(p)).focusBounds;
    await p.touchscreen.tap(beforeReplay.centerX, beforeReplay.centerY+.0295*beforeReplay.diameter/.82);
    await paint(p);
    const replay=await diag(p);
    assert.equal(replay.letter.arm, -1);
    assert.ok(replay.letter.serial>0);
    row.replay=replay.letter.serial;

    await p.locator('#reading-toggle').tap();
    assert.equal(await p.locator('#reading-panel strong').innerText(),'FOR TreeTree');
    const [file]=await Promise.all([p.waitForEvent('download'),p.locator('#save-postcard').tap()]);
    const card=await readFileSync(await file.path());
    const im=PNG.sync.read(card);
    assert.ok(im.width>0 && im.height>0);
    writeFileSync(join(out,`${w}-card.png`),card);
    const after=await diag(p);
    assert.equal(after.postcard.downloadCount,1);
    row.card={sha:sha(card),size:[im.width,im.height],downloadCount:after.postcard.downloadCount};
    await p.locator('#reading-toggle').tap();
    await p.keyboard.press('f');
    await p.waitForFunction(() => {const d=window.__AURORA__.getDiagnostics();return d.zoom.zoom===.14 && d.zoom.settled;});
    const back=await diag(p);
    assert.equal(back.activeLoopCount,1);
    assert.equal(back.nameOpacity,1);
    row.return={zoom:back.zoom.zoom,loops:back.activeLoopCount,nameOpacity:back.nameOpacity};
    assert.deepEqual(errors,[]);
  } finally { await p.close(); }
}

async function fixedFrames() {
  const p=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  p.setDefaultTimeout(12000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  try {
    await p.goto('http://127.0.0.1:4868/?freeze=1&seek=1&zoom=max');
    await p.waitForFunction(()=>window.__AURORA_READY__);await p.locator('#loading').waitFor({state:'hidden'});
    await p.evaluate(()=>window.__AURORA__.seekTime(12));await paint(p);
    const hashes=[],ink=[];
    for(const age of [.81,3,.81]){
      assert.ok(await p.evaluate(v=>window.__AURORA__.seekLetter(v),age));await paint(p);
      const q=await diag(p),f=join(out,'390-frames-'+hashes.length+'.png'),b=await p.screenshot({path:f,scale:'css'});
      hashes.push(sha(b));ink.push(q.inkFrame);
    }
    assert.equal(hashes[0],hashes[2]);assert.deepEqual(ink[0],ink[2]);
    assert.deepEqual(errors,[]);
    report.rows.push({w:390,fixedFrames:{hashes,inkEqual:true,errors}});
  } finally { await p.close(); }
}

try {
  await journey(390,844);
  await journey(540,298);
  await fixedFrames();
  report.findings.push('第22阶段正式报告标记 review-handoff；此次独立复检只确认版本、实际入口、点读、返回、导出与固定帧，不替代真机、真人、功耗或独立 GPU 验收。');
  report.findings.push('保留 ABBA 83.3ms 前台间隔与 77ms Long Task、90.4ms LoAF 重叠；第18阶段 1216.7ms 异常未定位；61帧显影仍有12个亮度反转疑点，不宣称零闪烁。');
  report.findings.push('当前工作区另有第23阶段去字五文件补丁和审核脚本修改，未纳入第22阶段提交；正式第23阶段须另行独立复检。');
  report.notes.push('交付仅纳入必要公开证据与独立复检文件；第22阶段完整 3.5GB 本地审核现场保留在本地，不整体上传。');
  report.notes.push('构建根 19 文件、delivery/verification 哈希、主包 SHA-256 均与交接记录一致。');
  console.log('independent phase 22 review passed', report.rows.length, 'rows');
} catch (e) {
  report.failures.push(e.stack?.slice(0,900)||String(e));
  console.error(e.message);
  process.exitCode=1;
} finally {
  await browser.close(); server.close();
  writeFileSync(join(out,'audit.json'),JSON.stringify(report,null,2));
  console.log(join(out,'audit.json'));
}
