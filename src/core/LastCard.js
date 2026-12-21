// The keepsake belongs to this document, not to the live camera or render cache.
export function installLastCard(panel, { busy, onView }) {
  const actions = panel.querySelector('.reading-actions');
  const dialog = document.createElement('dialog');
  if (!actions || !dialog.showModal) return null;
  const save = panel.querySelector('#save-postcard');
  const opener = document.createElement('button');
  opener.type = 'button';
  opener.id = 'last-card';
  opener.hidden = true;
  opener.textContent = '回看上一张';
  opener.setAttribute('aria-haspopup', 'dialog');
  opener.setAttribute('aria-controls', 'keepsake');
  actions.append(opener);
  dialog.id = 'keepsake';
  dialog.setAttribute('aria-labelledby', 'keepsake-title');
  dialog.innerHTML = `
    <div class="keep-frame"><img alt="上一次保存的冬日明信片原图"></div>
    <div class="keep-tools">
      <div class="keep-overline" aria-hidden="true">A WINTER LETTER</div>
      <h2 id="keepsake-title">上一张明信片</h2>
      <p class="keep-meta"></p>
      <div class="keep-buttons">
        <button type="button" id="keep-save">再次保存</button>
        <button type="button" id="keep-share" hidden>分享原图</button>
        <button type="button" id="keep-back" autofocus>返回场景</button>
      </div>
      <button type="button" id="keep-forget">清除本页记录</button>
      <p class="keep-status" role="status"></p>
    </div>`;
  document.body.append(dialog);
  const $ = selector => dialog.querySelector(selector);
  const picture = $('img'), back = $('#keep-back'), share = $('#keep-share');
  const say = text => { $('.keep-status').textContent = text; };
  let card = null, previewURL = null, generation = 0, disposed = false;
  let downloadURL = null, releaseTimer, viewing = false;
  function releaseDownload() {
    clearTimeout(releaseTimer);
    if (downloadURL) URL.revokeObjectURL(downloadURL);
    downloadURL = null;
  }
  function close() {
    if (dialog.open) dialog.close();
    if (!viewing) return;
    viewing = false;
    generation++;
    picture.removeAttribute('src');
    if (previewURL) URL.revokeObjectURL(previewURL);
    previewURL = null;
    if (!disposed) {
      onView(false);
      (opener.hidden ? save : opener)?.focus();
    }
  }
  function originalFile() {
    return new File([card.blob], card.filename, { type: 'image/png' });
  }
  function canShare() {
    try {
      return typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [originalFile()] });
    } catch { return false; }
  }
  opener.addEventListener('click', () => {
    if (!card || disposed || busy() || viewing) return;
    const token = ++generation;
    try {
      viewing = true;
      previewURL = URL.createObjectURL(card.blob);
      picture.src = previewURL;
      $('.keep-meta').textContent = `PNG  ·  ${card.width} × ${card.height}  ·  仅本页保留`;
      share.hidden = !canShare();
      say('');
      dialog.showModal();
      onView(true);
      back.focus({ preventScroll: true });
      picture.decode?.().catch(() => {
        if (generation === token) say('预览暂不可用，仍可保存原图。');
      });
    } catch {
      close();
      panel.querySelector('#save-status').textContent = '回看暂不可用，请重试。';
    }
  });
  dialog.addEventListener('keydown', e => e.stopPropagation());
  dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
  dialog.addEventListener('close', () => { if (!dialog.open) close(); });
  back.addEventListener('click', close);
  $('#keep-save').addEventListener('click', () => {
    if (!card || !viewing) return;
    const link = document.createElement('a');
    try {
      downloadURL ??= URL.createObjectURL(card.blob);
      clearTimeout(releaseTimer);
      releaseTimer = setTimeout(releaseDownload, 2500);
      link.href = downloadURL;
      link.download = card.filename;
      link.hidden = true;
      dialog.append(link);
      link.click();
      say('已请求下载这张原图。');
    } catch { say('未能下载，请再试一次。'); }
    finally { link.remove(); }
  });
  share.addEventListener('click', async () => {
    if (!card || !viewing || share.disabled) return;
    const token = generation;
    share.disabled = true;
    try {
      const files = [originalFile()];
      if (!navigator.canShare({ files })) throw Error('unsupported');
      await navigator.share({ files });
      if (generation === token) say('已交给系统分享。');
    } catch (error) {
      if (generation === token) say(error.name === 'AbortError' ? '已取消分享。' : '无法分享，可再次保存原图。');
    } finally { share.disabled = false; }
  });
  $('#keep-forget').addEventListener('click', () => {
    card = null;
    opener.hidden = true;
    releaseDownload();
    close();
    panel.querySelector('#save-status').textContent = '已清除回看记录，下载的文件不受影响。';
  });
  return {
    // Experience serializes save requests. Replace only after the real download click.
    remember(result) {
      if (disposed || !result?.blob?.size || result.blob.type !== 'image/png') return;
      close();
      releaseDownload();
      const { blob, filename, width, height } = result;
      card = Object.freeze({ blob, filename, width, height });
      opener.hidden = false;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      close();
      releaseDownload();
      card = null;
      opener.remove();
      dialog.remove();
    },
  };
}
