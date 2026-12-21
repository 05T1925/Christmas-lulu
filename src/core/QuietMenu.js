import './quiet.css';

export function installQuietMenu() {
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
  function show(value,focus=false){
    box.hidden=!value;toggle.setAttribute('aria-expanded',String(value));label(toggle,value?'收起操作菜单':'展开操作菜单');
    if(value){
      const focusBtn=document.getElementById('focus-snowflake');
      const title=focusBtn.classList.contains('is-active')?'返回原视角':'靠近雪晶';
      focusBtn.lastElementChild.textContent=title;label(focusBtn,title);
      const reading=panel.hidden?'阅读与保存':'关闭阅读';
      reader.lastElementChild.textContent=reading;label(reader,reading);
    }
    if(focus)(value?box.querySelector('button'):toggle).focus({preventScroll:true});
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
    else if(!['zoom-in','zoom-out'].includes(b.id))show(false,true);
  });
  listen(document,'pointerdown',e=>{if(!root.contains(e.target))show(false);}, {capture:true});
  listen(root,'focusout',e=>{if(e.relatedTarget&&!root.contains(e.relatedTarget))show(false);});
  listen(document,'keydown',e=>{
    if(e.key!=='Escape'||document.querySelector('dialog[open]'))return;
    if(!box.hidden){show(false,true);}else if(!panel.hidden){reader.click();toggle.focus({preventScroll:true});}else return;
    e.preventDefault();e.stopPropagation();
  },{capture:true});
  return ()=>abort.abort();
}
