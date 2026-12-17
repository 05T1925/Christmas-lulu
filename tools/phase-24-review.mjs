import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { reviewRoute, withPreview, diag, waitPaint, panel } from './phase-19-review.mjs';
import { version } from './phase-22-review.mjs';
import { arcRegression, repeatArc } from './phase-23-review.mjs';
import { preview } from 'vite';
import { execFileSync, spawn } from 'node:child_process';

assert.equal(process.env.REVIEW_OUTPUT_PHASE,'24');
const root=fileURLToPath(new URL('../',import.meta.url)), route=reviewRoute(24);
const out=path.join(root,route.dir,'print');
const sha=data=>createHash('sha256').update(data).digest('hex');
const save=(id,value)=>writeFile(path.join(out,id+'.json'),JSON.stringify(value,null,2));
const views=[[540,298],[844,390],[768,1024],[568,320],[390,844],[320,568],[360,800],[1440,900]];
const poses=['flake','glyph','max'].flatMap(state=>[-1,0,1,2,3,4,5].map(arm=>[state,arm]));
const labels=['A WINTER LETTER','XSY','Merry Christmas'];
const fixed='?freeze=1&seek=1&zoom=tree';

// Only in the audit page. Observe the actual drawImage transaction, not the
// camera on the later encode callback. Never paint the product canvas here.
function observePrint(){
  const proto=CanvasRenderingContext2D.prototype,draw=proto.drawImage,fill=proto.fillText;
  const toBlob=HTMLCanvasElement.prototype.toBlob;
  window.encodes=0;
  proto.drawImage=function(src,...args){
    const result=draw.call(this,src,...args);
    if(src?.id==='scene'){
      const d=window.__AURORA__.getDiagnostics(),{width:w,height:h}=this.canvas;
      const layer=document.createElement('canvas');layer.width=w;layer.height=h;
      const b=d.focusBounds,sx=w/b.viewportWidth,sy=h/b.viewportHeight;
      window.printFrame={canvas:this.canvas,base:this.getImageData(0,0,w,h).data,mask:layer.getContext('2d'),
        fields:{w,h,source:[src.width,src.height],args,frame:d.renderedFrameCount,time:d.time,zoom:d.zoom.zoom,arm:d.letter.arm,
          camera:d.camera,ink:Array.from(d.inkFrame),lines:[],cx:b.centerX*sx,cy:b.centerY*sy,r:b.diameter*Math.max(sx,sy)/2}};
    }
    return result;
  };
  proto.fillText=function(text,x,y,...rest){
    const q=window.printFrame;
    if(q?.canvas===this.canvas){
      const m=this.measureText(text),box=[x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent];
      q.fields.lines.push({text,font:this.font,spacing:this.letterSpacing,box,x,y});
      const ink=q.mask;ink.font=this.font;ink.letterSpacing=this.letterSpacing;ink.textBaseline=this.textBaseline;ink.textAlign=this.textAlign;
      ink.setTransform(this.getTransform());ink.fillStyle='white';fill.call(ink,text,x,y,...rest);
    }
    return fill.call(this,text,x,y,...rest);
  };
  HTMLCanvasElement.prototype.toBlob=function(cb,...rest){
    if(window.printFrame?.canvas!==this)return toBlob.call(this,cb,...rest);
    window.encodes++;const delay=window.holdEncoding||0;
    return toBlob.call(this,blob=>delay?setTimeout(()=>cb(blob),delay):cb(blob),...rest);
  };
  window.inspectPrint=async()=>{
    const {base,mask,fields,canvas}=window.printFrame,{w,h,cx,cy,r}=fields;
    const ink=mask.getImageData(0,0,w,h).data,composed=canvas.getContext('2d').getImageData(0,0,w,h).data;
    const circle=new Uint8Array(w*h*4);let end=0,inside=0,bright=0,warm=0,gap=Infinity,edge=Infinity,pixels=0;
    for(let i=0;i<ink.length;i+=4){
      const x=(i>>>2)%w,y=Math.floor((i>>>2)/w),dist=(x-cx)**2+(y-cy)**2;
      if(dist<=r*r){for(let j=i;j<i+4;j++)circle[end++]=base[j];}
      if(ink[i+3]<64)continue;
      pixels++;gap=Math.min(gap,Math.sqrt(dist)-r);edge=Math.min(edge,x,y,w-1-x,h-1-y);
      if(dist<=r*r){inside++;if(base[i+1]>=75)bright++;if(base[i]>120&&base[i]-base[i+2]>32)warm++;}
    }
    const digest=async a=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a)),n=>n.toString(16).padStart(2,'0')).join('');
    return {...fields,inside,bright,warm,gap,edge,pixels,baseHash:await digest(base),composedHash:await digest(composed),protectedHash:await digest(circle.subarray(0,end))};
  };
  Object.defineProperties(navigator,{
    canShare:{value:()=>true,configurable:true},
    share:{value:async({files:[file]})=>{
      if(window.cancelShare)throw new DOMException('cancel','AbortError');
      const bytes=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
      window.shared={type:file.type,name:file.name,hash:Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')};
    },configurable:true},
  });
}
async function open(ctx,w,h,{query=fixed,low=true,fonts='normal',instrument=true}={}){
  const mobile=w<1000;
  const p=await ctx.browser.newPage({viewport:{width:w,height:h},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,reducedMotion:low?'reduce':'no-preference'});
  p.setDefaultTimeout(12000);p.issues=[];p.blocked=[];p.touchInput=mobile;
  p.on('pageerror',e=>p.issues.push(e.message));
  if(instrument)await p.addInitScript(observePrint);
  if(fonts!=='normal')await p.route(/\.(ttf|woff2?)(\?.*)?$/,async r=>{
    const name=path.basename(new URL(r.request().url()).pathname).toLowerCase();
    if(fonts==='all'||name.includes(fonts)){p.blocked.push(name);return r.abort();}
    if(fonts.startsWith('late-')&&name.includes(fonts.slice(5))){p.blocked.push(name);await new Promise(resolve=>{p.releaseFont=resolve;});}
    return r.continue();
  });
  const script=p.waitForResponse(r=>r.url().endsWith('/'+ctx.build.js));
  await p.goto(ctx.url+'/'+query,{waitUntil:'domcontentloaded'});
  assert.equal(sha(await (await script).body()),ctx.build.sha256);
  await p.waitForFunction(()=>window.__AURORA_READY__||window.__AURORA_FAILED__,null,{timeout:20000});
  assert(!(await diag(p)).failed);await p.locator('#loading').waitFor({state:'hidden'});await waitPaint(p);
  return p;
}
async function hit(p,id){
  const button=p.locator('#'+id);if(p.touchInput)await button.tap();else await button.click();await waitPaint(p);
}
async function seek(p,state){await p.evaluate(k=>window.__AURORA__.seekZoom(k),state);await waitPaint(p);}
async function position(p,state,arm){
  await seek(p,'tree');await p.evaluate(()=>window.__AURORA__.seekTime(7.5));await waitPaint(p);await seek(p,state);
  if(arm<0)return;
  const b=(await diag(p)).focusBounds,a=arm*Math.PI/3-b.roll,r=b.diameter/.82*338/1024;
  const x=b.centerX+Math.sin(a)*r,y=b.centerY-Math.cos(a)*r;
  if(p.touchInput)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
  await waitPaint(p);assert.equal((await diag(p)).letter.arm,arm);await hit(p,'tip-center');
}
function protectedRGB(im,{cx,cy,r}){
  const pixels=Buffer.allocUnsafe(im.data.length);let n=0;
  for(let y=0;y<im.height;y++)for(let x=0;x<im.width;x++)if((x-cx)**2+(y-cy)**2<=r*r){
    const i=(y*im.width+x)*4;pixels.writeUInt32LE(im.data.readUInt32LE(i),n);n+=4;
  }
  return sha(pixels.subarray(0,n));
}
async function download(p,id,trigger=()=>hit(p,'save-postcard')){
  const [file]=await Promise.all([p.waitForEvent('download',{timeout:8000}),trigger()]);
  const bytes=await readFile(await file.path());await writeFile(path.join(out,id+'.png'),bytes,{flag:'wx'});
  const im=PNG.sync.read(bytes),stats=await p.evaluate(()=>window.inspectPrint());
  const row={id,hash:sha(bytes),filename:file.suggestedFilename(),decoded:sha(im.data),circle:protectedRGB(im,stats),...stats};
  await save(id,row);
  assert.equal(im.width,row.w);assert.equal(im.height,row.h);assert.equal(row.decoded,row.composedHash,id+' encoded pixels');
  assert.equal(Math.max(row.w,row.h),Math.min(Math.max(p.viewportSize().width,p.viewportSize().height)*2,1600));
  return row;
}
function verifyNear(row){
  assert.deepEqual(row.lines.map(l=>l.text),labels);assert(row.pixels>0&&row.edge>0&&row.gap>0&&row.inside===0,`${row.id} overlap ${row.gap}`);
  assert.equal(row.protectedHash,row.circle,row.id+' protected RGB');
  for(const [i,l] of row.lines.entries()){
    const size=Number(l.font.match(/[0-9.]+(?=px)/)[0]);assert(size>=[14,48,28][i],`${row.id}: ${size}`);
    const [left,top,right,bottom]=l.box;assert(left>0&&top>0&&right<row.w&&bottom<row.h&&right>left&&bottom>top,row.id);
    if(i)assert(top>row.lines[i-1].box[3],row.id+' line collision');
  }
}
async function matrix(ctx,red=false){
  const rows=[];
  for(const [w,h] of views){
    const p=await open(ctx,w,h);
    try{
      for(const [state,arm] of [['tree',-1],...poses]){
        const id=`${ctx.key}-${w}-${state}-${arm<0?'center':arm}`;
        await position(p,state,arm);const before=await diag(p);
        if(state==='tree'||(state==='max'&&arm===(w===768?-1:0))){await p.waitForTimeout(260);await p.screenshot({path:path.join(out,id+'-screen.png'),scale:'device'});}
        await hit(p,'reading-toggle');const row=await download(p,id),end=await diag(p);
        rows.push({...row,viewport:[w,h],state,arm});await hit(p,'reading-toggle');
        assert.deepEqual(before.camera,end.camera,id);assert.deepEqual(row.camera,before.camera,id);
        assert.equal(row.zoom,before.zoom.zoom);assert.equal(end.zoom.zoom,row.zoom);assert.equal(row.arm,arm);assert.equal(end.letter.arm,arm);
        assert.equal(before.gather,end.gather);assert.deepEqual(row.ink,Array.from(before.inkFrame));
        if(state==='tree')assert.deepEqual(row.lines.map(l=>l.text),[labels[0],labels[2]]);
        else if(!red)verifyNear(row);
      }
      assert.deepEqual(p.issues,[]);console.log('24A',ctx.key,w,rows.length);
    }finally{await save(ctx.key+'-matrix',rows);await p.close();}
  }
  const near=rows.filter(x=>x.state!=='tree');assert.equal(near.length,168);assert.equal(new Set(rows.map(x=>x.id)).size,176);
  const result={total:near.length,overlap:near.filter(x=>x.inside).length,bright:near.filter(x=>x.bright).length,warm:near.filter(x=>x.warm).length,
    minGap:Math.min(...near.map(x=>x.gap)),minEdge:Math.min(...near.map(x=>x.edge)),cases:near.filter(x=>x.state==='max'&&[540,844,568,768].includes(x.viewport[0])&&x.arm===(x.viewport[0]===768?-1:0)).map(x=>[x.id,x.gap])};
  if(red)assert(result.cases.length===4&&result.cases.every(([,gap])=>gap<0));
  return result;
}
async function faults(ctx,red=false){
  const rows=[];
  for(const fonts of ['cinzel','pinyon','inter','all']){
    const p=await open(ctx,390,844,{fonts,query:'?zoom=max'});
    try{
      const d=await diag(p);assert(p.blocked.length>0);await hit(p,'reading-toggle');
      const row={fonts,blocked:p.blocked,decision:d.boot.fontDecision,errors:p.issues};rows.push(row);
      if(red){await hit(p,'save-postcard');await p.waitForFunction(()=>/保存失败|已生成/.test(document.querySelector('#save-status').textContent));}
      else {
        const shot=await download(p,ctx.key+'-'+fonts);verifyNear(shot);row.fontsUsed=shot.lines.map(l=>l.font);row.hash=shot.hash;assert.deepEqual(p.issues,[]);
        const system=fonts==='all'||fonts==='inter';
        assert.match(row.fontsUsed[0],system?/Arial/:/Inter/);
        assert.match(row.fontsUsed[1],fonts==='all'?/Arial/:fonts==='cinzel'?/Inter/:/Cinzel/);
        assert.match(row.fontsUsed[2],['pinyon','all'].includes(fonts)?/italic.*Georgia/:/Pinyon/);
      }
      row.status=await p.locator('#save-status').textContent();row.saved=(await diag(p)).postcard.downloadCount;
      assert.equal(row.saved,red?0:1);assert(await p.locator('#save-postcard').isEnabled());
    }finally{await save(ctx.key+'-faults',rows);await p.close();}
  }
  return rows.map(r=>[r.fonts,r.saved]);
}
async function baseline(browser){
  const build=await version(route.oldRoot),frozen=JSON.parse(await readFile(path.join(root,route.prior,'freeze.json'),'utf8'));
  assert.deepEqual(build,frozen.versions.build);
  return withPreview(route.oldRoot,async url=>{
    const ctx={browser,build,url,key:'base'};const result={build,ref:route.ref};
    await save('baseline',result);result.faults=await faults(ctx,true);await save('baseline',result);
    result.matrix=await matrix(ctx,true);await save('baseline',result);console.log('24A baseline',result.faults,result.matrix);
  });
}
async function contracts(ctx){
  const rows=[];
  for(const [w,h,mode] of [[390,844,'static'],[844,390,'static'],[768,1024,'static'],[390,844,'paused'],[390,844,'late-pinyon'],[390,844,'late-cinzel']]){
    const late=mode.startsWith('late-'),paused=mode==='paused',id=`${mode}-${w}`;
    const p=await open(ctx,w,h,{query:paused?'?zoom=max':fixed,low:!paused,fonts:late?mode:'normal'});
    const row={id,files:[]};rows.push(row);
    const take=async(name,fn)=>{const card=await download(p,id+'-'+name,fn);verifyNear(card);row.files.push(card.hash);return card;};
    try{
      if(paused){await p.locator('#scene').focus();await p.keyboard.press('s');await p.waitForTimeout(420);await p.keyboard.press('p');assert((await diag(p)).paused);}
      else await position(p,'max',-1);
      await hit(p,'reading-toggle');
      assert.deepEqual(await p.locator('#reading-panel strong').evaluate(e=>[e.innerText,e.getAttribute('aria-label'),getComputedStyle(e).textTransform]),['FOR TreeTree','FOR TreeTree','none']);
      row.decision=(await diag(p)).boot.fontDecision;
      const first=await take('first');
      if(late){
        assert(p.releaseFont&&p.blocked.length>0);p.releaseFont();await p.evaluate(async()=>{await document.fonts.ready;});await waitPaint(p);
        const next=await take('late');assert.deepEqual(first.camera,next.camera);
        const lateScript=mode==='late-pinyon';assert.equal(first.hash!==next.hash,lateScript);
        if(lateScript){assert.match(first.lines[2].font,/Georgia/);assert.match(next.lines[2].font,/Pinyon/);}
        else{assert.equal(row.decision.reason,'timeout-7000ms');assert.equal(row.decision.family,'Inter');assert.match(first.lines[1].font,/Inter/);}
        assert.equal((await diag(p)).postcard.cacheReuseCount,lateScript?0:1);
      }else{
        await hit(p,'share-postcard');await p.waitForFunction(()=>!!window.shared);row.shared=await p.evaluate(()=>window.shared);
        assert.deepEqual(row.shared,{type:'image/png',hash:first.hash,name:first.filename});
        assert.equal((await take('repeat')).hash,first.hash);assert.equal(await p.evaluate(()=>window.encodes),1);
        await p.evaluate(()=>{window.cancelShare=true;});await hit(p,'share-postcard');
        const stop=(await diag(p)).postcard;assert.equal(stop.shareCancelCount,1);assert.equal(stop.downloadCount,2);assert.equal(stop.shareCount,1);
        if(!paused){
          await seek(p,'glyph');await p.evaluate(()=>{window.holdEncoding=500;});
          const pending=await take('pending',async()=>{
            await hit(p,'save-postcard');assert((await diag(p)).postcard.saving);await seek(p,'flake');
            await p.evaluate(()=>{window.holdEncoding=0;});
          });
          assert.equal(pending.zoom,.92);const flake=await take('flake');assert.equal(flake.zoom,.66);
          assert.notEqual(pending.hash,flake.hash);assert.equal((await take('flake-repeat')).hash,flake.hash);
        }else {const d=await diag(p);assert.equal(d.letter.arm,1);assert.equal(first.time,d.time);assert(d.paused&&d.activeLoopCount===0);}
      }
      row.encodes=await p.evaluate(()=>window.encodes);row.reused=(await diag(p)).postcard.cacheReuseCount;
      assert.equal(row.encodes,late?(mode==='late-pinyon'?2:1):paused?1:3);assert.deepEqual(p.issues,[]);
    }finally{p.releaseFont?.();await save('contracts',rows);await p.close();}
  }
  return rows.map(r=>[r.id,r.files.length,r.encodes,r.reused]);
}
async function movement(ctx){
  const rows=[];
  for(const [w,h] of [[390,844],[844,390]]){
    const p=await open(ctx,w,h,{query:'?zoom=max',low:false});
    try{
      await p.locator('#scene').focus();await p.keyboard.press('x');await p.waitForTimeout(540);await hit(p,'tip-center');
      await p.waitForFunction(()=>{const d=window.__AURORA__.getDiagnostics();return d.zoom.shift==='align'&&d.focusBounds.centerY>innerHeight/2+22;},null,{timeout:3000});
      const moving=await download(p,`move-${w}`,()=>p.evaluate(()=>{
        document.querySelector('#reading-toggle').click();document.querySelector('#save-postcard').click();
        const d=window.__AURORA__.getDiagnostics();window.requestState={camera:d.camera,frame:d.renderedFrameCount,shift:d.zoom.shift,time:d.time,ink:Array.from(d.inkFrame)};
      }));
      const requested=await p.evaluate(()=>window.requestState);assert.equal(requested.shift,'align');
      for(const k of ['frame','camera','ink','time'])assert.deepEqual(moving[k],requested[k],k);
      await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().zoom.settled);
      const end=await download(p,`arrived-${w}`);verifyNear(moving);verifyNear(end);
      assert.equal(moving.arm,0);assert.equal(end.arm,0);assert(end.cy>moving.cy+5);
      rows.push({w,requested,first:moving.cy,end:end.cy});assert.deepEqual(p.issues,[]);
    }finally{await save('moving',rows);await p.close();}
  }
  return rows;
}
async function boundaries(ctx){
  const rows=[];
  for(const [w,h] of views){
    const p=await open(ctx,w,h);
    const check=async tag=>{
      const d=await diag(p);await hit(p,'reading-toggle');const shot=await download(p,`edge-${w}-${tag}`);await hit(p,'reading-toggle');
      verifyNear(shot);assert.deepEqual(d.camera,shot.camera);assert.equal(shot.zoom,d.zoom.zoom);assert.equal(shot.arm,d.letter.arm);
      rows.push({w,h,tag,zoom:shot.zoom,gap:shot.gap,edge:shot.edge});
    };
    try{
      for(const [i,[x,y]] of [[.01,.01],[.99,.05],[.02,.99],[.99,.99]].entries()){
        await seek(p,'max');await p.mouse.move(w/2,h/2);await p.mouse.down();await p.mouse.move(w*x,h*y,{steps:8});await p.mouse.up();await waitPaint(p);
        const d=await diag(p);assert(!d.focusBounds.fullyOffscreen);assert(Math.hypot(d.focusBounds.centerX-w/2,d.focusBounds.centerY-h/2)>15);
        await check(i);
      }
      await p.setViewportSize({width:h,height:w});await waitPaint(p);await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().viewport.width===innerWidth);await check('rotate');
      assert.deepEqual(p.issues,[]);
    }finally{await save('edges',rows);await p.close();}
  }
  const p=await open(ctx,390,844);await seek(p,'max');
  for(const z of [.559,.56,.5784,.6516,.7892,.8258,.9101]){
    await p.evaluate(z=>{const d=window.__AURORA__.getDiagnostics();document.querySelector('#scene').dispatchEvent(new WheelEvent('wheel',{deltaY:(d.zoom.zoomTarget-z)/.00062,clientX:195,clientY:422}));},z);await waitPaint(p);
    await hit(p,'reading-toggle');const shot=await download(p,'ramp-'+z);await hit(p,'reading-toggle');assert.equal(shot.zoom,z);
    if(z>=.56)verifyNear(shot);else assert.equal(shot.lines[0].spacing,'0px');
  }
  await p.close();return {drags:32,rotations:8,thresholds:7,minimum:Math.min(...rows.map(r=>r.gap))};
}
async function impossible(ctx){
  const p=await open(ctx,120,120,{query:'?zoom=max'});let downloads=0;p.on('download',()=>downloads++);
  try{
    const before=await diag(p);await p.evaluate(()=>{document.querySelector('#reading-toggle').click();document.querySelector('#save-postcard').click();});
    await p.waitForFunction(()=>/保存失败|已生成/.test(document.querySelector('#save-status').textContent));
    const status=await p.locator('#save-status').textContent(),d=await diag(p);await save('impossible',{status,downloads,zoom:d.zoom.zoom,camera:d.camera});
    assert.match(status,/没有足够留白/);assert.equal(d.postcard.downloadCount,0);assert.equal(downloads,0);assert.deepEqual(before.camera,d.camera);
    assert(!d.postcard.saving&&await p.locator('#save-postcard').isEnabled());
    await p.setViewportSize({width:390,height:844});await waitPaint(p);await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().viewport.width===390);
    const ok=await download(p,'after-error');verifyNear(ok);assert.equal(downloads,1);return {status,recovered:true};
  }finally{await p.close();}
}
async function performanceSample(ctx){
  const rows=[];
  for(const w of [390,540])for(const [i,site] of [ctx.arcBaseline,ctx,ctx,ctx.arcBaseline].entries()){
    const p=await open(site,w,w===390?844:298,{instrument:false});
    try{
      await position(p,'max',0);await hit(p,'reading-toggle');
      for(const kind of ['first','cached']){
        const dl=p.waitForEvent('download');
        const t=await p.evaluate(async()=>{
          const el=document.querySelector('#save-postcard'),start=performance.now();el.click();const submitted=performance.now();
          while(el.disabled){
            if(performance.now()-start>6000)throw Error('save did not finish');
            await new Promise(resolve=>setTimeout(resolve,4));
          }
          return {sync:submitted-start,untilEnabled:performance.now()-start};
        });
        const bytes=await readFile(await (await dl).path());PNG.sync.read(bytes);const digest=sha(bytes);
        if(kind==='cached')assert.equal(rows.at(-1).hash,digest);
        rows.push({w,i,kind,js:site.build.js,...t,hash:digest});await save('save-timing',rows);
      }
    }finally{await p.close();}
  }
  return {runs:rows.length,scope:'ABBA; same tab click return and button enabled, 4ms polling, no pixel instrumentation. Not GPU or disk timing.'};
}
async function attribution(ctx){
  const oldDir=path.join(root,route.outputRoot,'attempts/baseline-01/print');
  const old=JSON.parse(await readFile(path.join(oldDir,'base-matrix.json'),'utf8'));
  const current=JSON.parse(await readFile(path.join(out,'current-matrix.json'),'utf8'));
  const prior=JSON.parse(await readFile(path.join(oldDir,'baseline.json'),'utf8'));
  assert.deepEqual(prior.build,ctx.arcBaseline.build);assert.equal(prior.ref,route.ref);
  const rows=[];assert.equal(old.length,176);assert.equal(current.length,176);
  for(const [i,b] of current.entries()){
    const a=old[i];assert.equal(a.id,b.id.replace('current-','base-'));
    const original=await readFile(path.join(oldDir,a.id+'.png')),bytes=await readFile(path.join(out,b.id+'.png'));
    assert.equal(sha(original),a.hash);assert.equal(sha(bytes),b.hash);
    const diff=['w','h','viewport','zoom','arm','cx','cy','r','camera','ink','baseHash','protectedHash'].filter(k=>JSON.stringify(a[k])!==JSON.stringify(b[k]));
    const tree=b.state==='tree';const row={id:b.id,diff,tree,exact:bytes.equals(original),gap:[a.gap,b.gap]};rows.push(row);
    if(tree||diff.length)await save('pairs',rows);
    assert.deepEqual(diff,[],b.id);if(tree)assert(row.exact,b.id+' tree PNG');
  }
  await save('pairs',rows);return {matchedBeforeText:rows.length,identicalTree:rows.filter(x=>x.tree&&x.exact).length,baseline:prior.matrix};
}
async function inputs(folder){
  const files={},digest=createHash('sha256'),list=['index.html','vite.config.js','package.json','package-lock.json'];
  for(const d of ['src','public'])for(const e of await readdir(path.join(folder,d),{recursive:true,withFileTypes:true}))if(e.isFile())list.push(path.relative(folder,path.join(e.parentPath,e.name)));
  for(const n of list.sort()){const b=await readFile(path.join(folder,n));digest.update(n).update('\0').update(b);files[n]=sha(b);}
  return {id:digest.digest('hex'),files};
}
async function identity(){
  const [old,build,before,current]=await Promise.all([version(route.oldRoot),version(root),inputs(route.oldRoot),inputs(root)]);
  const prior=JSON.parse(await readFile(path.join(root,route.prior,'freeze.json'),'utf8')).versions;
  const head=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();assert.equal(head,route.ref);
  assert.deepEqual(old,prior.build);assert.deepEqual(before.files,prior.current.files);assert.equal('sha256:'+before.id,prior.current.id);
  const delta=[...new Set([...Object.keys(current.files),...Object.keys(before.files)])].filter(k=>current.files[k]!==before.files[k]);
  assert.deepEqual(delta,['src/core/Experience.js','src/core/Postcard.js','src/core/PostcardLayout.js','src/main.js']);
  assert.equal(Object.keys(build.files).length,19);for(const [k,f] of Object.entries(old.files))if(!k.endsWith('.js')&&k!=='index.html')assert.deepEqual(build.files[k],f,k);
  return {old,build,before,current,delta,head};
}
const checks={repeatArc,attribution,faults,contracts,movement,boundaries,impossible,performanceSample,...arcRegression,printMatrix:matrix};
async function runSelection(ctx,mode){
  const versions=await identity();assert.deepEqual(ctx.build,versions.build);
  const report={phase:'24A',ref:route.ref,browser:ctx.browser.version(),versions,mode,results:{},errors:[]};
  await save('report',report);
  const tasks=mode==='all'?['printMatrix','attribution','faults','contracts','movement','boundaries','impossible','performanceSample',...Object.keys(arcRegression)]:mode.split(',');
  await mkdir(path.join(root,route.dir,'arc'),{recursive:true});await mkdir(path.join(root,route.dir,'reading'),{recursive:true});
  const legacyRoot=path.join(root,'artifacts/reviews/phase-22/deploy-root-final/Christmas-lulu');
  const legacyBuild=JSON.parse(await readFile(path.join(root,route.prior,'freeze.json'),'utf8')).versions.old;
  const oldServer=await preview({configFile:false,root:path.dirname(legacyRoot),build:{outDir:path.basename(legacyRoot)},preview:{host:'127.0.0.1',port:0,open:false}});
  try{
    await withPreview(route.oldRoot,async url=>{
      const shared={browser:ctx.browser,errors:report.errors};
      const arcBaseline={...shared,url,build:versions.old,key:'base'};
      const legacy={...shared,url:`http://127.0.0.1:${oldServer.httpServer.address().port}`,build:legacyBuild};
      for(const name of tasks){
        report.running=name;await save('report',report);assert(Object.hasOwn(checks,name),name);
        report.results[name]=await checks[name]({...ctx,...shared,old:false,arcBaseline,legacy});
        assert.deepEqual(report.errors,[]);console.log('24A pass',name);await save('report',report);
      }
    });
    delete report.running;assert.deepEqual(await identity(),versions);return report;
  }catch(e){report.failure=e.stack.replaceAll(root,'');throw e;}
  finally{await oldServer.close();await save('report',report);}
}
export async function contactSheets(currentDir=out){
  const sheets=[];
  for(const pose of ['540-max-0','844-max-0','568-max-0','768-max-center','390-max-1']){
    const before=PNG.sync.read(await readFile(path.join(root,route.outputRoot,'attempts/baseline-01/print',`base-${pose}.png`)));
    const after=PNG.sync.read(await readFile(path.join(currentDir,`current-${pose}.png`)));
    assert.equal(before.width,after.width);assert.equal(before.height,after.height);
    await panel(`print/compare-${pose}`,[before,after]);
    sheets.push(`${route.dir}/print/compare-${pose}.png`);
  }
  return sheets;
}
export async function review24A(browser,url,letter){
  await mkdir(out);
  const report=await runSelection({browser,url,build:await version(root),key:'current'},'all');
  assert.deepEqual(letter.versions.map(x=>x.sha256),[report.versions.old.sha256,report.versions.build.sha256]);
  report.selection={phase:'24A',baseline:route.ref,humanBlindReview:false,selection:{...letter.selection.selection,invite:'formed+arc',entry:'signature-0',postcard:'adaptive ink bounds',fallback:'available at capture'},
    contactSheets:[...await contactSheets(),...letter.selection.contactSheets],
    reasons:{layout:'左为第23阶段原下载，右为24A同镜头下载。仅近景按三行墨迹选留白，树景保留粒子标题。',fonts:'按复制当刻的可用字体选排；Pinyon 晚到重排，标题遵守启动时决定。'},
    limits:'真实下载 PNG；模拟移动视口和分享接收端，非真机、真人阅读、系统分享或独立 GPU 计时。'};
  report.attempts=(await readdir(path.join(root,route.outputRoot,'attempts'))).filter(n=>n!==process.env.REVIEW_ATTEMPT);
  await save('report',report);await save('../candidate-selection',report.selection);return report;
}
async function fullAudit(formal){
  const attempt=process.env.REVIEW_ATTEMPT;
  assert(formal?!attempt:!!attempt);assert(!process.env.REVIEW_SKIP_SOAK&&!process.env.PHASE6_SKIP_SOAK);
  const dir=path.join(root,route.dir),versions=await identity();
  const scripts={};
  for(const i of [6,19,20,21,22,23,24]){
    const file=`tools/phase-${i}-review.mjs`;scripts[file]=sha(await readFile(path.join(root,file)));
  }
  const manifest={versions,scripts};
  const outputRoot=path.join(root,route.outputRoot);
  assert(!(await readdir(outputRoot)).includes('run-start.json'),'formal already started');
  if(!formal)await mkdir(dir);
  if(formal){
    const preflight=process.argv[3];assert(/^preflight-[0-9]+$/.test(preflight));
    const folder=path.join(outputRoot,'attempts',preflight);
    assert.deepEqual(JSON.parse(await readFile(path.join(folder,'inputs.json'),'utf8')),manifest);
    const bytes=await readFile(path.join(folder,'delivery.json')),d=JSON.parse(bytes);
    assert(d.status==='preflight'&&d.summary.passed&&d.baseRef===route.ref);assert.deepEqual(d.print24.versions,versions);
    manifest.preflight={id:preflight,sha256:sha(bytes)};
  }
  await withPreview(root,async url=>{
    for(const [k,f] of Object.entries(versions.build.files)){
      const response=await fetch(`${url}/${k}`);assert.equal(response.status,200,k);
      assert.equal(sha(Buffer.from(await response.arrayBuffer())),f.sha256,k);
    }
    await writeFile(path.join(dir,formal?'freeze.json':'inputs.json'),JSON.stringify(manifest,null,2),{flag:'wx'});
    const env={...process.env,BASE_URL:url};if(!formal)env.REVIEW_SKIP_SOAK='1';
    const code=await new Promise((resolve,reject)=>spawn(process.execPath,['tools/phase-6-review.mjs'],{cwd:root,env,stdio:'inherit'}).once('error',reject).once('exit',resolve));
    process.exitCode=code??1;
  });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  if(['preflight','formal'].includes(process.argv[2]))await fullAudit(process.argv[2]==='formal');
  else await targeted();
}
async function targeted(){
  assert(process.env.REVIEW_ATTEMPT);await mkdir(path.dirname(out),{recursive:true});await mkdir(out);
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
  try{
    const mode=process.argv[2];
    if(mode==='baseline')await baseline(browser);
    else await withPreview(root,async url=>{
      const ctx={browser,url,key:'current',build:await version(root)};
      await save('build',ctx.build);
      if(mode==='matrix'||mode==='faults'){
        const result=await (mode==='matrix'?matrix:faults)(ctx);await save('result',result);console.log(result);
      }else await runSelection(ctx,mode);
    });
  }
  catch(e){await save('failure',{error:e.stack.replaceAll(root,'')});throw e;}finally{await browser.close();}
}
