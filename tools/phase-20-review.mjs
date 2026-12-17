import { chromium } from 'playwright';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { createHash } from 'node:crypto';
import { smootherstep } from '../src/utils/random.js';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import path from 'node:path';
import { CONFIG } from '../src/config.js';
import { reviewRoute, withPreview, open, diag, seek, settle, photo, panel, mae, waitPaint, tap, projection,
  installTimeline, startTimeline, finishTimeline } from './phase-19-review.mjs';

// Never let imported writers resolve to the historical phase, including in standalone runs.
const phase=Number(process.env.REVIEW_OUTPUT_PHASE);
assert([20,21,22,23,24].includes(phase), 'Explicit review phase required');
const route = reviewRoute(phase);
const previous=phase-1;
const root = fileURLToPath(new URL('../', import.meta.url));
const out = path.join(root,route.dir);
const save = (name,data) => writeFile(path.join(out,`${name}.json`),JSON.stringify(data,null,2));
const viewports = [[390,844],[360,800],[1440,900],[844,390]];
const fixed = 'freeze=1&seek=1';
const input = async (p,id) => p.locator(`#${id}`).click({timeout:4500});
const wheel = (p,dy) => p.evaluate(deltaY=>document.querySelector('#scene').dispatchEvent(new WheelEvent('wheel',{
  deltaY,deltaMode:0,clientX:innerWidth/2,clientY:innerHeight/2,bubbles:true,cancelable:true
})),dy);

async function transitions(ctx) {
  const rows=[];
  for(const [w,h,low] of [[390,844,false],[390,844,true],[1440,900,false]]) {
    const p=await open(ctx,w,h,low,`zoom=detail&${fixed}`);
    for (const z of [.379,.38,.3924,.42,.44,.48]) {
      await seek(p,'detail');
      if(z!==.38) await wheel(p,z===.3924?-20:(.38-z)/CONFIG.camera.wheelSpeed);
      await settle(p,z);
      const before=await diag(p), b=before.focusBounds, id=`transition/${w}-${low?'low':'normal'}-${z}`;
      assert.equal(before.zoom.zoomTarget,z);assert.equal(before.gather,1);
      if(z===.3924) assert(b.discoverable);
      if(z===.48) assert(!b.discoverable);
      const x=b.centerX,y=b.centerY;
      if(z>.38){
        await tap(p,40,h*.51);await p.locator('#scene').focus();await p.keyboard.press('Enter');await waitPaint(p);
        assert.equal((await diag(p)).gather,1,`transition blank ${id}`);
      }
      if(z===.3924){
        const pointer=(type)=>p.locator('#scene').dispatchEvent('pointer'+type,{button:0,pointerId:17,pointerType:'touch',clientX:x,clientY:y});
        await pointer('down'); await pointer('cancel');await pointer('up');
        await pointer('down');const cover=await p.addStyleTag({content:`.controls{position:fixed!important;top:${y-22}px!important;left:${x-22}px!important;right:auto!important;transform:none!important}`});
        assert(await p.evaluate(([x,y])=>!!document.elementFromPoint(x,y).closest('button'),[x,y]));
        await pointer('up');await cover.evaluate(e=>e.remove());
        await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+26,y+28,{steps:4});await p.mouse.up();await waitPaint(p);
        const dragged=await diag(p);assert.equal(dragged.zoom.zoomTarget,z);assert.equal(dragged.gather,1);
        await seek(p,'detail');await wheel(p,-20);await settle(p,z);
      }
      const frame=await diag(p);await photo(p,id);
      const hit=frame.focusBounds;
      await tap(p,hit.centerX,hit.centerY);await waitPaint(p);
      const entered=await diag(p);
      assert.equal(entered.zoom.zoomTarget,hit.discoverable?.66:z,`${id}: ${hit.cue}`);
      if(hit.discoverable){
        await tap(p,hit.centerX,hit.centerY);await settle(p,.66);
        await p.keyboard.press('f');await settle(p,z);
      }
      const back=await diag(p);assert.equal(back.zoom.zoomTarget,z);assert.equal(back.gather,1);
      assert(!back.zoom.viewReturn.available && !back.failed);
      rows.push({w,low,z,cue:hit.cue,discoverable:hit.discoverable,diameter:hit.diameter,entered:entered.zoom.zoomTarget,returned:back.zoom.zoomTarget});
    }
    await p.close();
  }
  await save('transition',rows);return rows;
}

