import { chromium } from 'playwright';
import { mkdir, readdir, readFile, writeFile, stat, mkdtemp } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'artifacts', 'reviews', 'phase-7');
const phase6 = path.join(root, 'artifacts', 'reviews', 'phase-6');
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173';
const origin = new URL(baseURL).origin;
const exec = promisify(execFile);
await mkdir(output, { recursive: true });

const report = {
  phase: 7,
  timestamp: new Date().toISOString(),
  baseRef: '453e8aee834d23d420de3104315a9688330be77f',
  implementationBaseline: '6227a332f733e5fb7ccb3cce41c6f944617b18ac',
  implementationChanged: false,
  reusedPhase6Review: true,
  status: 'local-candidate-preflight',
  checks: [], failures: [],
  realDeviceVerified: false,
  realHumanVerified: false,
  publishAuthorization: false,
  published: false,
};
function check(condition, name, details = null) {
  report.checks.push({ name, passed: Boolean(condition), details });
  if (!condition) report.failures.push({ name, details });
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
async function verifySubpath(build, browser) {
  const deployRoot = await mkdtemp(path.join(os.tmpdir(), 'xsy-phase7-subpath-'));
  const destination = path.join(deployRoot, 'Christmas-lulu');
  for (const file of build.files) {
    const target = path.join(destination, file.path);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, await readFile(path.join(root, 'dist', file.path)));
  }
  const server = http.createServer(async (request, response) => {
    try {
      const requestPath = new URL(request.url, 'http://local').pathname;
      const relative = decodeURIComponent(requestPath).replace(/^\/+/, '') || 'index.html';
      const file = path.resolve(deployRoot, relative);
      if (!file.startsWith(deployRoot)) { response.writeHead(403); response.end(); return; }
      const target = requestPath.endsWith('/') ? path.join(file, 'index.html') : file;
      const data = await readFile(target);
      const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2', '.txt': 'text/plain' };
      response.writeHead(200, { 'Content-Type': types[path.extname(target)] || 'application/octet-stream' });
      response.end(data);
    } catch { response.writeHead(404); response.end(); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}/Christmas-lulu/`;
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  try {
    const page = await context.newPage();
    const errors = [], external = [], failures = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('requestfailed', (request) => failures.push(request.url()));
    page.on('request', (request) => { if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== `http://127.0.0.1:${port}`) external.push(request.url()); });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__AURORA_READY__ || window.__AURORA_FAILED__, null, { timeout: 20000 });
    const diagnostics = await page.evaluate(() => window.__AURORA__.getDiagnostics());
    const fontFile = build.files.find((file) => /Cinzel-.*\.ttf$/.test(file.path)).path;
    return {
      url, ready: diagnostics.ready, failed: diagnostics.failed, font: diagnostics.nameFont,
      consoleErrors: errors, requestFailures: failures, externalRequests: external,
      ogImageStatus: (await page.request.get(`${url}assets/og-xsy.jpg`)).status(),
      fontStatus: (await page.request.get(`${url}${fontFile}`)).status(),
      licenseStatus: (await page.request.get(`${url}licenses/Cinzel-OFL.txt`)).status(),
      realFileCopy: true,
    };
  } finally {
    await context.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

const phase6Delivery = JSON.parse(await readFile(path.join(phase6, 'delivery.json'), 'utf8'));
const phase6Verification = JSON.parse(await readFile(path.join(phase6, 'verification.json'), 'utf8'));
report.phase6Baseline = {
  verification: 'artifacts/reviews/phase-6/verification.json',
  delivery: 'artifacts/reviews/phase-6/delivery.json',
  summary: phase6Verification.summary,
  soak: phase6Delivery.soak,
  note: '实现未修改，复用第六阶段39场景、16轨迹、4通道与5分钟审核；本阶段不重复长测。',
};
report.build = await collectBuild();
check(report.build.fileCount === 13 && report.build.totalBytes > 1000000, '生产构建文件数与体积有效', { totalBytes: report.build.totalBytes, fileCount: report.build.fileCount });
check(report.build.files.some((file) => /Cinzel-.*\.ttf$/.test(file.path)), 'Cinzel 字体随包');
check(report.build.files.some((file) => file.path === 'licenses/Cinzel-OFL.txt'), 'Cinzel OFL 随包');
check(report.build.files.some((file) => file.path === 'assets/og-xsy.jpg'), '真实 OG 随包');
await stat(path.join(root, 'artifacts', 'deliverables', 'xsy-winter-letter.png'));
report.longTermSave = {
  poster: 'artifacts/deliverables/xsy-winter-letter.png',
  og: 'public/assets/og-xsy.jpg',
  fixedFrames: phase6Delivery.longTermSave.video.sequencePath,
  video: { available: false, encoderAvailable: false, reason: '本机未提供 FFmpeg；第六阶段真实固定帧保留，不伪造 MP4。' },
  qrCode: { available: false, reason: '没有发布授权和正式 HTTPS 网址。' },
  offlineHtml: { available: false, reason: '未制作，未进行 file://、断网、字体与许可证验证。' },
};
try {
  await exec('ffmpeg', ['-version']);
  report.longTermSave.video.encoderAvailable = true;
  report.longTermSave.video.reason = '检测到编码器，但本阶段未生成新视频；只有真实生成与读取验证后才能标记 available=true。';
} catch {
  report.longTermSave.video.encoderAvailable = false;
}
for (const [name, sequence] of Object.entries(phase6Delivery.evidence.sequences)) {
  const files = await readdir(path.join(root, sequence.path));
  check(files.filter((file) => file.endsWith('.jpg')).length === sequence.frames, `第六阶段 ${name} 固定帧数量一致`, sequence.frames);
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  const page = await context.newPage();
  const errors = [], external = [], failures = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('requestfailed', (request) => failures.push(request.url()));
  page.on('request', (request) => { if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== origin) external.push(request.url()); });
  await page.goto(`${baseURL}/?zoom=tree&freeze=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__AURORA_READY__ || window.__AURORA_FAILED__, null, { timeout: 20000 });
  await page.locator('#reading-toggle').click();
  const readingText = await page.locator('#reading-panel').innerText();
  await page.locator('#reading-pause').click();
  const paused = await page.evaluate(() => window.__AURORA__.getDiagnostics());
  await page.locator('#reading-pause').click();
  await page.locator('#reading-reset').click();
  const resumed = await page.evaluate(() => window.__AURORA__.getDiagnostics());
  check(resumed.ready && !resumed.failed && errors.length === 0 && failures.length === 0 && external.length === 0, '本地桌面浏览器首帧、控制台、资源与外部请求', { errors, failures, external });
  check(readingText.includes('A WINTER LETTER') && readingText.includes('For XSY') && readingText.includes('Merry Christmas'), '阅读卡三项可视文字');
  check(paused.paused && paused.activeLoopCount === 0 && !resumed.paused && resumed.activeLoopCount === 1, '阅读卡暂停/继续/重置桌面预检', { paused: paused.paused, resumed: resumed.paused });
  report.desktopPreflight = { errors, requestFailures: failures, externalRequests: external, readingText, paused: paused.paused, resumed: resumed.paused, note: '真实本机 Chrome，不是手机或真人测试。' };
  await context.close();
  report.subpath = await verifySubpath(report.build, browser);
  check(report.subpath.ready && !report.subpath.failed && report.subpath.consoleErrors.length === 0 && report.subpath.requestFailures.length === 0 && report.subpath.externalRequests.length === 0 && report.subpath.ogImageStatus === 200 && report.subpath.fontStatus === 200 && report.subpath.licenseStatus === 200, '真实文件副本子路径首帧、字体、许可证与 OG', report.subpath);
} catch (error) {
  report.failures.push({ name: 'preflight-fatal', details: error.message });
} finally {
  await browser.close();
}
report.deviceHumanCoverage = {
  realDeviceVerified: false,
  realHumanVerified: false,
  desktopChromePreflight: true,
  missing: ['iPhone Safari', 'Android Chrome', '微信 WebView', '小屏与高 DPR 真机', '3–8 位真人参与者'],
  reason: '当前执行环境未提供真实手机、微信或经同意的真人参与者；不补造反馈。',
  checklist: 'artifacts/reviews/phase-6/device-human-checklist.md',
};
report.publication = {
  authorization: false,
  published: false,
  finalURL: null,
  onlineOGVerified: false,
  shareCardVerified: false,
  qrCodeVerified: false,
  nextStep: '需用户单独明确发布授权后，加载官方 sites 发布流程并执行 HTTPS、OG、聊天卡片、真实手机与扫码验证。',
};
const gitHead = (await exec('git', ['rev-parse', 'HEAD'], { cwd: root })).stdout.trim();
const gitOrigin = (await exec('git', ['rev-parse', 'origin/main'], { cwd: root })).stdout.trim();
const gitStatus = (await exec('git', ['status', '--short', '--branch'], { cwd: root })).stdout.trim().split('\n');
const gitStaged = (await exec('git', ['diff', '--cached', '--name-only'], { cwd: root })).stdout.trim();
report.git = { head: gitHead, originMain: gitOrigin, staged: gitStaged || null, status: gitStatus, committedByThisWindow: false, pushedByThisWindow: false, publishedByThisWindow: false };
report.summary = {
  passed: report.failures.length === 0,
  assertionFailures: report.failures.length,
  implementationChanged: false,
  reusedPhase6Review: true,
  localPreflightPassed: report.failures.length === 0,
  realDeviceVerified: false,
  realHumanVerified: false,
  published: false,
  note: '通过项仅为本地候选预检，不是真机、真人、线上或最终发布验收。',
};
report.unverified = ['真实设备与微信 WebView', '真人收礼体验', '线上 HTTPS/OG/分享卡片/二维码', '完整视频与平台压缩', '离线 HTML file:// 与断网', '独立 GPU、发热、耗电与降频'];
const verificationPath = path.join(output, 'verification.json');
await writeFile(verificationPath, JSON.stringify(report, null, 2));
const delivery = {
  phase: 7,
  status: report.summary.passed ? 'local-candidate-awaiting-authorization' : 'local-preflight-blocked',
  generatedFrom: 'artifacts/reviews/phase-7/verification.json',
  summary: report.summary,
  implementationChanged: false,
  build: report.build,
  phase6Baseline: report.phase6Baseline,
  desktopPreflight: report.desktopPreflight || null,
  subpath: report.subpath || null,
  deviceHumanCoverage: report.deviceHumanCoverage,
  publication: report.publication,
  longTermSave: report.longTermSave,
  unverified: report.unverified,
  git: report.git,
};
await writeFile(path.join(output, 'delivery.json'), JSON.stringify(delivery, null, 2));
console.log(JSON.stringify({ summary: report.summary, build: { totalBytes: report.build.totalBytes, fileCount: report.build.fileCount }, published: report.published, realDeviceVerified: report.realDeviceVerified, realHumanVerified: report.realHumanVerified, failures: report.failures }, null, 2));
if (report.failures.length) process.exitCode = 1;
