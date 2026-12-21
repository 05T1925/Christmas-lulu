import * as T from 'three';
import {CONFIG} from '../config.js';
import {createCabin} from '../scene/Cabin.js';
import './cabin.css';
import {createDeskNote} from './DeskNote.js';

const V=T.Vector3, ease=T.MathUtils.smootherstep,mix=T.MathUtils.lerp;
const clamp=T.MathUtils.clamp;
const fract=x=>x-Math.floor(x),hash=x=>fract(Math.sin(x*127.1)*43758.5453123);
const noise=x=>mix(hash(Math.floor(x)),hash(Math.floor(x)+1),T.MathUtils.smoothstep(fract(x),0,1));
const localWindow=new V(0,1.55,0);
export function createCabinJourney(e){
  const abort=new AbortController(), on=(el,type,fn,opt={})=>el.addEventListener(type,fn,{...opt,signal:abort.signal});
  const hut=new T.Vector4(), uniforms={uHut:{value:hut},uWalk:{value:0}};
  const {canvas,camera}=e;const scale=.145;
  let stage='Tree',elapsed=0,from=null,alignment=0,pose=null,model=null,bar,back,actions,armed=false,auto=e.atWindow;
  let timeBuilt=0,builds=0,skyPan=0,travel=0,originalLabel;
  let stroke=null,shot=null,refrost,save,serial=0,latest=null,dead=false;
  const urls=new Map();
  let note=null,tap=null;
  const available=()=>stage==='Window'&&!note?.active&&!e.paused&&!document.hidden&&!e.sleeping&&!e.failed;
  function wipe(event){
    const r=canvas.getBoundingClientRect(),x=event.clientX-r.left,y=event.clientY-r.top;
    const uv=model.glass.point(x,y);
    if(stroke===null){
      if(event.type!=='pointerdown'||!model.glass.valid(uv))return;
      if(note?.hit(x,y))tap={x,y,uv,time:event.timeStamp,limit:event.pointerType==='mouse'?5:9};
      else if(!model.glass.frost)return;
      stroke=event.pointerId;canvas.setPointerCapture(stroke);
    }
    if(tap){
      if(Math.hypot(tap.x-x,tap.y-y)<=tap.limit){
        if(event.type==='pointerup'&&event.timeStamp-tap.time<600&&note.hit(x,y))note.begin();
        return;
      }
      model.glass.rub(tap.uv);tap=null;
    }
    model.glass.rub(uv);
  }
  function brushKey(){
    if(!available()||!model.glass.frost)return;
    model.glass.key();
  }
  // Use the exact window pose and current mask. The browser
  // takes its own snapshot before asynchronous encoding; no postcard pipeline.
  function shoot(){
    if(!available()||shot)return;
    save.disabled=true;shot={id:++serial,visit:builds,waiting:true};
    // Copy synchronously in this event, even when Return follows before the
    // next RAF. The composition and clock are not advanced by this redraw.
    model.glass.update();
    e.renderer.info.reset();e.post.render(e.time,0,{detail:0,nameStable:1});afterRender();
  }
  function afterRender(){
    if(!shot?.waiting)return;
    const record=shot;record.waiting=false;
    Object.assign(record,{width:canvas.width,height:canvas.height,time:e.time,light:e.evening.snapshot(),frost:model.glass.info().version,eye:camera.position.toArray()});
    const done=blob=>{
      if(dead||record!==shot)return;
      shot=null;save.disabled=false;
      if(!blob?.size){if(stage==='Window')e.announcer.textContent='木屋原图未生成，请再试一次';return;}
      const a=document.createElement('a'),url=URL.createObjectURL(blob);
      a.download='XSY-window-'+record.id+'.png';a.href=url;
      try{document.body.append(a);a.click();latest={...record,bytes:blob.size};}
      finally{a.remove();urls.set(url,setTimeout(()=>{URL.revokeObjectURL(url);urls.delete(url);},2400));}
      if(stage==='Window'&&builds===record.visit)e.announcer.textContent='已发起窗前原图下载';
    };
    try{canvas.toBlob(done,'image/png');}catch{done(null);}
  }
  const active=()=>stage!=='Tree';
  let entry;
  function syncEntry(z){
    if(!entry||entry.parentNode.hidden)return;
    const disabled=!allowed(z);if(entry.disabled!==disabled)entry.disabled=disabled;
  }
  function place(z,w){
    syncEntry(z);
    const aspect=e.width/e.height,vertical=1-T.MathUtils.smoothstep(aspect,.59,1.2);
    const size=Math.max(24/e.height,.050-.013*vertical),home=-aspect*mix(.257,.398,vertical);
    const horizon=CONFIG.environment.horizonY+z.pitch*.022+(e.vista ? .018 : 0)-.117*T.MathUtils.smoothstep(w,.04,.67);
    // Keep the CPU and the background shader on exactly the same bank, even on
    // devices with a different precision for the procedural sine hash.
    const sill=horizon-.032+.016*noise(5.8*home+4.1)+.008*noise(13.7*home);
    hut.set(home,sill,size,armed?1:0);
    const side=size*e.height,x=e.width*.5+(home-.34*z.yaw)*e.height,y=(1-sill)*e.height;
    pose={x,y,side,wx:x-.162*side,wy:y-.156*side,yaw:z.yaw,weight:w};
  }
  function allowed(z=e.interaction.getDiagnostics()){
    return !active() && !e.gaze?.active && !e.paused && !e.failed && !e.disposed && !e.pureMode && !document.hidden && !e.sleeping &&
      !['returning','falling'].includes(e.reply.state) &&
      !e.tour.active&&!e.viewingCard&&!e.postcardSaving&&e.readingPanel.hidden&&!z.recalling&&!z.shift&&
      !z.viewReturn.active && z.zoom<.25 && z.zoomTarget<.25 && e.storyProgress>=.998 && e.gather>.998 && e.targetGather===1 && !document.querySelector('dialog[open]');
  }
  function exposed(x,y){
    if(!pose||pose.weight<.59||x<1||y<1||x>=e.width-1||y>=e.height-1)return false;
    const u=(x-pose.x)/pose.side,v=(pose.y-y)/pose.side;
    const wall=u>-.463&&u<.393&&v>.043&&v<.289;
    const gable=v>=.282&&v<.606-.86*Math.abs(u+.17)&&Math.abs(u+.17)<.345;
    const peak=.585-.08*(u+.17),run=u-1.05*(peak-v);
    const roof=run>-.172&&run<.283&&v>.303-.085*(u-.11)&&v<peak;
    if(!(wall||gable||roof))return false;
    // Only accept the known open part of the foreground grove. A passing trunk
    // cannot be bypassed by targeting an invisible box behind it.
    if(Math.abs(u+.19*pose.yaw/hut.z)>.573 || Math.abs(x/e.width-.5)<.185)return false;
    if(e.evening.flags.forest===false&&Math.abs(u+.19*pose.yaw/hut.z)>.49)return false;
    const a=e.compositionDiagnostics(),o=a.treeOutline;
    if(y>o.top-4&&y<o.bottom+6 && x>o.left-5&&x<o.right+5){
      const ray=new T.Raycaster();ray.setFromCamera({x:x/e.width*2-1,y:1-y/e.height*2},camera);
      const trunk=e.tree.group.children.find(c=>c.isMesh&&c.geometry.attributes.aSpray);
      if(!trunk || ray.intersectObject(trunk,false).length)return false;
    }
    return true;
  }
  function hover(value){
    if(armed===value)return;
    armed=value;canvas.classList.toggle('hut-over',armed);e.requestRender();
  }
  function install(){
    entry=document.getElementById('visit-cabin');
    originalLabel=canvas.getAttribute('aria-label');
    bar=document.createElement('div');bar.id='cabin-bar';bar.hidden=true;
    bar.innerHTML='<button type="button" id="cabin-back"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true"><path d="M18 10H2m7-7-7 7 7 7"/></svg>回到树下</button><div id="cabin-actions" hidden></div>';
    document.getElementById('experience').append(bar);back=bar.querySelector('button');actions=bar.querySelector('#cabin-actions');
    actions.innerHTML='<button id="cabin-reset" type="button">重新结霜</button><button id="cabin-photo" type="button">保存木屋原图</button>';
    save=actions.querySelector('#cabin-photo');refrost=actions.querySelector('#cabin-reset');
    refrost.hidden=e.params.get('frost')==='off';
    if(e.noteEnabled)note=createDeskNote(e,{bar,actions,back,on,available,cancel});
    on(refrost,'click',()=>{if(available()){cancel();model.glass.reset();}});on(save,'click',shoot);
    on(canvas,'wheel',cancel,{passive:true});on(window,'blur',cancel);
    on(canvas,'pointerleave',()=>note?.hover(false));
    on(document,'pointerdown',ev=>{if(!ev.isPrimary&&stroke!==null)cancel();},{capture:true});
    on(back,'click',leave);on(canvas,'pointerleave',()=>hover(false));
    on(canvas,'pointerdown',ev=>{if(!available())return;if(!ev.isPrimary){cancel();return;}if(ev.button===0)wipe(ev);});
    on(canvas,'pointermove',ev=>{if(!available())return;
      if(stroke===null&&ev.pointerType==='mouse'&&note){const r=canvas.getBoundingClientRect();note.hover(!!note.hit(ev.clientX-r.left,ev.clientY-r.top));}
      if(ev.pointerId!==stroke)return;
      const list=ev.getCoalescedEvents?.();if(list?.length)for(const item of list)wipe(item);else wipe(ev);
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture'])on(canvas,type,ev=>{
      if(ev.pointerId!==stroke)return;
      if(type==='pointerup'&&available())wipe(ev);cancel();
    });
  }
  function enter(source){
    if(active()||(!auto&&!allowed())||!pose)return false;
    const z=e.interaction.getDiagnostics();
    if(z.pointerCount)return false;
    const v=e.interaction.currentView();
    from={view:v,position:camera.position.toArray(),target:e.interaction.target.toArray(),projection:camera.projectionMatrix.toArray(),viewport:[e.width,e.height]};
    const normalize=source!=='tap'&&(!exposed(pose.wx,pose.wy)||z.zoom>.169||Math.abs(v.pitch-.078)>.095);
    alignment=normalize ? .56 : 0;
    // Apply the instantaneous view as both actual and goal; leave all other return slots alone.
    e.interaction.applyTourTarget(v,true);e.invitation.interrupt();hover(false);
    const begin=performance.now();
    let worker;
    if(!e.reducedMotion&&!auto){
      try{worker=new Worker(new URL('../scene/cabin.worker.js',import.meta.url),{type:'module'});}
      catch{ /* Synchronous local fallback on devices without module workers. */ }
    }
    model=createCabin(e,worker);
    if(worker&&!e.noteEnabled)e.post.prepareLocal(model.root);
    timeBuilt=performance.now()-begin;builds++;
    stage='Approach';elapsed=auto?3.85+alignment:0;auto=false;
    bar.hidden=false;actions.hidden=true;back.disabled=false;document.body.classList.add('visiting');
    canvas.setAttribute('aria-label','雪径。按 Escape 回到树下。');
    if(e.ready)queueMicrotask(()=>{if(!note?.active)back.focus({preventScroll:true});});
    if(source!=='direct')e.requestRender();
    return true;
  }
  function leave(){
    if(!active()||stage==='Return'||e.gaze?.active)return;
    if(note?.active){note.close();return;}
    note?.reset();cancel();stage='Return';actions.hidden=true;back.disabled=true;document.body.classList.remove('is-window');
    if(e.paused&&e.announcer)e.announcer.textContent='已选择回到树下，继续播放后返回';
    e.requestRender();
  }
  function restore(){
    e.interaction.applyTourTarget(from.view,true);model?.dispose();model=null;
    e.tree.setAway(false);e.ground.setAway(false);e.snow.shelter(0);
    stage='Tree';elapsed=0;travel=skyPan=0;uniforms.uWalk.value=0;from=null;
    document.body.classList.remove('visiting','is-window');bar.hidden=true;
    canvas.setAttribute('aria-label',originalLabel);canvas.focus({preventScroll:true});
  }
  function step(dt){
    if(!active())return;
    note?.step(dt);
    const total=3.85+alignment;
    elapsed=e.reducedMotion?(stage==='Return'?0:total):clamp(elapsed+(stage==='Return'?-dt:dt),0,total);
    if(stage==='Return'&&!elapsed){restore();return;}
    if(alignment){
      const a=ease(elapsed,0,alignment),s=from.view;
      e.interaction.applyTourTarget({...s,yaw:mix(s.yaw,0,a),pitch:mix(s.pitch,CONFIG.camera.defaultPitch,a),zoom:mix(s.zoom,.14,a),anchor:s.anchor.map((n,i)=>mix(n,i===1?CONFIG.camera.targetY:0,a))},true);
    }
    travel=clamp((elapsed-alignment)/3.85,0,1);
    uniforms.uWalk.value=ease(travel,.019,.14);
    skyPan=ease(travel,.10,.67)*.18;
    if(elapsed===total && stage==='Approach'){
      stage='Window';actions.hidden=false;document.body.classList.add('is-window');
      const hint=model.glass.frost?'在玻璃上滑动，或聚焦画面按 Enter 拂开窗霜。':'';
      canvas.setAttribute('aria-label','林间木屋的窗户。'+hint+'按 Escape 回到树下。');
      if(e.announcer)e.announcer.textContent='已到窗前。'+hint;
      if(note&&document.activeElement===back)canvas.focus({preventScroll:true});
    }
  }
  function direct(){
    if(auto&&pose){enter('direct');step(0);}
    if(!active())return;
    const t=travel,root=model.root,eye=camera.position.clone(),q=camera.quaternion.clone();
    const tan=1/camera.projectionMatrix.elements[5];
    const ray=new V(pose.wx/e.width*2-1,1-pose.wy/e.height*2,0).unproject(camera).sub(eye).normalize();
    const d=10*scale/(2*tan*hut.z),forward=new V(0,0,-1).applyQuaternion(q);
    const point=eye.clone().addScaledVector(ray,d/Math.max(.01,ray.dot(forward)));
    const bearing=Math.atan2(eye.x-point.x,eye.z-point.z)-Math.atan(.48);
    const yaw=new T.Quaternion().setFromAxisAngle(new V(0,1,0),bearing);
    const axis=new V(-ray.z,0,ray.x).normalize();
    root.quaternion.setFromAxisAngle(axis,Math.asin(ray.y)).multiply(yaw);
    root.position.copy(point).sub(localWindow.clone().multiplyScalar(scale).applyQuaternion(root.quaternion));root.updateMatrixWorld(true);
    const start=root.worldToLocal(eye.clone());
    const endD=Math.max(2.42/(2*tan*camera.aspect),2.67/(2*tan));
    const path=.61*ease(t,.115,.985)+.39*ease(t,.202,1),dist=start.z*Math.pow(endD/start.z,path);
    // Pass to the left of the old crown; curve into the opening without a roll.
    const bend=.28*Math.sin(dist*.21)*ease(t,.31,.49)*(1-ease(t,.57,.76))-
      9*ease(t,.14,.29)*(1-ease(t,.295,.436));
    const x=.48*dist*ease(dist,endD,Math.max(16,endD+7))+bend;
    const y=1.55+(start.y-1.55)*(dist-endD)/(start.z-endD)*(1-ease(t,.12,.417))+.37*ease(t,.14,.4)*(1-ease(t,.55,.99));
    const pos=new V(x,y,dist);root.localToWorld(pos);
    const frame=point.clone();frame.y+=scale*(.22*ease(t,.14,.46)*(1-ease(t,.57,.86))-.024*ease(t,.67,1));
    const upright=camera.up.clone().lerp(new V(0,1,0).applyQuaternion(root.quaternion),ease(t,.26,.80)).normalize();
    const aim=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(pos,frame,upright));
    camera.position.copy(pos);camera.quaternion.copy(q).slerp(aim,ease(t,.098,.45));camera.updateMatrixWorld();
    model.update(t,uniforms.uWalk.value,ease(t,.145,.35));
    if(stage==='Window'&&note){note.inspect(model,stroke!==null&&!tap);note.direct(model);}
    if(e.gaze?.active){
      const t=e.gaze.progress;
      const edge=e.gaze.sill;
      model.u.uSill.value.set(edge,1/Math.max(1,canvas.height));
      model.u.uBreath.value=Math.max(model.u.uBreath.value,.54*ease(t,.015,.17)*(1-ease(t,.21,.46)));
      model.u.uPath.value=0;model.root.visible=edge<1;
      model.glass.vapor.visible=model.glass.vapor.visible&&edge<.46;
    }else {model.root.visible=true;model.u.uSill.value.set(-1,0);}
    e.tree.setAway(t>.39);e.ground.setAway(t>.30);e.snow.shelter(t);
  }
  function cancel() {
    hover(false);
    note?.hover(false);tap=null;
    const id=stroke;stroke=null;model?.glass.stop();
    if(id!==null&&e.reducedMotion)e.requestRender();
    if(id!==null && canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
  }
  return {uniforms,install,enter,leave,step,direct,place,cancel,hover,syncEntry,afterRender,
    get active(){return active();},get progress(){return travel;},get pan(){return skyPan;},
    hit:(x,y)=>allowed()&&exposed(x,y),brushKey,
    get stableNote(){return note?.stage==='Reading';},get saving(){return !!shot||!!note?.saving;},
    get indoor(){return note?.depth||0;},get readingNote(){return !!note?.active;},
    paused(value){save.disabled=value||!!shot;refrost.disabled=value;note?.paused();},
    diagnostics(){return {stage:note?.stage||stage,note:note?.diagnostics(),travel,pose,builds,timeBuilt,from,eye:camera.position.toArray(),mix:uniforms.uWalk.value,
      preparation:model?.prep,woodsMs:model?.woodsMs,workerWoods:model?.workerWoods,glass:model?.glass.info(),drawing:stroke!==null,latest,encoding:!!shot};},
    dispose(){if(dead)return;dead=true;cancel();abort.abort();note?.dispose();model?.dispose();model=null;bar?.remove();
      for(const [url,timer] of urls){clearTimeout(timer);URL.revokeObjectURL(url);}urls.clear();
      document.body.classList.remove('visiting','is-window');}
  };
}
