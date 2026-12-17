import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { reviewRoute, withPreview, diag, waitPaint, settle, tap, panel, mae } from './phase-19-review.mjs';

const phase=Number(process.env.REVIEW_OUTPUT_PHASE);
assert([22,23,24].includes(phase));
const route=reviewRoute(phase), root=fileURLToPath(new URL('../',import.meta.url));
const dir=path.join(root,route.dir,'reading'), fixed='?freeze=1&seek=1&zoom=max';
const sizes=[[390,844],[320,568],[360,800],[568,320],[844,390],[768,1024],[1440,900]];
const sha=b=>createHash('sha256').update(b).digest('hex');
const save=(file,data)=>writeFile(path.join(dir,file+'.json'),JSON.stringify(data,null,2));
const snap=(p,file)=>p.screenshot({path:path.join(dir,file+'.png'),scale:'css'});
const button=async(p,id)=>{await p.locator('#'+id).click({timeout:3200});await waitPaint(p);};
const tip=(b,i)=>[b.centerX+Math.sin(i*Math.PI/3-b.roll)*b.diameter*.40253,b.centerY-Math.cos(i*Math.PI/3-b.roll)*b.diameter*.40253];
async function version(folder){
  const dist=path.join(folder,'dist'),files={};
  for(const f of (await readdir(dist,{recursive:true,withFileTypes:true})).filter(e=>e.isFile())){
    const abs=path.join(f.parentPath,f.name),bytes=await readFile(abs);
    files[path.relative(dist,abs)]={bytes:bytes.length,sha256:sha(bytes)};
  }
  const main=Object.keys(files).filter(k=>k.endsWith('.js'));assert.equal(main.length,1);
  return {js:path.basename(main[0]),...files[main[0]],files};
}
async function page(ctx,w,h,query='',low=false,delay=0,forcedColors='none'){
  const p=await ctx.browser.newPage({forcedColors,viewport:{width:w,height:h},deviceScaleFactor:w<1000?2:1,isMobile:w<1000,hasTouch:w<1000,reducedMotion:low?'reduce':'no-preference'});
  p.on('pageerror',e=>ctx.errors.push(e.message));p.on('console',e=>{if(e.type()==='error')ctx.errors.push(e.text().slice(0,200));});
  if(ctx.observeNative)await p.addInitScript(ctx.observeNative);
  let fonts=0;
  if(delay!==null)await p.route(/Cinzel.*\.ttf/,async r=>{fonts++;if(delay)await new Promise(resolve=>setTimeout(resolve,delay));await r.continue();});
  const js=p.waitForResponse(r=>r.url().endsWith('/'+ctx.build.js),{timeout:15000});
  await p.goto(ctx.url+'/'+query,{waitUntil:'domcontentloaded'});
  assert.equal(sha(await (await js).body()),ctx.build.sha256);
  await p.waitForFunction(()=>window.__AURORA_READY__||window.__AURORA_FAILED__);
  assert(!(await diag(p)).failed);if(delay)assert.equal(fonts,1);
  return p;
}
async function opening(ctx){
  const rows=[];
  for(const [w,h,q,delay] of [[390,844,'',0],[360,800,'',0],[390,844,'',5200],[360,800,'',5200],
    ...ctx.old?[]:[[390,844,'?guide=mark',0],...[390,360].flatMap(w=>[0,5200].map(d=>[w,w===390?844:800,'?invite-at=swept',d]))]]){
    const p=await page(ctx,w,h,q,false,delay),id=`${ctx.old?'base':q||'formed'}-${w}-${delay}`.replace('?','');
    const row={id,font:(await diag(p)).nameFont};rows.push(row);
    assert.equal(row.font.family,'Cinzel');assert.equal(row.font.weight,450);
    await p.evaluate(()=>{
      const el=s=>document.querySelector(s), samples=window.samples=[];
      const alpha=e=>{if(!e?.getClientRects().length)return 0;const s=getComputedStyle(e);return s.visibility==='visible'?Number(s.opacity):0;};
      const tick=()=>{
        const d=window.__AURORA__.getDiagnostics(), b=d.focusBounds;
        samples.push({t:d.time,ms:performance.now(),name:alpha(el('#identity-lockup')),cloud:d.nameOpacity,sweep:d.nameSweep,
          hint:alpha(el('.mobile-explore-tip')),invite:alpha(el('#invitation')),label:alpha(el('#invite-text')),cue:b.cue,diameter:b.diameter,
          xy:[b.centerX,b.centerY],radius:b.hitRadius,live:b.discoverable&&document.elementFromPoint(b.centerX,b.centerY)===el('#scene')&&!d.reading.visible,
          ready:d.letter.ready,single:d.letter.arm,heat:d.inkFrame[3]});
      };tick();window.sampling=setInterval(tick,50);
    });
    const until=t=>p.waitForFunction(t=>window.samples.at(-1).t>=t,t,{timeout:22000});
    await until(9.95);await snap(p,id+'-early');await until(11.85);await snap(p,id+'-late');await until(14.6);
    const idle=await p.evaluate(()=>samples.slice());
    if(w===390&&!q&&!delay){
      const b=(await diag(p)).focusBounds;await tap(p,b.centerX,b.centerY);await settle(p,.66);
      await tap(p,...tip((await diag(p)).focusBounds,1));await until((await diag(p)).time+.65);await snap(p,id+'-single');
      assert.equal((await diag(p)).letter.arm,1);
      await until((await diag(p)).time+2.5);
      for(let k=0;k<3;k++)await button(p,'zoom-in');await settle(p,1);
      const cdp=await p.context().newCDPSession(p);
      for(let k=0;k<=12;k++)await cdp.send('Input.dispatchTouchEvent',{type:k?'touchMove':'touchStart',touchPoints:[{x:30+330*k/12,y:422}]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(1100);
      row.swipe=(await diag(p)).focusBounds;await snap(p,id+'-swipe');assert.equal(row.swipe.fullyOffscreen,ctx.old);
    }
    row.trace=await p.evaluate(()=>{clearInterval(window.sampling);return samples;});
    const first=f=>row.trace.find(f)?.t??null, active=idle.filter(a=>a.invite>=.2);
    row.summary={readyMs:idle[0].ms,title:first(a=>a.name>=.2),hot:first(a=>a.live),bright:first(a=>a.cue>=.9),hint:first(a=>a.hint>=.2),
      lastHint:idle.filter(a=>a.hint>=.2).at(-1)?.t,overlap:idle.filter(a=>a.hint>=.2&&a.live).length,invited:active[0]?.t,wall:active[0]?.ms,
      invalid:active.filter(a=>!a.live||a.cue<.9||a.radius<22).length,count:active.length,ready:first(a=>a.ready),single:first(a=>a.single===1&&a.heat>.5)};
    await save('opening',rows);await p.close();
    if(!ctx.old){
      assert(active.length>40&&row.summary.invalid===0,id);assert(Math.abs(active[0].t-(q.includes('swept')?10.8:9.3))<.18);
      assert(active.every(a=>q.includes('mark')?a.label===0:a.label>0),id);assert(row.summary.hint!==null,id);
    }
  }
  return rows.map(({id,summary,swipe})=>({id,...summary,swipe:swipe?.centerX}));
}
async function pose(p){return p.evaluate(()=>{
  const d=window.__AURORA__.getDiagnostics(),b=d.focusBounds,x=b.centerX,y=b.centerY;
  const hit=(x,y)=>document.elementFromPoint(x,y)?.id==='scene';
  const core=hit(x,y)&&Array.from({length:12},(_,i)=>hit(x+22*Math.cos(i*Math.PI/6),y+22*Math.sin(i*Math.PI/6))).every(Boolean);
  return {x,y,core,lost:b.fullyOffscreen,z:d.zoom.zoom,arm:d.letter.arm,serial:d.letter.serial,pointer:d.zoom.pointerCount,gather:d.targetGather};
});}
async function drag(p,a,b,x,y,steps=12){await p.mouse.move(a,b);await p.mouse.down();await p.mouse.move(x,y,{steps});await p.mouse.up();await waitPaint(p);}
async function matrix(ctx){
  const moves=[],aims=[];
  for(const [w,h] of sizes){
    const p=await page(ctx,w,h,fixed,true);await p.locator('#loading').waitFor({state:'hidden'});
    for(const state of ['flake','glyph','max']){
      const reset=async()=>{await p.evaluate(s=>window.__AURORA__.seekZoom(s),state);await waitPaint(p);};
      await reset();const d=await diag(p),base=d.focusBounds;
      for(const [name,...args] of [['60px',w/2-40,h/2,w/2+20,h/2,1],['right',33,h/2,w-18,h/2],['up',w/2,h-30,w/2,26],['diagonal',35,h-55,w-32,48],['keyboard'],['aim',...tip(base,0),w/2,h/2,8]]){
        await reset();
        if(args.length)await drag(p,...args);else {await p.locator('#scene').focus();for(let k=0;k<12;k++)await p.keyboard.press('ArrowLeft');await waitPaint(p);}
        const a=await pose(p);moves.push({w,h,state,name,...a});
        if(state==='max'&&[390,844].includes(w))await snap(p,`drag-${w}-${name}`);
        if(!ctx.old){assert(a.core&&!a.lost&&a.gather===1&&!a.pointer&&a.z===d.zoom.zoom,JSON.stringify(moves.at(-1)));
          if(name==='60px')assert(Math.abs(a.x-base.centerX-60)<1);
          if(name==='aim')assert(Math.hypot(tip((await diag(p)).focusBounds,0)[1]-h/2,a.x-w/2)<=12);}
      }
      if(ctx.old)continue;
      for(let arm=0;arm<6;arm++){
        await reset();await tap(p,...tip(base,arm));await waitPaint(p);const picked=await pose(p);
        assert.equal(picked.arm,arm);assert.equal(await p.locator('#tip-center').innerText(),'对准 '+'XSY'[arm%3]);
        const photo=state==='max'&&w===390&&arm===1;if(photo)await snap(p,'selected');
        await button(p,'tip-center');const a=await pose(p),[x,y]=tip((await diag(p)).focusBounds,arm);
        if(photo)await snap(p,'aligned');await button(p,'crystal-home');const home=await pose(p);if(photo)await snap(p,'centered');
        const error=Math.hypot(x-w/2,y-h/2);aims.push({w,h,state,arm,error,a,home});
        assert(error<=12&&a.core&&home.core&&home.z===picked.z&&a.z===picked.z&&home.serial===picked.serial&&a.serial===picked.serial&&home.arm===arm&&Math.hypot(home.x-w/2,home.y-h/2)<.1,JSON.stringify(aims.at(-1)));
      }
    }
    await save('matrix',{moves,aims});await p.close();
  }
  assert.equal(moves.length,126);assert.equal(aims.length,ctx.old?0:126);
  return {moves:moves.length,lost:moves.filter(a=>a.lost).length,clipped:moves.filter(a=>!a.core).length,aims:aims.length,max:Math.max(0,...aims.map(a=>a.error))};
}
const waitScene=(p,t)=>p.waitForFunction(t=>window.__AURORA__.getDiagnostics().time>=t,t,{timeout:25000});
const hidden=(p,value)=>p.evaluate(value=>{Object.defineProperty(document,'hidden',{value,configurable:true});document.dispatchEvent(new Event('visibilitychange'));},value);
const visible=(p,id)=>p.locator('#'+id).isVisible();
async function labelCenter(p){
  const label=p.locator('#invite-text');await label.waitFor({timeout:14000});
  const r=await label.boundingBox();assert(r.width>=44&&r.height>=44);
  return [r.x+r.width/2,r.y+r.height/2];
}
async function download(p,name){
  const [file]=await Promise.all([p.waitForEvent('download',{timeout:7000}),p.locator('#save-postcard').click()]);
  const bytes=await readFile(await file.path());PNG.sync.read(bytes);
  await writeFile(path.join(dir,name+'.png'),bytes);return sha(bytes);
}
async function entry(ctx){
  const rows=[],cards=[];
  for(const [w,h] of [[320,568],[320,640],[360,800],[390,844],[430,932],[568,320],[844,390]]){
    const p=await page(ctx,w,h,'',true);await waitPaint(p);
    if(w===320&&h===640){await p.addStyleTag({content:'html{font-size:21px} #invitation{--safe-right:32px}'});await waitPaint(p);await waitPaint(p);}
    const xy=await labelCenter(p),d=await diag(p);assert(d.focusBounds.discoverable&&d.focusBounds.id==='signature-0');
    assert.equal(d.activeLoopCount,0);assert.equal(await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.id,xy),'scene');
    await snap(p,`static-${w}-${h}`);await p.mouse.move(...xy);await p.mouse.down();await waitPaint(p);
    assert.equal((await diag(p)).zoom.zoomTarget,.14);await p.mouse.up();await waitPaint(p);
    const opened=await diag(p);assert.equal(opened.zoom.zoom,.66);assert.equal(opened.targetGather,1);
    await button(p,'focus-snowflake');assert(!await visible(p,'invite-text'));assert.equal((await diag(p)).zoom.zoom,.14);
    rows.push({w,h,xy,side:d.invitation.side,opened:opened.letter.ready});await p.close();
  }
  for(const name of ['card','mark','outside','cancel','pinch','drag','rotate','long','pure','covered','early']){
    const p=await page(ctx,390,844,name==='mark'?'?guide=mark':'',name!=='early');await waitPaint(p);
    if(name==='early'){
      await p.keyboard.press('f');await settle(p,.66);assert((await diag(p)).invitation.ended);await p.close();continue;
    }
    const b=(await diag(p)).focusBounds;
    const [x,y]=name==='mark'?[b.centerX,b.centerY]:await labelCenter(p);
    if(['card','mark'].includes(name)){
      await button(p,'reading-toggle');assert(!await visible(p,'invite-text'));cards.push(await download(p,'card-'+name));
      await button(p,'reading-toggle');if(name==='mark')await tap(p,x,y);
    }else if(name==='outside')await tap(p,90,350);
    else if(name==='pure'){await p.keyboard.press('h');await p.keyboard.press('Escape');}
    else if(name==='drag')await drag(p,x,y,x-70,y-15);
    else if(name==='rotate'){
      await p.mouse.move(x,y);await p.mouse.down();await p.setViewportSize({width:844,height:390});await waitPaint(p);await p.mouse.up();
    }else if(name==='long'||name==='covered'){
      await p.mouse.move(x,y);await p.mouse.down();
      if(name==='long')await p.waitForTimeout(540);else await p.evaluate(()=>document.querySelector('#reading-toggle').click());
      await p.mouse.up();
    }else await p.evaluate(([x,y,name])=>{
      for(const [type,id] of name==='cancel'?[['down',3],['cancel',3]]:[['down',3],['down',4],['up',4],['up',3]])
        document.querySelector('#scene').dispatchEvent(new PointerEvent('pointer'+type,{bubbles:true,pointerId:id,button:0,clientX:x,clientY:y,pointerType:'touch'}));
    },[x,y,name]);
    await waitPaint(p);const d=await diag(p);
    assert.equal(d.zoom.zoomTarget,name==='mark'?.66:.14,name);assert.equal(d.targetGather,name==='outside'?0:1,name);assert.equal(d.zoom.pointerCount,0);
    if(['pure','drag','covered','card'].includes(name))assert(!await visible(p,'invite-text'),name);
    rows.push({name,z:d.zoom.zoomTarget,gather:d.targetGather});await p.close();
  }
  assert.equal(cards[0],cards[1]);await save('controls',{rows,cards});return {static:7,cards,actions:11};
}
async function observe(p){
  await p.evaluate(()=>{
    const frames=window.trail=[];
    function tick(){
      const d=window.__AURORA__.getDiagnostics(),b=d.focusBounds,light=d.invitation.light;
      const hit=(x,y)=>document.elementFromPoint(x,y)?.id==='scene';
      const core=hit(b.centerX,b.centerY)&&Array.from({length:12},(_,i)=>hit(b.centerX+22*Math.cos(i*Math.PI/6),b.centerY+22*Math.sin(i*Math.PI/6))).every(Boolean);
      frames.push({t:d.time,frame:d.renderedFrameCount,x:b.centerX,y:b.centerY,z:d.zoom.zoom,arm:d.letter.arm,off:b.fullyOffscreen,core,
        title:+getComputedStyle(document.querySelector('#identity-lockup')).opacity,cloud:d.nameOpacity,sweep:d.nameSweep,outcome:light.outcome,
        shift:d.zoom.shift,hidden:document.hidden,reading:d.reading.visible,paused:d.paused,age:d.letter.age,heat:d.inkFrame[1+2*d.letter.arm]});
      window.probe=requestAnimationFrame(tick);
    }tick();
  });
}
const readTrail=p=>p.evaluate(()=>{cancelAnimationFrame(window.probe);return window.trail;});
export async function returns(ctx,trigger){
  if(phase>=23)assert.equal(typeof trigger,'function');
  const rows=[];
  // Exact boundary is a state test, not a claim of a native input at the exact midpoint.
  const {createReturnLight}=await import('../src/core/LetterInvitation.js');
  const edge=createReturnLight();edge.enter(10.425,.5);assert.equal(edge.diagnostics.outcome,'idle');
  for(const [name,t,expected] of [['fast',9.48,1],['in-sweep',10.19,1],['export',9.54,1],['near-mid',10.41,0],['after-mid',10.48,0],['late',11.14,0],
    ['pure',9.45,0],['card',9.45,0],['reenter',9.45,0],['expired',9.45,0],['interrupt',9.45,0],['swept',11.05,0],['background',9.5,1]]){
    const p=await page(ctx,390,844,name==='swept'?'?invite-at=swept':'');
    if(trigger)await trigger(p,name,t,observe);
    else {
      await labelCenter(p);await observe(p);await waitScene(p,t);
      if(name==='in-sweep'||name==='near-mid')await p.evaluate(()=>{
        const r=document.querySelector('#invite-text').getBoundingClientRect();
        for(const type of ['pointerdown','pointerup'])document.querySelector('#scene').dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:77,button:0,clientX:r.x+r.width/2,clientY:r.y+22}));
      });else await tap(p,...await labelCenter(p));
    }
    const entered=await diag(p);assert.equal(entered.zoom.zoomTarget,.66,name);
    if(name==='background'){
      await hidden(p,true);const a=await diag(p);await p.waitForTimeout(220);assert.equal((await diag(p)).time,a.time);await hidden(p,false);
    }
    await settle(p,.66);await waitScene(p,10.95);
    if(name==='fast'){
      const b=(await diag(p)).focusBounds;await tap(p,...tip(b,1));await button(p,'tip-center');await p.waitForTimeout(545);
      await button(p,'crystal-home');await p.waitForTimeout(125);
    }
    if(name==='pure'){await p.keyboard.press('h');await p.keyboard.press('Escape');}
    if(name==='card'){await button(p,'reading-toggle');await button(p,'reading-toggle');}
    if(name==='expired')await waitScene(p,entered.time+15.3);
    await p.keyboard.press('f');
    if(name==='reenter'){await p.waitForTimeout(130);await p.keyboard.press('f');await settle(p,.66);await p.keyboard.press('f');}
    if(name==='interrupt'){
      await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().invitation.light.outcome==='waiting',null,{timeout:4000});
      await p.locator('#scene').focus();await p.keyboard.press('ArrowRight');
    }
    await settle(p,.14);
    if(name==='export'){
      await p.waitForFunction(()=>{const d=window.__AURORA__.getDiagnostics();return d.invitation.light.outcome==='playing'&&d.nameSweep>.25;},null,{timeout:3500});
      await p.keyboard.press('p');const at=await diag(p);assert(at.nameSweep<.9&&at.timelineSweep===1);
      await snap(p,'glint');await button(p,'reading-toggle');const png=await download(p,'glint-postcard');
      assert.equal((await diag(p)).nameSweep,at.nameSweep);await save('glint',{png,sweep:at.nameSweep,clock:at.timelineSweep,camera:at.camera});
      await button(p,'reading-toggle');await p.keyboard.press('p');
    }
    await waitScene(p,(await diag(p)).time+1.34);
    if(name==='fast'){await p.keyboard.press('f');await settle(p,.66);await p.keyboard.press('f');await settle(p,.14);}
    await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().zoom.settled);
    const d=await diag(p),trail=await readTrail(p);await save('return-'+name,trail);assert.equal(d.zoom.zoom,.14);
    const replay=trail.filter((f,i)=>!f.paused&&!f.hidden&&!f.reading&&f.frame!==trail[i-1]?.frame&&f.outcome==='playing'&&f.sweep>.1&&f.sweep<.9);
    const row={name,entered:entered.time,light:d.invitation.light,core:replay.length,exposed:replay.filter(f=>f.title>.95&&f.cloud>.95).length,z:d.zoom.zoom,loops:d.activeLoopCount};
    rows.push(row);await save('returns',rows);
    assert.equal(row.light.count,expected,JSON.stringify(row));assert.equal(row.core,row.exposed);
    if(expected){
      assert(row.core>=4&&row.light.center.title<.5&&row.light.center.opacity<.5);
      assert.equal(row.light.outcome,name==='export'?'interrupted':'complete');
    }
    assert.equal(d.nameOpacity,1);assert.equal(d.activeLoopCount,1);assert(!await visible(p,trigger?'invitation':'invite-text'));
    await p.close();
  }
  return rows.map(({name,entered,core,light})=>[name,entered,core,light.outcome]);
}
async function motion(ctx){
  const rows=[],cards=[];
  for(const hold of [false,true]){
    const p=await page(ctx,390,844,'?zoom=max'+(hold?'&single=hold':''));
    const pick=async i=>{await tap(p,...tip((await diag(p)).focusBounds,i));await waitPaint(p);const d=await diag(p);assert.equal(d.letter.arm,i);return d;};
    for(const delay of hold?[3.5]:[.3,1.1,1.6,3,5]){
      const d=await pick(3);await waitScene(p,d.time-d.letter.age+delay);await observe(p);
      // Record actual commit age; crossing the 1.64 s boundary changes renewal eligibility.
      const age=await p.evaluate(()=>{const d=window.__AURORA__.getDiagnostics();document.querySelector('#tip-center').click();return d.letter.age;});
      await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().zoom.shift===null,null,{timeout:2500});await waitPaint(p);
      const a=await diag(p),trail=await readTrail(p),[x,y]=tip(a.focusBounds,3);
      const delta=trail.slice(1).map((f,i)=>f.y-trail[i].y);
      const row={hold,delay,age,error:Math.hypot(x-195,y-422),steps:delta.length,first:delta.find(v=>v!==0),peak:Math.max(...delta.map(Math.abs)),
        reverse:delta.filter(x=>x>.01).length,heat:a.inkFrame[7],renewed:a.letter.serial-d.letter.serial};
      rows.push(row);await save(`motion-${hold?'hold':'normal'}-${delay}`,trail);await save('motion',rows);
      assert(row.error<1&&row.reverse===0&&row.heat>.92&&row.renewed===Number(!hold&&age>=1.64),JSON.stringify(row));
      if(delay>=3)await snap(p,`late-${hold}-${delay}`);
      await button(p,'crystal-home');await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().zoom.settled);
    }
    if(hold){await p.close();continue;}
    await pick(3);await p.waitForTimeout(535);await button(p,'tip-center');await p.waitForTimeout(90);await p.keyboard.press('p');
    const paused=await diag(p);assert.equal(paused.zoom.shift,'align');assert(!await visible(p,'crystal-home'));
    await button(p,'reading-toggle');cards.push(await download(p,'paused-during-move'),await download(p,'paused-during-move-repeat'));
    await button(p,'reading-toggle');assert.equal(cards[0],cards[1]);assert.deepEqual((await diag(p)).camera,paused.camera);
    await p.keyboard.press('p');await hidden(p,true);const stopped=await diag(p);await p.waitForTimeout(210);assert.deepEqual((await diag(p)).zoom.pan,stopped.zoom.pan);await hidden(p,false);
    await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().zoom.settled);await p.keyboard.press('p');await button(p,'reading-toggle');
    cards.push(await download(p,'paused-at-target'));assert.notEqual(cards[0],cards[2]);await button(p,'reading-toggle');await p.keyboard.press('p');
    await button(p,'crystal-home');await p.waitForTimeout(120);await button(p,'tip-center');await p.waitForTimeout(90);
    const before=await pose(p);await p.mouse.move(200,380);await p.mouse.down();const start=await pose(p);await p.waitForTimeout(170);
    const stoppedPan=await pose(p);assert(Math.abs(start.y-stoppedPan.y)<.1);assert(Math.abs(start.y-before.y)<35);
    await p.mouse.move(250,410,{steps:6});await p.mouse.up();await waitPaint(p);assert.equal((await diag(p)).zoom.shift,null);
    await p.locator('#scene').focus();await p.keyboard.press('Home');await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().zoom.settled);
    await observe(p);for(const letter of ['x','s','y','x','s']){
      await p.locator('#scene').focus();await p.keyboard.press(letter);await waitPaint(p);await button(p,'tip-center');await p.waitForTimeout(55);
    }
    await p.keyboard.press('-');await waitPaint(p);assert.equal((await diag(p)).zoom.shift,null);await settle(p,.88);
    const switched=await readTrail(p);await save('retarget',switched);assert(switched.every(f=>!f.off&&f.core));
    await p.keyboard.press('0');await settle(p,.14);await p.locator('#scene').focus();await p.keyboard.press('ArrowUp');await p.keyboard.press('ArrowRight');
    await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().zoom.settled);const orig=await diag(p);
    await p.keyboard.press('f');await settle(p,.66);await pick(1);await button(p,'tip-center');await p.waitForTimeout(150);
    await button(p,'crystal-home');await p.waitForTimeout(70);await p.keyboard.press('f');await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().zoom.settled);
    const back=await diag(p);for(const k of ['yaw','pitch','anchor','zoom','pan'])assert.deepEqual(back.zoom[k],orig.zoom[k]);assert.equal(back.invitation.light.count,0);
    await save('interruptions',{cards,stoppedPan,start,before,original:orig.zoom,back:back.zoom,paused:paused.zoom});await p.close();
  }
  return {delays:rows,cards};
}
async function paths(ctx){
  const rows=[];
  for(const [w,h] of sizes){
    const p=await page(ctx,w,h,fixed,true);
    for(let i=0;i<6;i++){
      await p.evaluate(()=>window.__AURORA__.seekZoom('max'));await waitPaint(p);
      const b=(await diag(p)).focusBounds;await drag(p,...tip(b,i),w/2,h/2,8);
      const xy=tip((await diag(p)).focusBounds,i);await tap(p,...xy);await waitPaint(p);
      const a=await pose(p);assert.equal(a.arm,i);assert(a.core&&Math.hypot(xy[0]-w/2,xy[1]-h/2)<=12);
      rows.push({w,h,i,xy,arm:a.arm});
    }await p.close();
  }
  await save('drag-read',rows);
  const paths=[];
  for(const [w,h] of [[390,844],[568,320],[320,568]]){
    const p=await page(ctx,w,h,'?zoom=tree');await p.locator('#scene').focus();
    for(const key of ['ArrowLeft','ArrowLeft','ArrowDown'])await p.keyboard.press(key);
    const wheel=z=>p.evaluate(z=>{const d=window.__AURORA__.getDiagnostics();document.querySelector('#scene').dispatchEvent(new WheelEvent('wheel',{deltaY:(d.zoom.zoomTarget-z)/.00062,clientX:innerWidth/2,clientY:innerHeight/2}));},z);
    await wheel(.435);await settle(p,.435);await observe(p);
    const cdp=await p.context().newCDPSession(p);
    const touch=async(type,...points)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:points.map(([x,y,id])=>({x,y,id}))});
    await drag(p,w*.5,h*.46,w-15,h-25,16);
    for(const z of [.50,.56,.62,.66,.92,1]){
      await wheel(z);await drag(p,w*.35,h*.53,w-8,32,21);await settle(p,z);
      await drag(p,w*.42,h*.46,9,h-28,16);
    }
    await touch('Start',[110,165,1]);await touch('Move',[138,192,1]);await touch('Start',[138,192,1],[205,202,2]);
    await touch('Move',[125,182,1],[213,212,2]);await touch('End',[125,182,1]);await touch('Move',[150,201,1]);await touch('End');await waitPaint(p);
    await p.setViewportSize({width:h,height:w});await waitPaint(p);await p.setViewportSize({width:w,height:h});await waitPaint(p);
    const trace=await readTrail(p);await save('travel-'+w,trace);
    const check=trace.filter(f=>f.z>=.56),lost=trace.filter(f=>f.off),clipped=check.filter(f=>!f.core);
    paths.push({w,h,total:trace.length,lost:lost.length,macro:check.length,clipped:clipped.length,transitionClipped:trace.filter(f=>f.z<.56&&!f.core).length});
    assert(check.length>10&&!lost.length&&!clipped.length,JSON.stringify({row:paths.at(-1),first:clipped[0]||lost[0]}));
    assert.equal((await diag(p)).zoom.pointerCount,0);await p.close();
  }
  const p=await page(ctx,390,844,'?zoom=max&ink=off',true);await drag(p,150,410,240,410);assert(await visible(p,'crystal-home'));assert(!await visible(p,'tip-center'));
  await p.locator('#crystal-home').focus();const x=(await pose(p)).x;await p.keyboard.press('Home');await waitPaint(p);assert.equal((await pose(p)).x,x);
  await p.keyboard.press('h');assert(!await visible(p,'crystal-home'));await p.keyboard.press('Escape');await waitPaint(p);
  await p.locator('#scene').focus();await p.keyboard.press('Home');await waitPaint(p);assert(Math.abs((await pose(p)).x-195)<.1);
  await drag(p,160,430,250,430);await button(p,'reading-toggle');assert(!await visible(p,'crystal-home'));await button(p,'tour-toggle');assert(!await visible(p,'crystal-home'));await p.close();
  return {drags:rows.length,paths};
}
async function stills(ctx){
  const base=await version(route.oldRoot),results=[];
  await withPreview(route.oldRoot,async url=>{
    for(const [old,source] of [[true,{...ctx,url,build:base}],[false,ctx]]){
      const p=await page(source,390,844,fixed,true);await p.locator('#loading').waitFor({state:'hidden'});
      for(const s of ['overview','tree','detail','flake','glyph','max']){
        await p.evaluate(s=>window.__AURORA__.seekZoom(s),s);await waitPaint(p);
        // Let the disabled +/- pseudo-elements finish their 180ms color transition.
        await p.waitForTimeout(240);
        const png=PNG.sync.read(await snap(p,(old?'before-':'after-')+s));
        if(!old){const prior=PNG.sync.read(await readFile(path.join(dir,'before-'+s+'.png')));
          const diff=mae(prior,png);assert(diff<.01);results.push({s,diff,equal:png.data.equals(prior.data)});}
      }await p.close();
    }
  });
  await save('stills',results);return results;
}
async function liveSave(ctx){
  const p=await page(ctx,390,844,'?zoom=max');await p.locator('#scene').focus();await p.keyboard.press('y');await waitPaint(p);
  await p.locator('#tip-center').focus();await p.waitForTimeout(540);await p.keyboard.press('Enter');
  await p.waitForFunction(()=>{const d=window.__AURORA__.getDiagnostics();return d.zoom.shift==='align'&&d.focusBounds.centerX<160;},null,{timeout:2500});
  const [file,mid]=await Promise.all([p.waitForEvent('download',{timeout:7200}),p.evaluate(()=>{
    document.querySelector('#reading-toggle').click();document.querySelector('#save-postcard').click();const d=window.__AURORA__.getDiagnostics();
    return {time:d.time,b:d.focusBounds,shift:d.zoom.shift,arm:d.letter.arm,ink:d.inkFrame};
  })]);
  const bytes=await readFile(await file.path());await writeFile(path.join(dir,'live-motion.png'),bytes);
  assert.equal(mid.shift,'align');assert.equal(mid.arm,2);assert(mid.b.centerX>85&&mid.b.centerX<160);
  const im=PNG.sync.read(bytes),[x,y]=tip(mid.b,2);let count=0,dx=0,dy=0;
  for(let j=0;j<im.height;j++)for(let i=0;i<im.width;i++){
    const k=(j*im.width+i)*4,u=i*390/im.width,v=j*844/im.height;
    if(Math.hypot(x-u,y-v)<24&&im.data[k]>115&&im.data[k]-im.data[k+2]>32){count++;dx+=u;dy+=v;}
  }
  assert(count>18&&Math.hypot(dx/count-x,dy/count-y)<12);
  await button(p,'reading-toggle');await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().zoom.settled);
  const cdp=await p.context().newCDPSession(p);await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:2});await waitPaint(p);
  assert(await visible(p,'reading-panel'));assert(!await visible(p,'crystal-home'));await snap(p,'reading-200');
  await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:1});await waitPaint(p);
  await p.locator('#scene').focus();await p.keyboard.press('Home');await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().zoom.settled);
  assert(Math.abs((await pose(p)).x-195)<.1);await p.close();
  const row={mid,hash:sha(bytes),warmPixels:count,projected:[x,y],centroid:[dx/count,dy/count]};await save('live-motion',row);
  return {hash:row.hash,warmPixels:count,centroid:[dx/count,dy/count]};
}
// Reuse only the macro regression slices for the arc-only version. The legacy
// entry, positive label tests and old return driver stay on their original route.
export { version, page, matrix, motion, paths, stills, liveSave };
const groups={opening,matrix,entry,returns,motion,paths,stills,liveSave};
export async function review22(browser,url,letter){
  const report=await run(browser,url,false,'all');
  assert.equal(report.build.sha256,letter.versions[1].sha256);
  const history=path.join(root,'artifacts/reviews/phase-22/attempts');
  report.history=[];
  for(const id of await readdir(history)){
    if(id===process.env.REVIEW_ATTEMPT)continue;
    for(const name of ['reading/report','verification','letter-attempt']){
      const file=path.join(history,id,name+'.json'),bytes=await readFile(file).catch(()=>null);if(!bytes)continue;
      const item=JSON.parse(bytes);report.history.push({id,path:path.relative(root,file),sha256:sha(bytes),
        build:item.build?.js||item.versions?.[1]?.js,summary:item.summary||item.results?.matrix||Object.keys(item.results||{}),
        error:item.failure?.split('\n')[0]||item.fatalError||item.matrix?.find(x=>x.error)?.error});
    }
  }
  const baseline=report.history.find(x=>x.id==='baseline-01');
  assert.equal(baseline?.build,letter.versions[0].js);assert.equal(baseline.summary.moves,126);assert(baseline.summary.lost>0);
  const images=async files=>Promise.all(files.map(async f=>PNG.sync.read(await readFile(path.join(dir,f+'.png')))));
  await panel('reading/journey',await images(['selected','aligned','centered']));
  await panel('reading/invites',await images(['guide=mark-390-0-early','formed-390-0-early','invite-at=swept-390-0-late']));
  const sweep=path.join(dir,'sweep-390');await mkdir(sweep);
  for(let i=0;i<=60;i++){
    const name=String(i).padStart(3,'0')+'.png';await writeFile(path.join(sweep,name),await readFile(path.join(dir,'../sweep/390-'+name)));
  }
  report.selection={phase:22,baseline:route.ref,humanBlindReview:false,
    selection:{...letter.selection.selection,invite:'formed+label',returnLight:'missed midpoint only',pan:'directional',target:'selected arm',home:'offset only'},
    reasons:{invite:'同一晶体的短句说明动作；聚字后比扫光后更早，未限制主动探索。无字弧和扫光后均保留对照。',
      alignment:'保留单点动作直到换尖、重读或退出；普通单读淡回后重新点亮原尖，减动保持。允许局部出框，保护晶芯。'},
    contactSheets:['journey','invites'].map(n=>`${route.dir}/reading/${n}.png`),
    limits:'浏览器模拟，连帧为独立观察而非物理显示；中点相等另作状态测试。标题与点云可呈现不等于人看过。'};
  await save('report',report);await save('../candidate-selection',report.selection);return report;
}
async function run(browser,url,old,mode){
  assert.equal(phase,22,'Use phase-23-review.mjs for the arc-only entrance');
  const build=await version(old?route.oldRoot:root);
  assert.equal(build.sha256==='2f384c66d8f682dc5bfe86c58c199c6d6cd80717ca808c4e232effde3bec9083',old);
  const report={build,baseline:route.ref,old,mode,errors:[],results:{}};
  await mkdir(dir,{recursive:true});await writeFile(path.join(dir,'source.json'),JSON.stringify(report,null,2),{flag:'wx'});
  try{
    for(const [name,fn] of Object.entries(groups))if((!old||['opening','matrix'].includes(name))&&(mode==='all'||name===mode)){
      report.results[name]=await fn({browser,url,build,old,errors:report.errors});console.log(name,report.results[name]);
      await save('report',report);
    }
    assert(Object.keys(report.results).length);assert.deepEqual(report.errors,[]);return report;
  }catch(e){report.failure=e.stack;throw e;}finally{await save('report',report);}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  assert(process.env.REVIEW_ATTEMPT);const old=process.argv[2]==='base';
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
  try{await withPreview(old?route.oldRoot:root,url=>run(browser,url,old,process.argv[3]||'all'));}finally{await browser.close();}
}
