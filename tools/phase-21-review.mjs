import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { reviewRoute, withPreview, diag, seek, settle, waitPaint, tap, projection, mae, panel } from './phase-19-review.mjs';
import { CONFIG } from '../src/config.js';

const phase=Number(process.env.REVIEW_OUTPUT_PHASE), previous=phase-1;
assert([21,22,23,24].includes(phase));
const priorFlags=previous>=21?'&ink=off&veil=off':'';
const route=reviewRoute(phase), root=fileURLToPath(new URL('../',import.meta.url));
const dir=path.join(root,route.dir), id=process.env.REVIEW_ATTEMPT || 'formal';
const save=(file,data)=>writeFile(path.join(dir,file+'.json'),JSON.stringify(data,null,2));
const sha=b=>createHash('sha256').update(b).digest('hex');
const views=[[390,844],[360,800],[1440,900],[844,390]];
const fixed='freeze=1&seek=1';
async function bundle(folder){
  const js=(await readdir(path.join(folder,'dist/assets'))).find(f=>/^index-.*\.js$/.test(f));
  const bytes=await readFile(path.join(folder,'dist/assets',js));
  return {js,sha256:sha(bytes),bytes:bytes.length};
}
async function open(ctx,query,w=390,h=844,opts={}){
  const {before,low,share,forced}=opts;
  const touch=w<1000;
  const p=await ctx.browser.newPage({viewport:{width:w,height:h},isMobile:touch,hasTouch:touch,deviceScaleFactor:touch?2:1,
    reducedMotion:low?'reduce':'no-preference',forcedColors:forced?'active':'none'});
  p.on('pageerror',e=>ctx.errors.push(e.message));p.on('console',e=>{if(e.type()==='error')ctx.errors.push(e.text().slice(0,200));});
  if(share)await p.addInitScript(()=>{
    Object.defineProperty(navigator,'canShare',{value:({files})=>files?.length===1&&files[0].type==='image/png'});
    Object.defineProperty(navigator,'share',{value:async({files})=>{
      const bytes=new Uint8Array(await files[0].arrayBuffer());
      let raw='';for(let k=0;k<bytes.length;k+=8192)raw+=String.fromCharCode(...bytes.subarray(k,k+8192));
      window.__sharedPng=btoa(raw);
    }});
  });
  await p.goto(`${before?ctx.before:ctx.url}/${query?'?'+query:''}`);
  await p.waitForFunction(()=>window.__AURORA_READY__||window.__AURORA_FAILED__);
  await p.locator('#loading').waitFor({state:'hidden'});await waitPaint(p);
  const js=await p.locator('script[type=module][src]').first().evaluate(el=>el.src.split('/').pop());
  assert.equal(js,ctx.versions[before?0:1].js);assert(!(await diag(p)).failed);
  return p;
}
const frame=async(p,name)=>PNG.sync.read(await p.screenshot({scale:'css',animations:'disabled',path:path.join(dir,name+'.png')}));
async function age(p,value){assert(await p.evaluate(t=>window.__AURORA__.seekLetter(t),value));await waitPaint(p);}
const click=async(p,button)=>p.locator('#'+button).click({timeout:4000});
async function buttonTarget(p,b,i){const [x,y]=tip(b,i);await tap(p,x,y);await waitPaint(p);return diag(p);}
// Independent polar sectors, fit to the visible extent of the six-armed silhouette.
// No atlas constants, uniforms, computed tip centres or hit rectangles from the product.
function tip(b,i){const a=i*Math.PI/3-b.roll,r=i<0?0:.403*b.diameter;return [b.centerX+Math.sin(a)*r,b.centerY-Math.cos(a)*r];}
function warm(im,b){
  const bins=Array.from({length:6},()=>({count:0,peak:0,x:0,y:0}));let stray=0;
  for(let y=0;y<im.height;y++)for(let x=0;x<im.width;x++){
    const k=4*(y*im.width+x), red=im.data[k];if(red<=115||red-im.data[k+2]<=32)continue;
    const dx=x+.5-b.centerX,dy=y+.5-b.centerY,r=Math.hypot(dx,dy)/b.diameter;
    if(r<.345||r>.46)continue;
    const i=(Math.round((Math.atan2(dx,-dy)+b.roll)*3/Math.PI)+6)%6;
    const a=bins[i];a.count++;a.x+=x+.5;a.y+=y+.5;a.peak=Math.max(a.peak,red);
  }
  for(const [i,a] of bins.entries())if(a.count){
    a.x/=a.count;a.y/=a.count;const [x,y]=tip(b,i);a.offset=Math.hypot(x-a.x,y-a.y);
    if(a.count>10 && a.offset>Math.max(5,b.diameter*.04))stray++;
  }
  return {counts:bins.map(v=>v.count),read:bins.flatMap((a,i)=>a.count>10?[i]:[]).join(''),stray,bins};
}
function compare(a,b,box=[0,0,1,1]){
  assert(a.width===b.width && a.height===b.height);
  const [l,t,r,bt]=box.map((x,i)=>Math.round(x*(i%2?a.height:a.width)));
  let sum=0,m=0,old=0,current=0,hot=0,changed=0;
  for(let y=t;y<bt;y++)for(let x=l;x<r;x++){
    const k=(y*a.width+x)*4;
    let diff=0;for(let j=0;j<3;j++)diff+=Math.abs(a.data[k+j]-b.data[k+j]);
    const lum=img=>.2126*img.data[k]+.7152*img.data[k+1]+.0722*img.data[k+2];
    old+=lum(a);current+=lum(b);if(lum(b)>245)hot++;if(diff>6)changed++;m=Math.max(m,diff);sum+=diff;
  }
  const n=(r-l)*(bt-t);return {pixels:n,mae:sum/(3*n),peak:m/3,mean:[old/n,current/n],nearWhite:hot/n,changed};
}
async function crystal(ctx){
  const result=[];
  for(const [w,h] of views){
    const states=['flake','glyph','max'],sets=[];
    for(const variant of ['prior','disabled','off','all','sequence']){
      const before=variant==='prior';
      const flags=before?priorFlags:variant==='disabled'?'&ink=off&veil=off':variant==='sequence'?'':`&ink=${variant}`;
      const p=await open(ctx,`zoom=flake&${fixed}${flags}`,w,h,{before});const list=[];
      for(const state of states){
        const d=await seek(p,state);await p.waitForTimeout(230);
        const img=await frame(p,`letters/${w}-${state}-${variant}`);
        const measured=warm(img,d.focusBounds);
        if(!before){
          assert.equal(measured.read,variant==='all'?'012345':variant==='sequence'?'012':'',`${w} ${state} ${variant} ${measured.counts}`);
          assert.equal(measured.stray,0);assert.equal(d.aurora.veilWeight,0);
        }
        list.push({img,d,measured});
      }
      await p.close();sets.push(list);
    }
    for(const [index,state] of states.entries()){
      const [prior,disabled,off,all,sequence]=sets.map(s=>s[index]);
      const aligned=sets.every(s=>{const d=s[index].d;return d.time===prior.d.time&&d.dpr===prior.d.dpr&&JSON.stringify(d.camera)===JSON.stringify(prior.d.camera)&&d.drawCalls===prior.d.drawCalls&&d.renderTargets===prior.d.renderTargets;});
      const fallback=compare(prior.img,disabled.img);assert(aligned&&fallback.mae<.01,`${w}-${state} independent fallback ${fallback.mae}`);
      const diff=compare(off.img,sequence.img);
      const b=sequence.d.focusBounds;
      let outside=0;
      for(let k=0;k<sequence.img.data.length;k+=4){const dx=k/4%w-b.centerX,dy=Math.floor(k/4/w)-b.centerY;
        if(Math.hypot(dx,dy)>.55*b.diameter && Math.abs(sequence.img.data[k]-off.img.data[k])>8)outside++;}
      assert(outside===0 && diff.changed>10,`${w} ${state} non-target change ${outside}`);
      await panel(`letter-${w}-${state}`,[off.img,all.img,sequence.img]);
      result.push({w,h,state,aligned,plane:sequence.d.signatureSemanticDetail.pixelSize,dpr:sequence.d.dpr,fallback,diff,outside,
        counts:[off,all,sequence].map(v=>v.measured.counts),peaks:sequence.measured.bins.map(a=>a.peak),
        projection:projection(ctx,sequence.d,`${w}-${state}`),draw:sequence.d.drawCalls,rt:sequence.d.renderTargets});
    }
  }
  await save('letter-ab',result);return result;
}
async function steps(ctx){
  const result=[];
  for(const [w,h] of views){
    const p=await open(ctx,`zoom=flake&${fixed}`,w,h);const b=(await diag(p)).focusBounds;
    const list=[],images=[];
    for(const [i,t] of [.55,1.04,1.58,3,.55].entries()){
      await age(p,t);const img=await frame(p,`steps/${w}-${i}`);images.push(img);
      const s=warm(img,b);list.push({t,...s});
      await save(`steps/${w}-samples`,list);
      assert.equal(s.read,['0','01','012','012','0'][i],`${w} ${t} ${s.counts}`);assert.equal(s.stray,0);
    }
    const replay=mae(images[0],images[4]);assert.equal(replay,0,`${w} replay ${replay}`);
    if(w<1000)await panel(`order-${w}`,images.slice(0,4));
    result.push({w,h,list,replay});await p.close();
  }
  const single=[];
  for(const mode of ['hold','return']){
    const p=await open(ctx,`zoom=flake&${fixed}&single=${mode}`);
    const b=(await diag(p)).focusBounds;await buttonTarget(p,b,4);
    const shots=[],samples=[];
    for(const t of [.55,1.6,2.2,3]){await age(p,t);const img=await frame(p,`steps/single-${mode}-${t}`);shots.push(img);samples.push(warm(img,b).read);}
    assert.equal(samples[0],'4');assert.equal(samples.at(-1),mode==='hold'?'4':'012');
    await panel(`single-${mode}`,shots);single.push({mode,samples});await p.close();
  }
  await save('letter-order',{result,single});return {result,single};
}
async function skies(ctx){
  const result=[];
  const frames=[['tree',0],['tree',90],['tree',180],['tree',270],['overview',0],['before',0,0],['middle',0,.50],['landing',0,.85],['quiet',0,1],['flow',0,13.4],['return',0,18.2]];
  for(const [w,h] of views){
    const sets=[];
    for(const veil of ['off','wash','fold']){
      const suffix=veil==='fold'?'':`&veil=${veil}`;
      let p,last;const group=[];
      for(const [s,angle,t] of frames){
        const q=t===undefined?'zoom=tree':t<=1?'zoom=overview&story=manual':'record=1';
        if(last!==q){await p?.close();p=await open(ctx,`${q}&${fixed}${suffix}`,w,h);last=q;}
        if(t===undefined)await seek(p,s,angle);
        else if(t<=1)await p.evaluate(t=>window.__AURORA__.seekStory(t),t);
        else await p.evaluate(t=>window.__AURORA__.seekTime(t),t);
        await waitPaint(p);await p.waitForTimeout(230);
        const d=await diag(p);assert.equal(d.aurora.veil,veil);if(t<=1)assert.equal(d.skyStory.storyProgress,t);
        group.push({img:await frame(p,`sky/${w}-${s}-${angle}-${veil}`),d});
      }
      await p.close();sets.push(group);
    }
    for(const [i,[s,angle]] of frames.entries()){
      const [a,b,c]=sets.map(x=>x[i]);
      for(const v of [b,c])for(const k of ['camera','time','dpr','drawCalls','resources','renderTargets','gather'])assert.deepEqual(v.d[k],a.d[k],`${w} ${s} ${k}`);
      const sky={};for(const [name,box] of Object.entries({left:[0,0,.36,.49],center:[.44,0,.56,.49],right:[.64,0,1,.49],snow:[0,.59,1,1]}))sky[name]=compare(a.img,c.img,box);
      const file=`veil-${w}-${s}-${angle}`;
      await panel(file,[a.img,b.img,c.img]);
      result.push({w,h,s,angle,dpr:c.d.dpr,sky,weight:c.d.aurora.veilWeight,view:c.d.aurora.viewDirection,story:c.d.skyStory.storyProgress,time:c.d.time,draw:c.d.drawCalls,rt:c.d.renderTargets,resources:c.d.resources,wash:compare(a.img,b.img),fold:compare(a.img,c.img)});
      if(s==='tree'&&angle===0)assert(sky.left.mae>sky.center.mae && sky.left.mae>sky.right.mae && sky.snow.mae<.05,`${file} ${JSON.stringify(sky)}`);
    }
    const p=await open(ctx,`zoom=tree&${fixed}&ink=off&veil=off`,w,h);
    const base=await open(ctx,`zoom=tree&${fixed}${priorFlags}`,w,h,{before:true});
    for(const s of ['tree','overview']){
      await seek(p,s);await seek(base,s);await p.waitForTimeout(250);
      const fallback=compare(await frame(base,`sky/${w}-${s}-${previous}${priorFlags?'-both-off':''}`),await frame(p,`sky/${w}-${s}-both-off`));
      assert(fallback.mae<.01,`${w} ${s} off fallback ${fallback.mae}`);result.find(x=>x.w===w&&x.s===s&&x.angle===0).fallback=fallback;
    }
    await base.close();await p.close();
  }
  await save('veil-ab',result);return result;
}
async function picks(ctx){
  const rows=[];
  for(const [w,h] of [...views,[320,568],[568,320],[740,360]]){
    const p=await open(ctx,'zoom=flake',w,h,{low:true});
    const d=await diag(p);assert.equal(d.activeLoopCount,0);
    const samples=[];
    for(const i of [0,1,2,3,4,5,-1]){
      const a=await buttonTarget(p,d.focusBounds,i);
      const snap=await frame(p,`picks/${w}-${i}`),measured=warm(snap,d.focusBounds);
      assert.equal(a.letter.arm,i,`${w} tap ${i}`);assert.equal(a.activeLoopCount,0);
      assert.equal(a.gather,1);assert.deepEqual(d.camera,a.camera);
      assert.equal(measured.read,i<0?'012':String(i),`${w} selected ${i}: ${measured.counts}`);
      samples.push({i,counts:measured.counts,active:a.activeLoopCount,serial:a.letter.serial});
    }
    rows.push({w,h,samples});await p.close();
  }
  await save('picks',rows);return rows;
}
async function boundary(ctx){
  const p=await open(ctx,'zoom=flake',390,844,{low:true});const checks=[];
  const test=async (label,act,expected=0)=>{
    const before=await diag(p);await act();await waitPaint(p);const d=await diag(p);
    assert.equal(d.letter.serial-before.letter.serial,expected,label);assert.equal(d.gather,1,label);
    assert.equal(d.zoom.pointerCount,0,label);assert(!d.failed && d.activeLoopCount<=1);
    checks.push({label,serial:d.letter.serial,arm:d.letter.arm,z:d.zoom.zoom,pan:d.zoom.pan});
  };
  const canvas=p.locator('#scene');const b=(await diag(p)).focusBounds;
  const [x,y]=tip(b,1);
  const pointer=(type,id=3,cx=x,cy=y)=>canvas.dispatchEvent('pointer'+type,{pointerId:id,button:0,pointerType:'touch',clientX:cx,clientY:cy});
  await test('blank',()=>tap(p,46,300));
  await test('cancel',async()=>{await pointer('down');await pointer('cancel');await pointer('up');});
  await test('move off',async()=>{await pointer('down');await pointer('up',3,x-38,y);});
  await test('multi',async()=>{await pointer('down');await pointer('down',4,x-110,y);await pointer('up',4,x-110,y);await pointer('up');});
  await test('cover',async()=>{await pointer('down');const mask=await p.addStyleTag({content:`.controls{top:${y-22}px!important;left:${x-22}px!important;right:auto!important;transform:none!important}`});
    assert(await p.evaluate(([x,y])=>!!document.elementFromPoint(x,y).closest('button'),[x,y]));await pointer('up');await mask.evaluate(e=>e.remove());});
  await test('H pure',async()=>{await p.keyboard.press('h');await tap(p,x,y);await canvas.focus();await p.keyboard.press('s');await p.keyboard.press('Escape');});
  await test('pause',async()=>{await p.keyboard.press('p');await tap(p,x,y);await p.keyboard.press('p');});
  await test('reading',async()=>{await click(p,'reading-toggle');await pointer('down');await pointer('up');await click(p,'reading-toggle');});
  await test('blur',async()=>{await p.locator('#zoom-in').focus();await p.keyboard.press('x');});
  await canvas.focus();
  for(const [i,k]of [[0,'x'],[1,'s'],[2,'y'],[-1,'Enter']]){
    await test(`keyboard ${k}`,()=>p.keyboard.press(k),1);assert.equal((await diag(p)).letter.arm,i);
  }
  await test('rapid',async()=>{for(const i of [1,1,4,-1,2])await tap(p,...tip(b,i));},5);
  await test('drag',async()=>{await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+32,y+16,{steps:5});await p.mouse.up();});
  const moved=await diag(p);assert(Math.abs(moved.focusBounds.centerX-b.centerX)>5);
  await test('projected',()=>tap(p,...tip(moved.focusBounds,0)),1);
  await test('rotate',async()=>{await pointer('down');await p.setViewportSize({width:844,height:390});await waitPaint(p);await pointer('up');});
  const rotated=await diag(p);await test('rotated tip',()=>tap(p,...tip(rotated.focusBounds,4)),1);
  await p.setViewportSize({width:390,height:844});await waitPaint(p);
  for(let j=0;j<3;j++)await click(p,'zoom-in');await waitPaint(p);
  assert.equal((await diag(p)).zoom.zoom,1);assert(await p.locator('#zoom-in').isDisabled());
  await test('pan beyond edge',async()=>{await p.mouse.move(33,410);await p.mouse.down();await p.mouse.move(372,410,{steps:12});await p.mouse.up();});
  const off=await diag(p);const outside=Array.from({length:6},(_,i)=>tip(off.focusBounds,i)).filter(([x,y])=>x<0||x>=390||y<0||y>=844);
  assert(outside.length>0,'offscreen fixture');
  await test('old position after pan',()=>tap(p,...tip(b,2)));
  await test('pixel edge',()=>tap(p,389,off.focusBounds.centerY));
  await p.close();
  const forced=await open(ctx,'zoom=flake',390,844,{low:true,forced:true});
  const cdp=await forced.context().newCDPSession(forced);
  await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:2});await waitPaint(forced);
  assert(await forced.locator('#reading-panel').isVisible());
  const a=await diag(forced);await forced.locator('#scene').focus();await forced.keyboard.press('x');await waitPaint(forced);
  assert.equal((await diag(forced)).letter.serial,a.letter.serial);await frame(forced,'picks/forced-200');
  await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:1});await waitPaint(forced);await click(forced,'reading-toggle');
  await waitPaint(forced);assert.equal((await buttonTarget(forced,(await diag(forced)).focusBounds,2)).letter.arm,2);await forced.close();
  const result={checks,offscreenTips:outside.length,forced200:true};await save('input-boundary',result);return result;
}
async function readLive(ctx){
  const result=[];
  for(const [w,h] of [[390,844],[1440,900]]){
    const p=await open(ctx,'',w,h);
    assert.equal(new URL(p.url()).search,'');
    await p.waitForFunction(()=>{const d=window.__AURORA__.getDiagnostics();return d.nameStable&&d.focusBounds.discoverable;},null,{timeout:18000,polling:160});
    const pre=await diag(p);await tap(p,pre.focusBounds.centerX,pre.focusBounds.centerY);
    await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().letter.age>.42,null,{polling:60});
    await p.keyboard.press('p');const paused=await diag(p);await p.waitForTimeout(260);
    assert.equal(paused.activeLoopCount,0);assert.deepEqual((await diag(p)).inkFrame,paused.inkFrame);
    await frame(p,`live/${w}-paused`);await p.keyboard.press('p');
    const hide=h=>p.evaluate(v=>{Object.defineProperty(document,'hidden',{configurable:true,value:v});document.dispatchEvent(new Event('visibilitychange'));},h);
    await hide(true);const hidden=await diag(p);await p.waitForTimeout(300);assert.deepEqual((await diag(p)).inkFrame,hidden.inkFrame);
    await hide(false);await settle(p,.66);
    await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().letter.age>1.85,null,{polling:60});await frame(p,`live/${w}-hint`);
    let d=await diag(p);assert.equal(d.letter.serial,1);
    d=await buttonTarget(p,d.focusBounds,5);assert.equal(d.letter.arm,5);
    const wheel=dy=>p.locator('#scene').dispatchEvent('wheel',{deltaY:dy,deltaMode:0,clientX:w/2,clientY:h/2});
    await wheel(-900);await settle(p,1);assert.equal((await diag(p)).letter.serial,2);
    await buttonTarget(p,(await diag(p)).focusBounds,-1);
    await p.waitForTimeout(360);await p.emulateMedia({reducedMotion:'reduce'});await waitPaint(p);
    const low=await diag(p);assert.equal(low.letter.arm,-1);assert.equal(low.letter.age,3);assert.equal(low.activeLoopCount,0);
    await p.emulateMedia({reducedMotion:'no-preference'});await waitPaint(p);assert.deepEqual((await diag(p)).inkFrame,low.inkFrame);
    if(w===390)await click(p,'focus-snowflake');else await p.keyboard.press('f');await settle(p,.14);
    const back=await diag(p);assert.equal(back.nameOpacity,1);assert.equal(back.letter.strength,0);assert.equal(back.activeLoopCount,1);
    await frame(p,`live/${w}-returned`);
    await click(p,'reading-toggle');await click(p,'tour-toggle');await click(p,'reading-toggle');
    await p.locator('[data-tour-chapter="2"]').click();await settle(p,.66);
    const guided=await diag(p);assert.deepEqual(guided.inkFrame,[0]);await click(p,'tour-live-exit');await settle(p,.14);
    result.push({w,paused:paused.letter,hidden:hidden.letter,low:low.letter,back:back.letter,guided:guided.inkFrame});await p.close();
  }
  await save('live-reading',result);return result;
}
async function exportsCheck(ctx){
  await mkdir(path.join(dir,'exports'),{recursive:true});
  const files=[];
  async function card(p,label,share=false){
    const before=await diag(p);await click(p,'reading-toggle');
    const dest=`exports/${label}.png`,file=path.join(dir,dest);
    if(share){
      await click(p,'share-postcard');await p.waitForFunction(()=>!!window.__sharedPng);
      await writeFile(file,Buffer.from(await p.evaluate(()=>window.__sharedPng),'base64'));
    }else{
      const download=p.waitForEvent('download',{timeout:6000});await click(p,'save-postcard');await (await download).saveAs(file);
    }
    await click(p,'reading-toggle');const after=await diag(p);
    for(const k of ['camera','inkFrame','time','gather','paused','activeLoopCount'])assert.deepEqual(after[k],before[k],label+' '+k);
    const bytes=await readFile(file),im=PNG.sync.read(bytes),b=before.focusBounds;
    const mask=warm(im,{...b,centerX:b.centerX*im.width/390,centerY:b.centerY*im.height/844,diameter:b.diameter*im.width/390});
    const entry={label,share,hash:sha(bytes),bytes:bytes.length,width:im.width,height:im.height,read:mask.read,counts:mask.counts,age:before.letter.age,ink:before.inkFrame,path:`${route.dir}/${dest}`};
    files.push(entry);return entry;
  }
  const low=await open(ctx,'zoom=flake',390,844,{low:true});const b=(await diag(low)).focusBounds;
  await buttonTarget(low,b,0);const x=await card(low,'X'),xx=await card(low,'X-repeat');
  await buttonTarget(low,b,2);const y=await card(low,'Y');
  assert.equal(x.hash,xx.hash);assert.notEqual(x.hash,y.hash);assert.equal(x.read,'0');assert.equal(y.read,'2');await low.close();
  const p=await open(ctx,'zoom=flake',390,844,{share:true});
  const start=(await diag(p)).focusBounds;await buttonTarget(p,start,-1);
  await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().letter.age>=.98,null,{polling:30});await p.keyboard.press('p');
  const held=await card(p,'paused-XS-shared',true),saved=await card(p,'paused-XS-download');assert.equal(held.hash,saved.hash);assert.equal(held.read,'01');
  await p.keyboard.press('p');await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().letter.age>=2.2,null,{polling:80});await p.keyboard.press('p');
  const final=await card(p,'paused-XSY');assert.equal(final.read,'012');assert.notEqual(final.hash,held.hash);await p.close();
  const frozen=await open(ctx,`zoom=flake&${fixed}`);
  for(const t of [.55,1.04,1.58]){await age(frozen,t);await card(frozen,`same-scene-${t}`);}
  assert.equal(new Set(files.slice(-3).map(f=>f.hash)).size,3);await frozen.close();
  await save('letter-exports',files);return files;
}
async function continuity(ctx){
  const rows=[];
  for(const [w,h] of [[390,844],[844,390]]){
    const p=await open(ctx,`zoom=flake&${fixed}`,w,h);
    let last=.66,prev=null,prevLevel=1;const series=[];
    const serial=(await diag(p)).letter.serial;
    for(const n of [...Array.from({length:26},(_,i)=>165-i),...Array.from({length:25},(_,i)=>141+i)]){
      const z=n/250;
      if(z!==last)await p.locator('#scene').dispatchEvent('wheel',{deltaY:(last-z)/CONFIG.camera.wheelSpeed,clientX:w/2,clientY:h/2,deltaMode:0});
      await settle(p,z);last=z;const d=await diag(p);
      const shot=await frame(p,`ramp/${w}-${String(series.length).padStart(3,'0')}`);
      const level=d.letter.strength;
      assert.equal(d.letter.serial,serial);assert(Math.abs(level-prevLevel)<.19,`${w} mask discontinuity ${level} ${prevLevel}`);
      const diff=prev?mae(prev,shot):0;
      series.push({z,level,warm:warm(shot,d.focusBounds).counts,diff,serial:d.letter.serial});prev=shot;prevLevel=level;
    }
    const cdp=await p.context().newCDPSession(p);
    const touch=(type,gap)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:gap?[{id:1,x:w/2-gap,y:h/2},{id:2,x:w/2+gap,y:h/2}]:[]});
    await touch('touchStart',90);
    for(const gap of [84,80,76,80,82,77,80,83,91]){await touch('touchMove',gap);await p.waitForTimeout(200);}
    await touch('touchEnd');await p.waitForTimeout(450);const post=await diag(p);
    assert(post.letter.serial===serial && post.gather===1 && !post.failed && post.zoom.pointerCount===0);
    rows.push({w,h,series,postPinch:post.letter,peakScreenMAE:Math.max(...series.map(s=>s.diff))});await p.close();
  }
  await save('letter-continuity',rows);return rows;
}
async function sequence(ctx){
  const cycles=[];
  for(const [w,h] of [[390,844],[844,390]]){
    const directory=`${route.dir}/sequences/letter-${w}`;
    const p=await open(ctx,`zoom=flake&${fixed}`,w,h);const d=await diag(p);
    const trace=[];let prev;
    for(let i=0;i<=60;i++){
      await age(p,i/20);
      const image=await frame(p,`sweep/${w}-${String(i).padStart(3,'0')}`);
      const counts=warm(image,d.focusBounds).counts;
      assert(counts.slice(3).every(v=>v===0));
      const metrics=compare(prev||image,image);
      assert(metrics.nearWhite<.002);
      trace.push({t:i/20,counts,metrics});prev=image;
      await p.screenshot({path:path.join(root,directory,`frame-${String(i).padStart(4,'0')}.jpg`),scale:'css',type:'jpeg',quality:94,animations:'disabled'});
    }
    await p.close();cycles.push({w,directory,frames:trace.length,trace});
  }
  await save('sweep',cycles.map(({w,frames,trace})=>({w,frames,trace})));return cycles;
}
async function legacySky(ctx){
  const groups=[];
  for(const structure of ['on','off']){
    const samples=[];
    for(const veil of ['off','fold']){
      const p=await open(ctx,`zoom=tree&${fixed}&aurora-structure=${structure}&veil=${veil}`);
      const d=await diag(p);assert.equal(d.aurora.structureEnabled,structure==='on');assert.equal(d.aurora.veil,veil);
      const im=await frame(p,`sky/switch-${structure}-${veil}`);samples.push(im);await p.close();
    }
    groups.push({structure,change:mae(...samples)});
  }
  assert(groups.every(g=>g.change>.1));await save('sky-switches',groups);return groups;
}
async function execute(ctx,mode){
  const matrix=[],data={};
  const tests=[
    ['sweep','390 portrait / 844 landscape','0–3 scene seconds at 20 samples/s','No warm reading on the three opposite tips; real composites','sweep',sequence],
    ['switches','Old FBM ON and OFF','Independently enable the additional veil','Old FBM and veil remain independent','sky-switches',legacySky],
    ['png','Same frame and paused motion','Save X twice, Y, paused XS share + save, seek','Matching hashes for identical content; distinct X/Y/XS/XSY; injected file API','letter-exports',exportsCheck],
    ['ramp','Stable XSY on Flake','Wheel between .56 and .66 and pinch across .62','Continuous mask, no replay, no scatter','letter-continuity',continuity],
    ['picks','Reduced Flake / seven viewports','Real pointer on each end and core','Six individual warm targets and replay; no camera reset or RAF','picks',picks],
    ['input','390 touch + keyboard','Cancel, cover, move, pan, rotate, pure mode, forced colors and 200%','Only deliberate input on the painted instance counts','input-boundary',boundary],
    ['live','No query string, wait for real entrance','Open, pause, background, zoom, replay, reduce, return, tour','One event, preserved snapshot, no competing narrative','live-reading',readLive],
    ['steps','Four fixed Flake views; 390 single-arm variants','Seek .55/1.04/1.58/3/.55, then touch the opposite S','X → XS → XSY; same time returns, single arm holds or recedes','letter-order',steps],
    ['ice','Same scene / five paths per viewport','Compare old build, both off, ink off/all/default','Only the three clockwise marks are warm, six in all mode','letter-ab',crystal],
    ['sky','Four viewports, same scene clock and camera','Veil off/wash/fold and orbit, story, snow arcs','Left-oriented light above horizon with a quiet center','veil-ab',skies],
  ];
  const log={id,base:route.ref,versions:ctx.versions,matrix,errors:ctx.errors};
  for(const [key,precondition,action,expected,file,fn] of tests){
    if(!['all',key].includes(mode))continue;
    const row={id:key,precondition,action,expected,layer:'desktop Chrome / simulated viewport',evidence:`${route.dir}/${file}.json`,result:'running'};matrix.push(row);
    try{data[key]=await fn(ctx);assert.deepEqual(ctx.errors,[]);row.result='pass';}
    catch(e){row.result='failed';row.error=e.message.replaceAll(root,'').slice(0,750);throw e;}
    finally{await save('letter-attempt',log);}
  }
  assert(matrix.length);return {...log,data};
}
async function run(browser,url,mode){
  const versions=await Promise.all([bundle(route.oldRoot),bundle(root)]);
  assert.equal(versions[0].sha256,{
    20:'2d855921da9ec29dfa406a3dd5a9fb7ee0e9598eacf2c13f62d3fd0fd56a6cba',
    21:'2f384c66d8f682dc5bfe86c58c199c6d6cd80717ca808c4e232effde3bec9083',
    22:'e767f24004e78470acd79868fe0e1f0df6c97bacd4108d1de6a3fb0684f67d52',
    23:'962bd8f73bd13f69ed2b8daf3ae2469664ff04a9e778ee5bfaad09d28ae9ccde',
  }[previous]);
  assert.notEqual(versions[0].sha256,versions[1].sha256);
  return withPreview(route.oldRoot,before=>execute({browser,url,before,versions,errors:[]},mode));
}
export async function review21(browser,url,r,timing){
  assert.deepEqual(r,route);
  const report=await run(browser,url,'all');
  report.buildIdentity=`Version ${previous}: independent archive (${route.ref}); paired fallback comparison uses ${priorFlags||'default'}. Version ${phase}: uncommitted working tree, identified by main JS SHA-256.`;
  for(const row of timing.runs)assert.equal(row.sha256,report.versions[row.version-previous].sha256);
  const group=timing.firstInput.map(row=>({version:row.version,entry:row.home?'home':'review',device:row.device,
    trigger:row.trigger,n:1,js:row.js,coverage:row.stats.coverage,foreground:row.stats.foregroundOver50,
    callback:row.callbackAfterRelease,input:row.processing,loaf:row.observed.length,
    overlaps:row.observed.filter(e=>e.releaseOverlap).map(e=>e.duration),path:row.stats.path}));
  assert.equal(new Set(group.map(row=>[row.version,row.entry,row.device,row.trigger].join(':'))).size,24);
  assert(group.every(row=>row.js===report.versions[row.version-previous].js && row.coverage.ratio===1));
  report.inputGroups=group;
  report.selection={phase,baseline:route.ref,humanBlindReview:false,
    selection:{tree:'frost',form:'fan',vista:true,crystal:'window',ink:'sequence',single:'return',reducedSingle:'hold',veil:'fold'},
    reasons:{ink:'从晶芯沿上、右上、右下依次点亮原刻字。剩余三臂保留冷银。单点先独读再回到三字，减动静止保留。',
      veil:'选左侧弧形低沿、渐淡的细长光柱，中央留暗。veil=off 仅去掉本轮附着层；aurora-structure 仍只影响旧 FBM 和旧层相机剪切。',
      narrative:'导览及录屏不播放新的交互显影，继续保留原故事和六端暗刻。',
      rejected:'原暗刻不突出顺序；全亮会同时读到两遍。普通动态永久单亮会中断三字阅读。柔色雾有色彩但缺少低沿形态。'},
    contactSheets:['order-390','order-844','single-return','single-hold',...views.flatMap(([w])=>[`letter-${w}-flake`,`letter-${w}-glyph`,`letter-${w}-max`,`veil-${w}-tree-0`,`veil-${w}-overview-0`])].map(name=>`${route.dir}/${name}.png`),
    limits:'实图审阅与暖像素只验证局部响应和时序，不是文字识别、真人盲读、可发现率或真机测试。暂停分享为文件 API 注入。性能为本机浏览器；每个首次输入组合 1 次，不做因果推断。'};
  const history=path.join(root,route.outputRoot,'attempts');
  report.history=[];
  for(const name of await readdir(history)){
    if(name===id)continue;
    for(const f of ['letter-attempt','verification']){
      const file=path.join(history,name,`${f}.json`);
      const bytes=await readFile(file).catch(()=>null);if(!bytes)continue;
      const v=JSON.parse(bytes);
      report.history.push({attempt:name,file:path.relative(root,file),sha256:sha(bytes),result:v.summary||v.matrix?.map(x=>[x.id,x.result,x.error?.slice(0,140)])});
    }
  }
  await save(phase===21?'candidate-selection':'letter-regression-selection',report.selection);await save('letter-report',report);
  return report;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  assert(process.env.REVIEW_ATTEMPT,'Use an independent attempt ID');
  await mkdir(dir,{recursive:true});await writeFile(path.join(dir,'local-run.json'),JSON.stringify({id,mode:process.argv[2]}),{flag:'wx'});
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
  try{const log=await withPreview(root,url=>run(browser,url,process.argv[2]));console.log(id,log.matrix.map(r=>[r.id,r.result]));}finally{await browser.close();}
}
