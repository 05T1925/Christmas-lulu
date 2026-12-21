import './folio.css';
import './album.css';
import { makeDiptych } from './Diptych.js';

const labels = { tree: '圣诞树', crystal: '雪晶', scene: '冬夜' };
const valid = c => c?.blob instanceof Blob && c.blob.type === 'image/png' && c.blob.size > 8 && c.width > 0 && c.height > 0;
function matched(pin, last) {
  if (!pin || !last || pin.blob === last.blob || pin.width !== last.width || pin.height !== last.height) return null;
  if (pin.kind === 'tree' && last.kind === 'crystal') return [pin, last];
  if (pin.kind === 'crystal' && last.kind === 'tree') return [last, pin];
  return null;
}

export function installFolio(panel, { busy, onView, onForget, album = false, memory, onTurn }) {
  const modal = document.createElement('dialog');
  if (!modal.showModal) return null;
  const save = panel.querySelector('#save-postcard'), status = panel.querySelector('#save-status');
  const open = document.createElement('button');
  open.id = 'last-card'; open.type = 'button'; open.hidden = true;
  open.textContent = '回看上一张'; open.setAttribute('aria-haspopup','dialog'); open.setAttribute('aria-controls','folio');
  panel.querySelector('.reading-actions').append(open);
  modal.id = 'folio'; modal.setAttribute('aria-labelledby','folio-title');
  modal.innerHTML = `
    <div class="folio-stage">
      <button type="button" id="folio-paper" aria-label="翻看另一面">
        <span class="folio-leaf"><span class="folio-face"><img draggable="false"></span>
        <span class="folio-face folio-reverse"><img draggable="false"></span><span class="folio-edge"></span></span>
      </button>
    </div>
    <section class="folio-tools">
      <div class="folio-mark" aria-hidden="true"><i></i> WINTER POST <i></i></div>
      <h2 id="folio-title">冬日明信片</h2>
      <p id="folio-side" aria-live="polite" aria-atomic="true"></p>
      <p id="folio-hint"></p>
      <div class="folio-actions">
        <button id="folio-pin" type="button">固定这一面</button>
        <button id="folio-flip" type="button">翻看另一面</button>
        <button id="folio-save" type="button">保存这一面</button>
        <button id="folio-share" type="button" hidden>分享这一面</button>
        <button id="folio-both" type="button" hidden>保存双景明信片</button>
        <button id="folio-back" type="button" autofocus>返回场景</button>
      </div>
      <div class="folio-links"><button id="folio-select" type="button">重新选择</button><button id="folio-clear" type="button">清除</button></div>
      <p id="folio-note" role="status"></p>
    </section>`;
  document.body.append(modal);
  const at = id => modal.querySelector('#folio-'+id);
  const paper = at('paper'), leaf = paper.querySelector('.folio-leaf'), photos = [...paper.querySelectorAll('img')];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const tools = modal.querySelector('.folio-tools');
  const recall=document.createElement('button');
  recall.type='button';recall.id='folio-recall';recall.textContent='回到取景';recall.hidden=true;
  if(memory)at('save').before(recall);
  let more, drawer, caption;
  function options(expand,focus=false) {
    if(!album)return;
    drawer.hidden=!expand;more.setAttribute('aria-expanded',String(expand));
    if (expand) describe();
    if (focus) (expand?drawer.querySelector('button:not([hidden])'):more)?.focus({preventScroll:true});
  }
  if(album){
    modal.classList.add('album');
    drawer=document.createElement('div');drawer.id='album-options';drawer.hidden=true;
    const bar=document.createElement('div');bar.className='album-bar';
    more=document.createElement('button');more.id='folio-more';more.type='button';more.textContent='更多';
    more.setAttribute('aria-controls',drawer.id);more.setAttribute('aria-expanded','false');
    caption=document.createElement('span');caption.id='album-caption';caption.setAttribute('aria-live','polite');
    at('back').textContent='合信';at('back').setAttribute('aria-label','合信，返回当前场景');
    at('flip').textContent='翻面';at('flip').setAttribute('aria-label','翻面，翻看另一面');
    bar.append(at('back'),caption,at('flip'),more);
    drawer.append(at('side'),at('hint'),modal.querySelector('.folio-actions'),modal.querySelector('.folio-links'));
    tools.append(bar,drawer,at('note'));
    more.onclick=()=>options(drawer.hidden,true);
    modal.addEventListener('click',e=>{
      if(e.target.closest('a[download]'))return;
      if(!drawer.hidden&&!drawer.contains(e.target)&&e.target!==more)options(false);
    });
    // Native dialog cancellation also covers the device back gesture.
  }
  function checkReceipt(){
    recall.hidden=!memory || !viewing || !memory.available(visibleCard());
  }
  window.addEventListener('resize',checkReceipt);
  recall.onclick=()=>{
    if(!memory?.recall(visibleCard())) {checkReceipt();say('当前无法还原取景，仍可查看原图。');return;}
    close();if(!panel.hidden)document.getElementById('reading-toggle')?.click();
    document.getElementById('scene')?.focus({preventScroll:true});
  };
  let last = null, pin = null, pair = null, back = false, viewing = false, disposed = false;
  let generation = 0, request = 0, shareBusy = false;
  const urls = [], downloads = new Map();
  const say = text => { at('note').textContent = text; };
  const release = () => {
    photos.forEach(img => img.removeAttribute('src'));
    for (const url of urls.splice(0)) URL.revokeObjectURL(url);
  };
  function cancelDownloads() {
    for (const [url,timer] of downloads) { clearTimeout(timer); URL.revokeObjectURL(url); }
    downloads.clear();
  }
  function close() {
    if (modal.open) modal.close();
    if (!viewing) return;
    viewing = false; generation++; release();
    if (!disposed) { onView(false); (open.hidden ? save : open).focus(); }
  }
  function download(card) {
    const a = document.createElement('a');
    try {
      const url = URL.createObjectURL(card.blob);
      downloads.set(url,setTimeout(()=>{ URL.revokeObjectURL(url); downloads.delete(url); },2500));
      a.href = url; a.download = card.filename; a.hidden = true;
      modal.append(a); a.click(); say('已请求下载 PNG 原图。');
    } catch { say('下载未完成，请再试一次。'); } finally { a.remove(); }
  }
  // While reversing, the camera-facing plane, not the target angle, owns the click.
  function visibleCard() {
    if (!pair) return last;
    const transform = getComputedStyle(leaf).transform;
    const face = transform === 'none' ? 1 : new DOMMatrixReadOnly(transform).m11;
    return pair[face < 0 ? 1 : 0];
  }
  const fileFor = c => new File([c.blob],c.filename,{type:'image/png'});
  function describe() {
    const current = pair ? visibleCard() : last;
    const reverse = pair && current === pair[1];
    if (album) caption.textContent = pair ? (reverse?'02   /   雪晶':'01   /   圣诞树') : labels[current.kind];
    checkReceipt();
    at('side').textContent = `${pair ? (reverse ? '背面 · ' : '正面 · ') : ''}${labels[current.kind]}　${current.width} × ${current.height}`;
    photos.forEach((img,i)=>img.setAttribute('aria-hidden',String(i!==Number(!!reverse))));
    paper.setAttribute('aria-label',pair ? (reverse ? '雪晶背面，翻回圣诞树' : '圣诞树正面，翻看雪晶') : labels[current.kind]+'明信片');
    try { at('share').hidden = !navigator.share || !navigator.canShare?.({files:[fileFor(current)]}); }
    catch { at('share').hidden = true; }
  }
  function render() {
    const epoch = ++generation;
    release(); say(''); back = false; options(false);
    pair = matched(pin,last);
    const pinned = pin && last.blob === pin.blob;
    modal.dataset.paired = String(!!pair);
    paper.style.setProperty('--ratio', String(last.width/last.height));
    leaf.style.transition = 'none'; paper.dataset.back = 'false';
    photos[1].parentElement.hidden = !pair;
    paper.disabled = !pair;
    at('title').textContent = pair ? '双面冬日信' : '冬日明信片';
    at('pin').hidden = !!pin || last.kind === 'scene';
    at('flip').hidden = at('both').hidden = !pair; at('select').hidden = !pin;
    at('select').title = pair ? '保留当前面，返回场景重拍另一面' : '取消固定，重新选择';
    at('hint').textContent = pair ? '轻触翻面 · 重新选择会保留当前面' : !pin ? (last.kind === 'scene' ? '此构图可保存。拍下完整树景或雪晶即可配对。' : '固定后，拍下同画幅的另一景。') :
      (pinned ? '已固定' : pin.width !== last.width || pin.height !== last.height ? '尺寸不同，仍保留固定的' : '景别不匹配，仍保留固定的') + labels[pin.kind] + `。请补拍 ${pin.width} × ${pin.height} 的${pin.kind === 'tree'?'雪晶':'树景'}。`;
    const views = pair || [last];
    for (const [i,c] of views.entries()) {
      const url = URL.createObjectURL(c.blob); urls.push(url);
      photos[i].alt = labels[c.kind]+'明信片'; photos[i].src = url;
    }
    describe();
    void leaf.offsetWidth; leaf.style.transition = '';
    Promise.all(views.map((_,i)=>photos[i].decode?.())).catch(()=>{if (epoch===generation) say('预览未就绪，仍可保存原图。');});
  }
  function flip() {
    if (!pair || !viewing) return;
    options(false); back = !back; paper.dataset.back = String(back);
    onTurn?.();
    say('');
    const transition = leaf.getAnimations().find(a => a.transitionProperty === 'transform');
    if (motion.matches || !transition) { describe(); return; }
    const epoch = generation, target = back;
    if(album) caption.textContent='翻面中';
    recall.hidden=true;
    at('side').textContent = `翻面中　${last.width} × ${last.height}`;
    paper.setAttribute('aria-label','翻面中，再次轻触可反向');
    transition.finished.then(() => {
      if (viewing && epoch === generation && target === back) describe();
    }, () => {}); // Interrupted motion is owned by the new transition.
  }
  // A travelling shadow is confined to the paper's outer edge.
  leaf.addEventListener('transitionrun', () => {
    for (const a of paper.getAnimations()) a.cancel();
    if (!motion.matches) paper.animate([
      { boxShadow:'0 12px 26px #0000' },{ boxShadow:'0 20px 38px #0005',offset:.42 },{ boxShadow:'0 12px 26px #0000' },
    ],{duration:640,easing:'ease-in-out'});
  });
  open.addEventListener('click',()=>{
    if (busy() || !last || disposed || viewing) return;
    try {
      viewing = true; render(); modal.showModal(); onView(true);
      (pair ? at('flip') : album ? more : !at('pin').hidden ? at('pin') : at('back')).focus({preventScroll:true});
    } catch { close(); status.textContent = '暂时无法打开回看，请重新尝试。'; }
  });
  at('pin').onclick = () => {
    if (!viewing || last.kind==='scene') return;
    pin = last; request++; close(); status.textContent = `已固定${labels[pin.kind]}，请保持画幅，保存另一景。`;
    if (!panel.hidden) document.getElementById('reading-toggle')?.click();
    document.getElementById('scene')?.focus({preventScroll:true});
  };
  at('select').onclick = () => {
    // A user can keep either side when replacing its counterpart. This is not a new download.
    if (pair) pin = visibleCard(); else pin = null;
    if (pair) {
      request++; close(); status.textContent = `已固定${labels[pin.kind]}，下次保存可替换另一面。`;
      if (!panel.hidden) document.getElementById('reading-toggle')?.click();
      document.getElementById('scene')?.focus({preventScroll:true});
    } else { render(); if(album)options(true,true);else (at('pin').hidden ? at('back') : at('pin')).focus(); }
  };
  at('flip').onclick = paper.onclick = flip;
  at('both').onclick = async () => {
    const button = at('both');
    if (!pair || !viewing || button.disabled) return;
    const captured = pair, id = generation;
    const current = () => !disposed && viewing && generation === id && pair === captured;
    button.disabled = true; say('正在拼合两幅原图…');
    try {
      const result = await makeDiptych(captured, photos, current, album);
      if (result && current()) download(result);
    } catch {
      if (current()) say('暂时无法拼合，可分别保存两面。');
    } finally { button.disabled = false; }
  };
  at('back').onclick = close;
  at('save').onclick = () => { if (viewing) download(visibleCard()); };
  at('share').onclick = async () => {
    if (shareBusy || !viewing) return;
    const epoch = generation, card = visibleCard();
    shareBusy = at('share').disabled = true;
    try {
      const files = [fileFor(card)]; if (!navigator.canShare({files})) throw Error('unsupported');
      await navigator.share({files});
      if (epoch===generation) say('已交给系统分享。');
    } catch (e) {
      if (epoch===generation) say(e.name==='AbortError'?'已取消分享。':'当前无法分享，请保存原图。');
    } finally { shareBusy = at('share').disabled = false; }
  };
  at('clear').onclick = () => {
    request++; pin = last = pair = null; open.hidden = true;
    close(); cancelDownloads(); onForget(); status.textContent = '本页记录已清除，下载文件不受影响。';
  };
  modal.addEventListener('keydown',e=>{
    e.stopPropagation();
    if (pair && ['ArrowRight','ArrowLeft'].includes(e.key) && !e.repeat) { e.preventDefault(); flip(); }
  });
  modal.addEventListener('cancel',e=>{
    e.preventDefault();
    if (album && !drawer.hidden) options(false,true); else close();
  });
  modal.addEventListener('close',()=>{ if (!modal.open) close(); });
  const settle = () => {
    if (!motion.matches) return;
    for (const a of leaf.getAnimations()) a.finish();
    for (const a of paper.getAnimations()) a.cancel();
    if (viewing) describe();
  };
  motion.addEventListener('change',settle);
  return {
    begin(){ return ++request; },
    current(id){ return !disposed && request === id; },
    remember(result,id){
      if (disposed || id!==request || !valid(result)) return;
      request++; close(); cancelDownloads();
      const {blob,width,height,kind,filename} = result;
      last = Object.freeze({blob,width,height,kind,filename}); pair = matched(pin,last);
      open.hidden = false;
      return pair ? '双面冬日信已配好，点「回看上一张」翻阅。' : pin ? '已保存，回看可查看配对状态。' : '';
    },
    dispose(){
      disposed = true; request++; close(); pin = last = pair = null; cancelDownloads();
      window.removeEventListener('resize',checkReceipt);
      motion.removeEventListener('change',settle); modal.remove(); open.remove();
    },
  };
}
