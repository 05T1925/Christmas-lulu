import './quiet.css';

export function installQuietMenu(evening, onSky, sound, cabin, gaze) {
  const root=document.querySelector('.controls'), pause=document.getElementById('pause-toggle');
  const toggle=document.createElement('button'), box=document.createElement('div');
  const panel=document.getElementById('reading-panel'), reader=document.getElementById('reading-toggle');
  const label=(node,value)=>node.setAttribute('aria-label',value);
  toggle.id='scene-menu';toggle.type='button';toggle.setAttribute('aria-controls','scene-tools');
  toggle.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="1.4" stroke-linecap="round"><path d="M3 8.5h18M9 15.5h12"/></svg>';
  box.id='scene-tools';box.setAttribute('role','group');label(box,'取景与冬日信');
  for(const id of ['focus-snowflake','reading-toggle','zoom-in','zoom-out','zoom-reset']){
    const button=document.getElementById(id),text=document.createElement('span');text.className='tool-caption';
    text.textContent=({'zoom-in':'放大','zoom-out':'缩小','zoom-reset':'重置视角','reading-toggle':'阅读与保存','focus-snowflake':'靠近雪晶'})[id];
    button.append(text);box.append(button);
  }
  const closeReader=document.createElement('button');closeReader.id='close-reader';closeReader.type='button';label(closeReader,'关闭阅读');closeReader.textContent='×';panel.prepend(closeReader);
  root.prepend(pause,toggle,box);
  const abort=new AbortController(),listen=(n,t,f,o={})=>n.addEventListener(t,f,{...o,signal:abort.signal});
  if(evening){
    function action(id,path){
      const b=document.createElement('button'); b.type='button'; b.className='atmosphere'; b.id=id;
      b.innerHTML=`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg><span class="tool-caption"></span>`;
      box.insertBefore(b, document.getElementById('zoom-in'));
      return b;
    }
    if(cabin){
      const walk=action('visit-cabin','M2 11 12 3l10 8M5 9v11h14V9M10 20v-7h4v7M16 6V3h2v5');
      walk.lastElementChild.textContent='沿雪径去木屋';
      listen(walk,'click',()=>cabin.enter());
    }
    if(gaze){
      const look=action('star-visit','M4 17l7-11 9 7M9 6h4M11 4v4M2 17h4M4 15v4M18 13h4M20 11v4');
      look.lastElementChild.textContent='抬头看星';listen(look,'click',()=>gaze.enter('Tree'));
    }
    const sky=action('night-toggle','M20.7 14.4A9 9 0 0 1 9.6 3.3a9 9 0 1 0 11.1 11.1ZM17 3v6m-3-3h6');
    const refresh=()=>{sky.lastElementChild.textContent=evening.target?'回到暮色':'入夜';};
    refresh();listen(sky,'click',()=>{onSky();refresh();});
    const wind=action('sound-toggle','M2 8h10a3 3 0 1 0-3-3M3 12h16a2 2 0 1 0-2-2M5 16h8a2.5 2.5 0 1 1-2.5 2.5');
    sound.subscribe(()=>{
      wind.setAttribute('aria-pressed',String(sound.enabled));
      wind.lastElementChild.textContent='风雪声 · '+(sound.fault?'不可用':sound.enabled?'开':'关');
      wind.disabled=sound.fault;
    });
    listen(wind,'click',()=>sound.toggle());
  }
  function show(value,focus=false){
    box.hidden=!value;toggle.setAttribute('aria-expanded',String(value));label(toggle,value?'收起操作菜单':'展开操作菜单');
    if(value){
      const focusBtn=document.getElementById('focus-snowflake');
      const title=focusBtn.classList.contains('is-active')?'返回原视角':'靠近雪晶';
      focusBtn.lastElementChild.textContent=title;label(focusBtn,title);
      const reading=panel.hidden?'阅读与保存':'关闭阅读';
      reader.lastElementChild.textContent=reading;label(reader,reading);
    }
    if(value)gaze?.sync();
    if(value && cabin){
      cabin.syncEntry();
      box.scrollTop=0;
    }
    if(focus)(value?box.querySelector(cabin?.active?'#night-toggle':'button'):toggle).focus({preventScroll:true});
  }
  show(false);
  listen(toggle,'click',()=>{
    if(!panel.hidden&&!root.closest('#reading-panel')){reader.click();toggle.focus({preventScroll:true});return;}
    show(box.hidden,true);
  });
  listen(closeReader,'click',()=>{reader.click();toggle.focus({preventScroll:true});});
  listen(box,'click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b===reader){show(false);if(!panel.hidden)closeReader.focus({preventScroll:true});else toggle.focus({preventScroll:true});}
    else if(!['zoom-in','zoom-out'].includes(b.id))show(false,!['visit-cabin','star-visit'].includes(b.id));
  });
  listen(document,'pointerdown',e=>{if(!root.contains(e.target))show(false);}, {capture:true});
  listen(root,'focusout',e=>{if(e.relatedTarget&&!root.contains(e.relatedTarget))show(false);});
  listen(document,'keydown',e=>{
    if(e.key!=='Escape'||document.querySelector('dialog[open]'))return;
    if(e.repeat && cabin?.active){e.preventDefault();e.stopPropagation();return;}
    if(!box.hidden){show(false,true);}else if(!panel.hidden){reader.click();toggle.focus({preventScroll:true});}else if(cabin?.active)cabin.leave();else return;
    e.preventDefault();e.stopPropagation();
  },{capture:true});
  return ()=>abort.abort();
}
