import {MathUtils} from 'three';
import {createIceLake} from '../scene/IceLake.js';

export function createLakeside(e,layer,back,wake,on,resetInput,refresh){
  const button=document.createElement('button');button.id='lake-visit';button.type='button';button.textContent='去湖边';button.hidden=true;layer.append(button);
  const skyName=layer.getAttribute('aria-label');
  let phase='Sky',known=false,m=0,water=null,contact=null,initMs=0;
  const response={played:false};
  const focus=node=>node.focus({preventScroll:true});
  function ui(stable){
    button.hidden=!known||!stable||phase!=='Sky';button.disabled=e.paused;
    layer.dataset.shore=phase;
    if(phase!=='Sky')wake.hidden=true;
    back.lastChild.data=phase==='Sky'?'回去':'回到星空';
    layer.setAttribute('aria-label',phase==='Sky'?skyName:water?.ripple?'冬夜冰湖，轻拨水面，按 Enter 拨水，Esc 回到星空':'冬夜冰湖，Esc 回到星空');
  }
  function cancel(){const p=contact;contact=null;if(p&&layer.hasPointerCapture(p.id))layer.releasePointerCapture(p.id);}
  function open(direct=false){
    if(!direct&&(!known||e.paused||phase!=='Sky'||button.hidden))return;
    resetInput();const start=performance.now();water=createIceLake(e,response);initMs=performance.now()-start;
    known=true;m=direct||e.reducedMotion?1:0;phase=m?'Lake':'ToLake';refresh();focus(layer);if(!direct)e.requestRender();
  }
  function reset(clear=true){
    cancel();water?.dispose();water=null;phase='Sky';m=0;if(clear){known=false;response.played=false;}
  }
  function landed(){reset(false);refresh();focus(e.paused?layer:button);}
  function leave(){
    if(phase==='Sky')return false;
    resetInput();e.sound?.surface(true);phase='FromLake';refresh();focus(layer);
    if(e.paused||e.reducedMotion||!m){landed();if(e.paused)e.paintPausedReturn();}
    e.requestRender();return true;
  }
  function step(dt){
    if(!water)return;
    water.advance(dt);
    if(phase==='ToLake'){
      m=e.reducedMotion?1:Math.min(1,m+dt/2.26);
      if(m===1){phase='Lake';refresh();}
    }else if(phase==='FromLake'){
      m=e.reducedMotion?0:Math.max(0,m-dt/1.82);if(!m)landed();
    }
  }
  function route(ev){
    if(phase==='Sky')return false;
    if(phase!=='Lake')return true;
    if(water.region(ev.clientX,ev.clientY)==='sky')return false;
    if(water.touch(ev.clientX,ev.clientY,true)){
      contact={id:ev.pointerId,x:ev.clientX,y:ev.clientY};layer.setPointerCapture(ev.pointerId);focus(layer);
    }
    return true;
  }
  function drag(ev){
    if(ev.pointerId!==contact?.id)return false;
    const dx=ev.clientX-contact.x,dy=ev.clientY-contact.y;
    if(Math.abs(dx)+Math.abs(dy)<.5)return true;
    const n=Math.min(48,Math.max(1,Math.ceil(Math.hypot(dx,dy)/12)));
    for(let i=1;i<=n;i++)if(!water.touch(contact.x+dx*i/n,contact.y+dy*i/n,false,dx)){cancel();return true;}
    contact.x=ev.clientX;contact.y=ev.clientY;return true;
  }
  on(button,'click',()=>open());
  return {open,ui,leave,step,route,drag,cancel,reset,
    discover(){if(!known){known=true;refresh();}},
    paint(sky,z){if(water)water.update(this.amount,sky,z);},
    key(){if(phase==='Lake'&&!e.paused)water.touch(water.target.x,water.target.y,true);return phase!=='Sky';},
    get phase(){return phase;},get amount(){return MathUtils.smootherstep(m,0,1);},get alive(){return water?.alive;},
    presented(){water?.presented();},
    snapshot(){return {phase,m,...water?.snapshot()};},
    diagnostics(){return {phase,known,m,initMs,responded:response.played,drag:!!contact,...water?.diagnostics()};}};
}