async function reading(ctx){
  const rows=[];
  for(const [w,h,forced] of [[320,568,false],[360,800,false],[390,844,false],[430,932,false],[390,844,true]]){
    const p=await open(ctx,w,h,true,`zoom=tree&${fixed}`,{forcedColors:forced?'active':'none'});
    const cdp=await p.context().newCDPSession(p);
    const id=`reading/${w}${forced?'-forced':''}`;
    const aa=()=>input(p,'reading-toggle');
    const card=p.locator('#reading-panel');
    const show=async()=>{if(!await card.isVisible())await aa(); await waitPaint(p);};
    const verify=async name=>{
      const state=await card.evaluate(el=>{
        const title=el.querySelector('strong'),r=el.getBoundingClientRect(),v=visualViewport;
        const range=new Range();range.setStart(title.firstChild,4);range.setEnd(title.firstChild,12);
        return {text:title.innerText,aria:title.getAttribute('aria-label'),transform:getComputedStyle(title).textTransform,
          nicknameLines:range.getClientRects().length,inline:el.contains(document.querySelector('.controls')),
          bounds:[r.x,r.y,r.right,r.bottom],fits:el.scrollWidth<=el.clientWidth+1&&r.x>=v.offsetLeft-1&&r.right<=v.offsetLeft+v.width+1&&r.bottom<=v.offsetTop+v.height+1};
      });
      assert(state.text==='FOR TreeTree' && state.aria===state.text && state.transform==='none' && state.nicknameLines===1 && state.fits,`${id} ${name}: ${JSON.stringify(state)}`);
      await photo(p,`${id}-${name}`);
      const hits=[];
      for(const button of ['zoom-in','zoom-out','zoom-reset','focus-snowflake','focus-snowflake','pause-toggle','pause-toggle','reading-toggle']){
        const loc=p.locator(`#${button}`);
        await loc.evaluate(el=>el.scrollIntoView({block:'nearest'}));await waitPaint(p);
        const hit=await loc.evaluate(el=>{const r=el.getBoundingClientRect();return {id:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')?.id,w:r.width,h:r.height};});
        assert(hit.id===button && hit.w>=44 && hit.h>=44,`${id}-${name} ${button}: ${JSON.stringify(hit)}`);
        const prev=await diag(p);await loc.click({timeout:4000});await waitPaint(p);const next=await diag(p);
        if(button==='zoom-in')assert(next.zoom.zoomTarget>prev.zoom.zoomTarget);
        if(button==='zoom-out')assert(next.zoom.zoomTarget<prev.zoom.zoomTarget);
        if(button==='zoom-reset')assert.equal(next.zoom.zoomTarget,.14);
        if(button==='focus-snowflake')assert.notEqual(next.zoom.viewReturn.available,prev.zoom.viewReturn.available);
        if(button==='pause-toggle')assert.notEqual(next.paused,prev.paused);
        hits.push(hit);
      }
      assert(await card.isHidden());rows.push({id,name,state,hits});
    };
    await show();await verify('normal');
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:44,bottom:24,left:0,right:0}});
    await show(); await verify('safe');
    await show();await card.evaluate(el=>{const text=document.createElement('p');text.textContent='雪落在银白枝梢。'.repeat(120);el.append(text);el.scrollTop=el.scrollHeight;});
    assert(await card.evaluate(el=>el.scrollTop>0));await photo(p,`${id}-scroll`);
    await card.evaluate(el=>{el.lastElementChild.remove();el.scrollTop=0;});
    await p.setViewportSize({width:h,height:w});await waitPaint(p);await verify('rotated');
    await p.setViewportSize({width:w,height:h});await waitPaint(p);await show();
    await input(p,'tour-toggle');await waitPaint(p);assert(await card.isHidden());
    await show();await input(p,'tour-exit');await waitPaint(p);assert.equal((await diag(p)).tour.status,'idle');
    await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:2});await waitPaint(p);await show();await verify('200');
    await p.close();
  }
  await save('reading-hits',rows);return rows;
}

const proof = d => ({time:d.time,camera:d.camera,dpr:d.dpr,gather:d.gather,resources:d.resources,draw:d.drawCalls,
  rt:d.renderTargets,points:d.treeParticles,options:d.winter,shelter:d.snowfield.shelter,semantic:d.signatureSemanticDetail});
