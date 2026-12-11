export function showFallback(message) {
  window.clearTimeout(window.__auroraBootGuard);
  window.__AURORA_FAILED__ = true;
  document.body.classList.add('has-fallback');
  const loading = document.getElementById('loading');
  const poster = document.getElementById('opening-poster');
  if (poster) poster.hidden = false;
  const fallback = document.getElementById('fallback');
  const text = document.getElementById('fallback-message');
  if (loading) loading.hidden = true;
  if (fallback) fallback.hidden = false;
  if (text && message) text.textContent = message;
}

export function bindFallbackRetry() {
  document.getElementById('retry')?.addEventListener('click', () => window.location.reload());
}
