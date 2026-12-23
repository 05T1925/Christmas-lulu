import * as T from 'three';
import {createTaurus} from '../scene/Taurus.js';
import {createNightCamera} from './NightCamera.js';
import {createLakeside} from './Lakeside.js';
import './stargaze.css';

const {smootherstep:ease,clamp}=T.MathUtils;
const focus=el=>el?.focus({preventScroll:true});
const sillPosition=t=>1.48*ease(t,.105,.64)-.24;
export function createStargaze(e){
  const cam=e.camera,body=document.body,abort=new AbortController();
  const on=(n,key,fn,capture=false)=>n.addEventListener(key,fn,{capture,signal:abort.signal});
  let state='Idle',source=null,receipt=null,sky=null,progress=0,age=-10,full=false,pending=e.atStars;
  let layer,back,wake,label,entry,stroke=null,rounds=0,dead=false,restoreFocus=null;
  const target=new T.Quaternion(),up=new T.Vector3(0,1,0),side=new T.Vector3(),chartPose=new T.Quaternion();
  let spark,sill,leaf,match=null,readyAt=0,replyAt=null,responded=false,started=false;
  let lastPaint=-1,lake=null,photo=null;
  let pairedReveal = false;
  const lower=new T.Quaternion(),xAxis=new T.Vector3(1,0,0);
  const stable=()=>state==='Observing'||state==='Revealing'||state==='Resting';
  const active=()=>state!=='Idle';
  function valid(origin,z=e.interaction.getDiagnostics()){
    if(dead||active()||e.disposed||e.failed||document.hidden||e.sleeping||e.paused||e.pureMode||e.postcardSaving||e.viewingCard||e.tour.active||!e.readingPanel.hidden||document.querySelector('dialog[open]'))return false;
    if(e.journey?.saving)return false;
    if(origin==='Note')return e.journey?.stableNote;
    return !e.journey?.active&&z.settled&&!z.pointerCount&&!z.shift&&!z.recalling&&!z.viewReturn.active&&z.zoom<.25&&z.zoomTarget<.25&&e.gather>.999&&e.targetGather===1&&e.storyProgress>=.999&&!['returning','falling'].includes(e.reply.state);
  }
  function sync(z){
    if(!entry||entry.parentNode.hidden)return;
    const disabled=!valid('Tree',z);if(disabled!==entry.disabled)entry.disabled=disabled;
  }
  function cancel(event) {
    lake?.cancel(event);
    const s = stroke;
    stroke = null;
    if (s && layer.hasPointerCapture(s.id)) layer.releasePointerCapture(s.id);
  }
  function ui(){
    layer.classList.remove('is-over');layer.hidden=!active();wake.disabled=e.paused||state==='Entering'||state==='Returning';
    wake.hidden=!(state==='Observing'||state==='Resting');
    wake.textContent=state==='Resting'?'再看一次':'唤星';
    back.disabled=state==='Returning'&&!e.paused;
    lake?.ui(stable());
    photo?.ui(!stable()?'':lake?.phase==='Lake'?(lake.inForest?'shore':'lake'):!lake||lake.phase==='Sky'?'sky':'');
  }
  function enter(origin,direct=false){
    if(dead||active()||(!direct&&!valid(origin)))return;
    const view=e.interaction.currentView();
    receipt={view,eye:cam.position.toArray(),rotation:cam.quaternion.toArray(),target:e.interaction.target.toArray(),sky:e.evening.snapshot(),skyTarget:e.evening.target,focus:document.activeElement?.id,note:origin==='Note'?e.journey.diagnostics().note.clock:null};
    source=origin;progress=direct||e.reducedMotion?1:0;age=-10;full=direct&&e.params.get('reveal')==='full';
    if(full)age=3.54;
    state=progress===1?(full?'Revealing':'Observing'):'Entering';
    e.interaction.cancelPointers();e.journey?.cancel();e.interaction.applyTourTarget(view,true);e.invitation.interrupt();
    const begin=performance.now();sky=createTaurus(e);readyAt=performance.now()-begin;started=false;lastPaint=-1;
    target.setFromEuler(new T.Euler(.695,view.yaw-.135,0,'YXZ'));
    if(origin==='Note'){
      leaf=document.getElementById('note-stage');match=null;sill.hidden=spark.hidden=false;
    }
    restoreFocus=document.getElementById(origin==='Note'?'note-stars':'scene-menu');
    body.classList.add('gazing');e.canvas.inert=true;
    for(const el of [document.getElementById('cabin-bar'),document.getElementById('note-stage')])if(el)el.inert=true;
    ui();focus(layer);if(direct&&e.atLake)lake?.open(true);
    if(direct&&e.atShore&&e.params.get('view')==='together'&&lake?.pair(true)){
      pairedReveal = true;
      full=true;age=3.55;state='Revealing';ui();
    }
    if(direct&&e.atShore&&e.params.get('view')==='snow'){
      lake?.action('n');ui();
    }
    if(!direct)e.requestRender();
  }
  function finish(){
    pairedReveal = false;
    cancel();lake?.reset();sky?.dispose();sky=null;
    if(!dead)e.interaction.applyTourTarget(receipt.view,true);
    if(source==='Tree'){e.snow.shelter(0);e.tree.setAway(false);e.ground.setAway(false);}
    e.aurora.lookUp(0,0);e.environment.lookUp(0);
    e.canvas.inert=source==='Note';body.classList.remove('gazing');
    for(const node of [document.getElementById('cabin-bar'),document.getElementById('note-stage')])if(node)node.inert=false;
    if(leaf){leaf.style.removeProperty('clip-path');leaf.style.removeProperty('transform');leaf=null;}
    sill.hidden=spark.hidden=true;match=null;replyAt=null;
    label.hidden=true;label.textContent='';state='Idle';source=null;progress=0;age=-10;full=false;receipt=null;ui();
    if(!dead){
      if(restoreFocus?.disabled && e.paused)focus(e.pauseButton);else focus(restoreFocus);
      e.updateReadingLayout();
    }
    restoreFocus=null;
  }
  function leave(){
    if(!active())return;
    if(lake?.leave())return;
    cancel();state='Returning';full=false;ui();lastPaint=-1;
    if(e.paused){finish();e.paintPausedReturn();return;}
    if(e.reducedMotion||progress===0){finish();}
    e.requestRender();
  }
  function trigger(){
    if(e.paused||document.hidden||e.sleeping)return;
    if(lake?.canPlay){
      if(!lake.pair())return;
      pairedReveal = true;
      cancel();state='Observing';age=-10;full=false;focus(layer);
      if(e.reducedMotion)reveal();else ui();
    }else if(state==='Observing'||state==='Resting')reveal();
  }
  function reveal(fromTouch=true){
    if(fromTouch)cancel();
    state='Revealing';age=e.reducedMotion?3.54:0;full=e.reducedMotion;rounds++;ui();
    if(fromTouch){focus(layer);e.requestRender();}
  }
  function step(dt){
    if(!active())return;
    lake?.step(dt);
    if (pairedReveal && !lake?.cue?.paired) {
      pairedReveal = false;
      full = false;
      age = e.reducedMotion || age < 3.28 ? -10 : Math.max(3.91, age);
      state = 'Observing';
      ui();
    }
    if (state === 'Observing' && age >= 0) {
      age += dt * 2.2;
      if (e.reducedMotion || age >= 7) age = -10;
    }
    if(lake?.cue?.fire&&lake.canPlay&&!e.paused)reveal(false);
    if(state==='Returning'){
      progress=e.reducedMotion?0:Math.max(0,progress-dt/1.95);if(!progress)finish();
    }else if(state==='Entering'){
      progress=e.reducedMotion?1:Math.min(1,progress+dt/(source==='Tree'?2.68:2.45));
      if(progress===1){state='Observing';ui();}
    }else if(state==='Revealing'){
      if(e.reducedMotion){full=true;age=3.54;}
      if(!full)age=Math.min(7,age+dt);
      if(!responded&&age>=2.8&&!full){responded=true;replyAt=e.time;}
      if(age>=7){state='Resting';ui();}
    }
  }
  // Track the real blind emboss, not an assumed viewport position. The sill
  // crosses the live paper and table together; no frozen copy of the letter.
  function throughWindow(t){
    if(t===lastPaint&&match?.w===e.width&&match.h===e.height)return;
    lastPaint=t;
    if(!match||match.w!==e.width||match.h!==e.height){
      leaf.style.removeProperty('transform');
      const node=document.getElementById('stationery'),box=node.getBoundingClientRect();
      const dx=node.offsetWidth*(.1225-.5),dy=node.offsetHeight*(.885-.5);
      const angle=-1.05*Math.PI/180;
      match={w:e.width,h:e.height,x:box.left+box.width*.5+dx*Math.cos(angle)-dy*Math.sin(angle),y:box.top+box.height*.5+dy*Math.cos(angle)+dx*Math.sin(angle)};
    }
    const shift=ease(t,.035,.55)*e.height*.205;
    const edge=sillPosition(t);
    leaf.style.transform=`translateY(${shift}px)`;
    leaf.style.clipPath=`inset(${Math.max(0,100*(edge-shift/e.height))}% 0 0 0)`;
    sill.style.transform=`translateY(${edge*e.height}px)`;
    const blend=ease(t,.12,.89),point=sky.eye;
    const x=T.MathUtils.lerp(match.x,point.x,blend),y=T.MathUtils.lerp(match.y+shift*.46,point.y,blend);
    spark.style.transform=`translate3d(${x}px,${y}px,0)`;
    spark.style.opacity=String(ease(t,.035,.19)*(1-ease(t,.77,.94)));
    if(t===1){spark.hidden=sill.hidden=true;}else{spark.hidden=sill.hidden=false;}
  }
  function direct(z){
    if(pending){pending=false;enter('Tree',true);}
    if(!active()){sync(z);return;}
    const t=progress,isNote=source==='Note',rise=ease(t,.02,.995);
    const fade=isNote?ease(t,.14,.75):ease(t,.16,.85);
    if(!isNote){
      side.setFromMatrixColumn(cam.matrixWorld,0);
      cam.position.addScaledVector(side,.67*Math.sin(rise*Math.PI)).addScaledVector(up,.54*rise);
      cam.quaternion.slerp(target,rise);e.snow.shelter(.49*ease(t,.02,.68));
      e.ground.setAway(t>.64);e.tree.setAway(t>.93);
    }else{
      // A matched view across the sill, without moving the lens through walls.
      cam.quaternion.slerp(target,.048*ease(t,.04,.53)+.952*ease(t,.535,.985));
    }
    const shore=lake?.amount||0;
    if(shore>0)cam.quaternion.multiply(lower.setFromAxisAngle(xAxis,-.036*shore));
    const pair=lake?.cue,view=pair?.view||0,light=pair?.light||0;
    if(lake?.pan)cam.rotateY(-lake.pan*.041*cam.aspect);
    if(view){cam.rotateX(-.045*view);cam.rotateY(-.016*view*cam.aspect);}
    cam.updateMatrixWorld();
    const strength = age < 0 ? 0 : 1 - ease(age, 3.91, 6.95);
    // Dismiss the caption during the crouch, before the head rises through it.
    const captionFade = state === 'Observing' ? ease(age, 3.91, 4.17) : ease(age, 4.61, 6.66);
    const title = ease(age, 2.84, 3.42) * (1 - captionFade);
    const daylight=ease(t,.04,.76);
    e.evening.uniforms.uDusk.value.lerp(midnight,daylight);e.evening.uniforms.uTrail.value=-1;
    const glint=replyAt===null||e.reducedMotion?0:ease(e.time-replyAt,0,.55)*(1-ease(e.time-replyAt,.56,1.97));
    e.aurora.lookUp(fade,strength,shore,e.params.get('skywave')==='off'?0:light);e.environment.lookUp(fade,glint);
    if(!started&&t>.03&&t<.5){
      started=true;sky.group.visible=true;
      for(const child of sky.group.children)child.visible=true;
      e.post.prepareLocal(sky.group);
    }
    if(isNote&&!shore){
      chartPose.setFromAxisAngle(side.set(1,0,0),.102*(1-ease(t,.27,.93))).premultiply(cam.quaternion);
    }else chartPose.copy(target);
    const warmth=1+.53*light+.39*(pair?.lead||0)*(1-view);
    sky.update(chartPose,ease(t,isNote?.13:.19,isNote?.65:.89),age,strength,(isNote?ease(t,.73,.94):1)*warmth,shore,view);
    lake?.paint(sky,z);
    if(isNote)throughWindow(t);
    const visible=title>.001&&t>.59;
    if(visible){
      if(state==='Revealing')lake?.discover();
      if(label.hidden){label.innerHTML='金牛座<span lang="en">Taurus</span>';label.hidden=false;}
      label.style.opacity=String(title*ease(t,.59,1));
      const {x,y}=sky.eye,small=e.width/e.height<.95,shortH=e.height<380;
      const offset=small?.29*e.width:shortH?Math.min(.21*e.width,.36*e.height):Math.min(.258*e.width,.455*e.height);
      const topSafe=small?Math.max(96,e.height*.155):shortH?Math.max(58,e.height*.20):Math.max(84,e.height*.16);
      const botSafe=small?e.height*.50:shortH?e.height*.31:e.height*.62;
      // Leave the lower sky to the raised muzzle and crown. In landscape the
      // Pleiades sit above them, so keep both lines clear of the cluster too.
      const pairedLimit = small ? .30*e.height : Math.min(.26*e.height, sky.m45.y-52);
      const bottom = T.MathUtils.lerp(botSafe, pairedLimit, ease(view,.16,.74));
      const rightSafe=e.width-Math.max(76,small?84:96);
      label.style.left=clamp(x+offset,76,rightSafe)+'px';
      label.style.top=clamp(y+((small?-.088:shortH?-.18:-.025)-shore*(small?.006:shortH?.09:.068))*e.height,topSafe,Math.max(topSafe,bottom))+'px';
    }else if(!label.hidden){label.hidden=true;label.textContent='';}
  }
  const midnight=new T.Vector4(1,1,1,1);
  function hit(x,y){
    const a=stroke,b=sky.eye,dx=x-a.x,dy=y-a.y;
    const t=clamp(((b.x-a.x)*dx+(b.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
    a.hit ||= Math.hypot(a.x+dx*t-b.x,a.y+dy*t-b.y)<=a.radius;a.x=x;a.y=y;
  }
  function install(){
    entry=document.getElementById('star-visit');
    layer=document.createElement('section');layer.id='star-sky';layer.tabIndex=-1;layer.hidden=true;
    layer.setAttribute('aria-label','冬夜星空，触碰暖色星点或按 Enter 唤星，Esc 回去');
    layer.innerHTML='<button type="button" id="star-back"><svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor"><path d="M18 10H2m7-7-7 7 7 7"/></svg>回去</button><div id="star-label" aria-live="polite" hidden></div><button id="star-wake" type="button">唤星</button>';
    document.getElementById('experience').append(layer);[back,label,wake]=layer.children;
    sill=document.createElement('div');sill.id='star-sill';spark=document.createElement('div');spark.id='star-spark';
    for(const n of [sill,spark]){n.hidden=true;n.setAttribute('aria-hidden','true');layer.prepend(n);}
    if(e.lakeEnabled)lake=createLakeside(e,layer,back,wake,on,cancel,ui);
    if(e.photoEnabled)photo=createNightCamera(e,layer,on,()=>({state,age,source,progress,
      main:sky.eye.toArray(),cluster:sky.m45.toArray(),lake:lake?.snapshot()}));
    if(e.lakeEnabled)on(document,'pointerdown',ev=>{if(!ev.isPrimary&&active())cancel();},true);
    on(wake,'click',()=>{
      if (lake?.phase === 'Lake' && !lake.inForest) lake.right();
      else trigger();
    });
    on(back,'click',leave);on(window,'blur',cancel);on(window,'pagehide',cancel);
    on(layer,'pointerdown',ev=>{
      if(!ev.isPrimary||ev.button!==0||stroke){cancel();return;}
      if(ev.target!==layer||e.paused||document.hidden||e.sleeping)return;
      if(lake?.route(ev)||(!['Observing','Resting'].includes(state)&&!(lake?.canPlay&&full)))return;
      if(lake?.inForest&&ev.clientY>Math.max(.57*e.height,sky.eye.y+30))return;
      stroke={id:ev.pointerId,x:ev.clientX,y:ev.clientY,radius:ev.pointerType==='mouse'?15:24,hit:false};
      layer.setPointerCapture(stroke.id);hit(stroke.x,stroke.y);
    });
    on(layer,'pointermove',ev=>{
      if(lake?.drag(ev))return;
      lake?.hover(ev);
      if(ev.pointerType==='mouse'&&!stroke&&sky&&!e.paused){
        const hot=(!wake.hidden||lake?.phase==='Lake'&&state==='Resting')&&Math.hypot(ev.clientX-sky.eye.x,ev.clientY-sky.eye.y)<=15;
        layer.classList.toggle('is-over',hot);
      }
      if(ev.pointerId!==stroke?.id)return;
      for(const v of ev.getCoalescedEvents?.()||[])hit(v.clientX,v.clientY);
      hit(ev.clientX,ev.clientY);
    });
    on(layer,'pointerup',ev=>{if(lake?.release(ev))return;if(ev.pointerId!==stroke?.id)return;hit(ev.clientX,ev.clientY);const lit=stroke.hit;cancel();if(lit)trigger();});
    for(const k of ['pointercancel','lostpointercapture','wheel'])on(layer,k,cancel);
    on(window,'keydown',ev=>{
      if(!active()||ev.ctrlKey||ev.metaKey||ev.altKey)return;
      if(ev.key==='Tab'||(ev.target instanceof HTMLButtonElement&&['Enter',' '].includes(ev.key)))return;
      ev.stopImmediatePropagation();ev.preventDefault();if(ev.repeat)return;
      if(ev.key==='ArrowRight'&&lake?.right())return;
      const code=ev.key.toLowerCase();
      if(lake?.canPlay&&code==='t'){trigger();return;}
      if(lake?.canPet&&['g','h','n'].includes(code)){lake.action(code);return;}
      if(code==='g'&&lake?.greet())return;
      if(ev.key==='Escape')leave();else if(ev.key==='Enter'){if(!lake?.key())trigger();}else if(ev.key===' '||ev.key.toLowerCase()==='p')e.togglePause();
    },true);
  }
  return {install,sync,enter,cancel,step,direct,pause(){cancel();if(active())ui();},
    get progress(){return progress;},get sill(){return sillPosition(progress);},get active(){return active();},
    get forest(){return lake?.pan||0;},
    get needsFrame(){return !!lake?.alive;},get lakeAmount(){return lake?.amount||0;},
    presented(id,detail,lock){if(active()){photo?.presented(id,detail,lock);lake?.presented();}},
    diagnostics(){return {state,source,progress,age,rounds,receipt,readyAt,responded,photo:photo?.diagnostics(),lake:lake?.diagnostics(),stroke:!!stroke,shown:!label.hidden,...sky?.diagnostics()};},
    dispose(){if(dead)return;dead=true;if(active())finish();photo?.dispose();abort.abort();layer?.remove();}
  };
}