function metrics(png,rect=[0,0,png.width,png.height]){
  const [x,y,w,h]=rect;let light=0,hot=0,hf=0;
  for(let j=y;j<y+h;j++) for(let i=x;i<x+w;i++){
    const a=png.data,k=(j*png.width+i)*4,L=.2126*a[k]+.7152*a[k+1]+.0722*a[k+2];
    hot+=Number(L>200);light+=L;
    if(i>x)hf+=Math.abs(a[k+1]-a[k-3]);
    if(j>y)hf+=Math.abs(a[k+1]-a[k-4*png.width+1]);
  }
  return {rect,mean:light/(w*h),over200:hot/(w*h),gradient:hf/(2*w*h-w-h)};
}
function compare(a,b){
  for(const k of ['time','dpr','camera','gather','resources','draw','points','rt'])assert.deepEqual(a.d[k],b.d[k],k);
  return mae(a.img,b.img);
}
async function snap(p,name,d){
  assert(!d.failed && d.activeLoopCount<=1,name);
  // Compare the actual OutputPass pixels before the browser's device -> CSS resample.
  // Also keep the entire screen (including the lockup) and report its MAE separately.
  const comparePixels = name.startsWith('ice/') || name.includes('-scatter-') ||
    (name.startsWith('motion/') && [11.4,13.4,15.4,20.2].includes(d.time));
  const sampleCount=comparePixels ? 5 : 1;
  const raw=await p.evaluate(async ([t,count,trace])=>{
    const c=document.querySelector('#scene'),gl=c.getContext('webgl2');
    const pixels=new Uint8Array(c.width*c.height*4);
    let png,first;const samples=[];
    // Predeclared repeated readbacks of *the same* state. No matching against a reference
    // or retries. Archive the first frame even when it differs from the modal one.
    for(let i=0;i<count;i++){
      if(!window.__AURORA__.seekTime(t))throw Error('frozen sampling required');
      if(!i)png=c.toDataURL().split(',')[1];
      if(count===1)break;
      gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',pixels)),x=>x.toString(16).padStart(2,'0')).join('');
      if(!i)first=pixels.slice();
      let changed=0,max=0;const changes=[];
      for(let k=0;k<pixels.length;k++)if(first[k]!==pixels[k]){
        changed++;max=Math.max(max,Math.abs(first[k]-pixels[k]));
        // Retain device coordinates (top-left origin) of each divergent channel.
        if(trace&&changes.length<64)changes.push([(k>>>2)%c.width,c.height-1-Math.floor((k>>>2)/c.width),k%4,first[k],pixels[k]]);
      }
      samples.push({digest,changedChannelsFromFirst:changed,max,...trace?{frame:window.__AURORA__.getMorphState().frame,changes}:{}});
    }
    const lock=document.querySelector('#identity-lockup');
    return {png,samples,lockup:[getComputedStyle(lock).opacity,lock.innerText,lock.getBoundingClientRect().toJSON()]};
  },[d.time,sampleCount,phase===24]);
  const bytes=Buffer.from(raw.png,'base64');
  const nativeHash=createHash('sha256').update(PNG.sync.read(bytes).data).digest('hex');
  const img=await photo(p,name);
  if(comparePixels)await writeFile(path.join(out,`${name}-composite.png`),bytes);
  let consensus=nativeHash;
  if(sampleCount>1){
    // Keep all five values even if a later strict equality check aborts the series.
    if(phase>=23)await save(`${name}-reads`,{time:d.time,nativeHash,samples:raw.samples,lockup:raw.lockup});
    const votes=raw.samples.map(s=>s.digest);
    consensus=votes.find(v=>votes.filter(h=>v===h).length>sampleCount/2);
    assert(consensus && raw.samples.every(s=>s.max<=1 && s.changedChannelsFromFirst<=24),`unstable repeated output: ${name} ${JSON.stringify(raw.samples)}`);
  }
  return {img,d:{...proof(d),nativeHash,consensus,samples:raw.samples,lockup:raw.lockup,file:`${route.dir}/${name}.png`,light:metrics(img)}};
}
function exact(a,b,label){
  assert.equal(a.d.consensus,b.d.consensus,`${label} OutputPass`);
  assert.deepEqual(a.d.lockup,b.d.lockup,`${label} lockup`);
  const cssMAE=compare(a,b);
  if(cssMAE!==0)console.log('CSS screenshot difference, native pixels identical:',label,cssMAE);
  return cssMAE;
}
async function series(ctx,before){
  const rows=[];
  const times=[11.4,12.65,12.95,13.2,13.4,13.65,13.95,14.45,15.4,18.2,20.2,13.4];
  for(const [w,h] of viewports){
    const sets=[];
    for(const version of [previous,'off','wave','arc']){
      const p=await open({...ctx,url:version===previous?before:ctx.url},w,h,false,`record=1&${fixed}${version===previous?'':`&resonance=${version}`}`);
      const group=[];
      for(const [i,t] of times.entries()){
        await p.evaluate(t=>window.__AURORA__.seekTime(t),t);await waitPaint(p);
        const d=await diag(p);assert.equal(d.time,t);
        group.push(await snap(p,`motion/${w}-${version}-${i}`,d));
      }
      group.at(-1).d.seekScreenMAE=exact(group[4],group.at(-1),`${w} ${version} seek`);
      sets.push(group);await p.close();
    }
    for(const [i,t] of times.entries()){
      const [old,off,wave,arc]=sets.map(g=>g[i]);
      const diff=compare(off,arc),reference=compare(off,wave);
      if([11.4,15.4,20.2].includes(t)){
        exact(off,arc,`${w} arc endpoint ${t}`);exact(off,wave,`${w} wave endpoint ${t}`);
      }
      if([13.4,18.2].includes(t))assert(diff>.35 && reference>.35,`${w} crossing ${t}`);
      if(i!==times.length-1)await panel(`flow-${w}-${t}`,[old.img,wave.img,arc.img]);
      rows.push({w,t,i,diff,reference,versions:[old.d,off.d,wave.d,arc.d]});
    }
  }
  await save('flow-comparison',rows);return rows;
}
async function ice(ctx){
  const rows=[];
  for(const [w,h,dpr,low=false] of [...viewports,[320,568],[390,844,1],[390,844,2],[390,844,3],[390,844,1.35,true]]){
    const key=`${w}-${dpr||'native'}${low?'-low':''}`, set=[];
    for(const flag of ['off','on']){
      const p=await open(ctx,w,h,low,`zoom=flake&${fixed}&filigree=${flag}${dpr&&dpr!==1.35?'&review-dpr='+dpr:''}`);
      const states=[];
      for(const [i,state] of ['flake','glyph','max','glyph','flake'].entries()){
        const d=await seek(p,state);await p.waitForTimeout(260);
        if(dpr)assert.equal(d.dpr,dpr);
        const row=await snap(p,`ice/${key}-${flag}-${i}`,d);
        row.d.anchors=projection(ctx,d,`${key}-${flag}-${state}`);
        states.push(row);
        if(w===390&&!dpr&&flag==='on'&&state==='max'){
          await input(p,'reading-toggle');const saved=p.waitForEvent('download');await input(p,'save-postcard');
          await (await saved).saveAs(path.join(out,'ice/export-max.png'));await input(p,'reading-toggle');
        }
      }
      for(const i of [0,1])states[4-i].d.seekScreenMAE=exact(states[i],states[4-i],`${key} ${flag} reverse ${i}`);
      if(w===390&&flag==='on'){
        const trace=[];
        await p.mouse.move(100,375);await p.mouse.down();await p.mouse.move(155,425,{steps:6});await p.mouse.up();
        for(const sign of [-1,1])for(let i=0;i<20;i++){
          await wheel(p,sign*.017/CONFIG.camera.wheelSpeed);await waitPaint(p);
          const d=await diag(p);trace.push({z:d.zoom.zoom,...d.signatureSemanticDetail,pan:d.zoom.pan});
          assert(!d.failed && !d.focusBounds.fullyOffscreen);
        }
        await save(`ice/${key}-sweep`,trace);
      }
      await p.close();set.push(states);
    }
    const diffs=set[0].map((row,i)=>compare(row,set[1][i]));
    exact(set[0][0],set[1][0],`${key} Flake`);
    assert(diffs[1]>.05 && diffs[2]>diffs[1],`${key} LOD ${diffs}`);
    for(let i=0;i<3;i++)await panel(`ice-${key}-${i}`,set.map(g=>g[i].img));
    rows.push({key,diffs,off:set[0].map(r=>r.d),on:set[1].map(r=>r.d)});
  }
  await save('filigree-comparison',rows);return rows;
}
async function snowbank(ctx){
  const rows=[];
  for(const [w,h] of viewports){
    const list=[['tree',0],['tree',90],['tree',180],['tree',270],['low',0],['overview',0],['detail',0],['scatter',0],['record',0],['landing',0]];
    const sets=[];
    for(const flag of ['off','shade','ridge']){
      let p;const group=[];
      for(const [state,angle] of list){
        const query=state==='record'?'record=1':state==='scatter'?'state=scatter':state==='landing'?'zoom=overview&story=.85':'zoom=tree';
        if(!p||query!=='zoom=tree'){
          if(p)await p.close();p=await open(ctx,w,h,false,`${query}&${fixed}&relief=${flag}`);
        }
        if(query==='zoom=tree')await seek(p,state==='low'?'tree':state,angle);
        if(state==='low'){
          await p.locator('#scene').focus();for(let i=0;i<4;i++)await p.keyboard.press('ArrowDown');
          await p.waitForTimeout(2000);await p.locator('#scene').evaluate(c=>c.blur());
        }
        if(state==='record')await p.evaluate(()=>window.__AURORA__.seekTime(26.5));
        await waitPaint(p);await p.waitForTimeout(260);
        const d=await diag(p);const shot=await snap(p,`snowbank/${w}-${flag}-${state}-${angle}`,d);
        shot.d.pitch=d.zoom.pitch;
        if(w===390&&state==='tree'&&angle===0)shot.d.foot=metrics(shot.img,[38,560,314,93]);
        if(state==='scatter'||flag==='off')assert.equal(shot.d.shelter,0);
        group.push(shot);
      }
      await p.close();sets.push(group);
    }
    for(const [i,[state,angle]] of list.entries()){
      const [off,shade,ridge]=sets.map(g=>g[i]);
      const diff=compare(off,ridge),lip=compare(shade,ridge);
      if(state==='scatter')exact(off,ridge,`${w} scatter`);
      if(state==='tree'&&angle===0)assert(diff>0 && lip>0);
      await panel(`ground-${w}-${state}-${angle}`,[off.img,shade.img,ridge.img]);
      rows.push({w,state,angle,diff,lip,variants:[off.d,shade.d,ridge.d]});
    }
  }
  await save('relief-comparison',rows);return rows;
}

