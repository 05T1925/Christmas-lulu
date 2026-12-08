import './style.css';
import { Experience } from './core/Experience.js';
import { bindFallbackRetry, showFallback } from './core/fallback.js';

async function boot() {
  bindFallbackRetry();
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('500 100px Inter'),
        document.fonts.load('450 100px Cinzel'),
        document.fonts.load('400 48px "Pinyon Script"'),
      ]),
      new Promise((resolve) => window.setTimeout(resolve, 4000)),
    ]);
  } catch (_fontError) {
    // 本地字体失败时仍保留系统字体降级和完整 DOM 文案。
  }

  try {
    new Experience({
      canvas: document.getElementById('scene'),
      onError: (_error, message) => showFallback(message),
    });
  } catch (_error) {
    showFallback('当前浏览器无法启动 WebGL 雪景，已为你保留 For XSY 静态作品。请开启硬件加速或使用新版浏览器。');
  }
}

boot();
