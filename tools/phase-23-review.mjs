import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {PNG} from 'playwright-core/lib/utilsBundle';
import {reviewRoute,withPreview,diag,tap,waitPaint,panel} from './phase-19-review.mjs';
import {version,page,matrix,returns,motion,paths,stills,liveSave} from './phase-22-review.mjs';

const phase=Number(process.env.REVIEW_OUTPUT_PHASE);
assert([23,24].includes(phase));
const root=fileURLToPath(new URL('../',import.meta.url)),route=reviewRoute(phase);
const output=path.join(root,route.dir),dir=path.join(output,'arc');
const hash=b=>createHash('sha256').update(b).digest('hex');
const save=(key,value)=>writeFile(path.join(dir,key+'.json'),JSON.stringify(value,null,2));
const screen=(p,id)=>p.screenshot({path:path.join(dir,id+'.png'),scale:'device'});
const viewports=[[540,298],[568,320],[844,390],[320,568],[360,800],[390,844],[768,1024]];
const settle=(p,z)=>p.waitForFunction(z=>{const d=window.__AURORA__.getDiagnostics();return d.zoom.zoom===z&&d.zoom.settled;},z,{timeout:6000});
const at=(p,t)=>p.waitForFunction(t=>window.__AURORA__.getDiagnostics().time>=t,t,{timeout:21000});
async function source(base){
  const entries=['index.html','package.json','package-lock.json','vite.config.js'];
  for(const d of ['public','src'])for(const e of await readdir(path.join(base,d),{recursive:true,withFileTypes:true})){
    if(e.isFile())entries.push(path.relative(base,path.join(e.parentPath,e.name)));
  }
  const digest=createHash('sha256'),files={};
  for(const key of entries.sort()){
    const buf=await readFile(path.join(base,key));digest.update(key).update('\0').update(buf);files[key]=hash(buf);
  }
  return {id:'sha256:'+digest.digest('hex'),files};
}
async function identity(){
  const [before,current,old,build]=await Promise.all([source(route.oldRoot),source(root),version(route.oldRoot),version(root)]);
  const official=JSON.parse(await readFile(path.join(root,route.prior,'reading/report.json'),'utf8'));
  const handoff=JSON.parse(await readFile(path.join(root,'artifacts/reviews/phase-23/arc/source.json'),'utf8'));
  assert.equal(before.id,'sha256:1d886a0135e8194119f8d2570e9965e784c44f227031458c9712eed172fb4371');
  assert.deepEqual(before,handoff.before);assert.deepEqual(current,handoff.current);
  assert.equal(Object.keys(old.files).length,19);assert.equal(Object.keys(build.files).length,19);
  assert.deepEqual(old.files,official.build.files);assert.deepEqual(old,handoff.old);assert.deepEqual(build,handoff.build);
  assert.equal(current.id,'sha256:e31f831cc0a91a3c34f26aee751ea5bcd747930cfc5fbc934016d94a955fd166');
  for(const [file,meta] of Object.entries(old.files))if(!file.endsWith('.css')&&!file.endsWith('.js')&&file!=='index.html')assert.deepEqual(build.files[file],meta,file);
  assert.deepEqual(Object.keys(before.files),Object.keys(current.files));
  const delta=Object.keys(current.files).filter(f=>current.files[f]!==before.files[f]);
  assert.deepEqual(delta,['index.html','src/core/Experience.js','src/core/Interaction.js','src/core/LetterInvitation.js','src/style.css']);
  for(const f of delta)assert.doesNotMatch(await readFile(path.join(root,f),'utf8'),/invite-text|轻点拆信|invitationHit|labelOffset/);
  for(const f of ['index.html',...Object.keys(build.files).filter(p=>/\.(js|css)$/.test(p))])assert.doesNotMatch(await readFile(path.join(root,'dist',f),'utf8'),/invite-text|轻点拆信|invitationHit/);
  return {before,current,old,build,delta};
}
async function open(ctx,w,h,low=true,query='',special=''){
  const p=await page(ctx,w,h,query,low,special==='slow'?5200:0,special==='forced'?'active':'none');
  if(!query)assert.equal(new URL(p.url()).search,'');
  if(special==='large')await p.addStyleTag({content:'html{font-size:21px} #invitation{--safe-right:32px}'});
  await p.locator('#loading').waitFor({state:'hidden'});await waitPaint(p);
  return p;
}
async function arc(p){
  await p.waitForFunction(()=>{
    const d=window.__AURORA__.getDiagnostics(),b=d.focusBounds,a=document.querySelector('#invitation[data-side="arc"]');
    return a&&a.getClientRects().length&&getComputedStyle(a).visibility==='visible'&&+getComputedStyle(a).opacity>.2&&
      b.discoverable&&b.id==='signature-0'&&document.elementFromPoint(b.centerX,b.centerY)?.id==='scene';
  },null,{timeout:16000});
}
// Independent probe in capture phase: neither use the product hit tester nor infer
// a hit from the destination. Log the actual down and up against that frame.
async function listen(p){
  await p.evaluate(()=>{
    window.presses=[];
    for(const type of ['pointerdown','pointerup','pointercancel'])document.addEventListener(type,e=>{
      const d=window.__AURORA__.getDiagnostics(),b=d.focusBounds;
      const hit=(x,y)=>document.elementFromPoint(x,y)?.id==='scene';
      window.presses.push({type,id:e.pointerId,time:d.time,target:b.id,at:[e.clientX,e.clientY],xy:[b.centerX,b.centerY],radius:b.hitRadius,
        distance:Math.hypot(e.clientX-b.centerX,e.clientY-b.centerY),clear:hit(e.clientX,e.clientY)&&hit(b.centerX,b.centerY),hot:b.discoverable,z:d.zoom.zoomTarget});
    },true);
  });
}
async function checkPress(p){
  const pair=await p.evaluate(()=>window.presses.slice(-2));
  assert.deepEqual(pair.map(e=>e.type),['pointerdown','pointerup']);assert.equal(pair[0].id,pair[1].id);
  assert(pair.every(e=>e.clear&&e.hot&&e.target==='signature-0'&&e.distance<=e.radius&&e.z===.14),JSON.stringify(pair));
  return pair;
}
async function center(p,dx=0){const b=(await diag(p)).focusBounds;assert(b.discoverable);return [b.centerX+dx,b.centerY];}
async function hit(p,dx=0){await listen(p);await tap(p,...await center(p,dx));const pair=await checkPress(p);await settle(p,.66);return pair;}
async function sample(p,old){return p.evaluate(old=>{
  const d=window.__AURORA__.getDiagnostics(),b=d.focusBounds,el=document.querySelector('#invitation');
  const rect=e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height];};
  const css=getComputedStyle(el),ring=getComputedStyle(el,'::before');
  const oldLabel=old?el.firstElementChild:null;
  return {time:d.time,reading:d.reading.visible,active:d.activeLoopCount,zoom:d.zoom.zoom,camera:d.camera,
    crystal:[b.id,b.centerX,b.centerY,b.diameter,b.hitRadius,b.cue,b.roll,b.discoverable],
    ring:[rect(el),css.pointerEvents,css.visibility,css.opacity,ring.content,ring.borderTopColor,ring.borderLeftColor,ring.transform,ring.opacity],
    side:el.dataset.side??null,children:el.childElementCount,text:el.textContent.trim(),
    former:oldLabel&&getComputedStyle(oldLabel).visibility==='visible'?rect(oldLabel):null,
    lockup:document.querySelector('#identity-lockup').innerText,aria:document.querySelector('#scene').getAttribute('aria-label'),
    buttons:[...document.querySelectorAll('.controls button')].map(rect)};
},old);}
function compare(before,after,box){
  const a=PNG.sync.read(before),b=PNG.sync.read(after);assert.equal(a.width,b.width);assert.equal(a.height,b.height);
  const [x,y,w,h]=box||[0,0,0,0];let pixels=0,outside=0,peak=0,farthest=0;
  for(let i=0;i<a.data.length;i+=4){
    let diff=0;for(let k=i;k<i+4;k++)diff=Math.max(diff,Math.abs(a.data[k]-b.data[k]));if(!diff)continue;
    pixels++;const u=((i/4)%a.width+.5)/2,v=(Math.floor(i/4/a.width)+.5)/2;
    const dist=Math.max(x-u,u-x-w,y-v,v-y-h,0);
    if(dist){outside++;peak=Math.max(peak,diff);farthest=Math.max(farthest,dist);}
  }
  if(box)assert(pixels>0&&peak<=1&&farthest<=7,JSON.stringify({pixels,outside,peak,farthest}));else assert.equal(pixels,0);
  return {pixels,outside,peak,farthest};
}
async function card(p,id){
  await p.locator('#reading-toggle').tap();await waitPaint(p);
  const text=await p.locator('#reading-panel strong').evaluate(e=>[e.innerText,e.getAttribute('aria-label'),getComputedStyle(e).textTransform]);
  assert.deepEqual(text,['FOR TreeTree','FOR TreeTree','none']);
  const [file]=await Promise.all([p.waitForEvent('download'),p.locator('#save-postcard').tap()]);
  const png=await readFile(await file.path());PNG.sync.read(png);await writeFile(path.join(dir,id+'-postcard.png'),png);return hash(png);
}
// Optional 24A evidence only, never installed in live/performance tests. Keep all
// application frame submissions before the default drawing buffer is discarded.
function observeNative(){
  const schedule=window.requestAnimationFrame.bind(window);
  window.arcFrames=[];
  window.requestAnimationFrame=fn=>schedule(function(now){
    const result=fn.call(this,now),state=window.__AURORA__?.getMorphState();
    if(state?.frame>window.arcFrames.length){
      const canvas=document.getElementById('scene');
      window.arcFrames.push({...state,width:canvas.width,height:canvas.height,png:canvas.toDataURL().split(',')[1]});
    }
    return result;
  });
}
async function captureArc(source,w,h,q,special,id,key){
  const p=await open({...source,observeNative},w,h,true,q,special);
  try{
    if(key!=='A'&&w<1000&&special!=='forced')await arc(p);
    const data=await sample(p,key==='A');
    data.frame=(await diag(p)).renderedFrameCount;
    const image=await screen(p,id+'-'+key);
    data.hash=hash(image);
    const snapshot=await p.evaluate(()=>({frame:window.__AURORA__.getMorphState().frame,frames:window.arcFrames,
      fonts:[...document.fonts].map(f=>[f.family,f.weight,f.status]),decision:window.__AURORA__.getDiagnostics().boot.fontDecision}));
    data.after=snapshot.frame;data.fonts=snapshot.fonts;data.decision=snapshot.decision;data.frames=[];
    for(const {png,...meta} of snapshot.frames){
      const bytes=Buffer.from(png,'base64');const file=`${id}-${key}-native-${meta.frame}.png`;
      await writeFile(path.join(dir,file),bytes,{flag:'wx'});data.frames.push({...meta,file,sha:hash(bytes)});
    }
    await save(`capture-${id}-${key}`,data);return {data,image,p};
  }catch(e){await p.close();throw e;}
}
function validateCapture(s){
  assert(s.frame>0&&s.frame===s.after&&s.frame===s.frames.length);
  assert(s.frames.every((f,i)=>f.frame===i+1&&f.time===7.5));
}
export async function repeatArc(ctx){
  const plan={order:[...'ABCCBA'],viewport:[390,844],delay:0,scene:7.5,rule:'all loads, all native frames, first device screenshot, no selection'};
  await save('repeat-plan',plan);const samples=[],pairs=[];
  for(const [i,key] of plan.order.entries()){
    const source=key==='A'?ctx.legacy:key==='B'?ctx.arcBaseline:ctx;
    const {p,data,image}=await captureArc(source,...plan.viewport,'','',`repeat-${i}`,key);
    samples.push({key,data,image});await p.close();
  }
  for(const {data} of samples)validateCapture(data);
  for(let i=0;i<samples.length;i++)for(let j=i+1;j<samples.length;j++){
    const a=samples[i],b=samples[j],label=(a.key==='A')!==(b.key==='A');
    const native=a.data.frames.map((f,k)=>f.sha===b.data.frames[k]?.sha);
    const pair={i,j,native,label,byteEqual:a.image.equals(b.image)};pairs.push(pair);await save('repeat-pairs',pairs);
    for(const k of ['frame','camera','crystal','ring','fonts','decision'])assert.deepEqual(a.data[k],b.data[k],k);
    assert(native.every(Boolean));
    if(label)pair.delta=compare(a.image,b.image,a.data.former||b.data.former);else assert(pair.byteEqual);
  }
  await save('repeat-pairs',pairs);return {pairs:pairs.length,frames:samples.map(s=>s.data.frame)};
}
async function visual(ctx){
  const rows=[];
  for(const [w,h,special=''] of [...viewports,[320,640,'large'],[1440,900],[390,844,'forced']]){
    const id=`${w}x${h}${special}`,row={id},images={};
    // Retain the original label-only counterexample. For 24A the strict pure-arc
    // control is the released phase-23 homepage without any query string.
    const control=ctx.arcBaseline?['B',ctx.arcBaseline,'']:['B',ctx.legacy,'?guide=mark'];
    for(const [key,source,q] of [['A',ctx.legacy,''],control,['C',ctx,'']]){
      const captured=phase===24?await captureArc(source,w,h,q,special,id,key):null;
      const p=captured?.p??await open(source,w,h,true,q,special);
      try{
        if(!captured&&key==='C'&&w<1000&&special!=='forced')await arc(p);
        const data=captured?.data??await sample(p,key==='A');row[key]=data;images[key]=captured?.image??await screen(p,id+'-'+key);data.hash=hash(images[key]);
        if(captured)validateCapture(data);
        else await save(`capture-${id}-${key}`,data);
        assert.equal(data.time,7.5);assert.equal(data.active,0);
        if(key==='C'){assert.equal(data.children,0);assert.equal(data.text,'');}
        if(special==='forced'){
          assert(data.reading&&data.side===null);await p.locator('#reading-toggle').tap();await waitPaint(p);
          assert(!(await diag(p)).reading.visible);data.closedHit=await hit(p);
        }else if(w<1000){
          assert.equal(data.crystal[0],'signature-0');assert(data.crystal[7]);assert.equal(data.ring[1],'none');
          assert.deepEqual(data.ring[0].slice(2),[40,40]);assert.equal(data.ring[2],'visible');assert.equal(+data.ring[3],1);
          if(key==='A'){assert(data.former);if(w===320&&h===568)assert.equal(data.side,'above');}else assert.equal(data.side,'arc');
          if([540,844,390].includes(w))data.postcard=await card(p,id+'-'+key);
        }else assert.equal(data.side,null);
      }finally{await p.close();}
    }
    for(const k of ['time','camera','zoom','crystal','ring','lockup','aria','buttons','postcard']){
      assert.deepEqual(row.C[k],row.A[k],`${id} ${k}`);assert.deepEqual(row.C[k],row.B[k],`${id} ${k} arc`);
    }
    if(phase===24){
      for(const k of ['fonts','decision'])for(const key of ['A','B'])assert.deepEqual(row[key][k],row.C[k]);
      row.native=Object.fromEntries(['A','B','C'].map(k=>[k,row[k].frames.map(f=>f.sha)]));
      await save(`triplet-${id}`,row);
    }
    row.delta=compare(images.A,images.C,row.A.former);assert(images.B.equals(images.C),id+' pure arc mismatch');
    rows.push(row);await save('visual',rows);
  }
  return {sets:rows.length,labels:rows.filter(r=>r.A.former).length,identicalArc:rows.filter(r=>r.B.hash===r.C.hash).length,postcards:rows.filter(r=>r.C.postcard).length};
}
async function actions(ctx){
  const rows=[];
  for(const [w,h] of viewports){
    const old=await open(ctx.legacy,w,h),s=await sample(old,true),[l,t,width,height]=s.former;
    const xy=[l+width/2,t+height/2];assert(Math.hypot(xy[0]-s.crystal[1],xy[1]-s.crystal[2])>s.crystal[4]);
    await tap(old,...xy);await settle(old,.66);await old.close();
    const miss=await open(ctx,w,h);await arc(miss);await listen(miss);await tap(miss,...xy);await waitPaint(miss);
    const d=await diag(miss),background=await miss.evaluate(()=>window.presses);
    assert.equal(d.zoom.zoomTarget,.14);assert.equal(d.targetGather,0);assert(background.length===2&&background.every(e=>e.clear&&e.distance>e.radius));await miss.close();
    const p=await open(ctx,w,h);await arc(p);const a=await diag(p);const pair=await hit(p);
    if(w===540||w===390){
      const b=(await diag(p)).focusBounds;await tap(p,b.centerX+.349*b.diameter,b.centerY-.201*b.diameter);await waitPaint(p);
      assert.equal((await diag(p)).letter.arm,1);await p.locator('#tip-center').tap();await waitPaint(p);
      await p.locator('#crystal-home').tap();await waitPaint(p);const back=await diag(p);assert.equal(back.zoom.zoom,.66);assert.equal(back.letter.arm,1);
      await tap(p,back.focusBounds.centerX,back.focusBounds.centerY);await waitPaint(p);assert.equal((await diag(p)).letter.arm,-1);
    }
    await p.locator('#focus-snowflake').tap();await settle(p,.14);const end=await diag(p);
    assert.deepEqual(end.camera,a.camera);assert.equal(end.targetGather,1);assert.equal(end.invitation.light.count,0);
    rows.push({w,h,xy,oldSide:s.side,oldTarget:.66,newTarget:d.zoom.zoomTarget,background,pair,restored:end.camera});await p.close();await save('actions',rows);
  }
  const cases=[];
  for(const test of ['inside','outside','slip','inverse','long','pan','cancel','pinch','rotate','pause','panel','cover','pure','key','button']){
    const p=await open(ctx,390,844);await arc(p);const [x,y]=await center(p);await listen(p);
    if(test==='key')await p.keyboard.press('f');
    else if(test==='button')await p.locator('#focus-snowflake').tap();
    else if(test==='pure'){await p.keyboard.press('h');assert(!await p.locator('#invitation').isVisible());await p.keyboard.press('Escape');}
    else if(test==='pinch'||test==='cancel')await p.evaluate(([x,y,test])=>{
      const steps=test==='cancel'?[['down',1],['cancel',1]]:[['down',1],['down',2],['up',2],['up',1]];
      for(const [type,id] of steps)document.querySelector('#scene').dispatchEvent(new PointerEvent('pointer'+type,{pointerId:id,button:0,bubbles:true,pointerType:'touch',clientX:x-(id-1)*55,clientY:y}));
    },[x,y,test]);
    else {
      const dx=['inside','slip'].includes(test)?20:['inverse','outside'].includes(test)?25:0;
      await p.mouse.move(x+dx,y);await p.mouse.down();assert.equal((await diag(p)).zoom.zoomTarget,.14);
      if(test==='slip'||test==='inverse')await p.mouse.move(x+(test==='slip'?25:20),y);
      if(test==='long')await p.waitForTimeout(540);
      if(test==='pan')await p.mouse.move(x-60,y+30,{steps:8});
      if(test==='rotate'){await p.setViewportSize({width:844,height:390});await waitPaint(p);}
      if(test==='panel')await p.evaluate(()=>document.querySelector('#reading-toggle').click());
      if(test==='cover')await p.addStyleTag({content:`.controls{position:fixed!important;left:${x-22}px!important;top:${y-22}px!important;right:auto!important;transform:none!important}`});
      if(test==='pause'){await p.keyboard.press('p');assert(!await p.locator('#invitation').isVisible());}
      await p.mouse.up();if(test==='pause')await p.keyboard.press('p');
    }
    await waitPaint(p);const d=await diag(p);const expected=['inside','key','button'].includes(test)?.66:.14;
    assert.equal(d.zoom.zoomTarget,expected,test);assert.equal(d.targetGather,test==='outside'?0:1,test);assert.equal(d.zoom.pointerCount,0);
    const presses=await p.evaluate(()=>window.presses);if(test==='inside')await checkPress(p);
    if(test==='cover')assert(!presses.at(-1).clear);
    cases.push({test,expected,zoom:d.zoom.zoomTarget,gather:d.targetGather,presses});await save('boundary',cases);await p.close();
  }
  return {former:rows.length,roundTrips:rows.length,boundary:cases.length};
}
async function trigger(p,name,t,observe){
  await arc(p);await observe(p);await listen(p);await at(p,t);await tap(p,...await center(p));
  await save('press-'+name,await checkPress(p));
}
async function opening(ctx){
  const rows=[];
  for(const [w,h,mode] of [...viewports.map(([w,h])=>[w,h,'ordinary']),[390,844,'slow'],[360,800,'slow'],[390,844,'expired']]){
    const p=await open(ctx,w,h,false,'',mode),id=`${w}-${mode}`;
    const hint=p.locator('.mobile-explore-tip');assert.equal(await hint.textContent(),'双指放大，雪里藏着名字');
    assert(await hint.evaluate(el=>getComputedStyle(el).visibility==='visible'&&+getComputedStyle(el).opacity>0));
    await arc(p);const start=await diag(p);assert.equal(start.nameFont.family,'Cinzel');assert.equal(start.nameFont.weight,450);
    assert(Math.abs(start.invitation.start-9.3)<.12&&start.focusBounds.cue>=.9);assert.equal(start.invitation.side,'arc');
    await screen(p,'live-'+id);
    if(mode==='expired'){
      await at(p,13.3);assert(!await p.locator('#invitation').isVisible());assert((await diag(p)).focusBounds.discoverable);
    }else if(w===540)await at(p,11.17);
    else if(w===390&&mode==='ordinary'){
      await p.keyboard.press('p');const frozen=await diag(p);await p.waitForTimeout(250);assert.equal((await diag(p)).time,frozen.time);
      assert(!await p.locator('#invitation').isVisible());await p.keyboard.press('p');await arc(p);
    }
    const pair=await hit(p);
    if(w===390&&mode==='ordinary'){
      await p.waitForFunction(()=>{const el=document.querySelector('.ink-hint');return el&&+getComputedStyle(el).opacity>.4;},null,{timeout:3500});
      assert.equal(await hint.textContent(),'点晶尖单读 · 点晶芯重读');await screen(p,'near-hint');
    }
    await p.keyboard.press('f');await settle(p,.14);await at(p,(await diag(p)).time+1.2);const end=await diag(p);
    assert.deepEqual(end.camera,start.camera);assert.equal(end.nameOpacity,1);assert.equal(end.invitation.light.count,w===540||mode==='expired'?0:1,id);
    rows.push({id,start:start.invitation.start,downSceneSeconds:pair[0].time,pair,light:end.invitation.light});await save('opening',rows);await p.close();
  }
  return rows.map(r=>[r.id,r.start,r.light.count]);
}
// Test parity, not a new font recovery feature. A failed download is always
// recorded as a failure of that operation, even when the baseline fails too.
async function fontParity(ctx){
  const observations=[];
  for(const fault of ['cinzel','pinyon','inter','all']){
    const results=[];
    for(const [name,site] of [['prior',ctx.legacy],['current',ctx]]){
      const p=await ctx.browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
      const blocked=[],errors=[],downloads=[];
      p.on('pageerror',e=>errors.push(e.message));p.on('download',file=>downloads.push(file));
      await p.route(/\.(ttf|woff2?)$/,r=>{
        const file=new URL(r.request().url()).pathname.split('/').pop();
        if(fault==='all'||file.toLowerCase().includes(fault)){blocked.push(file);return r.abort();}
        return r.continue();
      });
      try{
        const js=p.waitForResponse(r=>r.url().endsWith('/'+site.build.js));
        await p.goto(site.url+'/');assert.equal(hash(await (await js).body()),site.build.sha256);
        await p.waitForFunction(()=>window.__AURORA_READY__||window.__AURORA_FAILED__);
        const d=await diag(p);assert(!d.failed&&blocked.length>0);
        if(name==='current')await arc(p);
        await p.locator('#reading-toggle').tap();await p.locator('#save-postcard').tap();
        await p.waitForFunction(()=>/已生成|保存失败/.test(document.querySelector('#save-status').textContent),null,{timeout:8000});
        const status=await p.locator('#save-status').textContent();
        const after=await diag(p),saved=after.postcard.downloadCount===1;
        const item={fault,name,js:site.build.js,blocked,errors,status,saved,screenFont:d.nameFont.family,ready:d.ready};
        if(saved){
          const file=downloads[0]||await p.waitForEvent('download',{timeout:3000});
          const bytes=await readFile(await file.path());PNG.sync.read(bytes);item.png=hash(bytes);
        }
        observations.push(item);results.push(item);await save('font-parity',observations);
        assert(!after.postcard.saving&&await p.locator('#save-postcard').isEnabled());
      }finally{await p.close();}
    }
    for(const k of ['screenFont','saved','ready','status','png'])assert.equal(results[0][k],results[1][k],`${fault}: ${k}`);
  }
  return observations.map(({fault,name,screenFont,saved})=>({fault,name,screenFont,saved}));
}
export const arcRegression={visual,actions,opening,returns:ctx=>returns(ctx,trigger),matrix,motion,paths,stills,liveSave};
const suites={...arcRegression,fontParity};
async function run(browser,url,mode){
  assert.equal(phase,23,'Use the phase-specific runner for the current build');
  await mkdir(dir,{recursive:true});await mkdir(path.join(output,'reading'),{recursive:true});
  const versions=await identity(),report={phase:23,baseline:route.ref,mode,versions,browser:browser.version(),results:{},errors:[]};
  await writeFile(path.join(dir,'source.json'),JSON.stringify(versions,null,2),{flag:'wx'});
  try{
    await withPreview(route.oldRoot,async before=>{
      const ctx={browser,url,build:versions.build,errors:report.errors,old:false,legacy:{browser,url:before,build:versions.old,errors:report.errors}};
      for(const [key,fn] of Object.entries(suites)){
        if(mode!=='all'&&!mode.split(',').includes(key))continue;
        report.running=key;report.results[key]=await fn(ctx);assert.deepEqual(report.errors,[]);
        console.log('phase23',key,['motion','paths','stills'].includes(key)?'pass':report.results[key]);await save('report',report);
      }
    });
    assert(Object.keys(report.results).length);assert.deepEqual(await identity(),versions);delete report.running;
    return report;
  }catch(e){report.failure=e.stack.replaceAll(root,'');throw e;}finally{await save('report',report);}
}
export async function review23(browser,url,letter){
  const r=await run(browser,url,'all');assert.deepEqual(letter.versions.map(v=>v.sha256),[r.versions.old.sha256,r.versions.build.sha256]);
  const images=await Promise.all(['A','C'].map(async k=>PNG.sync.read(await readFile(path.join(dir,`540x298-${k}.png`)))));
  await panel('arc/before-after',images);
  r.selection={phase:23,baseline:route.ref,humanBlindReview:false,selection:{...letter.selection.selection,invite:'formed+arc',entry:'signature-0',returnLight:'missed midpoint only'},
    reasons:{invite:'默认无字，仅原金色双弧。文字专属区域恢复背景；不增加、迁移或替换入口。'},
    contactSheets:[`${route.dir}/arc/before-after.png`],limits:'以已推送 399e7fd 独立构建为基线，运行文件与 cdba903 相同。两版分别核对源文件和产物哈希。移动为模拟，没有真人发现率结果。'};
  r.attempts=(await readdir(path.join(root,route.outputRoot,'attempts'))).filter(n=>n!==process.env.REVIEW_ATTEMPT);
  await save('report',r);await save('../candidate-selection',r.selection);return r;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  assert(process.env.REVIEW_ATTEMPT,'use an isolated attempt');const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
  try{await withPreview(root,url=>run(browser,url,process.argv[2]||'visual,actions,opening'));}finally{await browser.close();}
}