async function liveMotion(ctx){
  const results=[];
  for(const [width,height] of [[390,844],[1440,900]]){
    const touch=width===390;
    const p=await ctx.browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:touch?2:1});
    await installTimeline(p);await p.goto(ctx.url+'/');
    await p.waitForFunction(()=>window.__AURORA_READY__&&window.__AURORA__.getDiagnostics().focusBounds.discoverable&&window.__AURORA__.getDiagnostics().nameStable,null,{timeout:20000,polling:200});
    assert(!new URL(p.url()).search);
    const blank=()=>tap(p,65,height*.49);
    const state=()=>p.evaluate(()=>window.__AURORA__.getMorphState());
    const end=async v=>{await p.waitForFunction(v=>{const s=window.__AURORA__.getMorphState();return s.cursor===v&&s.gather===v&&s.target===v;},v,{timeout:5000,polling:85});};
    await p.evaluate(()=>{window.__recordMorph=true;});await startTimeline(p);
    await blank();await end(0);await blank();await end(1);
    await blank();await p.waitForTimeout(610);await p.keyboard.press('p');const paused=await state();
    await p.waitForTimeout(380);assert.deepEqual(await state(),paused);assert(paused.gather>0 && paused.gather<1);
    await p.keyboard.press('p');await blank();await end(1);
    await blank();await p.waitForTimeout(450);
    const hide=hidden=>p.evaluate(h=>{Object.defineProperty(document,'hidden',{configurable:true,value:h});document.dispatchEvent(new Event('visibilitychange'));},hidden);
    await hide(true);const hidden=await state();await p.waitForTimeout(320);assert.deepEqual(await state(),hidden);await hide(false);
    await p.locator('#scene').focus();await p.keyboard.press('Enter');await end(1);
    for(let i=0;i<8;i++){
      if(i%2===0)await blank();else await p.keyboard.press('Enter');
      assert.equal((await state()).target,i%2,`rapid command ${i}`);
    }
    await end(1);await p.waitForTimeout(120);
    const stats=await finishTimeline(p,`input-home-journey-${width}`);
    const {rows}=JSON.parse(await readFile(path.join(root,stats.path),'utf8'));
    const trace=rows.map(row=>row[4]);const jumps=trace.slice(1).map((s,i)=>Math.abs(s.cursor-trace[i].cursor));
    const maxStep=Math.max(...jumps);
    const changes=trace.slice(1).filter((s,i)=>s.target!==trace[i].target);
    for(let i=1;i<trace.length;i++)assert((trace[i].cursor-trace[i-1].cursor)*(2*trace[i].target-1)>=-1e-7);
    assert(maxStep<=CONFIG.motion.maxDelta/1.56+.00001 && changes.length>=5);
    const peak=trace.filter(s=>s.gather>=.39&&s.gather<=.61);
    assert(peak.length>5,'missing live crossing');
    const first=trace.findIndex(s=>s.target===0),last=trace.findIndex(s=>s.cursor===0);
    const returnStart=trace.findIndex((s,i)=>i>last&&s.target===1),returnEnd=trace.findIndex((s,i)=>i>returnStart&&s.cursor===1);
    const legs=[[first,last],[returnStart,returnEnd]].map(([i,j])=>({duration:rows[j][0]-rows[i][0],
      crossingFrames:trace.slice(i,j).filter(s=>s.gather>=.39&&s.gather<=.61).length}));
    // Screenshots, full scene diagnostics and PNG encoding are intentionally outside the trace.
    await blank();await p.waitForTimeout(140);
    const source=await diag(p);assert(source.focusBounds.discoverable&&source.targetGather===0);
    await tap(p,source.focusBounds.centerX,source.focusBounds.centerY);await settle(p,.66);await end(1);
    await input(p,'focus-snowflake');await settle(p,.14);
    await blank();await end(0);await input(p,'reading-toggle');await input(p,'tour-toggle');
    await p.waitForTimeout(460);const going=await state();assert(going.target===1&&going.cursor>0&&going.cursor<1);
    await input(p,'tour-live-toggle');const frozen=await state();await p.waitForTimeout(150);assert.equal((await state()).cursor,frozen.cursor);
    await input(p,'tour-live-exit');const exited=await state();assert(exited.target===1&&exited.cursor>=frozen.cursor&&exited.cursor<1);await end(1);
    await blank();await p.waitForTimeout(640);await p.keyboard.press('p');const held=await state();
    await input(p,'reading-toggle');const saving=p.waitForEvent('download');await input(p,'save-postcard');
    const file=`live-flow-${width}.png`;await (await saving).saveAs(path.join(out,file));
    assert.deepEqual(await state(),held);await input(p,'reading-toggle');await p.keyboard.press('p');
    await p.emulateMedia({reducedMotion:'reduce'});await waitPaint(p);await end(0);
    await blank();await waitPaint(p);await end(1);const low=await diag(p);assert.equal(low.activeLoopCount,0);
    await p.emulateMedia({reducedMotion:'no-preference'});await waitPaint(p);
    const final=await diag(p);assert(final.activeLoopCount===1&&!final.failed);
    results.push({width,stats,legs,paused,hidden,maxStep,sampledChanges:changes.length,sourceCue:source.focusBounds.cue,
      going,frozen,exited,exported:held,file:`${route.dir}/${file}`,reducedRAF:low.activeLoopCount,restoredRAF:final.activeLoopCount});
    await p.close();
  }
  await save('live-motion',results);return results;
}
function verifyRoute(r) { assert.deepEqual(r,route); }
export async function firstInputs(ctx,r){
  verifyRoute(r);
  const runs=[];
  await withPreview(r.oldRoot,async old=>{
    for(const home of [true,false])for(const device of ['mouse','touch','keyboard'])for(const trigger of [true,false]){
      for(const version of (trigger?[previous,phase]:[phase,previous])){
        const touch=device==='touch';
        const p=await ctx.browser.newPage({viewport:touch?{width:390,height:844}:{width:1200,height:800},hasTouch:touch,isMobile:touch,deviceScaleFactor:touch?2:1});
        await installTimeline(p);
        await p.goto(`${version===previous?old:ctx.url}/${home?'':'?state=tree'}`);
        await p.waitForFunction(()=>window.__AURORA_READY__);
        await p.locator('#loading').waitFor({state:'hidden'});
        const js=await p.evaluate(()=>document.querySelector('script[type=module][src]').src.split('/').pop());
        if(home)await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().nameStable,null,{polling:250,timeout:20000});
        if(device==='keyboard')await p.locator('#scene').focus();
        const cdp=touch?await p.context().newCDPSession(p):null;
        const mark=label=>p.evaluate(v=>window.__stageTiming.log('driver',v),label);
        await startTimeline(p);
        if (!home) { // retain the focus/reset setup of the previous release probe
          await p.waitForTimeout(2400);await p.keyboard.press('f');await p.waitForTimeout(1800);await p.keyboard.press('0');await p.waitForTimeout(1800);
        } else await p.waitForTimeout(850);
        if(device==='keyboard'){
          await mark(trigger?'Enter':'Tab');await p.keyboard.press(trigger?'Enter':'Tab');
        }else{
          if(!touch){await mark('enter');await p.mouse.move(580,360);await p.waitForTimeout(800);}
          await mark('down');
          if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:65,y:395,id:1}]});else await p.mouse.down();
          await p.waitForTimeout(trigger?240:720);await mark('release');
          if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await p.mouse.up();
        }
        // 19 approaches the endpoint exponentially; use the same window for both builds.
        await p.waitForTimeout(4800);
        const stats=await finishTimeline(p,`input-${version}-${home?'home':'review'}-${device}-${trigger?'toggle':'control'}`);
        const after=await diag(p);assert(!after.failed&&after.activeLoopCount===1);
        assert(trigger?after.gather<.02:after.gather===1,`input ${version} ${home} ${device} ${trigger} ${after.gather}`);
        const data=JSON.parse(await readFile(path.join(root,stats.path),'utf8'));
        const release=data.events.findLast(e=>e.kind===(device==='keyboard'?'keydown':'pointerup'));
        assert(release);const next=data.rows.find(v=>v[2]>=release.at);
        const observed=data.loaf.map(e=>({...e,releaseOverlap:e.at<=release.at&&release.at<=e.at+e.duration}));
        runs.push({version,js,home,device,trigger,gather:after.gather,stats,releaseAt:release.at,
          callbackAfterRelease:next?{entryLag:next[2]-release.at,elapsed:next[3]}:null,
          processing:data.inputs.filter(e=>Math.abs(e.at-release.at)<100).map(e=>[e.type,e.processingEnd-e.processingStart]),observed});
        await p.close();
      }
    }
  });
  await save('first-input',runs);return runs;
}

