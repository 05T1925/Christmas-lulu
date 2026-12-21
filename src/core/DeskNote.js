import * as T from 'three';
import {createSheet,printSheet} from './Stationery.js';
import './note.css';

const {smootherstep:ease,lerp:mix}=T.MathUtils;
const dolly=1.58,settle=dolly+2,end=settle+3.5;
const focus=el=>el.focus({preventScroll:true});
export function createDeskNote(e,{bar,actions,back,on,available,cancel}){
  const {canvas,camera}=e;
  const open=document.createElement('button');open.id='note-open';open.type='button';open.hidden=true;
  open.innerHTML='<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor"><path d="M2 4h16v12H2zM2 5l8 6 8-6"/></svg>打开信封';
  actions.prepend(open);
  const stage=document.createElement('div');stage.id='note-stage';stage.tabIndex=-1;stage.hidden=true;
  stage.setAttribute('role','region');stage.setAttribute('aria-label','灯下的信');bar.before(stage);
  const controls=document.createElement('div');controls.hidden=true;
  controls.innerHTML='<button type="button" id="note-close">合信</button><div id="note-commands"><button type="button" id="note-start">拆信</button><button type="button" id="note-skip">显示全文</button><button type="button" id="note-again" hidden>重读</button><button type="button" id="note-save" hidden>保存信笺</button></div><span id="note-result" role="status" hidden></span>';
  bar.append(controls);
  const [closeButton,start,skip,again,save]=controls.querySelectorAll('button');
  const status=controls.querySelector('#note-result'),urls=new Map();
  const look=e.gaze?document.createElement('button'):null;
  if(look){look.id='note-stars';look.type='button';look.textContent='抬头看星';look.hidden=true;
    save.after(look);on(look,'click',()=>e.gaze.enter('Note'));}
  let dead=false,cycle=0,saving=false,response=null,answered=false,downloads=0,closingAge=0;
  async function collect(){
    if(phase!=='Reading'||saving||dead||e.gaze?.active)return;
    if(look)look.disabled=true;
    const id=cycle;status.hidden=true;saving=save.disabled=true;
    try{
      const blob=await printSheet(e.params.get('paper')==='classic');if(dead)return;
      const a=document.createElement('a'),url=URL.createObjectURL(blob);
      try{a.href=url;a.download='winter-note.png';document.body.append(a);a.click();downloads++;}
      finally{a.remove();urls.set(url,setTimeout(()=>{URL.revokeObjectURL(url);urls.delete(url);},2200));}
      if(id===cycle&&phase==='Reading')e.announcer.textContent='已发起信笺下载';
    }catch{
      if(!dead&&id===cycle&&phase==='Reading'){status.textContent='未能生成信笺，请再试一次';status.hidden=false;}
    }finally{saving=false;if(!dead){save.disabled=false;if(look)look.disabled=e.paused;}}
  }
  const paper=createSheet(e,stage);
  let model,phase='',clock=0,holding=false,closing=false,exposed=false,hint=e.atWindow?e.params.get('note'):null;
  let press=null,over=false;
  function refresh(){
    const next=!phase?'':closing?'Closing':holding||clock<dolly?'Desk':clock<end?'Opening':'Reading';
    phase=next;stage.hidden=controls.hidden=!phase;back.hidden=actions.hidden=!!phase;
    closeButton.disabled=closing;start.hidden=!holding||closing;skip.hidden=holding||closing||clock===end;
    save.hidden=phase!=='Reading';again.hidden=save.hidden||e.reducedMotion;
    if(look){look.hidden=save.hidden;look.disabled=saving||e.paused;}
    if(save.hidden)status.hidden=true;
    if(phase==='Reading'&&!answered){answered=true;if(!e.reducedMotion)response=e.time;}
    again.disabled=start.disabled=skip.disabled=open.disabled=e.paused;
    if(phase==='Reading'&&document.activeElement===skip)focus(stage);
    canvas.inert=!!phase;
    document.body.classList.toggle('at-desk',!!phase);document.body.classList.toggle('is-window',!phase);
  }
  function inspect(m,busy){
    model=m;
    if(phase)return;
    if(hint==='read'||hint==='desk'){
      const mode=hint;hint=null;begin(mode);return;
    }
    const next=m.packet.inspect()&&!busy;
    if(next!==exposed){
      exposed=next;open.hidden=!next;
      if(next&&e.announcer)e.announcer.textContent='信封已露出，可以打开信封';
    }
  }
  const hit=(x,y)=>exposed&&!phase&&model?.packet.hit(x,y);
  function hover(v){if(over===v)return;over=v;canvas.classList.toggle('over-note',v);model?.packet.hover(v);}
  function begin(mode){
    if(phase||!model||(!mode&&(!available()||!exposed||!model.packet.inspect())))return;
    cancel();hover(false);holding=mode==='desk';closing=false;cycle++;
    clock=holding?dolly:mode==='read'||e.reducedMotion?end:0;
    phase='Desk';refresh();focus(holding?start:stage);e.requestRender();
  }
  function advance(){
    if(!phase||closing||e.paused||document.hidden)return;
    if(holding){holding=false;if(e.reducedMotion)clock=end;}
    else {clock=end;e.sound?.noteSound('stop');}
    refresh();focus(stage);e.requestRender();
  }
  function close(){
    if(!phase||closing)return;
    closingAge=Math.max(0,clock-settle);cycle++;response=null;
    if(!e.reducedMotion)e.sound?.noteSound(clock>dolly?'close':'stop');
    closing=true;holding=false;press=null;clock=Math.min(clock,settle+.42);refresh();focus(stage);
    if(e.paused)e.announcer.textContent='已选择合信，继续播放后返回窗前';
    else if(e.reducedMotion){clock=0;finish();}
    e.requestRender();
  }
  function finish(){
    closing=false;phase='';clock=0;model.packet.animate(0);model.u.uDesk.value=model.u.uBreath.value=0;paper.release();refresh();
    focus(exposed&&!open.disabled?open:canvas);
  }
  function step(dt){
    if(!phase||holding)return;
    const before=clock;
    if(closing){
      clock=e.reducedMotion?0:Math.max(0,clock-dt*(clock>dolly?1.86:1.37));
      if(!clock){finish();return;}
    }else{
      clock=e.reducedMotion?end:Math.min(end,clock+dt);
      if(!e.reducedMotion && before<settle){
        for(const [at,kind] of [[.08,'seal'],[.29,'flap'],[.66,'pull'],[1.31,'spread']]){
          if(before<dolly+at&&clock>=dolly+at)e.sound?.noteSound(kind);
        }
      }
    }
    if((before<dolly&&clock>=dolly)||(before<end&&clock===end))refresh();
  }
  function direct(m){
    if(!phase)return;
    const f=ease(clock,0,dolly),root=m.root;const V=T.Vector3;
    const narrow=1-ease(camera.aspect,.60,1.35),unfold=ease(clock-dolly,1.12,2.05);
    const distance=Math.max(mix(1.56,1.81,unfold),(.9-.154*unfold)*camera.projectionMatrix.elements[5]/(2*camera.aspect));
    const low=e.height<=520&&camera.aspect>1.23;
    const x=mix(.268+(low?.195:.035)*unfold,.389-.151*unfold,narrow),pitch=mix(.89,.723+.24*unfold,narrow);
    const goal=new V(x,1.10-.047*unfold,-.433+narrow*(.065+mix(.506,.392,ease(camera.aspect,.46,.59))*unfold));
    const eye=goal.clone().add(new V(-.107+.08*narrow,Math.sin(pitch)*distance,Math.cos(pitch)*distance));
    const here=root.worldToLocal(camera.position.clone());
    here.lerp(eye,f);here.x+=.062*Math.sin(Math.PI*f);here.y+=.09*Math.sin(Math.PI*f);
    const aim=new V(0,1.526,0).lerp(goal,ease(clock,0,dolly*.93));
    const base=camera.quaternion.clone(),up=new V(0,1,0).applyQuaternion(root.quaternion);
    camera.position.copy(root.localToWorld(here));
    const target=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(camera.position,root.localToWorld(aim),up));
    camera.quaternion.copy(base).slerp(target,ease(clock,0,.35));camera.updateMatrixWorld();
    m.u.uDesk.value=f;
    m.glass.pane.visible=f<.61;m.snow.visible=f<.55;
    const seconds=Math.max(0,clock-dolly);m.packet.animate(seconds);
    if(clock>.35&&seconds<1.12)paper.prepare();
    const age=response===null?3:e.time-response;
    m.u.uBreath.value=e.reducedMotion?0:ease(age,.02,.69)*(1-ease(age,.72,2.63));
    if(phase==='Reading'&&again.hidden!==e.reducedMotion)again.hidden=e.reducedMotion;
    paper.pose(seconds,m.packet,closing?closingAge:null);
  }
  on(save,'click',collect);
  on(again,'click',()=>{if(phase==='Reading'&&!e.paused&&!e.reducedMotion){cycle++;clock=settle;refresh();focus(stage);e.requestRender();}});
  on(open,'click',()=>begin());on(closeButton,'click',close);on(start,'click',advance);on(skip,'click',advance);
  on(stage,'keydown',ev=>{if(ev.key==='Enter'&&!ev.repeat){ev.preventDefault();advance();}});
  on(stage,'pointerdown',ev=>{press=ev.isPrimary&&ev.button===0?[ev.pointerId,ev.clientX,ev.clientY]:null;});
  on(stage,'pointerup',ev=>{if(press&&ev.pointerId===press[0]&&Math.hypot(ev.clientX-press[1],ev.clientY-press[2])<9)advance();press=null;});
  on(stage,'pointercancel',()=>{press=null;});
  return {inspect,hit,hover,step,direct,begin,close,paused(){press=null;if(look)look.disabled=e.paused||saving;again.disabled=open.disabled=skip.disabled=start.disabled=e.paused;},
    get saving(){return saving;},get active(){return !!phase;},get stage(){return phase;},get depth(){return ease(clock,0,dolly);},
    diagnostics(){return {phase,clock,exposed,holding,answered,response:model?.u.uBreath.value,downloads,saving,urls:urls.size,center:model?.packet.center};},
    reset(){hover(false);model=null;press=null;exposed=false;open.hidden=true;paper.release();},
    dispose(){dead=true;paper.release();for(const [url,timer] of urls){clearTimeout(timer);URL.revokeObjectURL(url);}urls.clear();stage.remove();document.body.classList.remove('at-desk');canvas.inert=false;}
  };
}
