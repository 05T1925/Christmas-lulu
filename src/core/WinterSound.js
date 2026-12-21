import {createRandom} from '../utils/random.js';

// One page-local graph, made only on the first explicit sound gesture. Two
// decorrelated reads of a noise field feed the wind and two transient envelopes.
export function createWinterSound(scene) {
  let context, master, landscape, bass, needles, air, paper, powder, notify;
  let enabled=false, dead=false, fault=false, timer, revision=0, last=-1;
  const nodes=[], sources=[], counts={contexts:0,paper:0,powder:0,frost:0,note:0,water:0};
  let splash=-1;
  const active=()=>enabled&&!document.hidden&&!scene.sleeping&&!scene.paused&&!scene.disposed&&!scene.failed;
  function track(n){nodes.push(n);return n;}
  function gain(dest,level=0){const n=track(context.createGain());n.gain.value=level;n.connect(dest);return n;}
  function filter(from,type,hz,q){const n=track(context.createBiquadFilter());n.type=type;n.frequency.value=hz;n.Q.value=q;from.connect(n);return n;}
  function channel(input,dest,freq,q,side){
    const volume=gain(dest), band=filter(input,'bandpass',freq,q);
    if(context.createStereoPanner){const pan=track(context.createStereoPanner());pan.pan.value=side;band.connect(pan).connect(volume);}else band.connect(volume);
    return {gain:volume.gain,hz:band.frequency};
  }
  function init(){
    const Device=window.AudioContext||window.webkitAudioContext;
    context=new Device({latencyHint:'playback'}); counts.contexts++;
    master=gain(context.destination); landscape=gain(master);
    const field=context.createBuffer(1,207215,24000), samples=field.getChannelData(0), rand=createRandom(17822);
    for(let i=0;i<samples.length;i++)samples[i]=rand.signed();
    // Noise has no periodic envelope; the filters keep their internal state at the seam.
    const bed=(offset,rate)=>{
      const read=track(context.createBufferSource());read.buffer=field;read.loop=true;read.playbackRate.value=rate;
      const out=filter(read,'highpass',104,-2);sources.push(read);read.start(0,offset);return out;
    };
    const left=bed(.16,.731),right=bed(4.9,1.063);
    bass=channel(left,landscape,295,1.04,-.18);
    needles=channel(right,landscape,860,1.36,.22);
    air=channel(left,landscape,2200,1.17,.07);
    paper=channel(right,master,1850,1.17,-.09);
    powder=channel(left,landscape,1450,.92,.12);
  }
  function hold(param,t){
    if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(t);
    else {const v=param.value;param.cancelScheduledValues(t);param.setValueAtTime(v,t);}
  }
  function fade(p,to,dt){const t=context.currentTime;hold(p,t);p.linearRampToValueAtTime(to,t+dt);}
  function quietFailure(){
    enabled=false;fault=true;clearTimeout(timer);
    if(master){master.gain.cancelScheduledValues(0);master.gain.value=0;}
    if(context?.suspend)context.suspend().catch(()=>{});
    notify?.();
    if(scene.announcer)scene.announcer.textContent='风雪声暂不可用，已保持静音';
  }
  function sync(){
    if(dead||!context||fault)return;
    const seq=++revision;clearTimeout(timer);
    try{
      const play=active(), inScene=play&&!scene.viewingCard;
      if(!inScene)fade(powder.gain,0,.045);
      if(!play||!scene.viewingCard)fade(paper.gain,0,.05);
      fade(landscape.gain,inScene?1:0,inScene ? .36 : .12);
      fade(master.gain,play ? .73 : 0,play ? .34 : .105);
      if(play){
        // Reduced motion has no continuous render loop. Prime the filters here
        // too, including after a suspended device resumes without another frame.
        const prime=()=>{
          if(seq!==revision||dead||!active())return;
          last=-1;
          update(scene.wind.state,scene.evening.amount,scene.interaction.getDiagnostics().focusWeight,true);
        };
        if(context.state!=='running')context.resume().then(prime).catch(()=>{if(seq===revision&&!dead)quietFailure();});
        else prime();
      }else{
        // Only retire the audio device after its release; no independent clock for modulation.
        timer=setTimeout(()=>{if(!dead&&seq===revision&&!active())context.suspend().catch(()=>{});},165);
      }
    }catch{quietFailure();}
  }
  function update(wind,amount,focus,force=false){
    if(!active()||scene.viewingCard||!context||context.state!=='running')return;
    const now=context.currentTime;if(!force&&!scene.reducedMotion&&now-last<.085)return;last=now;
    const t=scene.journey?.progress||0, cover=t*t*(3-2*t);
    const sky=scene.gaze?.progress||0,high=sky*sky*(3-2*sky);
    const woods=scene.gaze?.forest||0;
    const distance=(1-.32*amount)*(1-.63*focus)*(1-.74*cover)*(1-.79*(scene.journey?.indoor||0))*(1-.68*high)*(1-.33*woods);
    const mod=(v,hz,level,tc)=>{v.hz.setTargetAtTime(hz,now,tc);v.gain.setTargetAtTime(distance*level,now,tc);};
    const lake=scene.gaze?.lakeAmount||0;
    mod(bass,(228+143*wind.distant-40*amount)*(1-.23*lake)*(1-.16*woods),(.139+.094*wind.distant)*(1+.17*lake),.43);
    mod(needles,(668+535*wind.air-103*amount)*(1-.37*cover)*(1-.35*high),(.036+.042*wind.air)*(1-.66*high),.28);
    mod(air,1860+760*wind.foreground,(.007+.007*wind.sky)*(1-.77*cover),.32);
  }
  // The album and the desk can never be active together. Re-target the same
  // filtered source, cancelling its previous envelope even on a fast reversal.
  const gestures={seal:[.139,2590,.026],flap:[.235,1860,.030],pull:[.43,1420,.024],spread:[.39,2240,.042],close:[.34,1540,.034]};
  function noteSound(action){
    if(!active()||!scene.journey?.readingNote||scene.viewingCard||context?.state!=='running'||fault)return;
    try{
      const t=context.currentTime;hold(paper.gain,t);hold(paper.hz,t);
      if(!gestures[action]){paper.gain.linearRampToValueAtTime(0,t+.035);return;}
      const [span,hz,peak]=gestures[action];
      paper.hz.linearRampToValueAtTime(hz,t+.023);paper.hz.exponentialRampToValueAtTime(hz*.44,t+span);
      for(const [s,a] of [[.11,.67],[.34,.38],[.5,1],[.72,.29],[1,0]])paper.gain.linearRampToValueAtTime(a*peak,t+s*span);
      counts.note++;
    }catch{quietFailure();}
  }
  function rustle(kind){
    const leaf=kind==='paper';
    if(!active()||context?.state!=='running'||scene.viewingCard!==leaf)return;
    const v=leaf?paper:powder,t=context.currentTime;
    hold(v.gain,t);hold(v.hz,t);
    v.hz.linearRampToValueAtTime(leaf?2460:1750,t+.035);v.hz.exponentialRampToValueAtTime(leaf?805:620,t+(leaf ? .36 : .69));
    const times=leaf?[[.037,.023],[.091,.009],[.175,.049],[.29,.014],[.48,0]]:[[.098,.042],[.21,.016],[.33,.028],[.53,.011],[.81,0]];
    for(const [dt,level] of times)v.gain.linearRampToValueAtTime(level*(kind==='frost' ? .38 : 1),t+dt*(kind==='frost' ? .46 : 1));
    counts[kind]++;
  }
  return {
    get enabled(){return enabled;},get fault(){return fault;},
    subscribe(callback){notify=callback;callback();},
    toggle(){if(dead||fault)return;try{if(!context)init();enabled=!enabled;sync();notify?.();}catch{quietFailure();}},
    update, sync, rustle, noteSound,
    // Use the existing, mutually exclusive snow channel. One envelope per
    // gesture at most, never a new node for a sample in a drag.
    surface(stop=false){
      if(!active()||context?.state!=='running'||fault)return;
      try{
        if(stop){if(splash>=0)fade(powder.gain,0,.044);return;}
        const t=context.currentTime;if(t-splash<.32||!scene.gaze?.active)return;
        splash=t;counts.water++;hold(powder.gain,t);hold(powder.hz,t);
        powder.hz.linearRampToValueAtTime(1190,t+.015);powder.hz.exponentialRampToValueAtTime(365,t+.26);
        for(const [dt,level] of [[.034,.013],[.065,.006],[.106,.008],[.27,0]])powder.gain.linearRampToValueAtTime(level,t+dt);
      }catch{quietFailure();}
    },
    diagnostics(){return {...counts,enabled,fault,state:context?.state||'uncreated',sources:sources.length,nodes:nodes.length,master:master?.gain.value||0,bed:landscape?.gain.value||0,wind:bass?.gain.value||0};},
    dispose(){if(dead)return;dead=true;enabled=false;revision++;clearTimeout(timer);notify=null;
      for(const s of sources)s.stop();for(const n of nodes)n.disconnect();sources.length=nodes.length=0;
      context?.close().catch(()=>{});context=master=landscape=bass=needles=air=paper=powder=null;
    }
  };
}