async function sequence(ctx){
  const rows=[];
  for(const [width,height] of [[390,844],[1440,900]]){
    const directory=`${route.dir}/sequences/flow-cycle-${width}`;
    await mkdir(path.join(root,directory),{recursive:true});
    // Legacy freeze pins the completed title for A/B. This separate sequence uses
    // the actual record name schedule (no sweep until after this interval).
    const p=await open(ctx,width,height,false,`record=1&name=manual&${fixed}`);
    const frames=[];
    for(let i=0;i<=88;i++){
      const t=(114+i)/10;
      const name=smootherstep((t-CONFIG.name.recordStart)/CONFIG.name.recordDuration);
      await p.evaluate(([t,n])=>{window.__AURORA__.seekName(n);window.__AURORA__.seekTime(t);},[t,name]);await waitPaint(p);
      const d=await diag(p);
      assert(!d.failed && d.time===t && d.winter.resonance==='arc' && d.winter.filigree && d.winter.relief===2);
      assert(d.renderTargets===13 && d.resources.textures===16);
      if(d.gather<.73)assert(d.tree.flow.strips.every(x=>x===0));
      if(d.gather===0||d.gather===1)assert.equal(d.tree.flow.envelope,0);
      await p.screenshot({path:path.join(root,directory,`frame-${String(i).padStart(4,'0')}.jpg`),type:'jpeg',quality:94,scale:'css'});
      assert(Math.abs(name-d.nameGather)<.001);
      frames.push({t,name:d.nameGather,gather:d.gather,flow:d.tree.flow,shelter:d.snowfield.shelter,draw:d.drawCalls,resources:d.resources,rt:d.renderTargets});
    }
    rows.push({width,frames,directory});await p.close();
  }
  await save('flow-sequences',rows.map(({width,frames})=>({width,frames})));return rows;
}

