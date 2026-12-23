import {MathUtils} from 'three';
import {createIceLake} from '../scene/IceLake.js';
import {createWalk} from './BankWalk.js';

export function createLakeside(e,layer,back,wake,on,resetInput,refresh){
  const button=document.createElement('button');button.id='lake-visit';button.type='button';button.textContent='去湖边';button.hidden=true;layer.append(button);
  const skyName=layer.getAttribute('aria-label');
  let phase='Sky',known=false,m=0,water=null,contact=null,initMs=0;
  let walk=null;
  const response={played:false};
  const focus=node=>node.focus({preventScroll:true});
  function ui(stable){
    button.hidden=!known||!stable||phase!=='Sky';button.disabled=e.paused;
    layer.dataset.shore=phase;
    const enterForest = phase === 'Lake' && walk?.mode === 'Lake';
    const pair = phase === 'Lake' && walk?.canPair;
    if (phase !== 'Sky') wake.hidden = !stable || !(enterForest || pair);
    if (enterForest || pair) {
      wake.textContent = pair ? '一起看星' : '沿爪印走';
      wake.setAttribute('aria-keyshortcuts', pair ? 'T' : 'ArrowRight');
    } else wake.removeAttribute('aria-keyshortcuts');
    const inland=walk&&walk.mode!=='Lake';
    walk?.syncTrail();
    back.lastChild.data=phase==='Sky'?'回去':walk?.onTrail?'回到雪岸':inland?'回到湖边':'回到星空';
    if (walk?.onTrail) {
      const waiting = walk.trailState === 'Wait';
      const companion = walk.canPet && !e.paused;
      const proceed = waiting && !e.paused;
      layer.setAttribute('aria-label', '林间雪径' + (companion ? '，G 招呼小金毛，H 抚摸' : '') +
        (proceed ? '，右方向键继续' : '') + '，Escape 回到雪岸');
      layer.setAttribute('aria-keyshortcuts', (companion ? 'G H ' : '') + (proceed ? 'ArrowRight ' : '') + 'Escape');
      return;
    }
    const canWalk = enterForest && !e.paused;
    const canPlay = walk?.canPlay && !e.paused;
    const greet = walk?.canGreet && !e.paused;
    const ripple = water?.ripple && !e.paused;
    const shore = inland ? '林间雪岸，按 Escape 回到湖边' : '冬夜冰湖，按 Escape 回到星空';
    const palm = e.reducedMotion ? '' : '，抬爪时再按 G 击掌';
    const action = canPlay
      ? '，G 招呼小金毛' + palm + '，H 抚摸，N 接雪，T 一起看星星'
      : greet ? '，按 G 和小金毛打招呼' : '';
    const hint = shore + (canWalk ? '，右方向键沿爪印进入林间' : '') + (ripple ? '，按 Enter 拨水' : '') + action;
    layer.setAttribute('aria-label', phase === 'Sky' ? skyName : hint);
    if (phase === 'Lake') {
      const shortcuts = (canWalk ? 'ArrowRight ' : '') + (canPlay ? 'G H N T ' : greet ? 'G ' : '');
      layer.setAttribute('aria-keyshortcuts', shortcuts + (ripple ? 'Enter ' : '') + 'Escape');
    } else layer.removeAttribute('aria-keyshortcuts');
  }
  function cancel(event) {
    walk?.cancel(event);
    const p = contact;
    contact = null;
    if (p && layer.hasPointerCapture(p.id)) layer.releasePointerCapture(p.id);
  }
  function open(direct=false){
    if(!direct&&(!known||e.paused||phase!=='Sky'||button.hidden))return;
    resetInput();const start=performance.now();water=createIceLake(e,response);initMs=performance.now()-start;
    if(e.roamEnabled)walk=createWalk(e,layer,refresh);
    known=true;m=direct||e.reducedMotion?1:0;phase=m?'Lake':'ToLake';refresh();focus(layer);if(!direct)e.requestRender();
    if(direct&&e.atShore)walk?.right(true);
  }
  function reset(clear=true){
    walk?.dispose();walk=null;cancel();water?.dispose();water=null;phase='Sky';m=0;if(clear){known=false;response.played=false;}
  }
  function landed(){reset(false);refresh();focus(e.paused?layer:button);}
  function leave(){
    if (walk?.leave()) {
      resetInput();
      return true;
    }
    if(phase==='Sky')return false;
    resetInput();e.sound?.surface(true);phase='FromLake';refresh();focus(layer);
    if(e.paused||e.reducedMotion||!m){landed();if(e.paused)e.paintPausedReturn();}
    e.requestRender();return true;
  }
  function step(dt){
    if(!water)return;
    water.advance(dt);
    walk?.step(dt);
    if (phase === 'Lake' && walk?.canPlay && wake.hidden === walk.canPair) refresh();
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
    if(walk?.down(ev))return true;
    if(water.region(ev.clientX,ev.clientY)==='sky')return false;
    if(water.touch(ev.clientX,ev.clientY,true)){
      walk?.listen();
      contact={id:ev.pointerId,x:ev.clientX,y:ev.clientY};layer.setPointerCapture(ev.pointerId);focus(layer);
    }
    return true;
  }
  function drag(ev){
    if(walk?.drag(ev))return true;
    if(ev.pointerId!==contact?.id)return false;
    const dx=ev.clientX-contact.x,dy=ev.clientY-contact.y;
    if(Math.abs(dx)+Math.abs(dy)<.5)return true;
    const n=Math.min(48,Math.max(1,Math.ceil(Math.hypot(dx,dy)/12)));
    for(let i=1;i<=n;i++){
      const x=contact.x+dx*i/n,y=contact.y+dy*i/n;
      if(walk?.snow(x,y)||!water.touch(x,y,false,dx)){cancel();return true;}
    }
    contact.x=ev.clientX;contact.y=ev.clientY;return true;
  }
  on(button,'click',()=>open());
  return {open,ui,leave,step,route,drag,cancel,reset,
    get pan(){return walk?.pan||0;},get inForest(){return walk?.mode==='Forest';},
    get onTrail(){return !!walk?.onTrail;},
    right(){return phase==='Lake'&&!contact&&walk?.right();},
    get canPlay(){return !!walk?.canPlay;},get cue(){return walk?.cue;},
    pair(direct=false){return !contact&&walk?.pair(direct);},
    get canPet(){return !!walk?.canPet;},
    action(k){if(!contact&&!e.paused&&(k==='n'?walk?.canPlay:walk?.canPet))walk.action(k);},
    greet(){if(phase!=='Lake'||contact||e.paused||!walk?.canGreet)return false;walk.listen();return true;},
    hover(ev){if(phase==='Lake'&&!contact)walk?.hover(ev);},
    release(ev){if(!drag(ev))return false;cancel(ev);return true;},
    discover(){if(!known){known=true;refresh();}},
    paint(sky,z){if(water){water.update(this.amount,sky,z,this.pan,this.cue);walk?.paint(this.amount,sky.eye,sky.meteor);}},
    key(){if(walk?.onTrail)return true;if(phase==='Lake'&&!e.paused&&!contact&&(!walk||['Forest','Lake'].includes(walk.mode))&&!walk?.snow(water.target.x,water.target.y)&&water.touch(water.target.x,water.target.y,true))walk?.listen();return phase!=='Sky';},
    get phase(){return phase;},get amount(){return MathUtils.smootherstep(m,0,1);},get alive(){return water?.alive||!!walk?.ticking;},
    presented(){water?.presented();},
    snapshot(){return {phase,m,walk:walk?.snapshot(),...water?.snapshot()};},
    diagnostics(){return {phase,known,m,initMs,walk:walk?.snapshot(),responded:response.played,drag:!!contact,...water?.diagnostics()};}};
}
