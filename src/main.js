import './style.css';
import { Experience } from './core/Experience.js';
import { bindFallbackRetry, showFallback } from './core/fallback.js';

bindFallbackRetry();

try {
  new Experience({
    canvas: document.getElementById('scene'),
    onError: (_error, message) => showFallback(message),
  });
} catch (_error) {
  showFallback('当前浏览器无法启动 WebGL 雪景，已为你保留静态星光。请开启硬件加速或使用新版浏览器。');
}
