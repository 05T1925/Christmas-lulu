import {MathUtils} from 'three';
import {createBank} from '../scene/SnowBank.js';
import {createCopse} from '../scene/Copse.js';
import {createDeer} from '../scene/Deer.js';
import {createForestAir} from '../scene/ForestAir.js';

export function createWalk(e,layer,refresh){
  const bank=createBank(e),show=e.params.get('deer')!=='off',still=e.params.get('deer')==='still';
  let mode='Lake',pan=0,start=0,goal=0,elapsed=0,duration=0,age=0,hold=null,trees=null,deer=null,buildMs=0;
  const focus=()=>layer.focus({preventScroll:true});
  let air=null;
  function clear(){deer?.dispose();trees?.dispose();air?.dispose();air=deer=trees=null;age=0;}
  function arrive(end){
    pan=end;mode=end?'Forest':'Lake';if(!end)clear();else if(e.reducedMotion||still)age=4.3;
    refresh();focus();
  }
  function move(end,fast=false){
    start=pan;goal=end;elapsed=0;mode=end?'ToForest':'FromForest';
    duration=(fast?1.28:end?2.52:1.98)*Math.max(.19,Math.abs(start-end));
    if(e.reducedMotion||e.paused||pan===end)arrive(end);else{refresh();focus();}
    if(e.paused)e.paintPausedReturn();else e.requestRender();
  }
  function drop(){const a=hold;hold=null;if(a&&layer.hasPointerCapture(a.id))layer.releasePointerCapture(a.id);}
  function cancel(){bank.over(false);layer.classList.remove('is-track');if(hold){drop();if(mode==='Dragging')move(0,true);}}
  function down(ev){
    if(mode==='Forest'){
      if(deer?.hit(ev.clientX,ev.clientY)){if(!still&&!e.reducedMotion)deer.attend();return true;}
      return bank.snow(ev.clientX,ev.clientY);
    }
    if(mode!=='Lake')return true;
    const touch=ev.pointerType!=='mouse';
    if(bank.hit(ev.clientX,ev.clientY,touch)){
      hold={id:ev.pointerId,x:ev.clientX,y:ev.clientY,t:ev.timeStamp,last:ev.clientX,at:ev.timeStamp,speed:0,touch,moved:false};
      layer.setPointerCapture(ev.pointerId);focus();return true;
    }
    return bank.snow(ev.clientX,ev.clientY);
  }
  function drag(ev){
    if(ev.pointerId!==hold?.id)return false;
    const a=hold,dx=a.x-ev.clientX,dy=ev.clientY-a.y;
    if(Math.hypot(dx,dy)>7)a.moved=true;
    if(mode!=='Dragging'&&dx>7&&dx>Math.abs(dy)*1.18){mode='Dragging';refresh();}
    if(mode==='Dragging'){
      pan=MathUtils.clamp(dx/(e.width*.62),0,1);
      const dt=ev.timeStamp-a.at;
      if(dt>0&&ev.type!=='pointerup'){a.speed=(a.last-ev.clientX)/dt;a.last=ev.clientX;a.at=ev.timeStamp;}
      e.requestRender();
    }
    if(ev.type==='pointerup'){
      const tap=!a.moved&&ev.timeStamp-a.t<650&&bank.hit(ev.clientX,ev.clientY,a.touch);
      const commit=pan>.40||(pan>.08&&a.speed>.37&&ev.timeStamp-a.at<105);
      drop();if(tap)move(1);else if(mode==='Dragging')move(commit?1:0,true);
    }
    return true;
  }
  function step(dt){
    if(mode==='Forest'){
      if(e.reducedMotion||still)age=4.3;else age+=dt;
      return;
    }
    if(mode!=='ToForest'&&mode!=='FromForest')return;
    elapsed+=dt;const t=e.reducedMotion?1:Math.min(1,elapsed/duration);
    pan=MathUtils.lerp(start,goal,MathUtils.smootherstep(t,0,1));if(t===1)arrive(goal);
  }
  function paint(k){
    bank.update(pan,k);
    if(!trees&&pan>0)trees=createCopse(e);
    if(!air&&pan>.08&&!e.reducedMotion)air=createForestAir(e);
    if(!deer&&pan>.16&&show){const begin=performance.now();deer=createDeer(e);buildMs=performance.now()-begin;}
    const quiet=e.reducedMotion||still;
    trees?.update(pan);deer?.update(pan,quiet?4.3:age,quiet);
    air?.update(pan,deer?.eye);
  }
  return {get mode(){return mode;},get pan(){return pan;},step,paint,down,drag,cancel,
    listen(){if(mode==='Forest'&&!still&&!e.reducedMotion)deer?.attend();},
    right(direct=false){if(mode==='Lake'&&!hold&&!e.paused){bank.over(false);layer.classList.remove('is-track');if(direct)arrive(1);else move(1);}return true;},
    leave(){if(mode==='Lake'&&!hold)return false;drop();if(mode!=='FromForest'||e.paused)move(0);return true;},
    hover(ev){if(ev.pointerType!=='mouse')return;const hot=mode==='Lake'&&!e.paused&&bank.hit(ev.clientX,ev.clientY,false);bank.over(hot);layer.classList.toggle('is-track',hot);},
    snow:bank.snow,
    snapshot(){return {mode,pan,age,buildMs,marks:bank.marks(),deer:deer?.snapshot(),hold:!!hold};},
    dispose(){drop();clear();bank.dispose();layer.classList.remove('is-track');}};
}
