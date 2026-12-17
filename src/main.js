import './style.css';
import { Experience } from './core/Experience.js';
import { bindFallbackRetry, showFallback } from './core/fallback.js';

async function boot() {
  bindFallbackRetry();
  const timeline = { marks: {}, fontDecision: null, warmupStrategy: '先测量，不默认增加全量预热' };
  window.__AURORA_BOOT__ = timeline;
  const mark = (name) => {
    if (timeline.marks[name] === undefined) timeline.marks[name] = Number(performance.now().toFixed(2));
  };
  const posterImage = document.querySelector('#opening-poster img');
  if (posterImage?.complete && posterImage.naturalWidth > 0) mark('poster-visible');
  else posterImage?.addEventListener('load', () => mark('poster-visible'), { once: true });

  const inter = document.fonts.load('500 100px Inter');
  const pinyon = document.fonts.load('400 48px "Pinyon Script"');
  // Observe secondary failures immediately, even while the title is still loading.
  const secondaryAssets = Promise.allSettled([inter, pinyon, posterImage?.decode?.()]);
  const cinzelLoad = document.fonts.load('450 100px Cinzel');
  let cinzelReady = false;
  let reason = 'loaded';
  try {
    const result = await Promise.race([
      cinzelLoad.then((faces) => ({ ready: faces.length > 0 && document.fonts.check('450 100px Cinzel') })),
      new Promise((resolve) => window.setTimeout(() => resolve({ ready: false, timeout: true }), 7000)),
    ]);
    cinzelReady = result.ready;
    if (result.timeout) reason = 'timeout-7000ms';
    else if (!result.ready) reason = 'empty-font-result';
  } catch (_error) {
    reason = 'load-failed';
  }
  timeline.fontDecision = { family: cinzelReady ? 'Cinzel' : 'Inter', weight: cinzelReady ? 450 : 500, reason };
  mark('font-ready');
  await Promise.race([
    secondaryAssets,
    new Promise((resolve) => window.setTimeout(resolve, 4000)),
  ]);
  mark('assets-ready');
  if (!cinzelReady) {
    const announcer = document.getElementById('announcer');
    if (announcer) announcer.textContent = 'Cinzel 字体未能载入，已使用兼容字体；完整作品仍可继续使用。';
  }

  try {
    new Experience({
      canvas: document.getElementById('scene'),
      onError: (_error, message) => showFallback(message),
      fontOverride: new URLSearchParams(window.location.search).get('font') || (cinzelReady ? 'cinzel' : 'inter'),
      fontDecision: timeline.fontDecision,
      bootTimeline: timeline,
      markBoot: mark,
    });
  } catch (_error) {
    showFallback('当前浏览器无法启动 WebGL 雪景，已为你保留 For XSY 静态作品。请开启硬件加速或使用新版浏览器。');
  }
}

boot();