export async function review20(browser,url,r){
  verifyRoute(r);
  const read=async name=>JSON.parse(await readFile(path.join(out,`${name}.json`),'utf8'));
  const red=phase===20 ? await read('red-independent/audit') : JSON.parse(await readFile(path.join(root,'artifacts/reviews/phase-20/red-independent/audit.json'),'utf8'));
  const green=await read('selected-independent/audit');
  assert.equal(red.findings.filter(x=>x[1]==='covered control centers').length,4);
  assert.equal(red.findings.filter(x=>x[1]==='visible target not clickable').length,3);
  assert(!green.failures.length&&!green.findings.length);
  const ctx={url,browser,errors:[]};
  const {groups}=await run(ctx,'all');
  const cycles=await sequence(ctx);assert.deepEqual(ctx.errors,[]);
  const selection={phase,baseline:r.ref,humanBlindReview:false,
    selection:{tree:'frost',form:'fan',vista:true,crystal:'window',entry:'signature-0',controls:'compact',resonance:'arc',filigree:true,relief:'ridge'},
    selectedReasons:{arc:'两股错开深度的弧线一宽一窄，保留松散尾粒和透空，回聚有相同的交汇。单一游标，转向前 90ms 柔和提速。',
      ice:'Flake 保留银刻原窗和六端字母。Glyph 贴外缘分枝，Max 细脊和稀疏短刺；不同臂的节距与伸展量有变化。',
      ground:'局部短影减弱底枝下的地面叠光，背风雪脊断开而不围成一圈；散开后随树退去。'},
    unselected:{wave:'参考波形方向清楚，但交点两侧更接近对称的束带。',shade:'只压暗时树脚有分离，少了背风一侧的碎雪起伏。'},
    order:`flow 并排：独立 ${previous}、${phase} 参考波形、${phase} 非对称弧；第一列为组合版本，不是纯算法差分。数值差分仅用 ${phase} 内部 off。ice 为关/开；ground 为关/短影/短影与雪脊。`,
    contactSheets:viewports.flatMap(([w])=>[`flow-${w}-13.4`,`flow-${w}-18.2`,`ice-${w}-native-1`,`ice-${w}-native-2`,`ground-${w}-tree-0`]).map(n=>`${r.dir}/${n}.png`)};
  await save(phase===20?'candidate-selection':'winter-regression-selection',selection);
  return {groups,selection,historicalRedSource:'artifacts/reviews/phase-20/red-independent/audit.json (35ea9fc)',baselineDefects:red.findings,independent:{path:`${r.dir}/selected-independent/audit.json`,cases:green.rows.length},
    controls:'普通阅读按真实按钮留空。放大阅读将原六键放进同一张可滚动卡，不复制按钮。',
    transitions:await read('transition'),reading:await read('reading-hits'),live:await read('live-motion'),
    flow:await read('flow-comparison'),ice:await read('filigree-comparison'),ground:await read('relief-comparison'),
    cycles:cycles.map(({width,frames,directory})=>({width,directory,frames:frames.length})),
    sampling:'端点与往返独立保存首张合成 PNG 和 CSS 原图。原生 RGBA 固定采 5 次，要求过半数完整哈希相同，组内相对首读每次最多 24 个通道差 1 级，跨组多数哈希精确一致；锁版位置、文字和透明度另验。原始五次摘要和 CSS 差分不丢弃。不据此声称所有读数完全一致。录屏 A/B 固定落款，连续序列按正式落款时序。',
    limits:'本机 Chrome 模拟；固定帧为定时取样，非视频。指针取消、滚轮定位、可见性、分享 API 为注入。时序非 GPU 计时，无真人感知结论。'};
}

async function run(ctx,mode){
  const groups={};
  if(mode==='cycles')groups.cycles=(await sequence(ctx)).length;
  if(mode==='perf')groups.firstInputs=(await firstInputs(ctx,route)).length;
  if(mode==='live'||mode==='all')groups.live=(await liveMotion(ctx)).length;
  if(['flow','visual','all'].includes(mode))await withPreview(route.oldRoot,async url=>{groups.flow=(await series(ctx,url)).length;});
  if(['ice','visual','all'].includes(mode))groups.ice=(await ice(ctx)).length;
  if(['ground','visual','all'].includes(mode))groups.ground=(await snowbank(ctx)).length;
  if(mode==='input'||mode==='all'){
    groups.transition=(await transitions(ctx)).length;
    groups.reading=(await reading(ctx)).length;
  }
  assert.deepEqual(ctx.errors,[]);console.log('Winter regression',phase,groups);return {groups};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  if(phase>=21)assert(process.env.REVIEW_ATTEMPT,'Use an independent attempt ID');
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
  try{await withPreview(root,url=>run({url,browser,errors:[]},process.argv[2]));}finally{await browser.close();}
}
